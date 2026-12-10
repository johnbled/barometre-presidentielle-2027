// Proximité entre les réponses et les positions publiques sourcées.
// Accord sur un sujet = 1 − |réponse − position| / 4, pondéré par l'importance déclarée (1 à 5, 3 par défaut).
// Un sujet sans position documentée est ignoré : il ne compte ni pour ni contre.

import { choiceValue, positionValue } from "./data.js";

export const MIN_COMPARED = 3; // en dessous, pas de score
export const SOLID_COMPARED = 8; // en dessous, « base fragile »
export const MIN_ANSWERS = 5; // réponses comparables nécessaires avant d'afficher un classement

export function comparableAnswers(model, answers) {
  const out = [];
  for (const [id, a] of Object.entries(answers)) {
    const v = choiceValue(model, id, a?.stance);
    if (v !== null) out.push({ topic: model.topics.get(id), value: v, importance: Number(a.importance) || 3, redline: Boolean(a.redline) });
  }
  return out;
}

export function rankCandidates(model, answers) {
  const mine = comparableAnswers(model, answers);
  const rows = model.candidates.map((candidate) => {
    const pos = new Map(candidate.positions.map((p) => [p.topic_id, p]));
    let w = 0;
    let sum = 0;
    const details = [];
    for (const a of mine) {
      const p = pos.get(a.topic.id);
      const v = positionValue(model, p);
      if (v === null) continue;
      const agreement = 1 - Math.abs(a.value - v) / 4;
      w += a.importance;
      sum += a.importance * agreement;
      details.push({ topic: a.topic, mine: a.value, theirs: v, agreement, importance: a.importance, redline: a.redline, position: p });
    }
    return {
      candidate,
      compared: details.length,
      fragile: details.length < SOLID_COMPARED,
      score: w ? Math.round((sum / w) * 100) : null,
      details: details.sort((x, y) => y.agreement - x.agreement || y.importance - x.importance),
      redlineConflicts: details.filter((d) => d.redline && Math.abs(d.mine - d.theirs) >= 2),
    };
  });
  const ranked = rows
    .filter((r) => r.compared >= MIN_COMPARED)
    // Les scores solides (au moins SOLID_COMPARED sujets comparés) passent avant les scores fragiles :
    // un 71 % calculé sur 5 sujets ne doit pas devancer un 65 % calculé sur 20.
    .sort((a, b) => a.fragile - b.fragile || b.score - a.score || b.compared - a.compared || a.candidate.name.localeCompare(b.candidate.name, "fr"));
  return { answered: mine.length, ranked, ready: mine.length >= MIN_ANSWERS && ranked.length > 0, byId: new Map(rows.map((r) => [r.candidate.id, r])) };
}

/** Coordonnée moyenne (−1…+1) sur un axe défini par des poids de sujets. */
export function axisScore(valueFor, weights, min = 2) {
  let sum = 0;
  let n = 0;
  for (const [topic, weight] of Object.entries(weights || {})) {
    const v = valueFor(topic);
    if (v === null || v === undefined) continue;
    sum += (v / 2) * Number(weight);
    n++;
  }
  return n >= min ? { value: sum / n, n } : null;
}
