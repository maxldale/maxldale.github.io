import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import * as cap from '../koban_gen/copy_anchor_policy.mjs';
import * as blf from '../koban_gen/bridge_load_fsm.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const require = createRequire(import.meta.url);
const readRepo = rel => readFileSync(join(ROOT, rel), 'utf8');

test('copy_anchor_policy drives memoirs.js live across all 8 click/clipboard/hash states', async () => {
  assert.equal(cap.KOBAN_BIND_SCHEMA, 'atc.koban.bind-ts.v1');
  assert.equal(cap.KOBAN_MODULE_NAME, 'copy_anchor_policy');
  for (let mask = 0; mask < 8; mask++) {
    const f = { has_trigger: Boolean(mask & 1), has_clip: Boolean(mask & 2), has_hash: Boolean(mask & 4) };
    const want = !f.has_trigger ? 'ignore' : `${f.has_clip ? 'clipboard' : 'fallback'}_${f.has_hash ? 'pulse' : 'only'}`;
    assert.equal(cap.tryStep(cap.INITIAL_STATE, cap.Event.Click, { ...cap.defaultContext(), ...f }).next, want);
  }
  class FakeEl {
    constructor(hash = null) { this.hash = hash; }
    closest(sel) { return sel === '[data-copy-anchor]' && this.hash !== null ? this : null; }
    getAttribute(k) { return k === 'data-copy-anchor' ? this.hash : null; }
  }
  const listeners = new Map();
  let pulsed = 0, clipWrites = 0, fallbackCopies = 0;
  const statusEl = { textContent: '' };
  const targetEl = { classList: { remove() {}, add() { pulsed += 1; } }, offsetWidth: 0 };
  const doc = {
    documentElement: { getAttribute: () => null, setAttribute() {}, removeAttribute() {} },
    querySelector: sel => (sel === '[data-memoir-status]' ? statusEl : null),
    getElementById: id => (id === 'sec-1' ? targetEl : null),
    createElement: () => ({ style: {}, setAttribute() {}, select() {}, remove() {} }),
    body: { appendChild() {} },
    execCommand: () => { fallbackCopies += 1; },
    addEventListener: (t, fn) => listeners.set(t, fn),
  };
  const ctx = vm.createContext({
    document: doc,
    window: { location: { origin: 'https://maxldale.com', pathname: '/memoirs/' } },
    localStorage: { getItem: () => null, setItem() {} },
    navigator: { clipboard: { writeText: async () => { clipWrites += 1; } } },
    Element: FakeEl,
    MaxldaleCopyAnchorPolicy: cap,
  });
  ctx.globalThis = ctx;
  vm.runInContext(readRepo('site/assets/memoirs.js'), ctx, { filename: 'memoirs.js' });
  await listeners.get('click')({ target: new FakeEl(null) });
  assert.equal(clipWrites, 0);
  await listeners.get('click')({ target: new FakeEl('#sec-1') });
  assert.equal(clipWrites, 1);
  assert.equal(pulsed, 1);
  assert.equal(statusEl.textContent, 'Link copied.');
  ctx.navigator.clipboard = undefined;
  await listeners.get('click')({ target: new FakeEl('') });
  assert.equal(fallbackCopies, 1);
  assert.equal(pulsed, 1);
});

test('bridge_load_fsm drives koban-bridge.js live through load, fail, retry, and dispose', async () => {
  assert.equal(blf.KOBAN_BIND_SCHEMA, 'atc.koban.bind-ts.v1');
  assert.equal(blf.KOBAN_MODULE_NAME, 'bridge_load_fsm');
  const { SITE_WASM_URL, SITE_STATES, SITE_EVENTS, createWasmBridge } = require('../site/assets/koban-bridge.js');
  const loadBuf = () => {
    const raw = readFileSync(join(ROOT, 'site/koban-shell/maxldale_site.wasm'));
    return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  };
  const failThenOk = [false, true];
  const bridge = createWasmBridge({
    wasmUrl: SITE_WASM_URL,
    states: SITE_STATES,
    events: SITE_EVENTS,
    lifecycleFsm: blf,
    fetchImpl: async () => {
      if (!failThenOk.shift()) throw new Error('offline');
      return { ok: true, arrayBuffer: async () => loadBuf() };
    },
  });
  assert.equal(bridge.getLoadState(), 'idle');
  assert.equal(await bridge.load(), false);
  assert.equal(bridge.getLoadState(), 'fallback');
  assert.equal(await bridge.load(), true);
  assert.equal(bridge.getLoadState(), 'ready');
  assert.equal(bridge.step(), 1);
  assert.equal(bridge.getLoadState(), 'ready');
  assert.equal(bridge.dispose(), 'idle');
  assert.equal(blf.tryStep(blf.State.Idle, blf.Event.LoadOk, blf.defaultContext()).ok, false);
});

test('Wave 14 koban_gen modules stage identically into dist/koban_gen and respect <=110L', () => {
  for (const name of ['copy_anchor_policy.mjs', 'bridge_load_fsm.mjs']) {
    const src = readFileSync(join(ROOT, 'koban_gen', name));
    const built = readFileSync(join(ROOT, 'dist/koban_gen', name));
    assert.ok(built.equals(src), `dist/koban_gen/${name} mismatch`);
    assert.ok(src.toString('utf8').trimEnd().split(/\r?\n/).length <= 110);
  }
  for (const rel of ['site/assets/memoirs.js', 'site/assets/koban-bridge.js']) {
    const src = readRepo(rel);
    assert.ok(src.trimEnd().split(/\r?\n/).length <= 110);
    assert.equal(/catch\s*\{\s*\}/.test(src), false, `empty catch in ${rel}`);
  }
});
