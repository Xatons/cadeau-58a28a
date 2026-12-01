/* Service worker : toujours la version la plus récente (réseau d'abord),
   avec la dernière version vue en secours si pas de réseau. */
const CACHE = "avent-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req, { cache: "no-cache" })
      .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => { }); return res; })
      .catch(() => caches.match(req).then(r => r || Response.error()))
  );
});
