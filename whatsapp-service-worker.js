const whatsappCacheName = "whatsapp-pwa-v2";
const whatsappAppFiles = [
  "./",
  "./index.html",
  "./whatsapp-manifest.json",
  "./whatsapp-assets/whatsapp.css",
  "./whatsapp-assets/whatsapp.js",
  "./whatsapp-assets/whatsapp-supabase.js",
  "./whatsapp-assets/whatsapp-icon.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(whatsappCacheName).then((cache) => cache.addAll(whatsappAppFiles))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== whatsappCacheName).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  event.respondWith(
    fetch(event.request).then((response) => {
      if (response.ok && new URL(event.request.url).origin === self.location.origin) {
        const copy = response.clone();
        caches.open(whatsappCacheName).then((cache) => cache.put(event.request, copy));
      }
      return response;
    }).catch(() => caches.match(event.request).then((cached) => cached || caches.match("./index.html")))
  );
});
