// Minimal offline support: network-first for pages, cache-first for built static assets.
// No personal data is cached; /admin is never cached.
const CACHE = "jm-v2";
const OFFLINE = "/offline.html";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, "/icon.svg"])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("jm-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
async function fetchAndStore(request) {
  const response = await fetch(request);
  if (response.ok && !response.redirected && !response.headers.get("cache-control")?.includes("no-store")) {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin ||
      url.pathname.startsWith("/admin") || url.pathname.startsWith("/api/")) return;
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(caches.match(request).then((hit) => hit || fetchAndStore(request)));
  } else if (request.mode === "navigate") {
    event.respondWith(fetchAndStore(request).catch(async () =>
      (await caches.match(request)) || (await caches.match(OFFLINE)) || Response.error()
    ));
  }
});
