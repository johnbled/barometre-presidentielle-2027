// Fenêtre d'accueil (au premier passage) et visite guidée du tableau de bord.
// Le contenu dit trois choses : à quoi sert le site, qu'il s'adapte aux réponses, et qu'il est neutre.
import { esc } from "./util.js";
import { icon } from "./icons.js";
import { store } from "./store.js";

const SEEN = "welcome_v1";

const SLIDES = [
  {
    kicker: "Bienvenue sur Civik",
    title: "Votre tableau de bord de la présidentielle 2027",
    body: `<p>Actualités, sondages, programmes et positions des personnalités : tout ce qui compte pour l’élection, réuni au même endroit et mis à jour chaque jour.</p>
      <ul class="w-points">
        <li>${icon("news")}<span><b>L’actualité</b> des personnalités, avec la source de chaque article</span></li>
        <li>${icon("polls")}<span><b>Les sondages</b> publiés, institut par institut, avec leur notice</span></li>
        <li>${icon("people")}<span><b>Les positions</b> de chaque personnalité, sujet par sujet</span></li>
      </ul>`,
  },
  {
    kicker: "Un tableau de bord vivant",
    title: "Il s’adapte à vos choix",
    body: `<p>Plus vous répondez au questionnaire, plus votre veille vous ressemble. Chaque réponse, chaque personnalité suivie et chaque sujet prioritaire réorganise la page :</p>
      <ul class="w-points">
        <li>${icon("spark")}<span>les articles qui touchent <b>vos sujets</b> passent en une, avec la raison affichée</span></li>
        <li>${icon("results")}<span>les personnalités <b>les plus proches de vos réponses</b> apparaissent</span></li>
        <li>${icon("wallet")}<span>avec <b>Mon foyer</b>, l’effet estimé des programmes sur votre budget</span></li>
      </ul>`,
  },
  {
    kicker: "Un site neutre",
    title: "Civik n’encourage à voter pour personne",
    body: `<ul class="w-points">
        <li>${icon("check")}<span>Les positions viennent de <b>sources publiques citées</b> : déclarations, programmes, votes.</span></li>
        <li>${icon("check")}<span>Le <b>pourcentage d’accord</b> mesure la proximité avec vos réponses. Ce n’est <b>ni une prévision ni une consigne de vote</b>.</span></li>
        <li>${icon("check")}<span>Les sondages sont montrés tels quels, <b>sans moyenne ni pronostic</b>.</span></li>
        <li>${icon("check")}<span><b>Pas de compte, pas de publicité.</b> Vos réponses restent sur cet appareil.</span></li>
      </ul>`,
  },
  {
    kicker: "Par où commencer ?",
    title: "Trois gestes suffisent",
    body: `<ol class="w-steps">
        <li><b>Répondez au questionnaire</b><span>40 sujets ; quelques réponses suffisent pour démarrer, vous pouvez y revenir quand vous voulez.</span></li>
        <li><b>Suivez des personnalités</b><span>avec ☆ : leurs chiffres et leurs actualités remontent dans « Ma veille ».</span></li>
        <li><b>Revenez sur « Ma veille »</b><span>votre journal du jour, construit d’après vos choix.</span></li>
      </ol>`,
    last: true,
  },
];

let dlg = null;

export function maybeWelcome() {
  if (store.prefs[SEEN]) return;
  // Pas par-dessus un lien de transfert ou d'import.
  if (/transfert|import/.test(location.hash)) return;
  openWelcome();
}

export function openWelcome(start = 0) {
  closeTour();
  dlg?.remove();
  dlg = document.createElement("dialog");
  dlg.className = "welcome";
  dlg.setAttribute("aria-labelledby", "w-title");
  document.body.append(dlg);
  let i = start;
  const draw = () => {
    const s = SLIDES[i];
    dlg.innerHTML = `
      <button type="button" class="w-close icon-btn" data-w="close" aria-label="Fermer la présentation">${icon("close")}</button>
      <div class="w-slide">
        <p class="eyebrow">${esc(s.kicker)}</p>
        <h2 id="w-title">${esc(s.title)}</h2>
        <div class="w-body">${s.body}</div>
      </div>
      <div class="w-foot">
        <div class="w-dots" role="tablist" aria-label="Étapes">${SLIDES.map((_, k) => `<button type="button" role="tab" class="${k === i ? "on" : ""}" aria-selected="${k === i}" aria-label="Étape ${k + 1} sur ${SLIDES.length}" data-w="go" data-k="${k}"></button>`).join("")}</div>
        <div class="w-actions">
          ${s.last
            ? `<button type="button" class="btn btn-ghost" data-w="quiz">Commencer le questionnaire</button><button type="button" class="btn" data-w="tour">Faire la visite guidée ${icon("arrow")}</button>`
            : `${i ? `<button type="button" class="btn btn-ghost" data-w="prev">Précédent</button>` : `<button type="button" class="btn btn-ghost" data-w="close">Passer</button>`}<button type="button" class="btn" data-w="next">Suivant ${icon("arrow")}</button>`}
        </div>
      </div>`;
    dlg.querySelector(".w-actions .btn:last-child")?.focus();
  };
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) return finish(); // clic hors de la fenêtre
    const b = e.target.closest("[data-w]");
    if (!b) return;
    const w = b.dataset.w;
    if (w === "next") { i = Math.min(i + 1, SLIDES.length - 1); draw(); }
    else if (w === "prev") { i = Math.max(i - 1, 0); draw(); }
    else if (w === "go") { i = Number(b.dataset.k); draw(); }
    else if (w === "close") finish();
    else if (w === "quiz") { finish(); location.hash = "#/questionnaire"; }
    else if (w === "tour") { finish(); startTour(); }
  });
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); finish(); });
  dlg.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" && i < SLIDES.length - 1) { i++; draw(); }
    if (e.key === "ArrowLeft" && i > 0) { i--; draw(); }
  });
  draw();
  dlg.showModal();
}

function finish() {
  store.setPref(SEEN, true);
  dlg?.close();
  dlg?.remove();
  dlg = null;
}

// ---------- Visite guidée ----------
// Chaque étape vise un élément de la page ; on prend le premier sélecteur visible (barre latérale sur ordinateur,
// barre d'onglets sur mobile). Une étape dont l'élément est absent est sautée.
const TOUR = [
  { sel: [".journal-head"], title: "Votre journal du jour", text: "L’en-tête dit sur quoi votre édition est construite : réponses, personnalités suivies, priorités, foyer." },
  { sel: [".start"], title: "Pour commencer", text: "Douze questions clés suffisent pour que le tableau de bord s’adapte à vos idées. Vous pourrez compléter les 40 sujets ensuite." },
  { sel: [".kpis"], title: "Vos indicateurs", text: "Le dernier sondage publié, l’effet estimé des programmes sur votre foyer et, dès vos premières réponses, votre niveau de personnalisation." },
  { sel: [".pstrip"], title: "Mes personnalités", text: "Pour chaque personnalité suivie : sondage, accord avec vos réponses, articles de la semaine et dernière actualité. Touchez ☆ pour suivre ou ne plus suivre." },
  { sel: [".journal"], title: "À la une, pour vous", text: "Les articles sont choisis selon vos choix ; la ligne « Pour vous » explique pourquoi. Tout article renvoie vers sa source." },
  { sel: ['.tabbar a[href="#/questionnaire"]', '.side-nav a[href="#/questionnaire"]'], title: "Le questionnaire", text: "C’est lui qui fait vivre le tableau de bord. Vous y trouverez aussi Mon foyer et Mes résultats." },
  { sel: ['.tabbar a[href="#/sondages"]', '.side-nav a[href="#/sondages"]'], title: "Les sondages", text: "La dernière enquête hypothèse par hypothèse, le panorama et le second tour, avec la notice de chaque sondage." },
  { sel: ['.tabbar [data-action="more"]'], title: "Toutes les pages", text: "Le fil complet, le comparateur, l’agenda, Mon foyer et Mes données sont dans « Plus »." },
  { sel: ['.side-nav a[href="#/donnees"]'], title: "Mes données", text: "Vos réponses restent sur cet appareil. Vous pouvez les sauvegarder, les effacer, et revoir cette présentation ici." },
];

let tour = null;

const visible = (el) => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
};

export function startTour() {
  if (location.hash && location.hash !== "#/" && location.hash !== "#") {
    location.hash = "#/";
    window.addEventListener("hashchange", () => setTimeout(startTour, 120), { once: true });
    return;
  }
  const steps = TOUR.map((s) => ({ ...s, el: () => s.sel.map((q) => document.querySelector(q)).find(visible) })).filter((s) => s.el());
  if (!steps.length) return;
  closeTour();
  const ring = Object.assign(document.createElement("div"), { className: "tour-ring" });
  const pop = Object.assign(document.createElement("div"), { className: "tour-pop" });
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-live", "polite");
  pop.setAttribute("aria-labelledby", "tour-title");
  document.body.append(ring, pop);
  let i = 0;
  const place = () => {
    const el = steps[i].el();
    if (!el) return;
    const r = el.getBoundingClientRect();
    const pad = 6;
    Object.assign(ring.style, { top: `${r.top - pad}px`, left: `${r.left - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
    const pw = Math.min(340, innerWidth - 24);
    pop.style.width = `${pw}px`;
    const ph = pop.offsetHeight;
    let top = r.bottom + 14;
    if (top + ph > innerHeight - 12) top = r.top - ph - 14;
    if (top < 12) top = Math.min(innerHeight - ph - 12, Math.max(12, r.top + 12));
    const left = Math.min(Math.max(12, r.left + r.width / 2 - pw / 2), innerWidth - pw - 12);
    Object.assign(pop.style, { top: `${top}px`, left: `${left}px` });
  };
  const draw = () => {
    const s = steps[i];
    pop.innerHTML = `
      <p class="tour-count">${i + 1} / ${steps.length}</p>
      <h3 id="tour-title">${esc(s.title)}</h3>
      <p>${esc(s.text)}</p>
      <div class="tour-actions">
        <button type="button" class="btn btn-sm btn-ghost" data-t="end">${i === steps.length - 1 ? "Fermer" : "Quitter"}</button>
        <span>${i ? `<button type="button" class="btn btn-sm btn-ghost" data-t="prev">Précédent</button>` : ""}
        <button type="button" class="btn btn-sm" data-t="${i === steps.length - 1 ? "end" : "next"}">${i === steps.length - 1 ? "C’est parti" : "Suivant"}</button></span>
      </div>`;
    const el = s.el();
    const r = el.getBoundingClientRect();
    if (r.top < 70 || r.bottom > innerHeight - 90) el.scrollIntoView({ block: r.height > innerHeight * 0.6 ? "start" : "center" });
    requestAnimationFrame(place);
    pop.querySelector('[data-t="next"], [data-t="end"]:last-child')?.focus({ preventScroll: true });
  };
  pop.addEventListener("click", (e) => {
    const t = e.target.closest("[data-t]")?.dataset.t;
    if (t === "next") { i++; draw(); }
    else if (t === "prev") { i--; draw(); }
    else if (t === "end") closeTour();
  });
  const onKey = (e) => {
    if (e.key === "Escape") closeTour();
    else if (e.key === "ArrowRight" && i < steps.length - 1) { i++; draw(); }
    else if (e.key === "ArrowLeft" && i > 0) { i--; draw(); }
  };
  const onMove = () => requestAnimationFrame(place);
  document.addEventListener("keydown", onKey);
  window.addEventListener("resize", onMove);
  window.addEventListener("scroll", onMove, { passive: true });
  window.addEventListener("hashchange", closeTour, { once: true });
  tour = { ring, pop, off: () => { document.removeEventListener("keydown", onKey); window.removeEventListener("resize", onMove); window.removeEventListener("scroll", onMove); } };
  draw();
}

export function closeTour() {
  if (!tour) return;
  tour.off();
  tour.ring.remove();
  tour.pop.remove();
  tour = null;
}
