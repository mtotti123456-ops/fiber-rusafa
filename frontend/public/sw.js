const SHELL_CACHE = "fiber-shell-v3";
const TILE_CACHE = "fiber-tiles-v1";
const DATA_CACHE = "fiber-data-v1";
const KEEP = [SHELL_CACHE, TILE_CACHE, DATA_CACHE];
const MAX_TILES = 6000;
const TILE_HOSTS = ["tile.openstreetmap.org", "server.arcgisonline.com"];
const SHELL = ["/", "/manifest.json", "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png", "/favicon-32.png"];
let puts = 0;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

async function trimTiles(cache) {
  const keys = await cache.keys();
  if (keys.length > MAX_TILES) await Promise.all(keys.slice(0, keys.length - MAX_TILES).map((k) => cache.delete(k)));
}

async function tileFirst(request) {
  const cache = await caches.open(TILE_CACHE);
  const cached = await cache.match(request.url);
  if (cached) return cached;
  try {
    const res = await fetch(new Request(request.url, { mode: "cors", credentials: "omit" }));
    if (res.ok) {
      await cache.put(request.url, res.clone());
      if (++puts % 100 === 0) trimTiles(cache);
    }
    return res;
  } catch (err) {
    return fetch(request);
  }
}

async function networkFirst(request, key, cacheName = SHELL_CACHE) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(key || request, res.clone());
    return res;
  } catch (err) {
    return (await cache.match(key || request)) || Response.error();
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (TILE_HOSTS.some((h) => url.hostname.endsWith(h))) {
    e.respondWith(tileFirst(req));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (/^\/api\/cabinets\/[^/]+\/full$/.test(url.pathname)) {
    e.respondWith(networkFirst(req, undefined, DATA_CACHE));
    return;
  }
  if (url.pathname.startsWith("/api")) return;
  if (req.mode === "navigate") e.respondWith(networkFirst(req, "/"));
  else if (url.pathname.startsWith("/static/") || SHELL.includes(url.pathname)) e.respondWith(networkFirst(req));
});
