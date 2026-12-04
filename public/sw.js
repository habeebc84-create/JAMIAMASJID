// Offline shell for public visitors. Never replay a saved prayer timetable,
// donation page, signed gallery URL, or any administrative page.
const CACHE = "jamia-masjid-shell-v2";
const OFFLINE = "/offline.html";
const OWNED_CACHE = /^(?:jamia-masjid-shell-v\d+|jm-v1)$/;
const PUBLIC_PATH = /^\/(?:en|te|ur|ar)(?:\/|$)/;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(OFFLINE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((name) => name !== CACHE && OWNED_CACHE.test(name)).map((name) => caches.delete(name))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate" && (url.pathname === "/" || PUBLIC_PATH.test(url.pathname))) {
    event.respondWith(fetch(request, { cache: "no-store" }).catch(async () => {
      const fallback = await caches.match(OFFLINE, { cacheName: CACHE });
      return fallback ?? new Response("You are offline. Reconnect and try again.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }));
  }
});
