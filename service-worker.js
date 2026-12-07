const CACHE_NAME = "barometre-presidentielle-2027-v55";
const IMAGE_CACHE = "barometre-presidentielle-2027-images-v1";
const APP_SHELL = [
  "./index.html",
  "./barometre_preferences_presidentielle_2027_v2_2.html",
  "./manifest.webmanifest",
  "./assets/marque/prisme-192.png",
  "./assets/marque/civik-blanc.svg",
  "./assets/marque/favicon-32.png",
  "./data/referentiel.json",
  "./data/actualites.json",
  "./news-feed.js",
  "./news-feed.css",
  "./js/compagnon.js",
  "./css/compagnon.css",
  "./data/calendrier.json",
  "./js/profil.js",
  "./css/profil.css",
  "./data/foyer.json",
  "./js/transfert.js",
  "./css/transfert.css",
  "./js/vendor/qrcode.js",
  "./js/parcours.js",
  "./css/parcours.css",
  "./js/tableau.js",
  "./css/tableau.css",
  "./js/dates.js",
  "./js/mobile-tabs.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // « reload » contourne le cache HTTP du navigateur (GitHub Pages sert les fichiers avec max-age=600) :
      // sinon une mise à jour pouvait réinstaller l'ancienne version pendant dix minutes.
      .then((cache) => cache.addAll(APP_SHELL.map((path) => new Request(path, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith("barometre-presidentielle-2027-") && key !== CACHE_NAME && key !== IMAGE_CACHE)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Cache public HTTPS images already viewed, including portraits hosted off-site.
  // This image cache survives application-shell updates.
  const isExternalImage = request.destination === "image"
    && url.protocol === "https:"
    && url.origin !== self.location.origin;

  if (isExternalImage) {
    event.respondWith(
      caches.open(IMAGE_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const response = await fetch(request);
          if (response && (response.ok || response.type === "opaque")) {
            await cache.put(request, response.clone());
            const keys = await cache.keys();
            if (keys.length > 120) await cache.delete(keys[0]);
          }
          return response;
        } catch (error) {
          return Response.error();
        }
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  const isReference = ["/manifest.webmanifest", "/data/referentiel.json", "/data/actualites.json", "/news-feed.js", "/news-feed.css", "/data/implications.json", "/js/implications.js", "/css/implications.css", "/data/calendrier.json", "/js/compagnon.js", "/css/compagnon.css", "/data/foyer.json", "/js/profil.js", "/css/profil.css", "/js/tableau.js", "/css/tableau.css"].some((path) => url.pathname.endsWith(path));
  const isNavigation = request.mode === "navigate";

  if (isReference || isNavigation) {
    event.respondWith(
      // « no-cache » : toujours revalider auprès du serveur, pour ne pas servir une page périmée du cache HTTP.
      fetch(request, { cache: "no-cache" })
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          if (isNavigation) {
            return (await caches.match("./barometre_preferences_presidentielle_2027_v2_2.html"))
              || (await caches.match("./index.html"));
          }
          return Response.error();
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});