import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import * as mtp from '../koban_gen/memoirs_theme_policy.mjs';
import * as scp from '../koban_gen/sw_cache_policy.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const readRepo = rel => readFileSync(join(ROOT, rel), 'utf8');

test('memoirs_theme_policy drives memoirs.js live across resolve, toggle, and shortcut_gate', () => {
  class FakeEl { constructor(tag) { this.tagName = tag; } hasAttribute() { return false; } }
  const listeners = new Map();
  let curTheme = null;
  const rootEl = { getAttribute: () => curTheme, setAttribute: (_k, v) => { curTheme = v; }, removeAttribute: () => { curTheme = null; } };
  const ctx = vm.createContext({
    document: { documentElement: rootEl, querySelector: () => null, addEventListener: (t, fn) => listeners.set(t, fn) },
    window: { location: { origin: 'https://maxldale.com', pathname: '/' } },
    localStorage: { getItem: () => 'black-label', setItem() {} },
    navigator: {}, Element: FakeEl, MaxldaleMemoirsThemePolicy: mtp,
  });
  ctx.globalThis = ctx;
  vm.runInContext(readRepo('site/assets/memoirs.js'), ctx, { filename: 'memoirs.js' });
  assert.equal(curTheme, 'black-label');
  listeners.get('keydown')({ key: 't', ctrlKey: false, metaKey: false, altKey: false, defaultPrevented: false, target: new FakeEl('DIV'), preventDefault() {} });
  assert.equal(curTheme, null);
  listeners.get('keydown')({ key: 'T', ctrlKey: true, metaKey: false, altKey: false, defaultPrevented: false, target: new FakeEl('DIV'), preventDefault() {} });
  assert.equal(curTheme, null);
  listeners.get('keydown')({ key: 'T', ctrlKey: false, metaKey: false, altKey: false, defaultPrevented: false, target: new FakeEl('INPUT'), preventDefault() {} });
  assert.equal(curTheme, null);
});

test('sw_cache_policy drives public/sw.js live across check_response and classify_req', () => {
  const listeners = new Map();
  let responded = 0;
  const ctx = vm.createContext({
    MaxldaleSwCachePolicy: scp,
    self: { location: { origin: 'https://maxldale.com' }, addEventListener: (t, fn) => listeners.set(t, fn), skipWaiting: async () => {}, clients: { claim: async () => {} } },
    URL, Set, Promise, Response: { error: () => ({}) },
    caches: { open: async () => ({ match: async () => ({ ok: true }), put: async () => {} }), keys: async () => [] },
    fetch: async () => ({ ok: true, status: 200, redirected: false, type: 'basic', headers: new Map(), clone() { return this; } }),
  });
  ctx.globalThis = ctx;
  vm.runInContext(`${readRepo('public/sw.js')}\nthis.__isCacheable = isCacheable;`, ctx, { filename: 'sw.js' });
  const mk = (headers = {}, rest = {}) => ({ ok: true, status: 200, redirected: false, type: 'basic', headers: new Map(Object.entries(headers)), ...rest });
  assert.equal(ctx.__isCacheable(mk()), true);
  assert.equal(ctx.__isCacheable(mk({ 'cache-control': 'no-store' })), false);
  const fetchEv = (url, opts = {}) => ({
    request: { method: 'GET', url, mode: 'cors', headers: new Map(), ...opts },
    respondWith() { responded += 1; },
  });
  listeners.get('fetch')(fetchEv('https://maxldale.com/memoirs.css'));
  assert.equal(responded, 1);
  listeners.get('fetch')(fetchEv('https://maxldale.com/api/ping'));
  assert.equal(responded, 1);
  listeners.get('fetch')(fetchEv('https://maxldale.com/memoirs/', { mode: 'navigate' }));
  assert.equal(responded, 2);
  listeners.get('fetch')(fetchEv('https://maxldale.com/memoirs.css', { method: 'POST' }));
  assert.equal(responded, 2);

  for (const rel of ['site/assets/memoirs.js', 'public/sw.js']) {
    const raw = readRepo(rel);
    assert.ok(raw.trimEnd().split(/\r?\n/).length <= 110, `${rel} exceeded 110L`);
    assert.equal(raw.includes('8' + '8'), false, `${rel} double-eight`);
    assert.equal(/catch\s*\{\s*\}/.test(raw), false, `${rel} empty catch`);
  }
});
