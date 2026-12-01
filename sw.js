/* Service worker : toujours la version la plus récente (réseau d'abord),
   avec la dernière version vue en secours si pas de réseau.
   Uniquement sur le site en ligne : jamais sur l'ordinateur (admin, tests),
   pour ne jamais servir une ancienne copie de l'admin ou des données. */
const CACHE = "avent-v2";
const LOCAL = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE || LOCAL) await caches.delete(k);
  if (LOCAL) { await self.registration.unregister(); return; }
  await self.clients.claim();
})()));
self.addEventListener("fetch", e => {
  const req = e.request;
  if (LOCAL || req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.includes("/api/") || /admin/.test(url.pathname)) return;
  e.respondWith(
    fetch(req, { cache: "no-cache" })
      .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => { }); return res; })
      .catch(() => caches.match(req).then(r => r || Response.error()))
  );
});
