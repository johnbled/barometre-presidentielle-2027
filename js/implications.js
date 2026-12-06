/* Fiches « Ce que ça implique » : explications neutres et sourcées de chaque sujet du questionnaire.
   Données : data/implications.json. Le module remplit les emplacements [data-implication="<topic_id>"]
   insérés par l'application, sans dépendre de son code interne. */
(function () {
  "use strict";
  const DATA_URL = "./data/implications.json";
  const READ_KEY = "barometre-presidentielle-2027.fiches-lues.v1";
  const MILESTONES = { 1: "Première fiche découverte ! 📚", 5: "5 fiches découvertes : vous montez en compétence ! 🧠", 10: "10 fiches lues : expert·e en herbe ! 🌱", 20: "20 fiches : la moitié du programme décrypté ! 🔎", 40: "Les 40 fiches lues : bravo, vous avez fait le tour des enjeux ! 🏆" };
  let data = null, byId = {}, failed = false;
  const open = new Set();
  let read = new Set();
  try { read = new Set(JSON.parse(localStorage.getItem(READ_KEY) || "[]")); } catch (e) { read = new Set(); }

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = u => /^https:\/\//.test(String(u || "")) ? u : "#";

  const srcDate = d => { const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(String(d || "")); if (!m) return ""; const mois = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."]; return [m[3] ? String(Number(m[3])) : "", m[2] ? mois[Number(m[2]) - 1] : "", m[1]].filter(Boolean).join(" "); };
  function srcLink(id, label) {
    const s = data && data.sources[id];
    if (!s) return "";
    const when = srcDate(s.date);
    return `<a class="impl-src" href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener" title="${esc(s.titre)}">${esc(label || "Source")}${when ? ` · ${esc(when)}` : ""}</a>`;
  }

  function list(items, cls, icon) {
    return items.map(t => `<li class="${cls}"><span aria-hidden="true">${icon}</span> ${esc(t)}</li>`).join("");
  }

  function direction(d, i) {
    const arrow = i === 0 ? "◀" : "▶";
    return `<section class="impl-dir impl-dir-${i}">
      <h4><span class="impl-arrow" aria-hidden="true">${arrow}</span> Vers : ${esc(d.titre)}</h4>
      <p class="impl-who"><b>👍 Y gagneraient plutôt</b> ${esc(d.gagnants)}</p>
      <p class="impl-who"><b>👎 Y perdraient plutôt</b> ${esc(d.perdants)}</p>
      <ul class="impl-args" aria-label="Arguments avancés">${list(d.atouts, "impl-pro", "✅")}${list(d.risques, "impl-con", "⚠️")}</ul>
    </section>`;
  }

  function progressHtml() {
    const total = data ? data.fiches.length : 40;
    const n = [...read].filter(id => byId[id]).length;
    return `<div class="impl-progress" aria-label="Fiches découvertes"><span>📚 Fiches découvertes : <b>${n}</b> / ${total}</span><span class="impl-bar"><span style="width:${total ? n / total * 100 : 0}%"></span></span></div>`;
  }

  function fiche(id) {
    const f = byId[id];
    if (!f) return "";
    const words = [f.en_bref, f.cout, ...f.directions.flatMap(d => [d.gagnants, d.perdants, ...d.atouts, ...d.risques])].join(" ").split(/\s+/).length;
    const minutes = Math.max(1, Math.round(words / 200));
    const chiffres = f.chiffres.map(c => `<div class="impl-fig"><strong>${esc(c.valeur)}</strong><span>${esc(c.libelle)}</span>${srcLink(c.source)}</div>`).join("");
    const sources = f.sources.map(s => data.sources[s]).filter(Boolean)
      .map(s => `<li><a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">${esc(s.titre)}</a>${s.date ? ` <small>(${esc(s.date)})</small>` : ""}</li>`).join("");
    const savoir = f.le_saviez_vous ? `<div class="impl-savoir"><span aria-hidden="true">💡</span><p><b>Le saviez-vous ?</b> ${esc(f.le_saviez_vous.texte)} ${srcLink(f.le_saviez_vous.source)}</p></div>` : "";
    return `<details class="impl" data-impl="${esc(id)}"${open.has(id) ? " open" : ""}>
      <summary><span class="impl-ico" aria-hidden="true">${esc(f.emoji || "🔎")}</span><span class="impl-title">Ce que ça implique</span><small class="impl-time">${minutes} min de lecture</small>${read.has(id) ? '<span class="impl-done" title="Fiche déjà lue">✓ lue</span>' : '<span class="impl-new">Nouveau</span>'}</summary>
      <div class="impl-body">
        <p class="impl-bref"><b>En bref.</b> ${esc(f.en_bref)}</p>
        ${chiffres ? `<div class="impl-figs" aria-label="Chiffres clés">${chiffres}</div>` : ""}
        <div class="impl-cout"><b>💶 Combien ça coûte ?</b> ${esc(f.cout)}</div>
        <p class="impl-dirs-intro">Deux orientations opposées, telles que proposées dans le questionnaire :</p>
        <div class="impl-dirs">${f.directions.map(direction).join("")}</div>
        ${savoir}
        <details class="impl-sources"><summary>Sources de la fiche (${f.sources.length})</summary><ol>${sources}</ol></details>
        <p class="impl-note">Fiche neutre : les gagnants, perdants, atouts et risques sont ceux avancés dans le débat public, pas un avis. Un chiffre absent signifie qu'aucune estimation indépendante fiable n'a été trouvée.</p>
        ${progressHtml()}
      </div>
    </details>`;
  }

  function fill(root) {
    const scope = root && root.querySelectorAll ? root : document;
    const slots = scope.matches && scope.matches("[data-implication]") ? [scope] : [...scope.querySelectorAll("[data-implication]")];
    slots.forEach(slot => {
      const id = slot.getAttribute("data-implication");
      const state = data ? (byId[id] ? "ok" : "none") : (failed ? "error" : "loading");
      if (slot.dataset.implState === state && state !== "ok") return;
      if (state === "ok" && slot.dataset.implState === "ok" && slot.dataset.implRead === String(read.has(id))) return;
      slot.dataset.implState = state;
      slot.dataset.implRead = String(read.has(id));
      if (state === "ok") slot.innerHTML = fiche(id);
      else slot.innerHTML = "";
    });
  }

  function toast(text) {
    const el = document.getElementById("celebrationToast");
    if (!el) return;
    el.textContent = text;
    el.classList.add("is-visible");
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.classList.remove("is-visible"), 2600);
  }

  document.addEventListener("toggle", event => {
    const d = event.target;
    if (!d || !d.matches || !d.matches("details.impl")) return;
    const id = d.getAttribute("data-impl");
    if (d.open) {
      open.add(id);
      if (!read.has(id)) {
        read.add(id);
        try { localStorage.setItem(READ_KEY, JSON.stringify([...read])); } catch (e) { /* stockage indisponible */ }
        const n = [...read].filter(x => byId[x]).length;
        if (MILESTONES[n]) toast(MILESTONES[n]);
        const badge = d.querySelector(".impl-new");
        if (badge) { badge.className = "impl-done"; badge.textContent = "✓ lue"; }
        document.querySelectorAll(".impl-progress").forEach(p => { p.outerHTML = progressHtml(); });
        const slot = d.closest("[data-implication]");
        if (slot) slot.dataset.implRead = "true";
      }
    } else open.delete(id);
  }, true);

  const observer = new MutationObserver(mutations => {
    for (const m of mutations) for (const node of m.addedNodes) {
      if (node.nodeType !== 1) continue;
      if (node.matches("[data-implication]") || node.querySelector("[data-implication]")) fill(node);
    }
  });

  function start() {
    observer.observe(document.body, { childList: true, subtree: true });
    fill(document);
    fetch(DATA_URL, { cache: "no-cache" })
      .then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(json => {
        data = json;
        byId = Object.fromEntries((json.fiches || []).map(f => [f.topic_id, f]));
        fill(document);
      })
      .catch(() => { failed = true; fill(document); });
  }

  window.Implications = { html: fiche, refresh: () => fill(document) };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
