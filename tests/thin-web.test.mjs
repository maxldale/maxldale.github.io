import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { initThinWeb, isSaveData, islandSignal, sameOriginRoute } from '../src/scripts/thinWeb.ts';
import { fetchReleaseNotice, initReleaseNotice } from '../src/scripts/release/releaseNotice.ts';

const SITE_ROOT = fileURLToPath(new URL('..', import.meta.url));

function makeEl(tag, attrs = {}) {
  const map = new Map(Object.entries(attrs));
  const el = {
    tagName: tag.toUpperCase(),
    type: '',
    textContent: '',
    children: [],
    setAttribute: (k, v) => map.set(k, String(v)),
    getAttribute: (k) => (map.has(k) ? map.get(k) : null),
    hasAttribute: (k) => map.has(k),
    append: (...nodes) => el.children.push(...nodes),
    querySelector: (sel) => {
      if (sel === 'script[type="speculationrules"]') {
        return el.children.find((c) => c.tagName === 'SCRIPT' && c.type === 'speculationrules') ?? null;
      }
      return null;
    },
    closest: (sel) => (sel === 'a[href]' && el.tagName === 'A' && el.getAttribute('href') ? el : null),
  };
  return el;
}

function makeThinEnv(href = 'https://maxldale.com/') {
  const url = new URL(href);
  const docListeners = new Map();
  const winListeners = new Map();
  const head = makeEl('head');
  const body = makeEl('body');
  const doc = {
    head,
    body,
    visibilityState: 'visible',
    activeElement: body,
    createElement: (tag) => makeEl(tag),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: (t, fn) => { docListeners.set(t, fn); },
    removeEventListener: (t) => { docListeners.delete(t); },
  };
  let clearedIntervals = 0;
  const win = {
    location: { href: url.href, origin: url.origin, pathname: url.pathname, search: url.search, reload: () => {} },
    addEventListener: (t, fn) => { winListeners.set(t, fn); },
    removeEventListener: (t) => { winListeners.delete(t); },
    setInterval: () => 42,
    clearInterval: () => { clearedIntervals += 1; },
  };
  return { doc, win, head, docListeners, winListeners, getClearedIntervals: () => clearedIntervals };
}

test('thinWeb.ts stays under 60 LOC with zero HTML sinks and BaseLayout wiring', () => {
  const src = readFileSync(join(SITE_ROOT, 'src/scripts/thinWeb.ts'), 'utf8');
  const lines = src.trimEnd().split('\n').length;
  assert.ok(lines < 60, `expected thinWeb.ts < 60 LOC, got ${lines}`);
  assert.equal(/\b(innerHTML|outerHTML|insertAdjacentHTML|eval)\b/.test(src), false);
  const layout = readFileSync(join(SITE_ROOT, 'src/layouts/BaseLayout.astro'), 'utf8');
  assert.ok(layout.includes("import { initThinWeb } from '../scripts/thinWeb';"));
});

test('initThinWeb respects Save-Data, Speculation Rules, hover/pointerdown fallback, and nav preemption', async () => {
  assert.equal(isSaveData({ connection: { saveData: true } }), true);
  assert.equal(isSaveData({ connection: { effectiveType: '2g' } }), true);
  assert.equal(isSaveData({ connection: { effectiveType: '4g', saveData: false } }), false);

  const saveEnv = makeThinEnv();
  const saveHandle = initThinWeb({ doc: saveEnv.doc, win: saveEnv.win, nav: { connection: { saveData: true } }, supportsSpeculation: true });
  saveEnv.docListeners.get('pointerover')({ target: makeEl('a', { href: '/pieces/' }) });
  assert.equal(saveEnv.head.children.length, 0);
  saveHandle.destroy();

  const specEnv = makeThinEnv();
  const specHandle = initThinWeb({ doc: specEnv.doc, win: specEnv.win, supportsSpeculation: true });
  assert.equal(specEnv.head.children.length, 1);
  assert.equal(specEnv.head.children[0].type, 'speculationrules');
  assert.equal(JSON.parse(specEnv.head.children[0].textContent).prefetch[0].eagerness, 'moderate');
  specHandle.destroy();

  const fbEnv = makeThinEnv();
  const fbHandle = initThinWeb({ doc: fbEnv.doc, win: fbEnv.win, supportsSpeculation: false });
  fbEnv.docListeners.get('pointerover')({ target: makeEl('a', { href: '/pieces/' }) });
  fbEnv.docListeners.get('pointerdown')({ target: makeEl('a', { href: '/pieces/' }) });
  fbEnv.docListeners.get('pointerover')({ target: makeEl('a', { href: '#main-content' }) });
  fbEnv.docListeners.get('pointerover')({ target: makeEl('a', { href: 'https://example.com/' }) });
  fbEnv.docListeners.get('pointerdown')({ target: makeEl('a', { href: '/pieces/if/' }) });
  assert.deepEqual(
    fbEnv.head.children.map((el) => [el.tagName, el.getAttribute('rel'), el.getAttribute('as'), el.getAttribute('href')]),
    [
      ['LINK', 'prefetch', 'document', 'https://maxldale.com/pieces/'],
      ['LINK', 'prefetch', 'document', 'https://maxldale.com/pieces/if/'],
    ],
  );
  assert.equal(sameOriginRoute(makeEl('a', { href: 'mailto:hello@example.com' }), fbEnv.win.location), null);

  let seenSignal = null;
  const notice = initReleaseNotice({
    doc: fbEnv.doc,
    win: fbEnv.win,
    storage: null,
    signal: fbHandle.signal,
    deferInitialCheck: true,
    fetchFn: (_url, init) => {
      seenSignal = init?.signal ?? null;
      return new Promise((_resolve, reject) => {
        seenSignal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
      });
    },
  });
  const pending = notice.checkNow();
  fbEnv.docListeners.get('click')({ button: 0, target: makeEl('a', { href: '/pieces/' }) });
  assert.equal(fbHandle.signal.aborted, true);
  assert.equal(seenSignal?.aborted, true);
  assert.equal(await pending, null);
  assert.equal(fbEnv.getClearedIntervals(), 1);
  notice.destroy();
  fbHandle.destroy();

  const navCtrl = new AbortController();
  navCtrl.abort('nav');
  assert.equal(await fetchReleaseNotice(async () => ({ ok: true, json: async () => ({}) }), navCtrl.signal, 25), null);
  assert.equal(islandSignal(50, navCtrl.signal).aborted, true);
});

test('public/_headers and dist/_headers pin Cloudflare Pages edge caching and security headers', () => {
  const raw = readFileSync(join(SITE_ROOT, 'public/_headers'), 'utf8');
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

  const root = blocks.get('/*') ?? [];
  assert.ok(root.includes('Strict-Transport-Security: max-age=15552000; includeSubDomains'));
  assert.equal(root.some((h) => /preload/i.test(h)), false);
  assert.ok(root.includes('X-Content-Type-Options: nosniff'));
  assert.ok(root.includes('Referrer-Policy: strict-origin-when-cross-origin'));
  assert.ok(root.includes('X-Frame-Options: DENY'));
  assert.ok(root.some((h) => h.startsWith('Permissions-Policy:')));
  assert.ok(root.includes('Cache-Control: public, max-age=60, stale-while-revalidate=86400'));

  for (const pattern of ['/_astro/*', '/favicon*', '/*.svg', '/*.png', '/*.webp', '/*.woff2']) {
    const headers = blocks.get(pattern) ?? [];
    assert.ok(headers.includes('! Cache-Control'), `${pattern} must detach inherited Cache-Control`);
    assert.ok(headers.includes('Cache-Control: public, max-age=31536000, immutable'));
  }

  const releaseHeaders = blocks.get('/verified-release.json') ?? [];
  assert.ok(releaseHeaders.includes('! Cache-Control'));
  assert.ok(releaseHeaders.includes('Cache-Control: no-store'));

  const distRaw = readFileSync(join(SITE_ROOT, 'dist/_headers'), 'utf8');
  assert.equal(distRaw, raw, 'dist/_headers must match public/_headers after build');

  const secTxt = readFileSync(join(SITE_ROOT, 'public/.well-known/security.txt'), 'utf8');
  assert.ok(secTxt.includes('Contact: mailto:security@athousandcarets.com'));
  assert.ok(secTxt.includes('Expires: 2027-12-01T00:00:00.000Z'));
  assert.ok(secTxt.includes('Preferred-Languages: en'));
  assert.ok(secTxt.includes('Canonical: https://maxldale.com/.well-known/security.txt'));
  assert.equal(readFileSync(join(SITE_ROOT, 'dist/.well-known/security.txt'), 'utf8'), secTxt);
});

test('compat-routes.json routes all exist in dist/ and satisfy min_bytes', () => {
  const manifest = JSON.parse(readFileSync(join(SITE_ROOT, 'compat-routes.json'), 'utf8'));
  assert.ok(Array.isArray(manifest.routes) && manifest.routes.length > 0);
  const minBytes = Number(manifest.min_bytes) || 200;
  for (const route of manifest.routes) {
    const rel = route.endsWith('.html') ? route.replace(/^\//, '') : join(route.replace(/^\//, ''), 'index.html');
    const full = join(SITE_ROOT, 'dist', rel);
    assert.ok(existsSync(full), `missing compat route in dist: ${route} (${rel})`);
    const size = statSync(full).size;
    assert.ok(size >= minBytes, `compat route ${route} too small: ${size} < ${minBytes}`);
  }
});
