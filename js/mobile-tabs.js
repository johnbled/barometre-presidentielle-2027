/* Mobile : moins de défilement (plan validé le 7 décembre 2026).
   Sur téléphone (≤ 760 px), les rubriques longues affichent un seul bloc à la fois, choisi par des onglets
   en haut de la rubrique : Comparer, Cartes et Voter. Sur ordinateur, rien ne change. */
(function () {
  "use strict";
  const MQ = window.matchMedia("(max-width:760px)");
  const GROUPS = {
    compare: [
      { key: "ranking", label: "🏅 Classement", sel: ["#rankingResults"] },
      { key: "answers", label: "📝 Mes réponses", sel: ["#matchResults"] },
      { key: "people", label: "👥 Par personnalité", sel: ["#compareSelectionSummary", "#comparisonResults"] }
    ],
    maps: [
      { key: "classic", label: "Économie × société", sel: ["#mapsOutput .map-classic", ".map-sliders"] },
      { key: "axes", label: "5 axes", sel: ["#mapsOutput .map-dimensions"] },
      { key: "method", label: "Méthode", sel: ["#mapMethod"] }
    ],
    candidates: [
      { key: "people", label: "👤 Personnalités", sel: [".directory-meta-row", ".directory-search", "#candidatesGrid"] },
      { key: "polls", label: "📊 Sondages", sel: [".polling-panel"] },
      { key: "programmes", label: "📄 Programmes", sel: ["#programmeTrackerMeta"] },
      { key: "news", label: "📰 Actualité", sel: ["#candidates > .panel:has(#recentNews)"] }
    ],
    civic: [
      { key: "check", label: "✅ Ma check-list", sel: ["#civicContent .cv-check"] },
      { key: "dates", label: "📅 Dates clés", sel: ["#civicContent .cv-timeline"] },
      { key: "faq", label: "❓ Questions", sel: ["#civicContent .cv-faq"] }
    ]
  };
  const current = {};

  function apply(id) {
    const section = document.getElementById(id), group = GROUPS[id];
    if (!section) return;
    let bar = section.querySelector(":scope > .mtabs");
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "mtabs no-print";
      bar.setAttribute("role", "tablist");
      bar.innerHTML = group.map(g => `<button type="button" role="tab" data-mtab="${g.key}">${g.label}</button>`).join("");
      const intro = section.querySelector(":scope > .directory-intro") || section.querySelector(":scope > .panel");
      if (intro && intro.nextSibling) section.insertBefore(bar, intro.nextSibling); else section.prepend(bar);
      bar.addEventListener("click", e => {
        const b = e.target.closest("[data-mtab]");
        if (!b) return;
        current[id] = b.dataset.mtab;
        apply(id);
        bar.scrollIntoView({ block: "start", behavior: "smooth" });
      });
    }
    const active = current[id] || group[0].key;
    const on = MQ.matches;
    bar.hidden = !on;
    bar.querySelectorAll("[data-mtab]").forEach(b => { const sel = b.dataset.mtab === active; b.classList.toggle("is-active", sel); b.setAttribute("aria-selected", String(sel)); });
    group.forEach(g => g.sel.forEach(s => section.querySelectorAll(s).forEach(el => el.classList.toggle("mtab-off", on && g.key !== active))));
  }
  function applyAll() { Object.keys(GROUPS).forEach(apply); }

  // Les blocs sont redessinés par d'autres scripts : on réapplique après chaque rendu.
  let pending = false;
  function schedule() { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; applyAll(); }); }

  // Ouvrir une rubrique depuis un lien « classement » ou « par personnalité » affiche le bon onglet.
  window.showMobilePane = function (id, key) { current[id] = key; applyAll(); };
  // Arriver sur une fiche précise (recherche remplie par un lien) ramène sur l'onglet Personnalités.
  document.addEventListener("click", e => { if (e.target.closest && e.target.closest('[data-collection-action="open-candidate"],[data-map-candidate-open]')) { current.candidates = "people"; schedule(); } }, true);

  function start() {
    applyAll();
    Object.keys(GROUPS).forEach(id => {
      const s = document.getElementById(id);
      if (s) new MutationObserver(schedule).observe(s, { childList: true, subtree: true });
    });
    (MQ.addEventListener ? MQ.addEventListener("change", applyAll) : MQ.addListener(applyAll));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
