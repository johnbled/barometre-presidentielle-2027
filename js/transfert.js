/* Transfert entre appareils, sans serveur : « Mes données sur un autre appareil ».
   L'appareil de départ met ses données locales dans un lien (après le #, partie de l'adresse que le
   navigateur n'envoie jamais au serveur), affiché en QR code. L'autre appareil ouvre ce lien, la personne
   confirme, et les données remplacent celles de cet appareil. Une copie de l'état précédent permet d'annuler.
   Dépend de js/vendor/qrcode.js (qrcode-generator, licence MIT). Aucune requête réseau. */
(function () {
  "use strict";
  const P = "barometre-presidentielle-2027.";
  // Clés transférées, avec un code court pour garder le QR code lisible.
  // La date de dernière visite (compagnon.visite) reste propre à chaque appareil.
  const KEYS = {
    a: P + "answers.v1",
    p: P + "persistence.v1",
    c: P + "collections.v1",
    u: P + "ui.v1",
    f: P + "profil-foyer.v1",
    r: P + "fiches-lues.v1",
    o: P + "compagnon.accueil.v1",
    q: P + "compagnon.question-du-jour.v1",
    v: P + "compagnon.pret-a-voter.v1",
    h: P + "activity.v1",
    j: P + "activity-enabled.v1"
  };
  const BACKUP_KEY = P + "transfert-avant-import.v1";
  const FLASH_KEY = P + "transfert-flash";
  const HASH = "#transfert=";
  const MAX_VALUE = 200000;
  const QR_MAX = 2300; // au-delà, le QR code devient trop dense pour être scanné sur un écran

  const h = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const json = (s, fb) => { try { const v = JSON.parse(s); return v ?? fb; } catch (e) { return fb; } };

  /* ---------- Encodage du lien ---------- */
  const b64url = bytes => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  const unb64url = str => { const s = atob(str.replace(/-/g, "+").replace(/_/g, "/")); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
  async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
  const canZip = typeof CompressionStream === "function" && typeof DecompressionStream === "function";

  function snapshot() {
    const d = {};
    for (const [code, key] of Object.entries(KEYS)) { const v = get(key); if (v !== null) d[code] = v; }
    return { v: 1, t: Date.now(), d };
  }
  async function encode(payload) {
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    if (canZip) { try { return "z" + b64url(await pipe(bytes, new CompressionStream("deflate-raw"))); } catch (e) { /* repli sans compression */ } }
    return "j" + b64url(bytes);
  }
  async function decode(code) {
    const kind = code[0], body = code.slice(1);
    let bytes = unb64url(body);
    if (kind === "z") { if (!canZip) throw new Error("Ce navigateur est trop ancien pour lire ce code."); bytes = await pipe(bytes, new DecompressionStream("deflate-raw")); }
    else if (kind !== "j") throw new Error("Code de transfert non reconnu.");
    const payload = JSON.parse(new TextDecoder().decode(bytes));
    return validate(payload);
  }
  function validate(payload) {
    if (!payload || payload.v !== 1 || !payload.d || typeof payload.d !== "object" || Array.isArray(payload.d)) throw new Error("Code de transfert non reconnu.");
    const d = {};
    for (const [code, value] of Object.entries(payload.d)) {
      if (!KEYS[code] || typeof value !== "string" || value.length > MAX_VALUE) continue;
      if (code !== "p" && code !== "j") { if (json(value, undefined) === undefined) continue; }
      else if (value !== "on" && value !== "off") continue;
      d[code] = value;
    }
    if (!Object.keys(d).length) throw new Error("Ce code ne contient aucune donnée.");
    return { t: Number(payload.t) || 0, d };
  }
  function extractCode(text) {
    const s = String(text || "").trim();
    const i = s.indexOf(HASH);
    const code = (i >= 0 ? s.slice(i + HASH.length) : s).replace(/\s+/g, "");
    if (!/^[zj][A-Za-z0-9_-]+$/.test(code)) throw new Error("Collez le lien complet copié depuis l'autre appareil.");
    return code;
  }
  function baseUrl() { return location.origin + location.pathname; }

  /* ---------- Résumé lisible du contenu ---------- */
  function summarize(d) {
    const items = [];
    const ans = json(d.a, null);
    const n = ans && ans.answers ? Object.values(ans.answers).filter(x => x && x.stance).length : 0;
    if (n) items.push(["📝", n + " réponse" + (n > 1 ? "s" : "") + " au questionnaire, avec vos résultats"]);
    if (d.f) items.push(["👪", "Votre profil « Mon foyer »"]);
    const col = json(d.c, null);
    const fav = col && Array.isArray(col.favorites) ? col.favorites.length : 0;
    const cmp = col && Array.isArray(col.compare) ? col.compare.length : 0;
    if (fav || cmp) items.push(["⭐", [fav ? fav + " favori" + (fav > 1 ? "s" : "") : "", cmp ? cmp + " personnalité" + (cmp > 1 ? "s" : "") + " à comparer" : ""].filter(Boolean).join(" et ")]);
    if (d.o || d.q || d.v || d.r) items.push(["✅", "Votre parcours : accueil, questions du jour, check-list « Voter », fiches lues"]);
    return items;
  }
  const listHtml = items => items.length ? `<ul class="tr-list">${items.map(([i, t]) => `<li><span aria-hidden="true">${i}</span>${h(t)}</li>`).join("")}</ul>` : `<p class="tr-empty">Rien à transférer pour l'instant : répondez à quelques questions d'abord.</p>`;
  const when = t => t ? new Date(t).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).replace(":", " h ") : "";

  /* ---------- Fenêtre ---------- */
  let dialog = null;
  function ensureDialog() {
    if (dialog) return dialog;
    dialog = document.createElement("dialog");
    dialog.className = "tr-dialog";
    dialog.setAttribute("aria-labelledby", "trTitle");
    document.body.appendChild(dialog);
    dialog.addEventListener("click", e => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener("click", onDialogClick);
    return dialog;
  }
  function open(html) {
    const d = ensureDialog();
    d.innerHTML = `<div class="tr-box"><button type="button" class="tr-close" data-tr="close" aria-label="Fermer">✕</button>${html}</div>`;
    if (!d.open) { if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", ""); }
    return d;
  }
  function close() { if (dialog && dialog.open) dialog.close(); }

  let currentLink = "";
  const isMobile = () => matchMedia("(max-width: 700px), (pointer: coarse)").matches;
  async function openSend() {
    const snap = snapshot();
    const items = summarize(snap.d);
    const profileNote = !snap.d.f ? `<p class="tr-note">👪 Votre profil « Mon foyer » n'est pas inclus : il n'est gardé que si vous cochez « Garder ces informations sur cet appareil » dans Mon profil.</p>` : "";
    const mobile = isMobile();
    if (!items.length) { open(`<h2 id="trTitle">Envoyer vers un autre appareil</h2>${listHtml(items)}`); return; }
    currentLink = baseUrl() + HASH + await encode(snap);
    let qr = "";
    if (currentLink.length <= QR_MAX && typeof qrcode === "function") {
      try { const q = qrcode(0, "L"); q.addData(currentLink); q.make(); qr = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true, alt: "QR code de transfert" }); } catch (e) { qr = ""; }
    }
    const canShare = typeof navigator.share === "function";
    const mail = "mailto:?subject=" + encodeURIComponent("Mes données CIVIK") + "&body=" + encodeURIComponent("Ouvrez ce lien sur l'autre appareil pour y retrouver vos données :\n\n" + currentLink + "\n\nSupprimez ce message une fois le transfert fait.");
    const sendButtons = `<div class="tr-actions">
            ${canShare ? `<button type="button" class="primary" data-tr="share">Partager le lien…</button>` : ""}
            <a class="tr-btn ${canShare ? "secondary" : "primary"}" href="${h(mail)}">M'envoyer par e-mail</a>
            <button type="button" class="secondary" data-tr="copy">Copier le lien</button>
          </div>`;
    const qrBlock = `<div class="tr-qr">${qr ? qr : `<p class="tr-note">Trop de données pour un QR code : envoyez-vous plutôt le lien.</p>`}</div>`;
    const viaLink = `<div class="tr-way">
          <h3 class="tr-h3">${mobile ? "💻 Vers votre ordinateur" : "Ou envoyez-vous le lien"}</h3>
          <p>Envoyez-vous ce lien${canShare ? " (e-mail, SMS, WhatsApp…)" : " par e-mail"}, puis <b>sur l'autre appareil, cliquez sur le lien</b> reçu. CIVIK s'ouvre et vous demande de confirmer.</p>
          ${sendButtons}
          <p class="tr-status" role="status" aria-live="polite"></p>
          <p class="tr-small">Le lien passe alors par votre messagerie : envoyez-le seulement à vous-même, puis supprimez le message.</p>
        </div>`;
    const viaQr = `<div class="tr-send">${qrBlock}
        <div class="tr-steps">
          ${mobile ? `<h3 class="tr-h3">📱 Vers un autre téléphone ou une tablette</h3>` : ""}
          <p><b>Sur l'autre appareil</b>, ouvrez l'appareil photo et visez ce QR code, puis touchez le lien qui apparaît. CIVIK s'ouvre et vous demande de confirmer.</p>
        </div>
      </div>`;
    open(`<span class="tr-eyebrow">ÉTAPE 1 SUR 2 · SUR CET APPAREIL</span>
      <h2 id="trTitle">Envoyer vers un autre appareil</h2>
      ${mobile ? viaLink + viaQr : viaQr + viaLink}
      <h3 class="tr-h3">Ce qui sera copié</h3>${listHtml(items)}${profileNote}
      <p class="tr-privacy"><span aria-hidden="true">🔒</span> Aucun serveur CIVIK : les données sont dans le QR code ou le lien lui-même. Ce lien donne accès à vos réponses, ne l'envoyez qu'à vous-même. C'est une copie à un instant donné : après de nouveaux changements, refaites un transfert.</p>`);
  }

  function isIosBrowser() { return /iP(hone|ad|od)/.test(navigator.userAgent) && !(window.navigator.standalone || matchMedia("(display-mode: standalone)").matches); }

  function openReceive() {
    const fromPhone = `<div class="tr-way">
        <h3 class="tr-h3">📱 Vos données sont sur votre téléphone ?</h3>
        <ol class="tr-ol">
          <li>Sur le téléphone : <i>Mon espace → Envoyer vers un autre appareil</i>, puis <b>« M'envoyer par e-mail »</b> ou <b>« Partager le lien »</b>.</li>
          <li>Sur ${isMobile() ? "cet appareil" : "ce PC"} : ouvrez le message reçu et <b>cliquez sur le lien</b>. C'est tout.</li>
        </ol>
      </div>`;
    const fromComputer = !isMobile() ? `<div class="tr-way">
        <h3 class="tr-h3">💻 Vos données sont sur un autre ordinateur ?</h3>
        <p>Même chose : sur cet autre ordinateur, <i>Envoyer vers un autre appareil → M'envoyer par e-mail</i>, puis cliquez ici sur le lien reçu.</p>
      </div>` : `<div class="tr-way">
        <h3 class="tr-h3">💻 Vos données sont sur un ordinateur ?</h3>
        <p>Sur l'ordinateur : <i>Mon espace → Envoyer vers un autre appareil</i>. Un QR code s'affiche : <b>scannez-le avec l'appareil photo</b> de ce téléphone.</p>
      </div>`;
    open(`<span class="tr-eyebrow">ÉTAPE 2 SUR 2 · SUR L'APPAREIL QUI REÇOIT</span>
      <h2 id="trTitle">Recevoir des données</h2>
      ${isMobile() ? fromComputer + fromPhone : fromPhone + fromComputer}
      <form class="tr-paste" data-tr-form="paste">
        <label for="trPaste" class="tr-h3">Vous avez copié le lien ? Collez-le ici</label>
        <textarea id="trPaste" rows="3" placeholder="https://…#transfert=…" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>
        <div class="tr-actions"><button type="submit" class="primary">Continuer</button></div>
        <p class="tr-status" role="status" aria-live="polite"></p>
      </form>
      <p class="tr-note">📱 Sur iPhone, l'application ajoutée à l'écran d'accueil garde ses données à part de Safari. Si vous l'utilisez, copiez le lien et collez-le ici, dans l'application.</p>`);
  }

  let pending = null;
  async function openConfirm(code) {
    let data;
    try { data = await decode(code); }
    catch (e) { open(`<h2 id="trTitle">Transfert impossible</h2><p>${h(e.message || "Ce lien est incomplet ou abîmé.")} Refaites un QR code sur l'autre appareil.</p><div class="tr-actions"><button type="button" class="primary" data-tr="close">Fermer</button></div>`); return; }
    pending = { code, data };
    const mine = summarize(snapshot().d);
    open(`<span class="tr-eyebrow">TRANSFERT ENTRE APPAREILS</span>
      <h2 id="trTitle">Récupérer vos données ici&nbsp;?</h2>
      <p>Ce lien contient les données de votre autre appareil${data.t ? `, enregistrées le <b>${h(when(data.t))}</b>` : ""} :</p>
      ${listHtml(summarize(data.d))}
      ${mine.length ? `<p class="tr-warn">⚠️ Elles <b>remplaceront</b> les données déjà présentes sur cet appareil. Vous pourrez annuler juste après.</p>` : ""}
      ${isIosBrowser() ? `<p class="tr-note">📱 Vous utilisez plutôt l'application sur l'écran d'accueil ? Elle garde ses données à part : touchez « Copier le lien », ouvrez l'application, puis <i>Mon espace → Recevoir</i>.</p>` : ""}
      <div class="tr-actions">
        <button type="button" class="primary" data-tr="import">Oui, récupérer mes données</button>
        ${isIosBrowser() ? `<button type="button" class="secondary" data-tr="copy-incoming">Copier le lien</button>` : ""}
        <button type="button" class="secondary" data-tr="close">Non, annuler</button>
      </div>
      <p class="tr-status" role="status" aria-live="polite"></p>`);
  }

  function applyImport() {
    if (!pending) return;
    const { d } = pending.data;
    try {
      const before = {};
      for (const key of Object.values(KEYS)) { const v = get(key); if (v !== null) before[key] = v; }
      localStorage.setItem(BACKUP_KEY, JSON.stringify({ t: Date.now(), d: before }));
      for (const key of Object.values(KEYS)) localStorage.removeItem(key);
      for (const [code, value] of Object.entries(d)) localStorage.setItem(KEYS[code], value);
      // Des réponses reçues sont conservées ici, puisque la personne vient de demander à les récupérer.
      if (d.a) localStorage.setItem(KEYS.p, "on");
      sessionStorage.setItem(FLASH_KEY, "imported");
    } catch (e) {
      status("Cet appareil n'a pas permis l'enregistrement (navigation privée ?). Rien n'a été modifié.");
      return;
    }
    pending = null;
    history.replaceState(null, "", baseUrl());
    location.reload();
  }
  function undoImport() {
    const backup = json(get(BACKUP_KEY), null);
    if (!backup || !backup.d) return;
    try {
      for (const key of Object.values(KEYS)) localStorage.removeItem(key);
      for (const [key, value] of Object.entries(backup.d)) if (Object.values(KEYS).includes(key) && typeof value === "string") localStorage.setItem(key, value);
      localStorage.removeItem(BACKUP_KEY);
      sessionStorage.setItem(FLASH_KEY, "undone");
    } catch (e) { return; }
    location.reload();
  }

  function status(msg) { const n = dialog && dialog.querySelector(".tr-status"); if (n) n.textContent = msg; }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); status("Lien copié. Ouvrez-le ou collez-le sur l'autre appareil."); }
    catch (e) {
      const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
      ta.remove();
      status(ok ? "Lien copié. Ouvrez-le ou collez-le sur l'autre appareil." : "La copie automatique n'a pas fonctionné sur ce navigateur.");
    }
  }

  function onDialogClick(e) {
    const btn = e.target.closest("[data-tr]");
    if (!btn) return;
    const a = btn.dataset.tr;
    if (a === "close") { pending = null; close(); clearHash(); }
    else if (a === "copy") copy(currentLink);
    else if (a === "copy-incoming" && pending) copy(baseUrl() + HASH + pending.code);
    else if (a === "share") navigator.share({ title: "Mes données CIVIK", url: currentLink }).catch(() => {});
    else if (a === "import") applyImport();
  }
  document.addEventListener("submit", e => {
    if (!e.target.matches || !e.target.matches("[data-tr-form=paste]")) return;
    e.preventDefault();
    try { openConfirm(extractCode(document.getElementById("trPaste").value)); }
    catch (err) { status(err.message); }
  });

  function clearHash() { if (location.hash.startsWith(HASH)) history.replaceState(null, "", baseUrl()); }

  /* ---------- Bandeau après import ---------- */
  function flash() {
    let kind = null;
    try { kind = sessionStorage.getItem(FLASH_KEY); sessionStorage.removeItem(FLASH_KEY); } catch (e) { return; }
    if (!kind) return;
    const bar = document.createElement("div");
    bar.className = "tr-flash";
    bar.setAttribute("role", "status");
    bar.innerHTML = kind === "imported"
      ? `<span>✅ Vos données ont été récupérées sur cet appareil.</span><button type="button" data-tr-undo>Annuler</button><button type="button" data-tr-dismiss aria-label="Fermer">✕</button>`
      : `<span>↩️ Transfert annulé : les données d'avant sont revenues.</span><button type="button" data-tr-dismiss aria-label="Fermer">✕</button>`;
    document.body.appendChild(bar);
    bar.addEventListener("click", ev => {
      if (ev.target.closest("[data-tr-undo]")) undoImport();
      else if (ev.target.closest("[data-tr-dismiss]")) bar.remove();
    });
    setTimeout(() => bar.classList.add("is-on"), 30);
    setTimeout(() => bar.remove(), 20000);
  }

  /* ---------- Point d'entrée dans « Mon espace » ---------- */
  function injectCard() {
    const anchor = document.querySelector("#home .dashboard-report-actions");
    if (!anchor || document.getElementById("trCard")) return;
    anchor.insertAdjacentHTML("beforebegin", `<div id="trCard" class="panel tr-card no-print">
      <div class="tr-card-ico" aria-hidden="true">📲</div>
      <div class="tr-card-copy"><span class="eyebrow">PC ET MOBILE</span><h2>Mes données sur un autre appareil</h2>
        <p>Retrouvez vos réponses, vos résultats, votre profil et vos favoris sur votre téléphone ou votre ordinateur, sans compte. <b>Du PC vers le téléphone</b> : scannez un QR code. <b>Du téléphone vers le PC</b> : envoyez-vous un lien par e-mail ou message.</p></div>
      <div class="tr-card-actions">
        <button type="button" class="primary" data-tr-open="send">Envoyer vers un autre appareil</button>
        <button type="button" class="secondary" data-tr-open="receive">Recevoir</button>
      </div></div>`);
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-tr-open]");
    if (!b) return;
    if (b.dataset.trOpen === "send") openSend(); else openReceive();
  });

  function checkHash() {
    if (!location.hash.startsWith(HASH)) return;
    let code;
    try { code = extractCode(location.hash); } catch (e) { open(`<h2 id="trTitle">Transfert impossible</h2><p>${h(e.message)}</p>`); return; }
    if (typeof showTab === "function") { try { showTab("home"); } catch (e) { /* onglet indisponible */ } }
    openConfirm(code);
  }

  function start() { injectCard(); flash(); checkHash(); }
  window.addEventListener("hashchange", checkHash);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();

  window.Transfert = { snapshot, encode, decode, extractCode, KEYS };
})();
