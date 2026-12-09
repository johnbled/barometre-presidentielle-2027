// Personnalisation : plus le questionnaire est rempli, plus le fil et les tableaux sont ajustés.
// Signaux utilisés, tous locaux : sujets répondus (et leur importance), sujets prioritaires choisis,
// lignes rouges, personnalités suivies, personnalités les plus proches des réponses.

import { store } from "./store.js";
import { rankCandidates } from "./match.js";
import { daysAgo } from "./util.js";

export function profile(model) {
  const answers = store.answers;
  const topicWeight = new Map();
  for (const [id, a] of Object.entries(answers)) {
    if (!model.topics.has(id) || !a?.stance) continue;
    let w = (Number(a.importance) || 3) / 5;
    if (a.redline) w += 0.3;
    topicWeight.set(id, w);
  }
  for (const id of store.prefs.priorities) if (model.topics.has(id)) topicWeight.set(id, Math.max(topicWeight.get(id) || 0, 1));

  const ranking = rankCandidates(model, answers);
  const candWeight = new Map();
  const closest = ranking.ready ? ranking.ranked.slice(0, 5).map((r) => r.candidate.id) : [];
  closest.forEach((id, i) => candWeight.set(id, 0.6 - i * 0.08));
  const followed = store.followed().filter((id) => model.byId.has(id));
  followed.forEach((id) => candWeight.set(id, 1));

  const answered = Object.values(answers).filter((a) => a?.stance).length;
  const total = model.topics.size;
  // Indice de personnalisation : 70 % questionnaire, 15 % sujets prioritaires, 15 % personnalités suivies.
  const strength = Math.min(1, (answered / total) * 0.7 + Math.min(store.prefs.priorities.length, 3) / 3 * 0.15 + Math.min(followed.length, 3) / 3 * 0.15);

  return { topicWeight, candWeight, followed, closest, ranking, answered, total, strength, priorities: store.prefs.priorities.filter((t) => model.topics.has(t)) };
}

export function strengthLabel(s) {
  if (s <= 0) return "Pas encore personnalisé";
  if (s < 0.35) return "Personnalisation légère";
  if (s < 0.7) return "Bien personnalisé";
  return "Très personnalisé";
}

/** Score de pertinence d'une actualité et raisons lisibles (« Retraites, sujet décisif pour vous »). */
export function scoreNews(model, prof, item) {
  const age = Math.max(0, daysAgo(item.date));
  const recency = Math.pow(0.5, age / 5); // demi-vie de 5 jours
  let topicScore = 0;
  const reasons = [];
  for (const t of item.topic_ids) {
    const w = prof.topicWeight.get(t);
    if (w) {
      topicScore = Math.max(topicScore, w);
      reasons.push({ kind: "topic", id: t, label: model.topics.get(t).title, weight: w, priority: prof.priorities.includes(t) });
    }
  }
  let candScore = 0;
  for (const id of item.candidate_ids) {
    const w = prof.candWeight.get(id);
    if (w) {
      candScore = Math.max(candScore, w);
      reasons.push({ kind: prof.followed.includes(id) ? "followed" : "close", id, label: model.byId.get(id).name, weight: w });
    }
  }
  reasons.sort((a, b) => b.weight - a.weight);
  const relevance = topicScore + candScore;
  return { score: recency * (0.35 + relevance), relevance, reasons };
}

export function personalizedNews(model, prof, { limit = 12 } = {}) {
  return model.news
    .map((item) => ({ item, ...scoreNews(model, prof, item) }))
    .sort((a, b) => b.score - a.score || (b.item.date || "").localeCompare(a.item.date || ""))
    .slice(0, limit);
}

/** Personnalités à mettre en avant : suivies, puis les plus proches, puis les candidatures déclarées les plus citées dans les sondages. */
export function focusCandidates(model, prof, limit = 6) {
  const ids = [...prof.followed, ...prof.closest];
  const latest = latestPollScores(model);
  const byPoll = [...latest.entries()].sort((a, b) => b[1].score - a[1].score).map(([id]) => id);
  for (const id of byPoll) ids.push(id);
  return [...new Set(ids)].map((id) => model.byId.get(id)).filter(Boolean).slice(0, limit);
}

/** Dernier score de premier tour publié pour chaque personnalité (fourchette si plusieurs hypothèses le même jour). */
export function latestPollScores(model) {
  const out = new Map();
  for (const poll of model.polls) {
    for (const r of poll.results) {
      if (!model.byId.has(r.candidate_id) || typeof r.score !== "number") continue;
      const cur = out.get(r.candidate_id);
      if (!cur) out.set(r.candidate_id, { score: r.score, min: r.score, max: r.score, date: poll.date, institute: poll.institute, poll });
      else if (cur.date === poll.date && cur.institute === poll.institute) {
        cur.min = Math.min(cur.min, r.score);
        cur.max = Math.max(cur.max, r.score);
      }
    }
  }
  return out;
}
