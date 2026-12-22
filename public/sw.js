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

function swStep(ev, f, fb) {
  const p = typeof globalThis !== 'undefined' ? globalThis.MaxldaleSwCachePolicy : null;
  if (p && typeof p.tryStep === 'function') {
    const r = p.tryStep(p.INITIAL_STATE, ev, { ...p.defaultContext(), ...f });
    if (r && r.ok) return r.next;
  }
  return fb;
}
function isCacheable(res) {
  const ok_200_basic = Boolean(res && res.ok && res.status === 200 && !res.redirected && res.type === 'basic' && res.headers);
  const no_set_cookie = ok_200_basic && !res.headers.get('set-cookie');
  const cc = ok_200_basic ? (res.headers.get('cache-control') || '').toLowerCase() : '';
  const cc_cacheable = ok_200_basic && !/\b(no-store|private)\b/.test(cc);
  const vary = ok_200_basic ? (res.headers.get('vary') || '').toLowerCase() : '';
  const vary_safe = ok_200_basic && vary.trim() !== '*' && !/(?:^|,)\s*(\*|authorization|cookie)\s*(?:,|$)/.test(vary);
  return swStep('check_response', { ok_200_basic, no_set_cookie, cc_cacheable, vary_safe }, ok_200_basic && no_set_cookie && cc_cacheable && vary_safe ? 'cacheable' : 'reject') === 'cacheable';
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
  const is_get = Boolean(req && req.method === 'GET');
  const no_auth_hdr = !(req && req.headers && (req.headers.get('authorization') || req.headers.get('cookie')));
  let url = null;
  if (is_get && no_auth_hdr) { try { url = new URL(req.url); } catch { url = null; } }
  const same_origin = Boolean(url && url.origin === self.location.origin);
  const no_query = Boolean(url && url.search === '');
  const is_bypassed = Boolean(url && isBypassedPath(url.pathname));
  const is_navigate = Boolean(req && req.mode === 'navigate');
  const is_static = Boolean(url && isStaticAsset(url.pathname));
  const fb = !is_get ? 'network_only' : (!no_auth_hdr || !same_origin || !no_query || is_bypassed) ? 'bypass' : is_navigate ? 'nav_net_first' : is_static ? 'static_cache_first' : 'network_only';
  const action = swStep('classify_req', { is_get, no_auth_hdr, same_origin, no_query, is_bypassed, is_navigate, is_static }, fb);
  if (action === 'nav_net_first') {
    event.respondWith(
      fetch(req).catch(async () => {
        const cache = await caches.open(STATIC_CACHE);
        return (await cache.match(OFFLINE_URL)) || Response.error();
      }),
    );
  } else if (action === 'static_cache_first') {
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
