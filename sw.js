/* cache-first for the app; refreshes in the background */
const CACHE = "lnp-v3";
const CORE = ["./", "index.html", "assets/app.css", "assets/app.js", "assets/icon.svg", "manifest.webmanifest", "data/blivre-nt.json", "data/nvi-nt.json"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const req = e.request; if (req.method !== "GET") return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req).then(r => { if (r.ok && (r.type === "basic" || r.type === "cors")) c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
