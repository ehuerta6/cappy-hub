// Cappy Hub minimal Service Worker (#400).
// Security invariant: never cache authenticated HTML, Supabase data, API
// responses, or RSC payloads. Only pre-cache the static, self-contained
// /offline.html fallback with credentials omitted so navigation requests
// fail gracefully when offline.
// #404 extends this same Service Worker with `push` and `notificationclick`.

const OFFLINE_CACHE_PREFIX = "cappy-hub-offline-";
const OFFLINE_CACHE = `${OFFLINE_CACHE_PREFIX}v2`;
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      .then((cache) =>
        cache.add(
          new Request(OFFLINE_URL, { cache: "reload", credentials: "omit" }),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key.startsWith(OFFLINE_CACHE_PREFIX) && key !== OFFLINE_CACHE,
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || request.mode !== "navigate") {
    return;
  }

  event.respondWith(
    fetch(request).catch(async () => {
      const cache = await caches.open(OFFLINE_CACHE);
      const cached = await cache.match(OFFLINE_URL);
      return (
        cached ||
        new Response("You are offline. Reconnect and reload Cappy Hub.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        })
      );
    }),
  );
});
