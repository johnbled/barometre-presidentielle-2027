// Historique des positions : parcourt l'historique git de data/referentiel.json et relève, d'une version à
// l'autre, les positions ajoutées ou modifiées, les changements de statut et de programme des personnalités.
// Résultat : data/historique.json (généré à la publication, non versionné). Ne bloque jamais la publication.
//   node scripts/build-history.mjs
import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";

const FILE = "data/referentiel.json";
const MAX_COMMITS = 600;

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

function snapshot(ref) {
  const out = new Map();
  for (const c of ref.candidates || []) {
    const positions = new Map();
    for (const p of c.positions || []) {
      if (!p?.topic_id) continue;
      const v = p.answer_value === null || p.answer_value === undefined || p.answer_value === "" ? null : Number(p.answer_value);
      positions.set(p.topic_id, { value: Number.isInteger(v) ? v : null, stance: p.stance || "", source_title: p.source_title || "", source_url: p.source_url || "", source_date: p.source_date || "" });
    }
    out.set(c.id, { name: c.name, status: c.status || "", status_label: c.status_label || "", programme: c.programme?.title || "", programme_url: c.programme?.url || "", positions });
  }
  return out;
}

function diff(prev, next, date) {
  const events = [];
  for (const [id, c] of next) {
    const p = prev.get(id);
    if (!p) continue; // nouvelle personnalité : pas un « changement »
    if (c.status && p.status && c.status !== p.status && (c.status_label || c.status) !== (p.status_label || p.status)) events.push({ date, candidate_id: id, kind: "statut", from: p.status_label || p.status, to: c.status_label || c.status });
    // Programme : seulement la première publication d'un document titré (les reformulations du titre sont ignorées).
    if (c.programme && !p.programme) events.push({ date, candidate_id: id, kind: "programme", from: p.programme || null, to: c.programme, source_url: c.programme_url });
    for (const [topic, pos] of c.positions) {
      const old = p.positions.get(topic);
      if (!pos.source_url) continue;
      if (!old || !old.source_url) {
        events.push({ date, candidate_id: id, kind: "nouvelle-position", topic_id: topic, to: pos.value, stance: pos.stance, source_title: pos.source_title, source_url: pos.source_url, source_date: pos.source_date });
      } else if (old.value !== null && pos.value !== null && old.value !== pos.value) {
        events.push({ date, candidate_id: id, kind: "changement", topic_id: topic, from: old.value, to: pos.value, previous_stance: old.stance, stance: pos.stance, source_title: pos.source_title, source_url: pos.source_url, source_date: pos.source_date });
      }
    }
  }
  return events;
}

async function main() {
  let commits;
  try {
    commits = git("log", `--max-count=${MAX_COMMITS}`, "--format=%H %cI", "--", FILE).trim().split("\n").filter(Boolean).map((l) => { const [sha, iso] = l.split(" "); return { sha, date: iso.slice(0, 10) }; }).reverse();
  } catch (err) {
    console.warn("build-history : historique git indisponible", err.message);
    return;
  }
  let prev = null;
  let events = [];
  for (const c of commits) {
    let ref;
    try { ref = JSON.parse(git("show", `${c.sha}:${FILE}`)); } catch { continue; }
    const snap = snapshot(ref);
    if (prev) events.push(...diff(prev, snap, c.date));
    prev = snap;
  }
  // Un jour où la base a été complétée en masse (rattrapage) n'est pas une « nouvelle » : marqué bulk.
  const perDay = new Map();
  for (const e of events) if (e.kind === "nouvelle-position") perDay.set(e.date, (perDay.get(e.date) || 0) + 1);
  for (const e of events) if (e.kind === "nouvelle-position" && perDay.get(e.date) > 25) e.bulk = true;
  // Une même modification relevée plusieurs fois le même jour (commits successifs) n'est gardée qu'une fois.
  const seen = new Set();
  events = events.reverse().filter((e) => { const k = [e.date, e.candidate_id, e.kind, e.topic_id, e.to].join("|"); if (seen.has(k)) return false; seen.add(k); return true; });
  await writeFile("data/historique.json", JSON.stringify({ schema_version: 1, generated_at: new Date().toISOString(), commits: commits.length, since: commits[0]?.date || null, note: "Généré à la publication par scripts/build-history.mjs à partir de l'historique de data/referentiel.json.", events }, null, 1) + "\n");
  const count = (k) => events.filter((e) => e.kind === k).length;
  console.log(`Historique : ${commits.length} versions depuis le ${commits[0]?.date} ; ${count("changement")} changements de position, ${count("nouvelle-position")} nouvelles positions, ${count("statut")} changements de statut, ${count("programme")} programmes.`);
}

main().catch((err) => console.warn("build-history : ignoré après erreur", err));
