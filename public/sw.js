const CACHE_NAME = "aether-assets-__AETHER_CACHE_VERSION__";
const CACHEABLE_PREFIXES = ["/models/", "/wasm/", "/draco/", "/assets/"];

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isCacheableAsset = CACHEABLE_PREFIXES.some((prefix) =>
    url.pathname.startsWith(prefix),
  );
  if (!isCacheableAsset) return;

  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            void cache.put(request, response.clone());
          }
          return response;
        });
      }),
    ),
  );
});
