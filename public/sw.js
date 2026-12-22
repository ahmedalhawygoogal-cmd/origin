/* Origin PWA service worker — minimal, safe.
   Caches /_next/static/*, /icons/*, and the standalone /offline.html fallback.
   API, auth, and Supabase requests remain strictly network-only. */
const CACHE = "origin-static-v7";
const OFFLINE_URL = "/offline.html";
const OFFLINE_EMBLEM_URL = "/assets/aistudio/origin-emblem-256.webp";
const ICON_URLS = [
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];
const PRECACHE_URLS = [OFFLINE_URL, OFFLINE_EMBLEM_URL, ...ICON_URLS];
const STATIC_PREFIXES = ["/_next/static/", "/icons/", "/icon-"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(PRECACHE_URLS).catch(() => {});
      self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

function isStaticAsset(url) {
  return (
    url.pathname === OFFLINE_EMBLEM_URL ||
    STATIC_PREFIXES.some((p) => url.pathname.startsWith(p))
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Never cache API, auth, or Supabase requests.
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth") ||
    url.hostname.includes("supabase")
  ) {
    return; // network only
  }

  // Navigation requests: network first, standalone offline screen on failure.
  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          return await fetch(req);
        } catch {
          const cache = await caches.open(CACHE);
          return (await cache.match(OFFLINE_URL)) || Response.error();
        }
      })()
    );
    return;
  }

  if (!isStaticAsset(url)) {
    return; // network only (dynamic data/assets)
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(req);
      if (cached) return cached;
      try {
        const res = await fetch(req);
        if (res && res.status === 200 && res.type === "basic") {
          cache.put(req, res.clone());
        }
        return res;
      } catch {
        return cached || Response.error();
      }
    })()
  );
});
