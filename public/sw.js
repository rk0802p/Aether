const CACHE_NAME = "aether-assets-__AETHER_CACHE_VERSION__";
const CACHEABLE_PREFIXES = ["/models/", "/wasm/", "/draco/", "/assets/"];
const PRECACHE_URLS = __AETHER_PRECACHE_URLS__;
const KEEP_ASSETS = new Set(
  PRECACHE_URLS.filter((u) => u.startsWith("/assets/")).concat([
    "/assets/product.glb",
  ]),
);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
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
            .filter((k) => k !== CACHE_NAME)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => caches.open(CACHE_NAME))
      .then((cache) =>
        cache.keys().then((requests) =>
          Promise.all(
            requests
              .filter((req) => {
                const url = new URL(req.url);
                if (!url.pathname.startsWith("/assets/")) return false;
                return !KEEP_ASSETS.has(url.pathname);
              })
              .map((req) => cache.delete(req)),
          ),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function notifyOfflineAssetMissing(pathname) {
  self.clients.matchAll({ includeUncontrolled: true }).then((clients) => {
    for (const client of clients) {
      client.postMessage({
        type: "AETHER_OFFLINE_ASSET_MISSING",
        url: pathname,
      });
    }
  });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigation requests: network-first, fall back to precached app shell.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() =>
        caches.open(CACHE_NAME).then((cache) => cache.match("/index.html")),
      ),
    );
    return;
  }

  const isPrecached = PRECACHE_URLS.includes(url.pathname);
  const isCacheableAsset = CACHEABLE_PREFIXES.some((prefix) =>
    url.pathname.startsWith(prefix),
  );
  if (!isPrecached && !isCacheableAsset) return;

  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            if (response.ok) {
              void cache.put(request, response.clone());
            }
            return response;
          })
          .catch((error) => {
            if (
              url.pathname.startsWith("/models/") ||
              url.pathname.startsWith("/wasm/")
            ) {
              notifyOfflineAssetMissing(url.pathname);
            }
            throw error;
          });
      }),
    ),
  );
});
