// Notifications facultatives, sans compte ni serveur d'envoi.
// La page tient à jour, dans le cache du navigateur, ce que vous avez déjà vu et les personnalités suivies.
// Le service worker compare ensuite avec les données publiées :
//  - en arrière-plan, une fois par jour environ, si le navigateur le permet (site installé, Chrome ou Edge) ;
//  - sinon, toutes les deux heures tant qu'un onglet Civik reste ouvert.
import { store, onChange } from "./store.js";

export const STATE_CACHE = "civik-veille-etat";
export const STATE_URL = "./__veille-etat.json";
const TAG = "civik-veille";
const EVERY = 2 * 3600 * 1000;

export const newsKey = (u) => String(u || "").replace(/[?#].*$/, "").replace(/\/$/, "");
export const pollKey = (p) => `${p.institute || ""}|${p.publication_date || p.date || ""}`;

export function supported() {
  return "Notification" in window && "serviceWorker" in navigator && window.isSecureContext;
}
export const enabled = () => supported() && store.prefs.notify === true && Notification.permission === "granted";

/** Ce qui change selon l'appareil : alerte en arrière-plan ou seulement onglet ouvert. */
export async function capability() {
  if (!supported()) return "none";
  const reg = await navigator.serviceWorker.ready.catch(() => null);
  if (!reg || !("periodicSync" in reg)) return "open-tab";
  try {
    const st = await navigator.permissions.query({ name: "periodic-background-sync" });
    return st.state === "granted" ? "background" : "open-tab";
  } catch {
    return "open-tab";
  }
}

/** Enregistre « déjà vu » : tout ce que la page affiche maintenant ne fera pas l'objet d'une alerte. */
export async function saveState(model, extra = {}) {
  if (!supported()) return;
  const cache = await caches.open(STATE_CACHE);
  const old = await cache.match(STATE_URL).then((r) => r?.json()).catch(() => null);
  const news = new Set([...(old?.news || []), ...model.news.map((n) => newsKey(n.url))]);
  const polls = new Set([...(old?.polls || []), ...model.polls.map(pollKey)]);
  const state = {
    on: store.prefs.notify === true,
    followed: store.followed(),
    news: [...news].slice(-600),
    polls: [...polls].slice(-300),
    updated: new Date().toISOString(),
    ...extra,
  };
  await cache.put(STATE_URL, new Response(JSON.stringify(state), { headers: { "content-type": "application/json" } }));
}

export async function enable(model) {
  if (!supported()) return { ok: false, reason: "unsupported" };
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return { ok: false, reason: perm };
  store.setPref("notify", true);
  await saveState(model);
  const reg = await navigator.serviceWorker.ready;
  if ("periodicSync" in reg) {
    try { await reg.periodicSync.register(TAG, { minInterval: 12 * 3600 * 1000 }); } catch { /* non autorisé : onglet ouvert seulement */ }
  }
  startTimer();
  return { ok: true };
}

export async function disable(model) {
  store.setPref("notify", false);
  await saveState(model);
  const reg = await navigator.serviceWorker?.ready.catch(() => null);
  try { await reg?.periodicSync?.unregister(TAG); } catch { /* rien */ }
  clearInterval(timer);
}

export async function test() {
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification("Civik : notifications activées", {
    body: "Vous recevrez une alerte pour les nouveaux sondages et les articles sur vos personnalités suivies.",
    icon: "./assets/marque/icon-192.png",
    badge: "./assets/marque/favicon-32.png",
    tag: TAG + "-test",
    data: { url: "./#/" },
  });
}

let timer = 0;
function startTimer() {
  clearInterval(timer);
  timer = setInterval(() => {
    if (!enabled()) return clearInterval(timer);
    navigator.serviceWorker.controller?.postMessage({ type: "veille" });
  }, EVERY);
}

/** Au chargement : met à jour « déjà vu » et relance la veille de l'onglet ouvert. */
export function initNotify(model) {
  if (!supported()) return;
  saveState(model).catch(() => {});
  if (enabled()) startTimer();
  onChange((what) => { if (what === "follow") saveState(model).catch(() => {}); });
}
