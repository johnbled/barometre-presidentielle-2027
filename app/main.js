// Point d'entrée : chargement des données, navigation par ancre (#/…), actions globales.
import { loadData } from "./data.js";
import { store, onChange } from "./store.js";
import { icon } from "./icons.js";
import { esc } from "./util.js";
import { rememberTab, setPage } from "./components.js";
import { maybeWelcome, openWelcome } from "./welcome.js";
import { initNotify } from "./notify.js";
import { checkIncoming, openSend } from "./transfer.js";
import * as home from "./views/home.js";
import * as news from "./views/news.js";
import * as polls from "./views/polls.js";
import * as candidates from "./views/candidates.js";
import * as candidate from "./views/candidate.js";
import * as compare from "./views/compare.js";
import * as quiz from "./views/quiz.js";
import * as results from "./views/results.js";
import * as topic from "./views/topic.js";
import * as agenda from "./views/agenda.js";
import * as settings from "./views/settings.js";
import * as foyerView from "./views/foyer.js";
import * as method from "./views/method.js";

const ROUTES = [
  { path: "", view: home, nav: "home" },
  { path: "actualite", view: news, nav: "news" },
  { path: "sondages", view: polls, nav: "polls" },
  { path: "candidats", view: candidates, nav: "people" },
  { path: "candidat", view: candidate, nav: "people" },
  { path: "comparer", view: compare, nav: "compare" },
  { path: "questionnaire", view: quiz, nav: "quiz" },
  { path: "resultats", view: results, nav: "results" },
  { path: "foyer", view: foyerView, nav: "foyer" },
  { path: "sujet", view: topic, nav: "quiz" },
  { path: "agenda", view: agenda, nav: "calendar" },
  { path: "donnees", view: settings, nav: "user" },
  { path: "methode", view: method, nav: "method" },
];

const NAV = [
  { id: "home", href: "#/", label: "Ma veille", short: "Veille", icon: "home", tab: true },
  { id: "news", href: "#/actualite", label: "Actualité", short: "Actu", icon: "news" },
  { id: "polls", href: "#/sondages", label: "Sondages", short: "Sondages", icon: "polls", tab: true },
  { id: "people", href: "#/candidats", label: "Personnalités", short: "Candidats", icon: "people", tab: true },
  { id: "compare", href: "#/comparer", label: "Comparer", icon: "compare" },
  { id: "quiz", href: "#/questionnaire", label: "Questionnaire", short: "Mes choix", icon: "quiz", tab: true },
  { id: "foyer", href: "#/foyer", label: "Mon foyer", icon: "wallet" },
  { id: "results", href: "#/resultats", label: "Mes résultats", icon: "results" },
  { id: "calendar", href: "#/agenda", label: "Agenda de l’élection", icon: "calendar" },
  { id: "user", href: "#/donnees", label: "Mes données", icon: "user" },
  { id: "method", href: "#/methode", label: "Méthode et neutralité", icon: "info" },
];

let model = null;
const viewEl = document.getElementById("view");

function parseHash() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
  const [pathAndQuery] = h.split("#");
  const [path, query = ""] = pathAndQuery.split("?");
  const parts = path.split("/").filter(Boolean);
  return { route: parts[0] || "", args: parts.slice(1), query: new URLSearchParams(query) };
}

function renderNav(active) {
  const side = NAV.map((n) => `<a href="${n.href}" class="nav-item ${n.id === active ? "active" : ""}" ${n.id === active ? 'aria-current="page"' : ""}>${icon(n.icon)}<span>${esc(n.label)}</span></a>`).join("");
  document.getElementById("sideNav").innerHTML = side;
  // Barre du bas (mobile) : quatre destinations principales + « Plus » pour tout le reste.
  const inMore = !NAV.some((n) => n.tab && (n.id === active || (n.id === "quiz" && (active === "results" || active === "foyer"))));
  document.getElementById("tabBar").innerHTML = NAV.filter((n) => n.tab)
    .map((n) => `<a href="${n.href}" class="tab-item ${n.id === active || (n.id === "quiz" && (active === "results" || active === "foyer")) ? "active" : ""}" ${n.id === active ? 'aria-current="page"' : ""}>${icon(n.icon)}<span>${esc(n.short || n.label)}</span></a>`)
    .join("") + `<button type="button" class="tab-item ${inMore ? "active" : ""}" data-action="more" aria-haspopup="dialog">${icon("more")}<span>Plus</span></button>`;
  const dark = document.documentElement.dataset.theme === "dark" || (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
  document.getElementById("sideFoot").innerHTML = `
    <button type="button" class="nav-item" data-action="welcome">${icon("info")}<span>Présentation du site</span></button>
    <button type="button" class="nav-item" data-action="theme">${icon(dark ? "sun" : "moon")}<span>${dark ? "Thème clair" : "Thème sombre"}</span></button>
    <p class="side-note">Mise à jour des données : ${esc(model?.updatedAt ? new Date(model.updatedAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "—")}</p>`;
}

let lastRouteKey = "";
function render({ keepScroll = false } = {}) {
  if (!model) return;
  const { route, args, query } = parseHash();
  const def = ROUTES.find((r) => r.path === route) || ROUTES[0];
  renderNav(def.nav);
  let out;
  try {
    out = def.view.view(model, { args, query });
  } catch (err) {
    console.error(err);
    out = { title: "Erreur", html: `<div class="empty"><p>Cette page n’a pas pu s’afficher.</p><p class="muted">${esc(err.message)}</p><a class="btn" href="#/">Revenir à ma veille</a></div>` };
  }
  const routeKey = route + "/" + args.join("/");
  const y = window.scrollY;
  viewEl.innerHTML = String(out.html);
  document.title = (out.title ? out.title + " · " : "") + "CIVIK · Présidentielle 2027";
  out.mount?.(viewEl);
  markOverflow(viewEl);
  const anchor = decodeURIComponent(location.hash).split("#")[2];
  const target = anchor && /^[\w-]+$/.test(anchor) ? document.getElementById(anchor) : null;
  if (target) target.scrollIntoView();
  else if (keepScroll && routeKey === lastRouteKey) window.scrollTo(0, y);
  else {
    window.scrollTo(0, 0);
    if (lastRouteKey) viewEl.focus({ preventScroll: true });
  }
  lastRouteKey = routeKey;
}

// Onglets : bascule de panneau sans recharger la vue.
document.addEventListener("click", (e) => {
  const tab = e.target.closest("[data-tab]");
  if (!tab) return;
  const set = tab.closest("[data-tabset]");
  if (!set) return;
  rememberTab(set.dataset.tabset, tab.dataset.tab);
  set.querySelectorAll(":scope > .tablist [data-tab]").forEach((b) => {
    const on = b === tab;
    b.classList.toggle("on", on);
    b.setAttribute("aria-selected", on);
    b.tabIndex = on ? 0 : -1;
  });
  set.querySelectorAll(":scope > [data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== tab.dataset.tab));
  set.dispatchEvent(new CustomEvent("tabchange", { bubbles: true, detail: tab.dataset.tab }));
});

// Menu « Plus » (mobile) : toutes les pages, la présentation et le thème.
function openMore() {
  document.getElementById("moreSheet")?.remove();
  const active = (ROUTES.find((r) => r.path === parseHash().route) || ROUTES[0]).nav;
  const dark = document.documentElement.dataset.theme === "dark" || (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
  const dlg = document.createElement("dialog");
  dlg.id = "moreSheet";
  dlg.className = "sheet";
  dlg.setAttribute("aria-label", "Toutes les pages");
  dlg.innerHTML = `<div class="sheet-head"><strong>Toutes les pages</strong><button type="button" class="icon-btn" data-close aria-label="Fermer">${icon("close")}</button></div>
    <nav class="sheet-nav">${NAV.map((n) => `<a href="${n.href}" class="nav-item ${n.id === active ? "active" : ""}" ${n.id === active ? 'aria-current="page"' : ""}>${icon(n.icon)}<span>${esc(n.label)}</span></a>`).join("")}</nav>
    <div class="sheet-foot"><button type="button" class="nav-item" data-action="welcome">${icon("info")}<span>Présentation du site</span></button><button type="button" class="nav-item" data-action="theme">${icon(dark ? "sun" : "moon")}<span>${dark ? "Thème clair" : "Thème sombre"}</span></button></div>`;
  document.body.appendChild(dlg);
  const close = () => { dlg.close(); dlg.remove(); };
  dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest("[data-close], a, [data-action]")) setTimeout(close); });
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  dlg.showModal();
}

// Onglets qui débordent : un fondu sur le bord indique qu'on peut faire défiler, l'onglet actif reste visible.
function markOverflow(root) {
  root.querySelectorAll(".tablist, .choices-nav").forEach((el) => {
    const update = () => {
      el.classList.toggle("fade-end", el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
      el.classList.toggle("fade-start", el.scrollLeft > 4);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const on = el.querySelector('[aria-selected="true"], .on');
    if (on && el.scrollWidth > el.clientWidth) el.scrollLeft = Math.max(0, on.offsetLeft - 24);
  });
}

// Clavier dans une barre d'onglets : flèches, Début et Fin (motif ARIA « tabs »).
document.addEventListener("keydown", (e) => {
  const tab = e.target.closest?.('[role="tablist"] [role="tab"]');
  if (!tab || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
  const all = [...tab.parentNode.querySelectorAll('[role="tab"]')];
  const i = all.indexOf(tab);
  const next = e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + all.length) % all.length;
  e.preventDefault();
  all[next].focus();
  all[next].click();
});

// Pagination : change de page sans recharger, puis remonte au début du bloc paginé.
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-pg]");
  if (!b || b.disabled) return;
  const group = b.dataset.pg;
  setPage(group, Number(b.dataset.p));
  window.dispatchEvent(new Event("app:rerender"));
  const top = document.querySelector(`[data-paged="${CSS.escape(group)}"]`);
  if (top && top.getBoundingClientRect().top < 60) top.scrollIntoView({ block: "start" });
  document.querySelector(`[data-pg="${CSS.escape(group)}"][aria-current="page"]`)?.focus({ preventScroll: true });
});

// Actions communes à toutes les vues (suivre, garder un article, thème).
document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const { action, id } = btn.dataset;
  if (action === "follow") store.toggleFollow(id);
  else if (action === "save") store.toggleSaved(id);
  else if (action === "priority") store.togglePriority(id);
  else if (action === "welcome") openWelcome();
  else if (action === "transfer") openSend();
  else if (action === "more") openMore();
  else if (action === "theme") {
    const dark = document.documentElement.dataset.theme === "dark" || (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    store.setPref("theme", next);
    renderNav(parseHash().route);
    return;
  } else return;
  e.preventDefault();
});

// Une modification de l'état local redessine la vue courante sans perdre la position de lecture.
let pending = false;
onChange((what) => {
  if (what === "answers" && viewEl.querySelector("[data-live-quiz]")) return; // le questionnaire se met à jour lui-même
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    render({ keepScroll: true });
  });
});

window.addEventListener("hashchange", () => render());
window.addEventListener("app:rerender", () => render({ keepScroll: true }));

// Anciennes ancres de la version précédente (#quiz, #news…) redirigées vers les nouvelles pages.
const LEGACY = { quiz: "questionnaire", news: "actualite", candidates: "candidats", compare: "resultats", polls: "sondages", maps: "resultats", voter: "agenda", data: "donnees", dashboard: "" };
const legacy = location.hash.replace(/^#/, "");
if (legacy in LEGACY) history.replaceState(null, "", "#/" + LEGACY[legacy]);

loadData()
  .then((m) => {
    model = m;
    render();
    checkIncoming().then((shown) => { if (!shown) maybeWelcome(); });
    initNotify(m);
  })
  .catch((err) => {
    console.error(err);
    viewEl.innerHTML = `<div class="empty"><h2>Données indisponibles</h2><p>Le chargement a échoué (${esc(err.message)}). Vérifiez votre connexion puis rechargez la page.</p><button class="btn" onclick="location.reload()">Recharger</button></div>`;
  });

if ("serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("./service-worker.js", { updateViaCache: "none" }).catch(() => {});
}

// Vidéos : le lecteur (YouTube sans cookie, Dailymotion, Vimeo) n'est chargé qu'au clic.
document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-play]");
  if (!btn) return;
  e.preventDefault();
  const box = btn.closest(".nv");
  const src = btn.dataset.play;
  if (!box || !/^https:\/\/(www\.youtube-nocookie\.com\/embed\/|geo\.dailymotion\.com\/player\.html\?video=|player\.vimeo\.com\/video\/)/.test(src)) return;
  const frame = document.createElement("iframe");
  frame.src = src + (src.includes("?") ? "&" : "?") + "autoplay=1";
  frame.title = btn.dataset.title || "Vidéo";
  frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
  frame.allowFullscreen = true;
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  box.replaceChildren(frame);
  box.classList.add("playing");
});
