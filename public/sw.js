// PanelForge PWA service worker.
// Strategy: network-first for pages and API (never cache authenticated data),
// cache-first only for static Next.js assets, the icon and local gateway logos.
const CACHE = "panelforge-static-v2";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(["/icon.svg"])).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET") return;
  if (url.pathname.startsWith("/api/")) return; // never cache API/auth data
  const isStatic = url.pathname.startsWith("/_next/static/") || url.pathname === "/icon.svg"
    || url.pathname.startsWith("/gateways/");
  if (isStatic) {
    event.respondWith(
      caches.match(event.request).then((hit) => hit || fetch(event.request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        return res;
      }))
    );
    return;
  }
  // Pages: network-first, offline fallback message.
  event.respondWith(
    fetch(event.request).catch(() =>
      new Response(
        "<!doctype html><title>Offline</title><body style='font-family:system-ui;padding:32px'><h1>You are offline</h1><p>Reconnect and reload. Your balance and orders are safe on the server.</p></body>",
        { headers: { "content-type": "text/html" } }
      )
    )
  );
});
