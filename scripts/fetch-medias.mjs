// Récupère l'image d'illustration (et la vidéo, quand il y en a une) de chaque article de la veille,
// à partir des balises Open Graph / Twitter de la page source. Résultat : data/medias.json.
//
// - Lancé dans le workflow de publication, juste avant l'envoi du site : aucun commit, aucun conflit
//   avec le bot qui met à jour data/actualites.json.
// - Ne bloque jamais la publication : une page injoignable est simplement ignorée (sortie 0 dans tous les cas).
// - Les URL déjà connues dans data/medias.json (restauré depuis le cache du workflow) ne sont pas refaites.
// - Seules les vidéos YouTube, Dailymotion et Vimeo sont gardées en lecteur intégré ; les autres restent un lien.
import { readFile, writeFile } from "node:fs/promises";
import { embedOf } from "../app/media.js";

const OUT = "data/medias.json";
const UA = "Mozilla/5.0 (compatible; barometre-presidentielle-medias/1.0)";
const TIMEOUT = 9000;
const CONCURRENCY = 6;
const RETRY_DAYS = 2; // une page sans image est retentée au bout de 2 jours

const readJson = async (p) => { try { return JSON.parse(await readFile(p, "utf8")); } catch { return null; } };
const key = (u) => String(u).replace(/[?#].*$/, "").replace(/\/$/, "");
const today = new Date().toISOString().slice(0, 10);

function decode(s) {
  return String(s || "")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .trim();
}

function metas(head) {
  const out = {};
  for (const tag of head.match(/<meta\b[^>]*>/gi) || []) {
    const name = (tag.match(/\b(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i) || [])[1];
    const content = (tag.match(/\bcontent\s*=\s*"([^"]*)"/i) || tag.match(/\bcontent\s*=\s*'([^']*)'/i) || [])[1];
    if (name && content && !(name.toLowerCase() in out)) out[name.toLowerCase()] = decode(content);
  }
  return out;
}

function absolute(u, base) {
  try { const x = new URL(u, base); return x.protocol === "https:" ? x.href : x.protocol === "http:" ? x.href.replace(/^http:/, "https:") : ""; } catch { return ""; }
}

async function inspect(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml", "accept-language": "fr-FR,fr;q=0.9" }, redirect: "follow", signal: ctrl.signal });
    if (!res.ok || !/html/i.test(res.headers.get("content-type") || "")) return { status: res.status };
    // Les balises utiles sont dans <head> : on lit au plus 400 Ko.
    const reader = res.body.getReader();
    let html = "", size = 0;
    while (size < 400_000) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      html += new TextDecoder().decode(value, { stream: true });
      if (/<\/head>/i.test(html)) break;
    }
    reader.cancel().catch(() => {});
    const m = metas(html.slice(0, (html.search(/<\/head>/i) + 1 || html.length + 1) + 6));
    const base = res.url || url;
    const image = absolute(m["og:image:secure_url"] || m["og:image"] || m["og:image:url"] || m["twitter:image"] || m["twitter:image:src"] || "", base);
    const candidates = [m["og:video:secure_url"], m["og:video:url"], m["og:video"], m["twitter:player"], url];
    for (const src of (html.match(/<iframe\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi) || []).map((t) => t.match(/src\s*=\s*["']([^"']+)/i)[1])) candidates.push(src);
    let video = null;
    for (const c of candidates) if (c && (video = embedOf(absolute(decode(c), base)))) break;
    const isVideoPage = /^video/i.test(m["og:type"] || "") || /\/(videos?|replay)\//i.test(new URL(base).pathname);
    return {
      image: /\.(svg)(\?|$)/i.test(image) ? "" : image,
      image_alt: m["og:image:alt"] || m["twitter:image:alt"] || "",
      video,
      video_page: !video && isVideoPage ? true : undefined,
      status: res.status,
    };
  } catch (err) {
    return { status: 0, error: String(err.name || err) };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const act = await readJson("data/actualites.json");
  const ref = await readJson("data/referentiel.json");
  const prev = (await readJson(OUT))?.items || {};
  const urls = [...new Set([...(act?.items || []), ...(ref?.news || [])].map((n) => n?.url).filter((u) => /^https?:\/\//.test(u || "")))];
  const items = {};
  const todo = [];
  for (const u of urls) {
    const k = key(u);
    const p = prev[k];
    const age = p?.checked_at ? (Date.parse(today) - Date.parse(p.checked_at)) / 864e5 : Infinity;
    if (p && (p.image || p.video || age < RETRY_DAYS)) items[k] = p;
    else todo.push(u);
  }
  let found = 0;
  const queue = [...todo];
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (queue.length) {
      const u = queue.shift();
      const r = await inspect(u);
      const entry = { checked_at: today };
      if (r.image) entry.image = r.image;
      if (r.image_alt) entry.image_alt = r.image_alt.slice(0, 300);
      if (r.video) entry.video = r.video;
      if (r.video_page) entry.video_page = true;
      if (entry.image || entry.video) found++;
      items[key(u)] = entry;
      console.log(`${r.image || r.video ? "✓" : "·"} ${r.status || r.error || ""} ${u}`);
    }
  }));
  await writeFile(OUT, JSON.stringify({ schema_version: 1, updated_at: new Date().toISOString(), note: "Fichier généré à la publication par scripts/fetch-medias.mjs. Ne pas modifier à la main.", items }, null, 1) + "\n");
  const withMedia = Object.values(items).filter((x) => x.image || x.video).length;
  console.log(`Médias : ${withMedia}/${urls.length} articles illustrés (${todo.length} pages consultées, ${found} nouvelles illustrations).`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((err) => { console.warn("fetch-medias : ignoré après erreur", err); });
