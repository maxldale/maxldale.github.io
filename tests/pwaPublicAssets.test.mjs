import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { inflateSync } from 'node:zlib';

const SITE_ROOT = fileURLToPath(new URL('..', import.meta.url));
const PUBLIC_DIR = join(SITE_ROOT, 'public');
const DIST_DIR = join(SITE_ROOT, 'dist');
const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function parsePng(buf) {
  assert.equal(buf.subarray(0, 8).equals(PNG_SIG), true, 'invalid PNG signature');
  const chunks = [];
  let offset = 8;
  let ihdr = null;
  const idatParts = [];
  while (offset < buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + length);
    chunks.push(type);
    if (type === 'IHDR') ihdr = data;
    if (type === 'IDAT') idatParts.push(data);
    offset += 12 + length;
  }
  assert.ok(ihdr && ihdr.length === 13, 'missing or invalid IHDR');
  const width = ihdr.readUInt32BE(0);
  const height = ihdr.readUInt32BE(4);
  const bitDepth = ihdr[8];
  const colorType = ihdr[9];
  const raw = inflateSync(Buffer.concat(idatParts));
  const stride = width * 3;
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    assert.equal(filter, 0, 'expected filter type None for deterministic RGB PNG');
    raw.copy(pixels, y * stride, y * (stride + 1) + 1, (y + 1) * (stride + 1));
  }
  return { width, height, bitDepth, colorType, chunks, pixels };
}

function hexLuminance(hex) {
  const clean = hex.replace('#', '');
  const parts = [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16) / 255);
  const lin = parts.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrastRatio(a, b) {
  const l1 = hexLuminance(a);
  const l2 = hexLuminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function parseHeadersBlocks(raw) {
  const blocks = new Map();
  let cur = null;
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (!line.startsWith(' ')) {
      cur = [];
      blocks.set(trimmed, cur);
    } else if (cur) {
      cur.push(trimmed);
    }
  }
  return blocks;
}

function makeHeaders(entries = {}) {
  const map = new Map(Object.entries(entries).map(([k, v]) => [k.toLowerCase(), String(v)]));
  return {
    get: (k) => map.get(String(k).toLowerCase()) ?? null,
    has: (k) => map.has(String(k).toLowerCase()),
  };
}

function makeResponse(body, opts = {}) {
  const status = opts.status ?? 200;
  const res = {
    body,
    status,
    ok: status >= 200 && status < 300,
    redirected: Boolean(opts.redirected),
    type: opts.type ?? 'basic',
    headers: makeHeaders(opts.headers ?? {}),
    clone() {
      return makeResponse(body, opts);
    },
  };
  return res;
}

function createSwHarness(fetchImpl) {
  const listeners = new Map();
  const store = new Map();
  let skipped = false;
  let claimed = false;

  const caches = {
    async open(name) {
      if (!store.has(name)) store.set(name, new Map());
      const bucket = store.get(name);
      return {
        async put(req, res) {
          const key = typeof req === 'string' ? req : req.url;
          bucket.set(key, res);
        },
        async match(req) {
          const key = typeof req === 'string' ? req : req.url;
          return bucket.get(key) ?? undefined;
        },
      };
    },
    async keys() {
      return [...store.keys()];
    },
    async delete(name) {
      return store.delete(name);
    },
  };

  const self = {
    location: { origin: 'https://maxldale.com' },
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
    async skipWaiting() {
      skipped = true;
    },
    clients: {
      async claim() {
        claimed = true;
      },
    },
  };

  const ctx = {
    self,
    caches,
    URL,
    fetch: fetchImpl,
    Response: { error: () => ({ status: 0, ok: false, type: 'error' }) },
  };
  const src = readFileSync(join(PUBLIC_DIR, 'sw.js'), 'utf8');
  vm.runInNewContext(src, ctx, { filename: 'sw.js' });

  return {
    store,
    listeners,
    isSkipped: () => skipped,
    isClaimed: () => claimed,
    async dispatchLifecycle(type) {
      let pending = Promise.resolve();
      listeners.get(type)({ waitUntil: (p) => { pending = p; } });
      await pending;
    },
    async dispatchFetch(req) {
      let handled = false;
      let promise = null;
      listeners.get('fetch')({
        request: req,
        respondWith(p) {
          handled = true;
          promise = Promise.resolve(p);
        },
      });
      return { handled, response: handled ? await promise : null };
    },
  };
}

test('PWA PNG icons are opaque metadata-stripped RGB with centered mark and safe maskable zone', () => {
  const expected = [
    ['apple-touch-icon.png', 180, 180],
    ['icon-any-192.png', 192, 192],
    ['icon-any-512.png', 512, 512],
    ['icon-maskable-512.png', 512, 512],
  ];

  for (const [name, width, height] of expected) {
    const pubBuf = readFileSync(join(PUBLIC_DIR, name));
    const distBuf = readFileSync(join(DIST_DIR, name));
    assert.equal(distBuf.equals(pubBuf), true, `${name} in dist/ must match public/`);

    const parsed = parsePng(pubBuf);
    assert.equal(parsed.width, width, `${name} width`);
    assert.equal(parsed.height, height, `${name} height`);
    assert.equal(parsed.bitDepth, 8, `${name} bitDepth`);
    assert.equal(parsed.colorType, 2, `${name} must be opaque RGB (colorType 2)`);
    assert.deepEqual(parsed.chunks, ['IHDR', 'IDAT', 'IEND'], `${name} must have zero metadata chunks`);

    let inkPixels = 0;
    let amberPixels = 0;
    const cx = width / 2;
    const cy = height / 2;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 3;
        const r = parsed.pixels[idx];
        const g = parsed.pixels[idx + 1];
        const b = parsed.pixels[idx + 2];
        if (r > 200 && g > 200 && b > 190) inkPixels += 1;
        if (r > 190 && g > 130 && b < 110) amberPixels += 1;
        if (name === 'icon-maskable-512.png' && Math.hypot(x - cx, y - cy) >= 186) {
          assert.deepEqual(
            [r, g, b],
            [16, 16, 18],
            `maskable pixel (${x},${y}) outside r>=186 must be exact #101012`,
          );
        }
      }
    }
    assert.ok(inkPixels > 20, `${name} must contain visible monogram pixels`);
    assert.ok(amberPixels > 10, `${name} must contain visible amber accent pixels`);
  }
});

test('manifest.webmanifest is valid Ring-3 public JSON referencing existing icons', () => {
  const pubRaw = readFileSync(join(PUBLIC_DIR, 'manifest.webmanifest'), 'utf8');
  const distRaw = readFileSync(join(DIST_DIR, 'manifest.webmanifest'), 'utf8');
  assert.equal(distRaw, pubRaw);
  assert.equal(/\b00[0-9]\b/.test(pubRaw), false, 'no internal repo prefixes');

  const manifest = JSON.parse(pubRaw);
  assert.equal(manifest.name, 'Maxl Dale');
  assert.equal(manifest.short_name, 'Maxl Dale');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.theme_color, '#101012');
  assert.equal(manifest.background_color, '#101012');
  assert.equal(manifest.icons.length, 3);

  for (const icon of manifest.icons) {
    const rel = icon.src.replace(/^\//, '');
    assert.equal(icon.type, 'image/png');
    assert.ok(existsSync(join(PUBLIC_DIR, rel)), `missing ${rel} in public/`);
    assert.ok(existsSync(join(DIST_DIR, rel)), `missing ${rel} in dist/`);
  }
  assert.deepEqual(
    manifest.icons.map((i) => [i.src, i.sizes, i.purpose]),
    [
      ['/icon-any-192.png', '192x192', 'any'],
      ['/icon-any-512.png', '512x512', 'any'],
      ['/icon-maskable-512.png', '512x512', 'maskable'],
    ],
  );
});

test('offline.html enforces zero-script, safe-area, 44px tap target, AAA contrast, and public footer', () => {
  const html = readFileSync(join(PUBLIC_DIR, 'offline.html'), 'utf8');
  const distHtml = readFileSync(join(DIST_DIR, 'offline.html'), 'utf8');
  assert.equal(distHtml, html);

  assert.equal(/<script\b/i.test(html), false, 'offline.html must contain zero <script> tags');
  assert.equal(/\son[a-z]+\s*=/i.test(html), false, 'offline.html must contain zero inline event handlers');
  assert.ok(html.includes('viewport-fit=cover'));
  assert.ok(html.includes('env(safe-area-inset-'));
  assert.ok(html.includes('min-height: 44px'));
  assert.ok(html.includes('min-width: 44px'));
  assert.ok(html.includes('<meta name="robots" content="noindex, nofollow"'));
  assert.ok(html.includes('@media (prefers-contrast: more)'));
  assert.ok(html.includes('@media (forced-colors: active)'));
  assert.ok(html.includes('@media (prefers-reduced-motion: reduce)'));
  assert.ok(html.includes('<footer>© 2026 aThousandCarets, LLC. All rights reserved.</footer>'));
  assert.equal(/Proprietary & Confidential/i.test(html), false);

  assert.ok(contrastRatio('#efece6', '#16161a') >= 7.0);
  assert.ok(contrastRatio('#c8c2b9', '#16161a') >= 7.0);
  assert.ok(contrastRatio('#d99b4e', '#101012') >= 7.0);
  assert.ok(contrastRatio('#ffffff', '#0b0b0e') >= 7.0);
  assert.ok(contrastRatio('#e5e0d8', '#0b0b0e') >= 7.0);
  assert.ok(contrastRatio('#f2be76', '#050506') >= 7.0);
});

test('sw.js pre-caches offline page, purges old caches, enforces strict bypasses and cacheability', async () => {
  const fetchCalls = [];
  let nextResponse = () => makeResponse('ok');
  const harness = createSwHarness(async (req, init) => {
    fetchCalls.push({ req, init });
    return nextResponse(req, init);
  });

  harness.store.set('maxldale-static-v0', new Map([['/stale.css', makeResponse('old')]]));
  nextResponse = () => makeResponse('<html>offline</html>');
  await harness.dispatchLifecycle('install');
  assert.equal(harness.isSkipped(), true);
  assert.equal(fetchCalls[0].req, '/offline.html');
  assert.equal(fetchCalls[0].init?.cache, 'no-store');
  assert.ok(harness.store.get('maxldale-static-v1')?.has('/offline.html'));

  await harness.dispatchLifecycle('activate');
  assert.equal(harness.isClaimed(), true);
  assert.equal(harness.store.has('maxldale-static-v0'), false);
  assert.equal(harness.store.has('maxldale-static-v1'), true);

  const bypassCases = [
    { url: 'https://maxldale.com/sw.js', method: 'GET' },
    { url: 'https://maxldale.com/verified-release.json', method: 'GET' },
    { url: 'https://maxldale.com/api/test', method: 'GET' },
    { url: 'https://maxldale.com/admin', method: 'GET' },
    { url: 'https://maxldale.com/auth/login', method: 'GET' },
    { url: 'https://maxldale.com/telemetry/v1', method: 'GET' },
    { url: 'https://maxldale.com/cdn-cgi/rum', method: 'GET' },
    { url: 'https://maxldale.com/.well-known/security.txt', method: 'GET' },
    { url: 'https://maxldale.com/icon-any-192.png', method: 'POST' },
    { url: 'https://example.com/icon-any-192.png', method: 'GET' },
    { url: 'https://maxldale.com/icon-any-192.png', method: 'GET', headers: makeHeaders({ Authorization: 'Bearer x' }) },
    { url: 'https://maxldale.com/icon-any-192.png', method: 'GET', headers: makeHeaders({ Cookie: 's=1' }) },
    { url: 'https://maxldale.com/icon-any-192.png?v=1', method: 'GET' },
  ];
  for (const req of bypassCases) {
    const res = await harness.dispatchFetch({ headers: makeHeaders(), ...req });
    assert.equal(res.handled, false, `expected bypass for ${req.method} ${req.url}`);
  }

  const uncacheableCases = [
    ['Set-Cookie', makeResponse('x', { headers: { 'set-cookie': 'a=1' } })],
    ['no-store', makeResponse('x', { headers: { 'cache-control': 'no-store' } })],
    ['private', makeResponse('x', { headers: { 'cache-control': 'private, max-age=60' } })],
    ['Vary: *', makeResponse('x', { headers: { vary: '*' } })],
    ['Vary: Authorization', makeResponse('x', { headers: { vary: 'Accept-Encoding, Authorization' } })],
    ['Vary: Cookie', makeResponse('x', { headers: { vary: 'Cookie' } })],
    ['redirect', makeResponse('x', { redirected: true })],
    ['500 error', makeResponse('err', { status: 500 })],
    ['opaque', makeResponse('x', { type: 'opaque' })],
  ];
  for (const [label, mockRes] of uncacheableCases) {
    const assetUrl = `https://maxldale.com/_astro/${label.replace(/[^a-z0-9]/gi, '')}.css`;
    nextResponse = () => mockRes;
    const out = await harness.dispatchFetch({ url: assetUrl, method: 'GET', headers: makeHeaders() });
    assert.equal(out.handled, true, `static asset should be handled (${label})`);
    assert.equal(
      harness.store.get('maxldale-static-v1')?.has(assetUrl),
      false,
      `must not cache uncacheable response: ${label}`,
    );
  }

  nextResponse = () => { throw new Error('offline'); };
  const navOffline = await harness.dispatchFetch({
    url: 'https://maxldale.com/pieces/',
    method: 'GET',
    mode: 'navigate',
    headers: makeHeaders(),
  });
  assert.equal(navOffline.handled, true);
  assert.equal(navOffline.response.body, '<html>offline</html>');

  const cacheableUrl = 'https://maxldale.com/_astro/app.css';
  const beforeCount = fetchCalls.length;
  nextResponse = () => makeResponse('body{}', { headers: { 'cache-control': 'public, max-age=31536000' } });
  const miss = await harness.dispatchFetch({ url: cacheableUrl, method: 'GET', headers: makeHeaders() });
  assert.equal(miss.handled, true);
  assert.equal(miss.response.body, 'body{}');
  assert.equal(harness.store.get('maxldale-static-v1')?.has(cacheableUrl), true);

  const hit = await harness.dispatchFetch({ url: cacheableUrl, method: 'GET', headers: makeHeaders() });
  assert.equal(hit.handled, true);
  assert.equal(hit.response.body, 'body{}');
  assert.equal(fetchCalls.length, beforeCount + 1, 'second fetch must be served from cache');
});

test('public/_headers and dist/_headers pin PWA cache and content-type rules', () => {
  const pubRaw = readFileSync(join(PUBLIC_DIR, '_headers'), 'utf8');
  const distRaw = readFileSync(join(DIST_DIR, '_headers'), 'utf8');
  assert.equal(distRaw, pubRaw);

  const blocks = parseHeadersBlocks(pubRaw);
  const sw = blocks.get('/sw.js') ?? [];
  assert.ok(sw.includes('! Cache-Control'));
  assert.ok(sw.includes('Cache-Control: no-cache'));
  assert.ok(sw.includes('X-Content-Type-Options: nosniff'));

  const manifest = blocks.get('/manifest.webmanifest') ?? [];
  assert.ok(manifest.includes('! Cache-Control'));
  assert.ok(manifest.includes('Cache-Control: public, max-age=3600'));
  assert.ok(manifest.includes('Content-Type: application/manifest+json; charset=utf-8'));
  assert.ok(manifest.includes('X-Content-Type-Options: nosniff'));

  const offline = blocks.get('/offline.html') ?? [];
  assert.ok(offline.includes('! Cache-Control'));
  assert.ok(offline.includes('Cache-Control: public, max-age=3600'));
  assert.ok(offline.includes('X-Content-Type-Options: nosniff'));

  const png = blocks.get('/*.png') ?? [];
  assert.ok(png.includes('! Cache-Control'));
  assert.ok(png.includes('Cache-Control: public, max-age=31536000, immutable'));
});
