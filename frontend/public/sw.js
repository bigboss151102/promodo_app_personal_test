/* Timer Traker Service Worker:
   - Network-first for HTML navigations so Vercel deployments always deliver fresh releases
   - Cache-first for Vite content-hashed static assets (/assets/*) and local icons/manifest
   - Never intercepts /api/* or cross-origin requests (YouTube, Unsplash, Google Fonts) */
const CACHE_NAME = 'timer-traker-v1';
const CORE_URLS = ['/', '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-maskable.svg'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(cache => cache.addAll(CORE_URLS))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // HTML navigations: network-first, fall back to cached shell when offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches
              .open(CACHE_NAME)
              .then(c => c.put('/', copy))
              .catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('/').then(r => r || caches.match('/index.html'))),
    );
    return;
  }

  // Content-hashed build assets & icons: cache-first, refresh cache on miss
  const isStatic = url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/') || url.pathname === '/manifest.webmanifest';
  if (!isStatic) return;

  event.respondWith(
    caches.match(request).then(
      cached =>
        cached ||
        fetch(request).then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches
              .open(CACHE_NAME)
              .then(c => c.put(request, copy))
              .catch(() => {});
          }
          return res;
        }),
    ),
  );
});
