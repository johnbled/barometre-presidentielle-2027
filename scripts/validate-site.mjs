#!/usr/bin/env node
// Vérification avant publication : les fichiers JSON se lisent, le référentiel a la forme attendue,
// le code de l'application se charge sans erreur de syntaxe, et le modèle de données se construit.
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const errors = [];
const json = {};
for (const f of readdirSync(join(root, "data")).filter((f) => f.endsWith(".json"))) {
  try {
    json[f] = JSON.parse(readFileSync(join(root, "data", f), "utf8"));
  } catch (e) {
    errors.push(`data/${f} : JSON invalide (${e.message})`);
  }
}

const ref = json["referentiel.json"];
if (ref) {
  if (!Array.isArray(ref.candidates)) errors.push("referentiel.json : candidates doit être un tableau");
  for (const c of ref.candidates || []) if (!c.id || !c.name) errors.push(`referentiel.json : personnalité sans id ou nom (${c.id || c.name || "?"})`);
  if (ref.polls !== undefined && !Array.isArray(ref.polls)) errors.push("referentiel.json : polls doit être un tableau");
}
const q = json["questionnaire.json"];
if (q && (!Array.isArray(q.questions) || q.questions.length === 0)) errors.push("questionnaire.json : questions manquantes");

// Syntaxe des modules de l'application (copiés en .mjs pour que Node les lise comme modules).
const tmp = mkdtempSync(join(tmpdir(), "civik-"));
const files = ["app/" , "app/views/"].flatMap((d) => readdirSync(join(root, d)).filter((f) => f.endsWith(".js")).map((f) => d + f));
for (const f of [...files, "service-worker.js"]) {
  const copy = join(tmp, f.replace(/\//g, "__") + (f.startsWith("app/") ? ".mjs" : ""));
  writeFileSync(copy, readFileSync(join(root, f)));
  try {
    execFileSync(process.execPath, ["--check", copy], { stdio: "pipe" });
  } catch (e) {
    errors.push(`${f} : erreur de syntaxe\n${String(e.stderr).split("\n").slice(0, 5).join("\n")}`);
  }
}
rmSync(tmp, { recursive: true, force: true });

// Le modèle de données de l'application se construit à partir des fichiers publiés.
if (!errors.length) {
  const { buildModel } = await import(pathToFileURL(join(root, "app/data.js")).href);
  const model = buildModel(q, ref, json["actualites.json"], json["calendrier.json"], json["implications.json"], json["foyer.json"]);
  console.log(`✓ ${model.candidates.length} personnalités, ${model.news.length} actualités, ${model.polls.length} hypothèses de 1er tour, ${model.duels.length} duels de 2nd tour, ${model.topics.size} sujets.`);
}

if (errors.length) {
  console.error(errors.map((e) => "✗ " + e).join("\n"));
  process.exit(1);
}
console.log("✓ Site prêt à être publié.");
