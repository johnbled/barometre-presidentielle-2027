// Proximité entre les réponses et les positions publiques sourcées.
// Accord sur un sujet = 1 − |réponse − position| / 4, pondéré par l'importance déclarée (1 à 5, 3 par défaut).
// Un sujet sans position documentée n'est pas comparé, mais le score tient compte de la couverture :
// on ajoute PRIOR_TOPICS sujets fictifs « neutres » (50 %) au calcul. Avec peu de sujets comparés,
// le score reste proche de 50 % ; plus les positions documentées sont nombreuses, plus il reflète
// l'accord réel. Un 86 % sur 10 sujets ne passe donc plus devant un 81 % sur 26.

import { choiceValue, positionValue } from "./data.js";

export const MIN_COMPARED = 3; // en dessous, pas de score
export const SOLID_COMPARED = 8; // en dessous, « base fragile »
export const MIN_ANSWERS = 5; // réponses comparables nécessaires avant d'afficher un classement
export const PRIOR_TOPICS = 8; // poids de l'a priori neutre, en nombre de sujets d'importance moyenne
export const PRIOR_AGREEMENT = 0.5;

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
  const avgImportance = mine.length ? mine.reduce((t, a) => t + a.importance, 0) / mine.length : 3;
  const priorW = PRIOR_TOPICS * avgImportance;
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
      // raw : accord sur les seuls sujets comparés ; score : accord ajusté selon la couverture (utilisé partout).
      raw: w ? Math.round((sum / w) * 100) : null,
      score: w ? Math.round(((sum + priorW * PRIOR_AGREEMENT) / (w + priorW)) * 100) : null,
      coverage: mine.length ? details.length / mine.length : 0,
      details: details.sort((x, y) => y.agreement - x.agreement || y.importance - x.importance),
      redlineConflicts: details.filter((d) => d.redline && Math.abs(d.mine - d.theirs) >= 2),
    };
  });
  const ranked = rows
    .filter((r) => r.compared >= MIN_COMPARED)
    // Le score ajusté intègre déjà la couverture : à égalité, le plus documenté passe devant.
    .sort((a, b) => b.score - a.score || b.compared - a.compared || b.raw - a.raw || a.candidate.name.localeCompare(b.candidate.name, "fr"));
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
