/* Fluidité du parcours : menu « Plus » sur mobile, portraits de secours,
   sommaire de la page Comparer. Aucun appel réseau, rien n'est conservé. */
(function () {
  "use strict";

  /* ---------- Menu « Plus » (mobile) ----------
     La barre du bas n'a de place que pour 6 entrées : Actualité, Cartes, Voter,
     Favoris et Données étaient inaccessibles sur téléphone hors de « Mon espace ». */
  const MORE_ITEMS = [
    { tab: "news", icon: "✦", label: "Actualité", text: "Le fil de la campagne, filtrable et sourcé" },
    { tab: "civic", icon: "🗳️", label: "Voter", text: "Dates clés, inscription, procuration" },
    { tab: "maps", icon: "⌖", label: "Cartes", text: "Où je me situe parmi les personnalités" },
    { tab: "home-favorites", icon: "☆", label: "Mes favoris", text: "Profils et actualités gardés ici" },
    { action: "transfer", icon: "📲", label: "Mes données sur un autre appareil", text: "Passer du téléphone à l'ordinateur" },
    { tab: "update", icon: "⟳", label: "Données", text: "Sources et mise à jour du référentiel public" }
  ];
  let lastFocus = null;

  function sheet() {
    let el = document.getElementById("moreSheet");
    if (el) return el;
    el = document.createElement("div");
    el.id = "moreSheet";
    el.className = "more-sheet";
    el.hidden = true;
    el.innerHTML = '<div class="more-sheet-card" role="dialog" aria-modal="true" aria-labelledby="moreSheetTitle">' +
      '<div class="more-sheet-head"><h2 id="moreSheetTitle">Toutes les rubriques</h2><button type="button" class="more-sheet-close" data-more-close aria-label="Fermer">✕</button></div>' +
      '<ul>' + MORE_ITEMS.map(item => '<li><button type="button" ' + (item.tab ? 'data-ui-tab="' + item.tab + '"' : 'data-more-action="' + item.action + '"') + '><span aria-hidden="true">' + item.icon + '</span><b>' + item.label + '</b><small>' + item.text + '</small></button></li>').join("") + '</ul></div>';
    document.body.appendChild(el);
    el.addEventListener("click", e => {
      if (e.target === el || e.target.closest("[data-more-close]")) { closeSheet(true); return; }
      const action = e.target.closest("[data-more-action]");
      if (action) { closeSheet(false); goToTransfer(); return; }
      if (e.target.closest("[data-ui-tab]")) closeSheet(false); // le routeur global ouvre l'onglet
    });
    el.addEventListener("keydown", e => {
      if (e.key === "Escape") { closeSheet(true); return; }
      if (e.key !== "Tab") return;
      const f = [...el.querySelectorAll("button")];
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    return el;
  }
  function openSheet() {
    const el = sheet();
    lastFocus = document.activeElement;
    el.hidden = false;
    requestAnimationFrame(() => el.classList.add("is-open"));
    document.body.classList.add("more-lock");
    const btn = document.getElementById("mobileNavMore");
    if (btn) btn.setAttribute("aria-expanded", "true");
    const first = el.querySelector("li button");
    if (first) first.focus();
  }
  function closeSheet(restore) {
    const el = document.getElementById("moreSheet");
    if (!el || el.hidden) return;
    el.classList.remove("is-open");
    el.hidden = true;
    document.body.classList.remove("more-lock");
    const btn = document.getElementById("mobileNavMore");
    if (btn) btn.setAttribute("aria-expanded", "false");
    if (restore && lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function goToTransfer() {
    if (typeof window.showTab === "function") window.showTab("home");
    setTimeout(() => {
      const card = document.getElementById("trCard");
      if (!card) return;
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      const b = card.querySelector("button");
      if (b) b.focus({ preventScroll: true });
    }, 350);
  }
  document.addEventListener("click", e => {
    const btn = e.target.closest ? e.target.closest("#mobileNavMore") : null;
    if (!btn) return;
    e.preventDefault();
    const el = document.getElementById("moreSheet");
    if (el && !el.hidden) closeSheet(true); else openSheet();
  });

  /* ---------- Portraits de secours ----------
     Hors ligne (ou si l'hébergeur d'une photo ne répond pas), le navigateur
     affichait une icône d'image cassée. On la remplace par les initiales. */
  function initials(text) {
    return String(text || "").replace(/^Portrait de\s+/i, "").trim().split(/\s+/).filter(Boolean)
      .map(w => w[0]).slice(0, 2).join("").toUpperCase();
  }
  document.addEventListener("error", e => {
    const img = e.target;
    if (!img || img.tagName !== "IMG" || img.dataset.fallbackDone) return;
    img.dataset.fallbackDone = "1";
    if (img.hasAttribute("onerror")) return; // déjà géré par le composant
    const holder = img.parentElement;
    if (!holder) return;
    const card = img.closest("li,article,figure,a,button,.ranking-row,.comparison-candidate");
    const name = img.alt || (card && (card.querySelector("strong,h3,.person-name,figcaption") || {}).textContent) || "";
    const span = document.createElement("span");
    span.className = "img-fallback";
    span.setAttribute("aria-hidden", "true");
    span.textContent = initials(name) || "?";
    img.replaceWith(span);
  }, true);

  /* ---------- Sommaire de la page Comparer ---------- */
  function addCompareJumps() {
    const section = document.getElementById("compare");
    if (!section || document.getElementById("compareJumps")) return;
    const intro = section.querySelector(":scope > .panel");
    if (!intro) return;
    const nav = document.createElement("nav");
    nav.id = "compareJumps";
    nav.className = "compare-jumps no-print";
    nav.setAttribute("aria-label", "Aller à");
    nav.innerHTML = '<a href="#rankingResults">🏅 Classement</a><a href="#matchResults">📝 Mes réponses</a><a href="#compareByTopic">🔎 Sujet par sujet</a><a href="#compareSelectionSummary">👥 Par personnalité</a>';
    intro.appendChild(nav);
    nav.addEventListener("click", e => {
      const a = e.target.closest("a");
      if (!a) return;
      const target = document.querySelector(a.getAttribute("href"));
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  /* ---------- Panneau d'installation inutile une fois installée ---------- */
  function hideInstallWhenStandalone() {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
    const panel = document.getElementById("installPanel");
    if (standalone && panel) panel.hidden = true;
  }

  /* ---------- Barre de rubriques : l'onglet actif reste visible (mobile) ---------- */
  function centerActiveTab() {
    const nav = document.querySelector(".primary-nav");
    const tab = nav && nav.querySelector(".tab.active");
    if (!nav || !tab || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollTo({ left: Math.max(0, tab.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2), behavior: "smooth" });
  }
  function wrapShowTab() {
    const original = window.showTab;
    if (typeof original !== "function" || original.wrappedForNav) return;
    const wrapped = function () { const result = original.apply(this, arguments); requestAnimationFrame(centerActiveTab); return result; };
    wrapped.wrappedForNav = true;
    window.showTab = wrapped;
  }

  /* ---------- Barre de rubriques juste sous l'en-tête, dans un bandeau collé en haut ---------- */
  function placeNav() {
    const nav = document.querySelector(".primary-nav");
    const main = nav && nav.closest("main");
    if (!nav || !main || nav.parentElement.classList.contains("rubriques-bar")) return;
    const bar = document.createElement("div");
    bar.className = "rubriques-bar no-print";
    main.insertBefore(bar, main.firstElementChild);
    bar.appendChild(nav);
  }

  function start() { placeNav(); addCompareJumps(); hideInstallWhenStandalone(); wrapShowTab(); centerActiveTab(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
