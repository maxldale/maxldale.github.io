import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_TIER, TIERS, ARENA, createSim, injectFault, resetSim, setMode, setTier, stepSim } from '../src/scripts/research/bumperTracksSim.ts';
import { initBumperTracks } from '../src/scripts/research/bumperTracksDom.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const FILES = ['src/scripts/research/bumperTracksSim.ts', 'src/scripts/research/bumperTracksDom.ts', 'src/styles/bumper-tracks.css', 'src/components/research/BumperTracksWidget.astro', 'src/pages/research/deterministic-valid-state-manifolds.astro'];
const EIGHTS = '8'.repeat(2);
const lines = (s) => s.replace(/\n$/, '').split('\n').length;

function run(mode, tier, n, faultEvery) {
  let s = createSim(mode, tier), minGap = Infinity;
  for (let i = 1; i <= n; i++) {
    s = stepSim(s, 16.7); if (faultEvery && i % faultEvery === 0) s = injectFault(s);
    for (let a = 0; a < s.cars.length; a++) for (let b = a + 1; b < s.cars.length; b++) minGap = Math.min(minGap, Math.hypot(s.cars[a].x - s.cars[b].x, s.cars[a].y - s.cars[b].y));
  }
  return { s, minGap };
}

test('default tier is 8 and bad tiers fall back', () => {
  assert.equal(DEFAULT_TIER, 8);
  assert.deepEqual([...TIERS], [3, 4, 6, 8, 12]);
  assert.equal(createSim('tracks').tier, 8);
  assert.equal(resetSim('bumper', 7).tier, 8);
  assert.equal(setTier(createSim('tracks'), 12).cars.length, 12);
  assert.equal(setMode(createSim('tracks'), 'bumper').mode, 'bumper');
});

test('Tracks: zero collisions and zero invalid states across steps and repeated faults', () => {
  for (const tier of TIERS) {
    const { s, minGap } = run('tracks', tier, 900, 5);
    assert.equal(s.collisions, 0); assert.equal(s.invalidStates, 0);
    assert.ok(s.deflected >= 100 && s.faults === s.deflected);
    assert.ok(minGap > 2 * ARENA.r, `tier ${tier} gap ${minGap}`);
  }
});

test('Bumper cars collide and hit invalid states; run is deterministic', () => {
  const a = run('bumper', 8, 1500, 40).s, b = run('bumper', 8, 1500, 40).s;
  assert.ok(a.collisions > 0 && a.invalidStates > 0);
  assert.deepEqual(a, b);
  const f = injectFault(createSim('bumper', 4));
  assert.ok(f.collisions === 1 && f.invalidStates === 1);
});

class El {
  constructor(attrs = {}, ds = {}) { this.attrs = { ...attrs }; this.dataset = { ...ds }; this.kids = []; this.fn = {}; this.textContent = ''; }
  get innerHTML() { throw new Error('innerHTML read'); }
  set innerHTML(_v) { throw new Error('innerHTML write'); }
  set outerHTML(_v) { throw new Error('outerHTML write'); }
  insertAdjacentHTML() { throw new Error('insertAdjacentHTML'); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  addEventListener(t, f, o) { (this.fn[t] ||= []).push({ f, o }); }
  click() { for (const { f, o } of this.fn.click || []) if (!o?.signal?.aborted) f(); }
  all() { return this.kids.flatMap((k) => [k, ...k.all()]); }
  has(sel) { const m = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(sel); return Boolean(m) && m[1] in this.attrs && (m[2] === undefined || this.attrs[m[1]] === m[2]); }
  querySelector(sel) { return this.all().find((n) => n.has(sel)) || null; }
  querySelectorAll(sel) { return this.all().filter((n) => n.has(sel)); }
}
function buildDom(reduced) {
  const r = new El({ 'data-bt-root': '', 'data-mode': 'tracks' }), add = (a, d) => { const e = new El(a, d); r.kids.push(e); return e; };
  for (let i = 0; i < 12; i++) add({ 'data-bt-car': String(i) }); for (let i = 0; i < 12; i++) add({ 'data-bt-spark': String(i) });
  for (const m of ['bumper', 'tracks']) add({ 'data-bt-mode': m }, { btMode: m });
  for (const t of TIERS) add({ 'data-bt-tier': String(t) }, { btTier: String(t) });
  for (const k of ['step', 'fault', 'play', 'reset']) add({ [`data-bt-${k}`]: '' });
  for (const k of ['steps', 'collisions', 'invalid']) add({ 'data-bt-out': k });
  add({ 'data-bt-status': '' });
  const cbs = new Map(); let id = 0, cancelled = 0;
  const win = { matchMedia: () => ({ matches: reduced }), requestAnimationFrame: (f) => { cbs.set(++id, f); return id; }, cancelAnimationFrame: (i) => { cancelled++; cbs.delete(i); } };
  const doc = { hidden: false, fn: {}, querySelector: (s) => (r.has(s) ? r : null), addEventListener(t, f) { (this.fn[t] ||= []).push(f); } };
  const flush = (ts) => { const q = [...cbs]; cbs.clear(); q.forEach(([, f]) => f(ts)); };
  return { r, doc, win, flush, pending: () => cbs.size, cancelled: () => cancelled, out: (k) => r.querySelector(`[data-bt-out="${k}"]`).textContent, btn: (a) => r.querySelector(a) };
}

test('DOM controller: textContent only, poisoned innerHTML never touched, controls work', () => {
  const d = buildDom(false); initBumperTracks(d.doc, d.win); initBumperTracks(d.doc, d.win);
  assert.equal(d.r.dataset.btReady, '1');
  assert.equal(d.btn('[data-bt-tier="8"]').getAttribute('aria-pressed'), 'true');
  assert.equal(d.btn('[data-bt-car="9"]').getAttribute('visibility'), 'hidden');
  assert.equal(d.btn('[data-bt-play]').textContent, 'Pause');
  assert.equal(d.pending(), 1);
  d.flush(16); d.flush(33);
  assert.ok(Number(d.out('steps')) >= 2);
  d.btn('[data-bt-fault]').click();
  assert.equal(d.out('collisions'), '0'); assert.equal(d.out('invalid'), '0');
  d.btn('[data-bt-mode="bumper"]').click();
  assert.equal(d.r.getAttribute('data-mode'), 'bumper');
  assert.equal(d.btn('[data-bt-mode="bumper"]').getAttribute('aria-pressed'), 'true');
  for (let i = 0; i < 6; i++) d.btn('[data-bt-fault]').click();
  assert.ok(Number(d.out('collisions')) > 0 && Number(d.out('invalid')) > 0);
  d.btn('[data-bt-tier="12"]').click();
  assert.equal(d.btn('[data-bt-car="11"]').getAttribute('visibility'), 'visible');
  d.btn('[data-bt-reset]').click(); assert.equal(d.out('steps'), '0');
  assert.match(d.btn('[data-bt-status]').textContent, /Reset/);
});

test('DOM controller pauses when hidden and resumes; reduced motion never auto-plays', () => {
  const d = buildDom(false); initBumperTracks(d.doc, d.win);
  d.doc.hidden = true; d.doc.fn.visibilitychange.forEach((f) => f());
  assert.equal(d.pending(), 0); assert.ok(d.cancelled() > 0);
  d.doc.hidden = false; d.doc.fn.visibilitychange.forEach((f) => f());
  assert.equal(d.pending(), 1);
  d.doc.fn['astro:before-swap'].forEach((f) => f());
  assert.equal(d.pending(), 0);
  const q = buildDom(true); initBumperTracks(q.doc, q.win);
  assert.equal(q.pending(), 0); assert.equal(q.btn('[data-bt-play]').getAttribute('disabled'), '');
  q.btn('[data-bt-step]').click(); assert.equal(q.out('steps'), '1');
});

test('sources: no HTML sinks or createElementNS, <=110 lines, never 88, no double-eight numerals', () => {
  for (const f of FILES) {
    const s = read(f), n = lines(s);
    assert.ok(n <= 110 && n !== Number(EIGHTS), `${f} ${n}`);
    assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|createElementNS|document\.write/.test(s), f);
    assert.ok(!new RegExp(`(^|[^0-9a-zA-Z_.])${EIGHTS}([^0-9a-zA-Z_]|$)`).test(s), f);
  }
});

test('Ring-3 hygiene and plain copy', () => {
  const copy = FILES.map(read).join('\n');
  assert.ok(!/\b00\d-[a-z]|Ring [0-3]|\bGL-\d|\bS[0-3]-|1439\d|\/Users\/|localhost|Proprietary|synergy|leverage|dogfood/i.test(copy));
  const w = read(FILES[3]);
  assert.ok(w.includes('Why geometry beats runtime patches') && w.includes('role="status" aria-live="polite"'));
  assert.equal((w.match(/data-bt-car=/g) || []).length, 1);
});

const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test('CSS: AAA tokens in four themes, 44px targets, motion and forced-colors guards, OLED no shadow', () => {
  const css = read(FILES[2]), base = {};
  const blocks = [...css.matchAll(/(:root(?:\[[^\]]+\](?:,\s*:root\[[^\]]+\])*)?)\s*\{([^}]*)\}/g)];
  const themes = blocks.filter((m) => m[2].includes('--bt-'));
  assert.equal(themes.length, 3);
  let checked = 0;
  for (const [, , body] of themes) {
    for (const [, k, v] of body.matchAll(/(--bt-[a-z0-9]+):\s*(#[0-9a-fA-F]{6})/g)) base[k] = v;
    for (const [fg, bg] of [['--bt-ink', '--bt-surface'], ['--bt-muted', '--bt-surface'], ['--bt-ink', '--bt-alt'], ['--bt-muted', '--bt-alt'], ['--bt-aink', '--bt-abg']]) { assert.ok(ratio(base[fg], base[bg]) >= 7, `${fg}/${bg} ${ratio(base[fg], base[bg])}`); checked++; }
  }
  assert.equal(checked, 15);
  assert.ok(/min-height:\s*44px/.test(css) && /min-width:\s*44px/.test(css) && /:focus-visible/.test(css));
  assert.ok(/tabular-nums/.test(css) && /prefers-reduced-motion:\s*reduce/.test(css) && /forced-colors:\s*active/.test(css));
  assert.ok(/black-label"\] \.bt \*[^{]*\{\s*box-shadow:\s*none/.test(css));
  for (const m of css.matchAll(/font-size:\s*([\d.]+)rem/g)) assert.ok(Number(m[1]) >= 0.875);
});

test('page: v0.5 meta, widget mounted above the panel deck, boot on load and page-load', () => {
  const p = read(FILES[4]);
  assert.ok(p.includes('white paper (v0.5)') && !p.includes('white paper (v0.4)'));
  assert.ok(p.includes("import '../../styles/bumper-tracks.css'") && p.includes('BumperTracksWidget.astro'));
  assert.ok(p.indexOf('<BumperTracksWidget />') > 0 && p.indexOf('<BumperTracksWidget />') < p.indexOf('<ManifoldPanelDeck />'));
  assert.ok(p.includes('initBumperTracks()') && p.includes("'astro:page-load', bootReader"));
});

test('built page ships the static arena with 12 cars, tier 8 active, no client-built SVG', () => {
  const f = path.join(root, 'dist/research/deterministic-valid-state-manifolds/index.html');
  assert.ok(fs.existsSync(f), 'run the build first');
  const html = fs.readFileSync(f, 'utf8');
  assert.equal((html.match(/data-bt-car="/g) || []).length, 12);
  assert.equal((html.match(/data-bt-spark="/g) || []).length, 12);
  assert.ok(/data-bt-tier="8"[^>]*aria-pressed="true"/.test(html));
  assert.ok(html.includes('Why geometry beats runtime patches') && html.includes('(v0.5)'));
  assert.ok(html.indexOf('data-bt-root') < html.indexOf('data-rr-panels'));
});
