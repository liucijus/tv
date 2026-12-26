// App files and the index: network first, cache when offline.
// Day files (data/<date>.json?v=<hash>): cache first, since the hash changes with the content.
const CACHE = "tv-programa-v1";
const SHELL = ["./", "style.css", "app.js", "time.js", "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png", "data/index.json"];
const isDay = (url) => /\/data\/\d{4}-\d\d-\d\d\.json$/.test(url.pathname);

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("tv-programa-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Forget day files that the current index no longer lists.
async function prune(cache, index) {
  const keep = new Set(index.days.map(({ d, v }) => `${d}.json?v=${v}`));
  for (const req of await cache.keys()) {
    const url = new URL(req.url);
    if (isDay(url) && !keep.has(url.pathname.split("/").pop() + url.search)) await cache.delete(req);
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (isDay(url)) {
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) await cache.put(req, res.clone());
      return res;
    }
    try {
      const res = await fetch(req, { cache: "no-cache" });
      if (res.ok) {
        const copy = res.clone();
        const pruning = url.pathname.endsWith("/data/index.json") ? res.clone().json().then((i) => prune(cache, i)) : null;
        e.waitUntil(Promise.all([cache.put(req, copy), pruning]));
      }
      return res;
    } catch (err) {
      const hit = await cache.match(req) || (req.mode === "navigate" && await cache.match("./"));
      if (hit) return hit;
      throw err;
    }
  })());
});
