#!/usr/bin/env node
// Vérifie data/actualites.json.
// Erreurs bloquantes : seulement ce qui empêcherait l'affichage (JSON illisible, entrée sans titre, URL ou date).
// Avertissements non bloquants : ce que le site sait ignorer sans casser (identifiant de sujet ou de
// personnalité inconnu, doublon, catégorie inconnue, résumé long). Le site écarte ces valeurs à l'affichage.
// Avant, un simple identifiant de sujet inconnu faisait échouer tout le déploiement.
// Usage : node scripts/check-news.mjs [--strict]   (--strict : les avertissements deviennent bloquants)
import { readFileSync } from "node:fs";

const read = (path) => JSON.parse(readFileSync(new URL("../" + path, import.meta.url), "utf8"));
const strict = process.argv.includes("--strict");
const news = read("data/actualites.json");
const reference = read("data/referentiel.json");
const questionnaire = read("data/questionnaire.json");

const topicIds = new Set(questionnaire.questions.map((q) => q.id));
const candidateIds = new Set(reference.candidates.map((c) => c.id));
const categories = new Set(Object.keys(news.categories || {}));

const errors = [];
const warnings = [];
if (!Array.isArray(news.items)) errors.push("items doit être un tableau");
if (!/^\d{4}-\d{2}-\d{2}$/.test(news.updated_at || "")) warnings.push("updated_at devrait être au format AAAA-MM-JJ");

const seenIds = new Set();
const seenUrls = new Set();
for (const [index, item] of (news.items || []).entries()) {
  const label = `items[${index}] ${item?.id || item?.title || ""}`;
  for (const field of ["title", "url", "date"]) {
    if (typeof item?.[field] !== "string" || !item[field].trim()) errors.push(`${label} : champ ${field} manquant`);
  }
  if (!item) continue;
  for (const field of ["id", "category", "summary", "source_title", "checked_at"]) {
    if (typeof item[field] !== "string" || !item[field].trim()) warnings.push(`${label} : champ ${field} manquant`);
  }
  if (item.date && !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) errors.push(`${label} : date invalide (AAAA-MM-JJ attendu)`);
  if (item.date > (news.updated_at || "")) warnings.push(`${label} : date postérieure à updated_at`);
  if (item.url && !/^https:\/\/[^\s]+\.[^\s]+/.test(item.url)) errors.push(`${label} : l'URL source doit être en https`);
  if (item.category && !categories.has(item.category)) warnings.push(`${label} : catégorie inconnue « ${item.category} » (affichée telle quelle)`);
  if ((item.summary || "").length > 900) warnings.push(`${label} : résumé long (${item.summary.length} caractères)`);
  if (item.id && seenIds.has(item.id)) warnings.push(`${label} : id en double`);
  if (item.url && seenUrls.has(item.url)) warnings.push(`${label} : URL en double (le doublon est ignoré à l'affichage)`);
  seenIds.add(item.id);
  seenUrls.add(item.url);
  if (item.candidate_ids !== undefined && !Array.isArray(item.candidate_ids)) errors.push(`${label} : candidate_ids doit être un tableau`);
  if (item.topic_ids !== undefined && !Array.isArray(item.topic_ids)) errors.push(`${label} : topic_ids doit être un tableau`);
  for (const id of item.candidate_ids || []) if (!candidateIds.has(id)) warnings.push(`${label} : personnalité inconnue « ${id} » (ignorée)`);
  for (const id of item.topic_ids || []) if (!topicIds.has(id)) warnings.push(`${label} : sujet inconnu « ${id} » (ignoré ; sujets valides dans data/questionnaire.json)`);
}

if (warnings.length) console.warn(warnings.map((w) => "⚠ " + w).join("\n"));
if (errors.length || (strict && warnings.length)) {
  console.error(errors.map((e) => "✗ " + e).join("\n"));
  process.exit(1);
}
console.log(`✓ ${news.items.length} actualités lisibles (mise à jour du ${news.updated_at})${warnings.length ? `, ${warnings.length} avertissement(s) non bloquant(s)` : ""}.`);
