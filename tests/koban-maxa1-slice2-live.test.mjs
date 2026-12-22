import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import * as mpp from '../koban_gen/memoir_anchor_pulse_policy.mjs';
import * as bmp from '../koban_gen/bridge_mount_policy.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const readRepo = rel => readFileSync(join(ROOT, rel), 'utf8');

test('memoir_anchor_pulse_policy drives memoirs.js live across all 4 combos', async () => {
  assert.equal(mpp.KOBAN_BIND_SCHEMA, 'atc.koban.bind-ts.v1');
  assert.equal(mpp.tryStep('bogus', mpp.Event.Decide, mpp.defaultContext()).ok, false);
  for (let mask = 0; mask < 4; mask += 1) {
    const c = { has_hash_prefix: Boolean(mask & 1), has_el: Boolean(mask & 2) };
    assert.equal(mpp.tryStep(mpp.INITIAL_STATE, mpp.Event.Decide, c).next, c.has_hash_prefix && c.has_el ? 'pulse' : 'skip');
  }
  class FakeEl { constructor(h) { this.h = h; } closest(s) { return s === '[data-copy-anchor]' && this.h !== null ? this : null; } getAttribute() { return this.h; } }
  const listeners = new Map();
  let pulsed = 0;
  const targetEl = { classList: { remove() {}, add() { pulsed += 1; } }, offsetWidth: 0 };
  const doc = {
    documentElement: { getAttribute: () => null, setAttribute() {}, removeAttribute() {} },
    querySelector: () => null,
    getElementById: id => (id === 'sec-1' ? targetEl : null),
    addEventListener: (t, fn) => listeners.set(t, fn),
  };
  const ctx = vm.createContext({
    document: doc, window: { location: { origin: 'https://maxldale.com', pathname: '/memoirs/' } },
    localStorage: { getItem: () => null, setItem() {} },
    navigator: { clipboard: { writeText: async () => {} } },
    Element: FakeEl, MaxldaleMemoirPulsePolicy: mpp,
  });
  ctx.globalThis = ctx;
  vm.runInContext(readRepo('site/assets/memoirs.js'), ctx, { filename: 'memoirs.js' });
  await listeners.get('click')({ target: new FakeEl('sec-1') });
  assert.equal(pulsed, 0);
  await listeners.get('click')({ target: new FakeEl('#missing') });
  assert.equal(pulsed, 0);
  await listeners.get('click')({ target: new FakeEl('#sec-1') });
  assert.equal(pulsed, 1);
});

test('bridge_mount_policy drives koban-bridge.js autoMount across all 4 combos and dist parity', () => {
  assert.equal(bmp.KOBAN_BIND_SCHEMA, 'atc.koban.bind-ts.v1');
  assert.equal(bmp.tryStep('bogus', bmp.Event.Mount, bmp.defaultContext()).ok, false);
  for (let mask = 0; mask < 4; mask += 1) {
    const c = { has_doc: Boolean(mask & 1), has_host: Boolean(mask & 2) };
    assert.equal(bmp.tryStep(bmp.INITIAL_STATE, bmp.Event.Mount, c).next, !c.has_doc ? 'no_doc' : c.has_host ? 'mount' : 'no_host');
  }
  const ctx = vm.createContext({ MaxldaleBridgeMountPolicy: bmp, globalThis: undefined });
  ctx.globalThis = ctx; ctx.window = ctx;
  vm.runInContext(readRepo('site/assets/koban-bridge.js'), ctx, { filename: 'koban-bridge.js' });
  assert.equal(ctx.MaxldaleKoban.autoMount(null), null);
  assert.equal(ctx.MaxldaleKoban.autoMount({ querySelector: () => null }), null);
  const mounted = ctx.MaxldaleKoban.autoMount({ querySelector: () => ({ dataset: {} }) });
  assert.equal(Boolean(mounted && mounted.modal && mounted.site), true);

  for (const name of ['memoir_anchor_pulse_policy.mjs', 'bridge_mount_policy.mjs']) {
    const src = readFileSync(join(ROOT, 'koban_gen', name));
    const built = readFileSync(join(ROOT, 'dist/koban_gen', name));
    assert.ok(built.equals(src), `dist/koban_gen/${name} mismatch`);
    const text = src.toString('utf8'), body = text.split('\n').filter(l => !l.includes('KOBAN_SOURCE_HASH')).join('\n');
    assert.ok(text.trimEnd().split(/\r?\n/).length <= 110);
    assert.equal(body.includes('8' + '8'), false);
  }
  for (const rel of ['site/assets/memoirs.js', 'site/assets/koban-bridge.js']) {
    const raw = readRepo(rel);
    assert.ok(raw.trimEnd().split(/\r?\n/).length <= 110, `${rel} exceeded 110L`);
    assert.equal(/catch\s*\{\s*\}/.test(raw), false, `${rel} empty catch`);
  }
});
