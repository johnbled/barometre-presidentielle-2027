#!/usr/bin/env node
// Vérifie data/actualites.json : champs obligatoires, sources https, identifiants connus.
// Usage : node scripts/check-news.mjs
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const news = JSON.parse(read("data/actualites.json"));
const reference = JSON.parse(read("data/referentiel.json"));
const html = read("barometre_preferences_presidentielle_2027_v2_2.html");

const match = html.match(/const questions=(\[.*?\]);\n/s);
if (!match) throw new Error("Liste des questions introuvable dans le HTML");
const topicIds = new Set(JSON.parse(match[1]).map((q) => q.id));
const candidateIds = new Set(reference.candidates.map((c) => c.id));
const categories = new Set(Object.keys(news.categories || {}));

const errors = [];
if (!Array.isArray(news.items)) errors.push("items doit être un tableau");
if (!/^\d{4}-\d{2}-\d{2}$/.test(news.updated_at || "")) errors.push("updated_at doit être au format AAAA-MM-JJ");

const seenIds = new Set();
const seenUrls = new Set();
for (const [index, item] of (news.items || []).entries()) {
  const label = `items[${index}] ${item.id || item.title || ""}`;
  for (const field of ["id", "date", "category", "title", "summary", "source_title", "url", "checked_at"]) {
    if (typeof item[field] !== "string" || !item[field].trim()) errors.push(`${label} : champ ${field} manquant`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date || "")) errors.push(`${label} : date invalide`);
  if (item.date > news.updated_at) errors.push(`${label} : date postérieure à updated_at`);
  if (!/^https:\/\/[^\s]+\.[^\s]+/.test(item.url || "")) errors.push(`${label} : l'URL source doit être en https`);
  if (!categories.has(item.category)) errors.push(`${label} : catégorie inconnue « ${item.category} »`);
  if ((item.summary || "").length > 700) errors.push(`${label} : résumé trop long (700 caractères max)`);
  if (seenIds.has(item.id)) errors.push(`${label} : id en double`);
  if (seenUrls.has(item.url)) errors.push(`${label} : URL en double`);
  seenIds.add(item.id);
  seenUrls.add(item.url);
  if (!Array.isArray(item.candidate_ids)) errors.push(`${label} : candidate_ids doit être un tableau`);
  if (!Array.isArray(item.topic_ids)) errors.push(`${label} : topic_ids doit être un tableau`);
  for (const id of item.candidate_ids || []) if (!candidateIds.has(id)) errors.push(`${label} : personnalité inconnue « ${id} »`);
  for (const id of item.topic_ids || []) if (!topicIds.has(id)) errors.push(`${label} : sujet du questionnaire inconnu « ${id} »`);
}

if (errors.length) {
  console.error(errors.map((e) => "✗ " + e).join("\n"));
  process.exit(1);
}
console.log(`✓ ${news.items.length} actualités valides (mise à jour du ${news.updated_at}).`);
