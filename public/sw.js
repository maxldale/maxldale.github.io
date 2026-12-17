const STATIC_CACHE = 'maxldale-static-v1';
const OFFLINE_URL = '/offline.html';
const BYPASS_EXACT = ['/sw.js', '/verified-release.json'];
const BYPASS_PREFIX = ['/api', '/admin', '/auth', '/telemetry', '/cdn-cgi', '/.well-known'];
const STATIC_EXACT = new Set([
  OFFLINE_URL,
  '/manifest.webmanifest',
  '/favicon.svg',
  '/apple-touch-icon.png',
  '/icon-any-192.png',
  '/icon-any-512.png',
  '/icon-maskable-512.png',
]);
const STATIC_EXT = /\.(css|js|svg|png|webp|woff2)$/i;

function isBypassedPath(p) {
  if (BYPASS_EXACT.includes(p)) return true;
  return BYPASS_PREFIX.some((pre) => p === pre || p.startsWith(`${pre}/`));
}

function isStaticAsset(p) {
  return p.startsWith('/_astro/') || STATIC_EXACT.has(p) || STATIC_EXT.test(p);
}

function isCacheable(res) {
  if (!res || !res.ok || res.status !== 200 || res.redirected || res.type !== 'basic' || !res.headers) {
    return false;
  }
  if (res.headers.get('set-cookie')) return false;
  const cc = (res.headers.get('cache-control') || '').toLowerCase();
  if (/\b(no-store|private)\b/.test(cc)) return false;
  const vary = (res.headers.get('vary') || '').toLowerCase();
  if (vary.trim() === '*' || /(?:^|,)\s*(\*|authorization|cookie)\s*(?:,|$)/.test(vary)) {
    return false;
  }
  return true;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(STATIC_CACHE);
    const res = await fetch(OFFLINE_URL, { cache: 'no-store' });
    if (isCacheable(res)) await cache.put(OFFLINE_URL, res.clone());
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== STATIC_CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (!req || req.method !== 'GET') return;
  if (req.headers && (req.headers.get('authorization') || req.headers.get('cookie'))) return;
  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin || url.search !== '') return;
  if (isBypassedPath(url.pathname)) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(async () => {
        const cache = await caches.open(STATIC_CACHE);
        return (await cache.match(OFFLINE_URL)) || Response.error();
      }),
    );
    return;
  }

  if (isStaticAsset(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      const fresh = await fetch(req);
      if (isCacheable(fresh)) await cache.put(req, fresh.clone());
      return fresh;
    })());
  }
});
