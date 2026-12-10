// Veille sur les données : sont-elles à jour, et les sondages sont-ils cohérents ?
// Lancé chaque jour par .github/workflows/data-watch.yml. Écrit un rapport Markdown (data-watch-report.md)
// et sort en erreur (code 1) s'il y a au moins un problème bloquant, pour que le workflow ouvre une alerte.
//   node scripts/check-freshness.mjs            → rapport dans la console
//   node scripts/check-freshness.mjs --today=2026-12-10   (tests)
import { readFile, writeFile } from "node:fs/promises";

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const today = arg("today") || new Date().toISOString().slice(0, 10);
const LIMITS = { newsDays: 2, newestArticleDays: 3, referentielDays: 4, newestPollDays: 14 };

const days = (d) => (Date.parse(today) - Date.parse(String(d).slice(0, 10))) / 864e5;
const readJson = async (p) => JSON.parse(await readFile(p, "utf8"));
const errors = [];
const warnings = [];
const facts = [];

const act = await readJson("data/actualites.json");
const ref = await readJson("data/referentiel.json");
const ids = new Set(ref.candidates.map((c) => c.id));

// 1. Fraîcheur
const newsAge = days(act.updated_at);
facts.push(`Actualités : mise à jour du ${act.updated_at} (il y a ${Math.round(newsAge)} j), ${act.items.length} articles.`);
if (newsAge > LIMITS.newsDays) errors.push(`Le fil d'actualité n'a pas été mis à jour depuis ${Math.round(newsAge)} jours (dernière mise à jour : ${act.updated_at}).`);
const newest = act.items.map((n) => n.date).sort().pop();
if (newest && days(newest) > LIMITS.newestArticleDays) warnings.push(`L'article le plus récent date du ${newest} (${Math.round(days(newest))} jours).`);
const refAge = days(ref.updated_at);
facts.push(`Référentiel (personnalités, sondages) : mise à jour du ${ref.updated_at} (il y a ${Math.round(refAge)} j).`);
if (refAge > LIMITS.referentielDays) errors.push(`Le référentiel n'a pas été mis à jour depuis ${Math.round(refAge)} jours (${ref.updated_at}).`);
const lastPoll = ref.polls.map((p) => p.publication_date).sort().pop();
facts.push(`Dernier sondage de premier tour : ${lastPoll} ; ${ref.polls.length} hypothèses, ${(ref.second_round_polls || []).length} enquêtes de second tour.`);
if (lastPoll && days(lastPoll) > LIMITS.newestPollDays) warnings.push(`Aucun nouveau sondage depuis le ${lastPoll} : vérifier la Commission des sondages.`);

// 2. Actualités
const seenUrl = new Map();
for (const n of act.items) {
  if (n.date > today) errors.push(`Actualité datée dans le futur (${n.date}) : « ${n.title} ».`);
  if (!/^https:\/\//.test(n.url || "")) errors.push(`Actualité sans lien https : « ${n.title} ».`);
  const k = String(n.url).replace(/[?#].*$/, "").replace(/\/$/, "");
  if (seenUrl.has(k)) warnings.push(`Article en double (même URL) : « ${n.title} » et « ${seenUrl.get(k)} ».`);
  seenUrl.set(k, n.title);
  for (const id of n.candidate_ids || []) if (!ids.has(id)) warnings.push(`Personnalité inconnue « ${id} » dans « ${n.title} ».`);
}

// 3. Sondages de premier tour
const seenPoll = new Set();
for (const p of ref.polls) {
  const name = `${p.institute} du ${p.publication_date} (${p.hypothesis_label || p.id})`;
  if (seenPoll.has(p.id)) errors.push(`Identifiant de sondage en double : ${p.id}.`);
  seenPoll.add(p.id);
  if (!p.publication_date || p.publication_date > today) errors.push(`Date de publication absente ou future : ${name}.`);
  if (p.fieldwork_start && p.fieldwork_end && p.fieldwork_start > p.fieldwork_end) errors.push(`Terrain incohérent (début après fin) : ${name}.`);
  if (p.fieldwork_end && p.publication_date && p.fieldwork_end > p.publication_date) errors.push(`Publié avant la fin du terrain : ${name}.`);
  if (!p.notice_url && !p.source_url) errors.push(`Sans notice ni source : ${name}.`);
  else if (!p.notice_url) warnings.push(`Sans lien vers la notice de la Commission des sondages : ${name}.`);
  const scores = (p.results || []).map((r) => r.score).filter((s) => typeof s === "number");
  if (!scores.length) { errors.push(`Aucun score chiffré : ${name}.`); continue; }
  if (scores.some((s) => s < 0 || s > 100)) errors.push(`Score hors de 0–100 : ${name}.`);
  const sum = scores.reduce((a, b) => a + b, 0);
  // Les instituts arrondissent chaque score : le total peut dépasser 100 d'un demi-point par personnalité au plus.
  const slack = Math.min(0.5 * scores.length, 4);
  if (sum > 100 + slack) errors.push(`Total des scores à ${sum.toFixed(1)} % (> 100, au-delà des arrondis) : ${name}.`);
  else if (sum < 85) warnings.push(`Total des scores à ${sum.toFixed(1)} % : hypothèse incomplète ? ${name}.`);
  const seenC = new Set();
  for (const r of p.results) {
    if (r.candidate_id && !ids.has(r.candidate_id)) warnings.push(`Personnalité inconnue « ${r.candidate_id} » : ${name}.`);
    if (seenC.has(r.candidate_id)) errors.push(`Personnalité présente deux fois (${r.candidate_id}) : ${name}.`);
    seenC.add(r.candidate_id);
    if (typeof r.ci_low === "number" && typeof r.ci_high === "number" && !(r.ci_low <= r.score && r.score <= r.ci_high)) errors.push(`Intervalle de confiance qui n'encadre pas le score (${r.candidate_id}) : ${name}.`);
  }
}

// 4. Second tour
for (const p of ref.second_round_polls || []) {
  const name = `${p.institute} du ${p.publication_date}`;
  if (!p.publication_date || p.publication_date > today) errors.push(`Second tour : date absente ou future : ${name}.`);
  const pairs = Array.isArray(p.matchups) ? p.matchups.map((m) => [m.score_a, m.score_b, `${m.candidate_a_name} – ${m.candidate_b_name}`]) : Array.isArray(p.results) && p.results.length === 2 ? [[p.results[0].score, p.results[1].score, p.results.map((r) => r.candidate_name).join(" – ")]] : [];
  for (const [a, b, label] of pairs) {
    if (typeof a !== "number" || typeof b !== "number") continue;
    if (Math.abs(a + b - 100) > 1.5) errors.push(`Second tour : ${label} totalise ${a + b} % : ${name}.`);
  }
}

const ok = !errors.length;
const list = (xs) => xs.map((x) => `- ${x}`).join("\n");
const report = `${ok ? "✅ Données à jour et cohérentes" : `⚠️ ${errors.length} problème${errors.length > 1 ? "s" : ""} à corriger`} (vérification du ${today})

${list(facts)}
${errors.length ? `\n### À corriger\n${list(errors)}\n` : ""}${warnings.length ? `\n### À vérifier\n${list(warnings.slice(0, 40))}${warnings.length > 40 ? `\n- … et ${warnings.length - 40} autres` : ""}\n` : ""}`;
await writeFile("data-watch-report.md", report);
console.log(report);
process.exit(ok ? 0 : 1);
