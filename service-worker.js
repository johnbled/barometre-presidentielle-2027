// Service worker CIVIK : le réseau d'abord pour tout le site (pages, code, données), le cache seulement
// hors connexion. Une mise à jour publiée sur GitHub Pages est donc visible dès la visite suivante,
// sans numéro de version à incrémenter. Les portraits externes sont gardés en cache (ils changent rarement).
const VERSION = "civik-v7-2026-12-10";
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
  "./app/views/foyer.js",
  "./app/foyer.js",
  "./app/media.js",
  "./app/welcome.js",
  "./app/transfer.js",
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
