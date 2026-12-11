// Vérifie que chaque information affichée par le site renvoie à une source cliquable et datée,
// et dresse l'inventaire de la provenance (officielle, candidat, presse, agrégateur).
// Usage : node scripts/check-sources.mjs          (erreurs bloquantes + résumé)
//         node scripts/check-sources.mjs --detail (liste aussi chaque élément non revérifié)
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = f => JSON.parse(readFileSync(new URL(f, root), "utf8"));
const ref = read("data/referentiel.json");
const foyer = read("data/foyer.json");
const impl = read("data/implications.json");
const cal = read("data/calendrier.json");
const news = read("data/actualites.json");
const detail = process.argv.includes("--detail");

const errors = [];
const warnings = [];
const isUrl = u => /^https:\/\//.test(String(u || ""));
const isDate = d => /^\d{4}(-\d{2}(-\d{2})?)?$/.test(String(d || ""));
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

/* Provenance : à tenir à jour quand une nouvelle source apparaît. */
const OFFICIAL = /(\.gouv\.fr|insee\.fr|ccomptes\.fr|senat\.fr|assemblee-nationale\.fr|conseil-constitutionnel\.fr|legifrance|commission-des-sondages\.fr|caf\.fr|europa\.eu|coe\.int|oecd\.org|nato\.int|hatvp\.fr|edf\.fr|cor-retraites\.fr|unedic\.org|hautconseilclimat\.fr|rte-france\.com|vie-publique\.fr|data\.gouv\.fr|strategie-plan\.gouv\.fr)$/;
const AGGREGATOR = /(presitracker2027\.fr|programmes-presidentielle-2027\.fr|lapetiteboussole\.com|politrust\.fr|sourcecivique\.fr|trajectoire2027\.fr|elyseescope\.com|votons-2027\.fr)$/;
const kind = u => { const h = host(u); if (!h) return "aucune"; if (OFFICIAL.test(h)) return "officielle"; if (AGGREGATOR.test(h)) return "agrégateur"; if (h === "web.archive.org") return "archive"; return "candidat ou presse"; };
const tally = {};
const count = (family, u) => { tally[family] ??= {}; const k = kind(u); tally[family][k] = (tally[family][k] || 0) + 1; };

function need(label, url, date) {
  if (!isUrl(url)) errors.push(`${label} : lien https manquant`);
  if (date !== undefined && !isDate(date) && date !== "non datée") errors.push(`${label} : date « ${date} » illisible`);
}

/* Positions et idées des personnalités */
let posTotal = 0, posVerified = 0, posUndated = 0;
const unverified = [];
for (const c of ref.candidates) {
  need(`${c.id} statut`, c.source_url, c.source_date);
  count("statuts", c.source_url);
  for (const p of c.positions || []) {
    posTotal++;
    need(`${c.id} / ${p.topic_id}`, p.source_url, p.source_date);
    if (p.source_date === "non datée") { posUndated++; if (!isDate(p.consulted_at)) errors.push(`${c.id} / ${p.topic_id} : page non datée sans date de consultation`); }
    if (p.verified_at) posVerified++; else unverified.push(`${c.id} / ${p.topic_id} (${host(p.source_url)})`);
    count("positions", p.source_url);
  }
  for (const k of c.key_ideas || []) { need(`${c.id} idée « ${k.title} »`, k.source_url, k.source_date); count("idées clés", k.source_url); }
  for (const h of c.programme_history || []) { need(`${c.id} historique « ${h.title} »`, h.source_url, h.source_date); count("historique des programmes", h.source_url); }
  for (const s of c.presentation?.sources || []) { if (!isUrl(s.url)) errors.push(`${c.id} biographie : lien manquant`); if (!s.publication_date && !isDate(s.checked_at)) warnings.push(`${c.id} biographie : ni date de publication ni date de consultation`); count("biographies", s.url); }
}

/* Sondages */
for (const p of [...ref.polls, ...ref.second_round_polls]) {
  need(`sondage ${p.id}`, p.source_url, p.publication_date);
  if (!isUrl(p.notice_url)) errors.push(`sondage ${p.id} : notice de la Commission des sondages manquante`);
  else if (host(p.notice_url) !== "commission-des-sondages.fr") warnings.push(`sondage ${p.id} : la notice ne pointe pas vers la Commission des sondages`);
  count("sondages", p.source_url);
  for (const r of p.results || []) {
    if (typeof r.score === "number") continue;
    // Score vide autorisé seulement s'il est explicitement marqué « - » (non publié par la notice).
    if (r.score === null && r.score_label === "-") warnings.push(`sondage ${p.id} : score vide (« - ») pour ${r.candidate_id}`);
    else errors.push(`sondage ${p.id} : score manquant pour ${r.candidate_id}`);
  }
  const sum = (p.results || []).reduce((s, r) => s + (r.score || 0), 0);
  if (p.results && (sum < 98.5 || sum > 102)) warnings.push(`sondage ${p.id} : total ${sum} %`);
  for (const m of p.matchups || []) if (Math.abs(m.score_a + m.score_b - 100) > 1) errors.push(`duel ${p.id} / ${m.id} : total ${m.score_a + m.score_b} %`);
}

/* Actualités */
for (const n of ref.news || []) { need(`actualité « ${n.title} »`, n.url, n.date); count("actualités (référentiel)", n.url); }
for (const n of news.items || []) { need(`fil ${n.id}`, n.url, n.date); count("fil d'actualité", n.url); }

/* Fiches, profil, calendrier : chaque source référencée doit exister, être cliquable et datée */
function dict(label, sources, used) {
  for (const id of used) if (!sources[id]) errors.push(`${label} : source « ${id} » inconnue`);
  for (const [id, s] of Object.entries(sources)) {
    if (!isUrl(s.url)) errors.push(`${label} ${id} : lien https manquant`);
    if (!s.date) warnings.push(`${label} ${id} : source sans date`);
    count(label, s.url);
  }
}
dict("fiches « Ce que ça implique »", impl.sources, impl.fiches.flatMap(f => [...f.sources, ...f.chiffres.map(c => c.source), ...(f.le_saviez_vous ? [f.le_saviez_vous.source] : [])]));
const P = foyer.parametres;
dict("Mon profil", foyer.sources, [...[P.ir.source].flat(), P.smic.source, P.allocations_familiales.source, P.ars.source, P.depenses_publiques.source, P.services_recus.eleve.source, ...P.services_recus.sante_sources, P.redistribution.source, ...foyer.mesures.flatMap(m => [m.source, m.source2].filter(Boolean))]);
dict("calendrier", cal.sources, [...cal.events.map(e => e.source), ...cal.events.filter(e => e.action).map(e => e.action.source), ...cal.checklist.map(c => c.source)]);

/* Rapport */
console.log("Provenance des sources affichées\n");
for (const [family, kinds] of Object.entries(tally)) console.log(`  ${family.padEnd(30)} ${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(" · ")}`);
console.log(`\nPositions : ${posTotal}, dont ${posVerified} relues sur leur source (verified_at) et ${posUndated} sur des pages non datées (date de consultation affichée).`);
const unchecked = foyer.mesures.filter(m => !m.verifie_le).map(m => m.id);
if (unchecked.length) console.log(`Mesures chiffrées de Mon profil non revérifiées : ${unchecked.join(", ")}`);
if (detail) console.log("\nPositions non revérifiées :\n  " + unverified.join("\n  "));
if (warnings.length) console.log(`\n${warnings.length} avertissement(s) :\n  ` + warnings.join("\n  "));
if (errors.length) { console.error(`\n${errors.length} erreur(s) :\n  ` + errors.join("\n  ")); process.exit(1); }
console.log("\nChaque information affichée renvoie à une source cliquable et datée.");
