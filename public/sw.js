const CACHE_NAME = "liquid-glass-audio-player-v3";
const CACHE_PREFIX = "liquid-glass-audio-player-";
const CORE_ASSETS = [
  "./",
  "./index.html"
];
const STATIC_DESTINATIONS = new Set(["script", "style", "image", "font", "manifest"]);

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(CORE_ASSETS);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => (await caches.match("./index.html")) || Response.error())
    );
    return;
  }

  if (!STATIC_DESTINATIONS.has(request.destination)) return;

  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.status === 200 && response.type === "basic") {
        event.waitUntil(
          caches.open(CACHE_NAME)
            .then((cache) => cache.put(request, response.clone()))
            .catch((error) => console.error("Failed to cache static asset:", error))
        );
      }
      return response;
    } catch (error) {
      const cached = await caches.match(request);
      if (cached) return cached;
      throw error;
    }
  })());
});
