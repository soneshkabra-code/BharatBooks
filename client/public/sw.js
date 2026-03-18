// BharatBooks Service Worker - v2.0
const CACHE_NAME = 'bharatbooks-v2';
const STATIC_ASSETS = [
  '/manifest.json',
  '/icon.svg',
];

// Install: cache only true static assets (no JS/CSS)
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

// Activate: immediately delete ALL old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Fetch strategy:
//   /api/*  and /uploads/* → always network (never cache)
//   *.js / *.css / *.jsx / *.ts / *.html / index → network-first (never serve stale code)
//   everything else (images, fonts, icons) → cache-first
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // 1. API & uploads — always live network
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/uploads/')) {
    event.respondWith(
      fetch(request).catch(() =>
        new Response('{"error":"Offline"}', { headers: { 'Content-Type': 'application/json' } })
      )
    );
    return;
  }

  // 2. JS / CSS / HTML — network-first, NEVER cache (so code updates always load fresh)
  const ext = url.pathname.split('.').pop().toLowerCase();
  if (['js', 'jsx', 'ts', 'tsx', 'css', 'html'].includes(ext) || url.pathname === '/' || url.pathname.endsWith('/')) {
    event.respondWith(
      fetch(request).catch(() => caches.match(request))
    );
    return;
  }

  // 3. Static assets (images, fonts, icons) — cache-first
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok && request.method === 'GET') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      }).catch(() => caches.match('/'));
    })
  );
});
