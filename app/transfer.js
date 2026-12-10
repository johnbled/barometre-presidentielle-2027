// Transfert entre appareils, sans serveur : les données voyagent dans un lien (#transfert=…), affiché aussi
// en QR code. Format identique à celui de l'ancienne version (v: 1, codes courts), pour que les anciens liens
// restent valables. Sur l'appareil qui reçoit, rien n'est remplacé sans confirmation, et l'import peut être annulé.
import { esc } from "./util.js";
import { icon } from "./icons.js";

const P = "barometre-presidentielle-2027.";
// Codes courts → clés du stockage local. a, p, c, f : communs avec l'ancienne version ; g : préférences du site actuel.
const KEYS = { a: P + "answers.v1", p: P + "persistence.v1", c: P + "collections.v1", f: P + "profil-foyer.v1", g: P + "preferences.v2" };
const BACKUP = P + "transfert-avant-import.v2";
const FLASH = P + "transfert-flash";
const HASH = "#transfert=";
const QR_MAX = 2300; // au-delà, le QR code devient trop dense pour être lu sur un écran
const MAX_VALUE = 200000;

const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const parse = (s, fb) => { try { return JSON.parse(s) ?? fb; } catch { return fb; } };
const b64url = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64url = (str) => { const s = atob(str.replace(/-/g, "+").replace(/_/g, "/")); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const canZip = typeof CompressionStream === "function" && typeof DecompressionStream === "function";
const baseUrl = () => location.origin + location.pathname;

function snapshot() {
  const d = {};
  for (const [code, key] of Object.entries(KEYS)) { const v = get(key); if (v !== null) d[code] = v; }
  // Les préférences sont transférées sans le thème ni la présentation déjà vue, propres à chaque appareil.
  if (d.g) { const g = parse(d.g, {}); delete g.theme; delete g.welcome_v1; delete g.notify; d.g = JSON.stringify(g); }
  return { v: 1, t: Date.now(), d };
}

export async function encode(payload) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  if (canZip) { try { return "z" + b64url(await pipe(bytes, new CompressionStream("deflate-raw"))); } catch { /* repli */ } }
  return "j" + b64url(bytes);
}

export async function decode(code) {
  const kind = code[0];
  let bytes = unb64url(code.slice(1));
  if (kind === "z") { if (!canZip) throw new Error("Ce navigateur est trop ancien pour lire ce lien."); bytes = await pipe(bytes, new DecompressionStream("deflate-raw")); }
  else if (kind !== "j") throw new Error("Lien de transfert non reconnu.");
  const payload = JSON.parse(new TextDecoder().decode(bytes));
  if (!payload || payload.v !== 1 || !payload.d || typeof payload.d !== "object") throw new Error("Lien de transfert non reconnu.");
  const d = {};
  for (const [code2, value] of Object.entries(payload.d)) {
    if (!KEYS[code2] || typeof value !== "string" || value.length > MAX_VALUE) continue;
    if (code2 === "p") { if (value === "on" || value === "off") d.p = value; continue; }
    if (parse(value, undefined) === undefined) continue;
    d[code2] = value;
  }
  if (!Object.keys(d).length) throw new Error("Ce lien ne contient aucune donnée.");
  return { t: Number(payload.t) || 0, d };
}

function summarize(d) {
  const out = [];
  const a = parse(d.a, {});
  const n = Object.values(a.answers || {}).filter((x) => x && x.stance).length;
  if (n) out.push(`${n} réponse${n > 1 ? "s" : ""} au questionnaire`);
  const c = parse(d.c, {});
  const fav = (c.favorites || []).filter((x) => x?.type === "candidate").length;
  if (fav) out.push(`${fav} personnalité${fav > 1 ? "s" : ""} suivie${fav > 1 ? "s" : ""}`);
  const saved = (c.favorites || []).filter((x) => x?.type === "news").length;
  if (saved) out.push(`${saved} article${saved > 1 ? "s" : ""} gardé${saved > 1 ? "s" : ""}`);
  const g = parse(d.g, {});
  if (g.priorities?.length) out.push(`${g.priorities.length} sujet${g.priorities.length > 1 ? "s" : ""} prioritaire${g.priorities.length > 1 ? "s" : ""}`);
  if (d.f) out.push("votre profil « Mon foyer »");
  return out;
}

let dlg = null;
function open(inner) {
  dlg?.remove();
  dlg = document.createElement("dialog");
  dlg.className = "welcome transfer";
  dlg.setAttribute("aria-labelledby", "tr-title");
  dlg.innerHTML = `<button type="button" class="w-close icon-btn" data-tr="close" aria-label="Fermer">${icon("close")}</button><div class="w-slide">${inner}</div>`;
  document.body.append(dlg);
  dlg.addEventListener("click", onClick);
  dlg.addEventListener("close", () => { dlg?.remove(); dlg = null; });
  dlg.showModal();
}
const close = () => dlg?.close();
const status = (m) => { const s = dlg?.querySelector(".tr-status"); if (s) s.textContent = m; };

let link = "";
let pending = null;

function loadQrLib() {
  if (typeof window.qrcode === "function") return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "./js/vendor/qrcode.js";
    s.onload = resolve;
    s.onerror = reject;
    document.head.append(s);
  });
}

export async function openSend() {
  const snap = snapshot();
  const items = summarize(snap.d);
  if (!items.length) {
    open(`<p class="eyebrow">Transfert</p><h2 id="tr-title">Rien à transférer pour l’instant</h2><p>Répondez au questionnaire ou suivez des personnalités : vous pourrez ensuite les retrouver sur un autre appareil.</p>`);
    return;
  }
  link = baseUrl() + HASH + (await encode(snap));
  let qr = "";
  if (link.length <= QR_MAX) {
    try { await loadQrLib(); const q = window.qrcode(0, "L"); q.addData(link); q.make(); qr = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true, alt: "QR code de transfert" }); } catch { qr = ""; }
  }
  const share = typeof navigator.share === "function";
  open(`<p class="eyebrow">Transfert · sur cet appareil</p>
    <h2 id="tr-title">Retrouver mes données sur un autre appareil</h2>
    <div class="tr-grid">
      <div class="tr-qr">${qr || `<p class="small muted">Trop de données pour un QR code : utilisez le lien ci-contre.</p>`}</div>
      <div>
        <p><b>Avec le téléphone ou la tablette :</b> ouvrez l’appareil photo, visez ce QR code et touchez le lien. Civik s’ouvre et vous demande de confirmer.</p>
        <p><b>Vers un ordinateur :</b> envoyez-vous le lien, puis ouvrez-le sur l’autre appareil.</p>
        <div class="w-actions tr-actions">
          ${share ? `<button type="button" class="btn" data-tr="share">Partager le lien</button>` : ""}
          <button type="button" class="btn ${share ? "btn-ghost" : ""}" data-tr="copy">Copier le lien</button>
        </div>
        <p class="tr-status small" role="status" aria-live="polite"></p>
      </div>
    </div>
    <p class="small"><b>Ce qui sera copié :</b> ${esc(items.join(", "))}.</p>
    <p class="small muted">🔒 Aucun serveur : les données sont dans le lien lui-même. Ne l’envoyez qu’à vous-même. C’est une copie à cet instant : après de nouveaux changements, refaites un transfert.</p>`);
}

async function onClick(e) {
  if (e.target === dlg) return close();
  const t = e.target.closest("[data-tr]")?.dataset.tr;
  if (!t) return;
  if (t === "close") close();
  else if (t === "copy") {
    try { await navigator.clipboard.writeText(link); status("Lien copié. Collez-le dans un message à vous-même."); }
    catch { status("Copie impossible : sélectionnez et copiez le lien manuellement."); dlg.querySelector(".tr-status").insertAdjacentHTML("afterend", `<textarea class="tr-raw" rows="3" readonly>${esc(link)}</textarea>`); }
  } else if (t === "share") {
    try { await navigator.share({ title: "Mes données Civik", text: "Ouvrez ce lien sur l’autre appareil :", url: link }); } catch { /* annulé */ }
  } else if (t === "import") applyImport();
  else if (t === "cancel") { pending = null; history.replaceState(null, "", baseUrl() + "#/"); close(); }
}

/** À l'ouverture du site : un lien #transfert=… demande confirmation avant de remplacer les données. */
export async function checkIncoming() {
  const flash = sessionStorage.getItem(FLASH);
  if (flash) {
    sessionStorage.removeItem(FLASH);
    open(`<p class="eyebrow">Transfert</p><h2 id="tr-title">${flash === "undone" ? "Import annulé" : "Données récupérées"}</h2><p>${flash === "undone" ? "Les données d’avant le transfert sont revenues." : "Vos réponses et réglages sont maintenant sur cet appareil. Votre veille s’est adaptée."}</p><div class="w-actions"><button type="button" class="btn" data-tr="close">Continuer</button></div>`);
  }
  if (!location.hash.startsWith(HASH)) return false;
  try {
    pending = await decode(location.hash.slice(HASH.length).replace(/\s+/g, ""));
  } catch (err) {
    history.replaceState(null, "", baseUrl() + "#/");
    open(`<p class="eyebrow">Transfert</p><h2 id="tr-title">Lien illisible</h2><p>${esc(err.message)} Vérifiez que le lien a été copié en entier.</p><div class="w-actions"><button type="button" class="btn" data-tr="close">Fermer</button></div>`);
    return true;
  }
  const items = summarize(pending.d);
  const here = summarize(snapshot().d);
  open(`<p class="eyebrow">Transfert · étape 2 sur 2</p>
    <h2 id="tr-title">Récupérer vos données sur cet appareil ?</h2>
    <p><b>Reçu${pending.t ? ` (copié le ${new Date(pending.t).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })})` : ""} :</b> ${esc(items.join(", ") || "aucune donnée")}.</p>
    ${here.length ? `<p class="small muted">Elles remplaceront celles déjà présentes ici (${esc(here.join(", "))}). Vous pourrez annuler depuis « Mes données ».</p>` : ""}
    <div class="w-actions"><button type="button" class="btn btn-ghost" data-tr="cancel">Annuler</button><button type="button" class="btn" data-tr="import">Oui, récupérer mes données</button></div>
    <p class="tr-status small" role="status" aria-live="polite"></p>`);
  return true;
}

function applyImport() {
  if (!pending) return;
  try {
    const before = {};
    for (const key of Object.values(KEYS)) { const v = get(key); if (v !== null) before[key] = v; }
    localStorage.setItem(BACKUP, JSON.stringify({ t: Date.now(), d: before }));
    const keepPrefs = parse(get(KEYS.g), {});
    for (const key of Object.values(KEYS)) localStorage.removeItem(key);
    for (const [code, value] of Object.entries(pending.d)) {
      if (code === "g") { const g = parse(value, {}); localStorage.setItem(KEYS.g, JSON.stringify({ ...g, theme: keepPrefs.theme, welcome_v1: true, notify: keepPrefs.notify })); }
      else localStorage.setItem(KEYS[code], value);
    }
    if (!pending.d.g) localStorage.setItem(KEYS.g, JSON.stringify({ theme: keepPrefs.theme, welcome_v1: true, priorities: [] }));
    if (pending.d.a) localStorage.setItem(KEYS.p, "on");
    sessionStorage.setItem(FLASH, "imported");
  } catch {
    status("Cet appareil n’a pas permis l’enregistrement (navigation privée ?). Rien n’a été modifié.");
    return;
  }
  location.replace(baseUrl() + "#/");
  location.reload();
}

export const hasBackup = () => !!get(BACKUP);

export function undoImport() {
  const b = parse(get(BACKUP), null);
  if (!b?.d) return;
  try {
    for (const key of Object.values(KEYS)) localStorage.removeItem(key);
    for (const [key, value] of Object.entries(b.d)) if (Object.values(KEYS).includes(key) && typeof value === "string") localStorage.setItem(key, value);
    localStorage.removeItem(BACKUP);
    sessionStorage.setItem(FLASH, "undone");
  } catch { return; }
  location.reload();
}
