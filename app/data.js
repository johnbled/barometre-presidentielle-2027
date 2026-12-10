// Chargement et normalisation des données publiques (dossier data/).
// Les fichiers sont toujours revalidés auprès du serveur (cache: "no-cache") : une mise à jour publiée
// apparaît dès la visite suivante, sans numéro de version à incrémenter.
import { embedOf, safeVideo } from "./media.js";

const FILES = {
  questionnaire: "data/questionnaire.json",
  referentiel: "data/referentiel.json",
  actualites: "data/actualites.json",
  calendrier: "data/calendrier.json",
  implications: "data/implications.json",
  foyer: "data/foyer.json",
  medias: "data/medias.json",
  historique: "data/historique.json",
};

async function getJson(path, optional = false) {
  try {
    const res = await fetch(path, { cache: "no-cache" });
    if (!res.ok) throw new Error(`${path} : HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    if (optional) {
      console.warn("Données optionnelles indisponibles", path, err);
      return null;
    }
    throw err;
  }
}

const STATUS_ORDER = { déclaré: 0, pressenti: 1, retiré: 2 };

export async function loadData() {
  const [q, ref, act, cal, imp, foyer, medias, hist] = await Promise.all([
    getJson(FILES.questionnaire),
    getJson(FILES.referentiel),
    getJson(FILES.actualites, true),
    getJson(FILES.calendrier, true),
    getJson(FILES.implications, true),
    getJson(FILES.foyer, true),
    getJson(FILES.medias, true),
    getJson(FILES.historique, true),
  ]);
  const model = buildModel(q, ref, act, cal, imp, foyer, medias);
  model.history = buildHistory(model, hist);
  return model;
}

export function buildModel(q, ref, act, cal, imp, foyer = null, medias = null) {
  const mediaOf = (key) => medias?.items?.[key] || null;
  // Vignettes WebP générées à la publication (dossier medias/) : plus légères que l'image d'origine.
  const local = (u, size) => {
    const p = u && medias?.thumbs?.[u]?.[size];
    return typeof p === "string" && /^medias\/[\w-]+\.webp$/.test(p) ? p : "";
  };
  const localPortrait = (id) => {
    const p = medias?.portraits?.[id];
    return typeof p === "string" && /^medias\/[\w-]+\.webp$/.test(p) ? p : "";
  };
  const topics = new Map(q.questions.map((t) => [t.id, t]));
  const domains = q.domains.map((d) => ({ ...d, topics: q.questions.filter((t) => t.domain_id === d.id) }));

  const candidates = (ref.candidates || [])
    .filter((c) => c && c.id && c.name)
    .map((c) => ({
      ...c,
      positions: (c.positions || []).filter((p) => p && topics.has(p.topic_id)),
      statusRank: STATUS_ORDER[c.status] ?? 3,
      portrait_thumb: localPortrait(c.id),
    }));
  const byId = new Map(candidates.map((c) => [c.id, c]));

  // Fil d'actualité : data/actualites.json fait foi ; les entrées présentes seulement dans
  // referentiel.json (news[]) sont ajoutées. Doublons écartés par URL.
  const seen = new Set();
  const news = [];
  const push = (n, origin) => {
    if (!n || !n.title || !n.url) return;
    const key = String(n.url).replace(/[?#].*$/, "").replace(/\/$/, "");
    if (seen.has(key)) return;
    seen.add(key);
    const orig = httpsOnly(n.image_url || n.image || mediaOf(key)?.image || "");
    let video = (n.video_url && embedOf(n.video_url)) || embedOf(n.url) || safeVideo(mediaOf(key)?.video);
    if (video?.thumb && local(video.thumb, "lg")) video = { ...video, thumb: local(video.thumb, "lg"), thumb_sm: local(video.thumb, "sm") };
    news.push({
      id: n.id || "n-" + hash(key),
      date: n.date || "",
      category: n.category || "campagne",
      title: n.title,
      summary: n.summary || "",
      source_title: n.source_title || hostOf(n.url),
      url: n.url,
      // Illustration : fournie par le bot (image_url, video_url) ou relevée à la publication (data/medias.json).
      image_url: local(orig, "lg") || orig,
      image_sm: local(orig, "sm") || local(orig, "lg") || orig,
      image_alt: n.image_alt || (n.image_url ? "" : mediaOf(key)?.image_alt) || "",
      image_credit: n.image_credit || "",
      video,
      lang: n.lang || guessLang(n.title),
      video_page: !!(n.video_url || mediaOf(key)?.video_page),
      candidate_ids: (n.candidate_ids || []).filter((id) => byId.has(id)),
      topic_ids: (n.topic_ids || []).filter((id) => topics.has(id)),
      origin,
    });
  };
  (act?.items || []).forEach((n) => push(n, "actualites"));
  (ref.news || []).forEach((n) => push(n, "referentiel"));
  news.sort((a, b) => (b.date || "").localeCompare(a.date || ""));

  const polls = (ref.polls || [])
    .filter((p) => Array.isArray(p.results) && p.results.length)
    .map((p) => ({ ...p, date: p.publication_date || p.fieldwork_end || "" }))
    .sort((a, b) => b.date.localeCompare(a.date));
  // Second tour : deux formats coexistent (matchups[] ou results[] à deux entrées) ; on les aplatit en duels.
  const duels = [];
  for (const p of ref.second_round_polls || []) {
    const date = p.publication_date || p.fieldwork_end || "";
    const pairs = Array.isArray(p.matchups)
      ? p.matchups.map((m) => [
          { id: m.candidate_a, name: m.candidate_a_name, score: m.score_a },
          { id: m.candidate_b, name: m.candidate_b_name, score: m.score_b },
        ])
      : Array.isArray(p.results) && p.results.length === 2
        ? [p.results.map((r) => ({ id: r.candidate_id, name: r.candidate_name, score: r.score }))]
        : [];
    for (const [a, b] of pairs) {
      if (typeof a.score !== "number" || typeof b.score !== "number") continue;
      const [x, y] = a.score >= b.score ? [a, b] : [b, a];
      duels.push({ date, poll: p, a: x, b: y, key: [a.id, b.id].sort().join("|") });
    }
  }
  duels.sort((a, b) => b.date.localeCompare(a.date));

  const fiches = new Map((imp?.fiches || []).map((f) => [f.topic_id, f]));

  return {
    updatedAt: [ref.updated_at, act?.updated_at].filter(Boolean).sort().pop() || "",
    notice: ref.notice || "",
    methodology: ref.methodology || "",
    pollingMethodology: ref.polling_methodology || {},
    mapAxes: ref.map_axes || null,
    programmeTracking: ref.programme_tracking || null,
    changes: ref.changes_since_previous || [],
    domains,
    topics,
    defaultChoices: q.default_choices,
    candidates,
    byId,
    news,
    categories: act?.categories || { candidatures: "Candidatures", programmes: "Programmes", propositions: "Propositions", alliances: "Alliances et primaires", campagne: "Vie de campagne" },
    polls,
    duels,
    calendar: cal,
    fiches,
    implicationSources: imp?.sources || {},
    foyer,
  };
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}
function hash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Valeur −2…+2 d'un choix du questionnaire (null pour « compromis » / « sans avis »). */
export function choiceValue(model, topicId, choiceId) {
  const t = model.topics.get(topicId);
  const c = t?.choices.find((x) => x.id === choiceId);
  return c && Number.isInteger(c.value) ? c.value : null;
}

/** Valeur −2…+2 d'une position publique, seulement si elle est sourcée. */
export function positionValue(model, position) {
  if (!position || !position.source_url) return null;
  const raw = position.answer_value;
  if (raw !== undefined && raw !== null && raw !== "") {
    const n = Number(raw);
    return Number.isInteger(n) && n >= -2 && n <= 2 ? n : null;
  }
  if (position.choice) return choiceValue(model, position.topic_id, position.choice);
  return null;
}

// Titre en anglais ? Repérage simple sur les mots-outils, noms propres mis de côté.
const EN_WORDS = /\b(the|and|of|to|in|with|for|on|says|after|over|as|is|are|its|his|her|from|could|would|will|a|an|by|at)\b/g;
const FR_WORDS = /\b(le|la|les|des|du|une|un|et|pour|sur|dans|avec|qui|que|est|pas|au|aux|ses|son|sa|de|en|à|ce|il|elle|d|l)\b|[éèêàùç]/g;
export function guessLang(title) {
  const t = String(title || "").replace(/\b(Le|La) (Pen|France|Maire|Monde|Figaro|Parisien)\b/g, "N").replace(/[A-ZÀ-Ý][\wà-ÿ-]+/g, "N").toLowerCase();
  const en = (t.match(EN_WORDS) || []).length;
  const fr = (t.match(FR_WORDS) || []).length;
  return (en >= 1 && fr === 0) || (en >= 2 && en > fr) ? "en" : "fr";
}

function httpsOnly(u) {
  return /^https:\/\//i.test(String(u || "")) ? String(u) : "";
}

/** Historique des positions et statuts (data/historique.json, généré à la publication), du plus récent au plus ancien. */
export function buildHistory(model, hist) {
  return (hist?.events || [])
    .filter((e) => e && model.byId.has(e.candidate_id) && (!e.topic_id || model.topics.has(e.topic_id)))
    .map((e) => ({ ...e, source_url: httpsOnly(e.source_url) }))
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}
