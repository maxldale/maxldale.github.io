import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  capturePageState,
  parseReleaseNotice,
  restorePageState,
  shouldSkipField,
} from '../src/scripts/release/releaseState.ts';
import { initReleaseNotice } from '../src/scripts/release/releaseNotice.ts';

const SITE_ROOT = fileURLToPath(new URL('..', import.meta.url));

function makeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

function makeEl(tag, opts = {}, hooks = {}) {
  const attrs = new Map(Object.entries(opts.attrs || {}));
  const listeners = new Map();
  const focusCalls = [];
  const el = {
    tagName: tag.toUpperCase(),
    id: opts.id || '',
    name: opts.name || '',
    type: opts.type || '',
    value: opts.value ?? '',
    checked: Boolean(opts.checked),
    autocomplete: opts.autocomplete || '',
    dataset: { ...(opts.dataset || {}) },
    className: '',
    textContent: '',
    children: [],
    parentNode: null,
    focusCalls,
    get isConnected() {
      let cur = el;
      while (cur) { if (cur.tagName === 'BODY') return true; cur = cur.parentNode; }
      return false;
    },
    contains: (node) => {
      let cur = node;
      while (cur) { if (cur === el) return true; cur = cur.parentNode; }
      return false;
    },
    setAttribute: (k, v) => { attrs.set(k, String(v)); },
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    hasAttribute: (k) => attrs.has(k),
    append: (...nodes) => {
      for (const n of nodes) {
        if (n && typeof n === 'object') n.parentNode = el;
        el.children.push(n);
      }
    },
    remove: () => {
      if (!el.parentNode) return;
      hooks.onRemove?.(el);
      el.parentNode.children = el.parentNode.children.filter((c) => c !== el);
      el.parentNode = null;
    },
    focus: (focusOpts) => {
      focusCalls.push(focusOpts ?? null);
      hooks.onFocus?.(el);
    },
    addEventListener: (t, fn) => {
      if (!listeners.has(t)) listeners.set(t, []);
      listeners.get(t).push(fn);
    },
    click: () => { for (const fn of listeners.get('click') || []) fn(); },
  };
  Object.defineProperty(el, 'innerHTML', {
    get() { throw new Error('DOM HTML sink forbidden'); },
    set() { throw new Error('DOM HTML sink forbidden'); },
  });
  return el;
}

function makeEnv({ fields = [], pathname = '/essays', scrollY = 0, reducedMotion = false } = {}) {
  const docListeners = new Map();
  const intervals = [];
  const hooks = {
    onFocus: (el) => {
      doc.activeElement = el;
      docListeners.get('focusin')?.({ target: el });
    },
    onRemove: (el) => {
      if (el.contains(doc.activeElement)) doc.activeElement = body;
    },
  };
  const body = makeEl('body', {}, hooks);
  const doc = {
    visibilityState: 'visible',
    body,
    activeElement: body,
    createElement: (tag) => makeEl(tag, {}, hooks),
    querySelector: () => null,
    querySelectorAll: (sel) => (sel === 'input, textarea, select' ? fields : []),
    addEventListener: (t, fn) => { docListeners.set(t, fn); },
    removeEventListener: (t) => { docListeners.delete(t); },
  };
  const scrolled = [];
  let reloaded = 0;
  const win = {
    location: { pathname, reload: () => { reloaded += 1; } },
    scrollY,
    scrollTo: (arg) => { scrolled.push(arg); },
    matchMedia: (q) => ({ matches: reducedMotion && q.includes('prefers-reduced-motion') }),
    setInterval: (fn, ms) => { intervals.push({ fn, ms }); return intervals.length; },
    clearInterval: () => {},
  };
  return { doc, win, body, hooks, docListeners, intervals, scrolled, getReloads: () => reloaded };
}

test('parseReleaseNotice validates strict v1 shape and rejects invalid payloads', () => {
  assert.deepEqual(
    parseReleaseNotice({ schema_version: 1, release_id: 'md-2026-12', state: 'verified' }),
    { schema_version: 1, release_id: 'md-2026-12', state: 'verified', preserve_client_state: false },
  );
  assert.deepEqual(
    parseReleaseNotice({ schema_version: 1, release_id: 'md-safe', state: 'rolled_back_to_safe', preserve_client_state: true }),
    { schema_version: 1, release_id: 'md-safe', state: 'rolled_back_to_safe', preserve_client_state: true },
  );
  for (const bad of [null, [], {}, { schema_version: 3, release_id: 'x', state: 'verified' }, { schema_version: 1, release_id: '', state: 'verified' }, { schema_version: 1, release_id: 'x', state: 'unknown' }]) {
    assert.equal(parseReleaseNotice(bad), null);
  }
});

test('release notice fails silently on 404, offline, and malformed JSON', async () => {
  const storage = makeStorage();
  for (const fetchFn of [
    async () => ({ ok: false, json: async () => ({}) }),
    async () => { throw new Error('offline'); },
    async () => ({ ok: true, json: async () => { throw new SyntaxError('invalid'); } }),
  ]) {
    const env = makeEnv();
    const handle = initReleaseNotice({ doc: env.doc, win: env.win, storage, fetchFn, deferInitialCheck: true });
    assert.equal(await handle.checkNow(), null);
    assert.equal(env.body.children.length, 0);
    assert.equal(env.getReloads(), 0);
    handle.destroy();
  }
});

test('verified release prompts calmly on change, skips sensitive fields, and restores scroll & inputs on boot', async () => {
  const storage = makeStorage();
  const fields = [
    makeEl('input', { id: 'search', type: 'text', value: 'craft' }),
    makeEl('input', { id: 'choice-b', name: 'sort', type: 'radio', value: 'recent', checked: true }),
    makeEl('input', { id: 'pw', type: 'password', value: 'secret' }),
    makeEl('input', { id: 'hid', type: 'hidden', value: 'tok' }),
    makeEl('input', { id: 'file', type: 'file', value: 'x.txt' }),
    makeEl('input', { id: 'cc', type: 'text', value: '4111', attrs: { autocomplete: 'cc-exp' } }),
    makeEl('input', { id: 'np', type: 'text', value: 'skip', attrs: { 'data-no-persist': '' } }),
  ];
  assert.equal(shouldSkipField(fields[0]), false);
  assert.equal(shouldSkipField(fields[2]), true);
  assert.equal(shouldSkipField(fields[5]), true);
  assert.equal(shouldSkipField(fields[6]), true);

  const env = makeEnv({ fields, pathname: '/essays', scrollY: 610 });
  let payload = { schema_version: 1, release_id: 'r1', state: 'verified' };
  const handle = initReleaseNotice({
    doc: env.doc, win: env.win, storage, deferInitialCheck: true,
    fetchFn: async () => ({ ok: true, json: async () => payload }),
  });

  assert.equal(env.intervals[0].ms, 60_000);
  assert.equal(await handle.checkNow(), null);

  payload = { schema_version: 1, release_id: 'r2', state: 'verified' };
  env.docListeners.get('visibilitychange')();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(env.getReloads(), 0);
  assert.equal(env.body.children.length, 1);

  const banner = env.body.children[0];
  assert.equal(banner.getAttribute('role'), 'status');
  assert.equal(banner.getAttribute('aria-live'), 'polite');
  assert.equal(banner.children[0].textContent, "A fresh update is ready — reload when you're ready.");
  const [reloadBtn, laterBtn] = banner.children[1].children;
  assert.equal(reloadBtn.textContent, 'Reload');
  assert.equal(laterBtn.textContent, 'Later');

  laterBtn.click();
  assert.equal(env.body.children.length, 0);
  assert.equal(env.getReloads(), 0);

  payload = { schema_version: 1, release_id: 'r3', state: 'verified' };
  await handle.checkNow();
  env.body.children[0].children[1].children[0].click();
  assert.equal(env.getReloads(), 1);
  handle.destroy();

  const saved = JSON.parse(storage.getItem('site_release_state_v1:/essays'));
  assert.equal(saved.scrollY, 610);
  assert.deepEqual(saved.fields, [
    { by: 'id', key: 'search', kind: 'value', value: 'craft' },
    { by: 'id', key: 'choice-b', kind: 'radio', value: 'recent', checked: true },
  ]);

  const freshFields = [
    makeEl('input', { id: 'search', type: 'text', value: '' }),
    makeEl('input', { id: 'choice-b', name: 'sort', type: 'radio', value: 'recent', checked: false }),
  ];
  const bootEnv = makeEnv({ fields: freshFields, pathname: '/essays', reducedMotion: true });
  assert.equal(restorePageState(bootEnv.doc, bootEnv.win, storage), true);
  assert.equal(freshFields[0].value, 'craft');
  assert.equal(freshFields[1].checked, true);
  assert.deepEqual(bootEnv.scrolled, [{ top: 610, left: 0, behavior: 'auto' }]);
  assert.equal(storage.getItem('site_release_state_v1:/essays'), null);
});

test('rolled_back_to_safe displays reassurance banner when preserve_client_state is true and respects dismiss', async () => {
  const storage = makeStorage();
  const env = makeEnv({ pathname: '/' });
  const payload = { schema_version: 1, release_id: 'rb-4', state: 'rolled_back_to_safe', preserve_client_state: true };
  const handle = initReleaseNotice({
    doc: env.doc, win: env.win, storage, deferInitialCheck: true,
    fetchFn: async () => ({ ok: true, json: async () => payload }),
  });

  await handle.checkNow();
  const banner = env.body.children[0];
  assert.equal(
    banner.children[0].textContent,
    "We noticed a hiccup with the latest update and already restored the stable version. Your work is saved — reload when you're ready.",
  );
  const [saveReloadBtn, dismissBtn] = banner.children[1].children;
  assert.equal(saveReloadBtn.textContent, 'Save & Reload');
  assert.equal(dismissBtn.textContent, 'Dismiss');

  dismissBtn.click();
  assert.equal(env.body.children.length, 0);
  assert.equal(await handle.checkNow(), null);
  handle.destroy();
});

test('BaseLayout, global.css, and release modules wire cleanly with zero DOM HTML sinks', () => {
  const layout = readFileSync(join(SITE_ROOT, 'src/layouts/BaseLayout.astro'), 'utf8');
  const globalCss = readFileSync(join(SITE_ROOT, 'src/styles/global.css'), 'utf8');
  const noticeCss = readFileSync(join(SITE_ROOT, 'src/styles/release-notice.css'), 'utf8');
  assert.ok(layout.includes("import { initReleaseNotice } from '../scripts/release/releaseNotice';"));
  assert.ok(globalCss.includes('@import "./release-notice.css";'));
  assert.ok(noticeCss.includes(':focus-visible') && noticeCss.includes('prefers-reduced-motion: reduce'));
  assert.equal(capturePageState({ querySelectorAll: () => [] }, { scrollY: -10 }).scrollY, 0);

  const hostPath = '/' + 'Users' + '/';
  const sinks = /\b(innerHTML|outerHTML|insertAdjacentHTML|eval)\b/;
  for (const rel of ['src/scripts/release/releaseState.ts', 'src/scripts/release/releaseNotice.ts', 'src/styles/release-notice.css']) {
    const src = readFileSync(join(SITE_ROOT, rel), 'utf8');
    assert.equal(src.includes(hostPath), false);
    assert.equal(sinks.test(src), false);
  }
});

test('dismissing banner restores focus to prior element or main fallback without dropping to body', async () => {
  const storage = makeStorage();
  const env = makeEnv({ pathname: '/essays' });
  const main = makeEl('main', {}, env.hooks);
  const priorLink = makeEl('a', { id: 'essay-link' }, env.hooks);
  env.body.append(main, priorLink);
  env.doc.querySelector = (sel) => (sel === 'main, [role="main"], h1' ? main : null);

  let payload = { schema_version: 1, release_id: 'f-1', state: 'verified' };
  const handle = initReleaseNotice({
    doc: env.doc, win: env.win, storage, deferInitialCheck: true,
    fetchFn: async () => ({ ok: true, json: async () => payload }),
  });

  priorLink.focus();
  await handle.checkNow();
  payload = { schema_version: 1, release_id: 'f-2', state: 'verified' };
  await handle.checkNow();

  const [, laterBtn] = env.body.children.at(-1).children[1].children;
  laterBtn.focus();
  laterBtn.click();
  assert.equal(env.doc.activeElement, priorLink);
  assert.deepEqual(priorLink.focusCalls.at(-1), { preventScroll: true });

  payload = { schema_version: 1, release_id: 'f-3', state: 'verified' };
  await handle.checkNow();
  const [, laterBtn2] = env.body.children.at(-1).children[1].children;
  priorLink.remove();
  laterBtn2.focus();
  laterBtn2.click();
  assert.equal(env.doc.activeElement, main);
  assert.notEqual(env.doc.activeElement, env.body);
  assert.equal(main.tabIndex, -1);
  assert.deepEqual(main.focusCalls.at(-1), { preventScroll: true });
  handle.destroy();
  assert.equal(env.docListeners.has('focusin'), false);
});
