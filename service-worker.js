const CACHE_NAME = "mone-cache-v9";
const ASSETS = [
  "./",
  "./index.html",
  "./register.html",
  "./dashboard.html",
  "./style.css",
  "./app.js",
  "./logo.png",
  "./manifest.webmanifest"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.map((k) => (k === CACHE_NAME ? null : caches.delete(k))))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // No tocar cross-origin (Apps Script)
  if (url.origin !== self.location.origin) {
    event.respondWith(fetch(req).catch(() =>
      new Response(JSON.stringify({ ok:false, error:"Network error" }), {
        status:503, headers:{ "Content-Type":"application/json" }
      })
    ));
    return;
  }

  // Assets: cache-first
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((resp) => {
        if (resp && resp.ok) {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return resp;
      }).catch(() => new Response("Offline", {status:503}));
    })
  );
});
