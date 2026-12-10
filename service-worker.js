// Service worker CIVIK : le réseau d'abord pour tout le site (pages, code, données), le cache seulement
// hors connexion. Une mise à jour publiée sur GitHub Pages est donc visible dès la visite suivante,
// sans numéro de version à incrémenter. Les portraits externes sont gardés en cache (ils changent rarement).
const VERSION = "civik-v13-2026-12-10";
const SHELL_CACHE = "barometre-presidentielle-2027-" + VERSION;
const IMAGE_CACHE = "barometre-presidentielle-2027-images-v1";
const SHELL = [
  "./",
  "./index.html",
  "./app/styles.css",
  "./app/main.js",
  "./app/util.js",
  "./app/store.js",
  "./app/data.js",
  "./app/match.js",
  "./app/personalize.js",
  "./app/components.js",
  "./app/icons.js",
  "./app/views/home.js",
  "./app/views/news.js",
  "./app/views/polls.js",
  "./app/views/candidates.js",
  "./app/views/candidate.js",
  "./app/views/quiz.js",
  "./app/views/results.js",
  "./app/views/topic.js",
  "./app/views/agenda.js",
  "./app/views/settings.js",
  "./app/views/method.js",
  "./app/views/foyer.js",
  "./app/foyer.js",
  "./app/media.js",
  "./app/welcome.js",
  "./app/transfer.js",
  "./app/notify.js",
  "./app/views/compare.js",
  "./app/foyer-calc.js",
  "./data/foyer.json",
  "./data/questionnaire.json",
  "./data/referentiel.json",
  "./data/actualites.json",
  "./data/calendrier.json",
  "./data/implications.json",
  "./manifest.webmanifest",
  "./assets/marque/civik.svg",
  "./assets/marque/civik-blanc.svg",
  "./assets/marque/favicon-32.png?v=3",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL.map((p) => new Request(p, { cache: "reload" }))))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("barometre-presidentielle-2027-") && k !== SHELL_CACHE && k !== IMAGE_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // Images externes et vignettes locales (medias/, nom unique par image) : cache d'abord.
  const localThumb = url.origin === self.location.origin && /\/medias\/[\w-]+\.webp$/.test(url.pathname);
  if (request.destination === "image" && ((url.protocol === "https:" && url.origin !== self.location.origin) || localThumb)) {
    event.respondWith(
      caches.open(IMAGE_CACHE).then(async (cache) => {
        const hit = await cache.match(request);
        if (hit) return hit;
        try {
          const res = await fetch(request);
          if (res && (res.ok || res.type === "opaque")) {
            cache.put(request, res.clone());
            const keys = await cache.keys();
            if (keys.length > 150) cache.delete(keys[0]);
          }
          return res;
        } catch {
          return Response.error();
        }
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(request, { cache: "no-cache" })
      .then((res) => {
        if (res && res.ok && !url.search.includes("nocache")) {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
        }
        return res;
      })
      .catch(async () => {
        const hit = await caches.match(request, { ignoreSearch: request.mode === "navigate" });
        if (hit) return hit;
        if (request.mode === "navigate") return (await caches.match("./index.html")) || Response.error();
        return Response.error();
      })
  );
});

// ---------- Veille : notifications facultatives (voir app/notify.js) ----------
// Aucun serveur d'envoi : le service worker compare lui-même les données publiées avec ce que la page a déjà montré.
const STATE_CACHE = "civik-veille-etat";
const STATE_URL = new URL("./__veille-etat.json", self.registration.scope).href;
const newsKey = (u) => String(u || "").replace(/[?#].*$/, "").replace(/\/$/, "");
const pollKey = (p) => `${p.institute || ""}|${p.publication_date || p.date || ""}`;

async function veille() {
  const cache = await caches.open(STATE_CACHE);
  const st = await cache.match(STATE_URL).then((r) => r && r.json()).catch(() => null);
  if (!st || !st.on || Notification.permission !== "granted") return;
  const get = (f) => fetch(new URL(f, self.registration.scope), { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [act, ref] = await Promise.all([get("./data/actualites.json"), get("./data/referentiel.json")]);
  if (!act && !ref) return;
  const followed = new Set(st.followed || []);
  const names = new Map((ref?.candidates || []).map((c) => [c.id, c.name]));
  const seenNews = new Set(st.news || []);
  const seenPolls = new Set(st.polls || []);
  const news = [...(act?.items || []), ...(ref?.news || [])].filter((n) => n && n.url && n.title);
  const freshNews = [];
  for (const n of news) {
    const k = newsKey(n.url);
    if (seenNews.has(k)) continue;
    seenNews.add(k);
    // Avec des personnalités suivies : seulement les articles qui les citent.
    if (!followed.size || (n.candidate_ids || []).some((id) => followed.has(id))) freshNews.push(n);
  }
  const freshPolls = new Map();
  for (const p of ref?.polls || []) {
    const k = pollKey(p);
    if (!seenPolls.has(k)) { seenPolls.add(k); freshPolls.set(k, p); }
  }
  await cache.put(STATE_URL, new Response(JSON.stringify({ ...st, news: [...seenNews].slice(-600), polls: [...seenPolls].slice(-300), checked: new Date().toISOString() }), { headers: { "content-type": "application/json" } }));
  if (!freshNews.length && !freshPolls.size) return;
  const lines = [];
  if (freshPolls.size) lines.push(`${freshPolls.size > 1 ? freshPolls.size + " nouveaux sondages" : "Nouveau sondage"} : ${[...new Set([...freshPolls.values()].map((p) => p.institute))].join(", ")}`);
  if (freshNews.length) {
    const who = [...new Set(freshNews.flatMap((n) => (n.candidate_ids || []).filter((id) => followed.has(id)).map((id) => names.get(id) || id)))].slice(0, 3);
    lines.push(freshNews.length === 1 ? freshNews[0].title : `${freshNews.length} nouveaux articles${who.length ? " sur " + who.join(", ") : ""}`);
  }
  await self.registration.showNotification("Civik : du nouveau dans votre veille", {
    body: lines.join("\n"),
    icon: "./assets/marque/icon-192.png",
    badge: "./assets/marque/favicon-32.png",
    tag: "civik-veille",
    data: { url: freshPolls.size && !freshNews.length ? "./#/sondages" : "./#/" },
  });
}

self.addEventListener("periodicsync", (event) => {
  if (event.tag === "civik-veille") event.waitUntil(veille());
});
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "veille") event.waitUntil(veille());
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "./#/", self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.startsWith(self.registration.scope));
      if (open) return open.navigate(url).then((c) => (c || open).focus()).catch(() => open.focus());
      return self.clients.openWindow(url);
    })
  );
});
