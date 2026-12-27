// MyBirr Service Worker
// SECURITY GUARANTEE: Personal pages, API/RSC responses, and form submissions
// are NEVER cached. Only static public shell assets and the offline fallback are cached.
const CACHE_NAME = 'mybirr-static-v1';
const PRECACHE_URLS = [
  '/offline.html',
  '/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
  '/icons/apple-touch-icon.png',
];

const STATIC_PREFIXES = ['/_next/static/', '/icons/'];
const STATIC_EXACT = new Set(['/offline.html', '/icon.svg', '/manifest.webmanifest']);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isStaticAsset(url) {
  if (url.origin !== self.location.origin) return false;
  if (STATIC_EXACT.has(url.pathname)) return true;
  return STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // Never intercept non-GET requests (Server Actions, form POSTs, etc.)
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Never touch cross-origin requests (e.g., Supabase)
  if (url.origin !== self.location.origin) return;

  // Never cache RSC / Next data / API requests
  if (
    req.headers.get('RSC') === '1' ||
    req.headers.get('Next-Router-State-Tree') ||
    url.searchParams.has('_rsc') ||
    url.pathname.endsWith('/export') ||
    url.pathname.startsWith('/auth/')
  ) {
    return;
  }

  // Navigation requests (all personal pages and auth pages): NETWORK ONLY.
  // If offline, show the static offline fallback page containing zero personal data.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.match('/offline.html'))
    );
    return;
  }

  // Static public assets only (versioned JS/CSS bundles and icons)
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        });
      })
    );
  }
});
