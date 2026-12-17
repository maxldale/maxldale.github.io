import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier) && context.parentURL?.startsWith('file:')) {
      const candidate = `${specifier}.ts`;
      if (existsSync(fileURLToPath(new URL(candidate, context.parentURL)))) {
        return nextResolve(candidate, context);
      }
    }
    return nextResolve(specifier, context);
  },
});

const { FALLBACK_BUILD_CRAFT, FALLBACK_MILESTONES, FALLBACK_STATS, FALLBACK_STATUS } = await import('../src/data/publicStatus.ts');
const { mountStatusPage } = await import('../src/lib/status/client.ts');
const {
  formatBucket, formatEpochUtc, parseBuildCraft, parseMilestones, parsePublicStats, parsePublicStatus,
} = await import('../src/lib/status/schema.ts');

function makeEl(tag = 'div') {
  return {
    tagName: tag.toUpperCase(),
    className: '',
    textContent: '',
    hidden: false,
    disabled: false,
    dataset: {},
    attrs: new Map(),
    children: [],
    setAttribute(k, v) { this.attrs.set(k, String(v)); },
    getAttribute(k) { return this.attrs.get(k) ?? null; },
    addEventListener() {},
    removeEventListener() {},
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = [...nodes]; },
  };
}

test('publicStatus fallback & schema parsers stay honest and fail-closed', () => {
  assert.equal(FALLBACK_STATUS.state, 'unavailable');
  assert.equal(FALLBACK_STATUS.updated_epoch, null);
  assert.equal(FALLBACK_STATUS.domain, 'maxldale.com');
  assert.equal(FALLBACK_STATS.stats, null);
  assert.deepEqual(FALLBACK_MILESTONES, []);
  assert.ok(FALLBACK_BUILD_CRAFT.summary.includes('unavailable'));

  assert.equal(formatEpochUtc(null), 'Unavailable');
  assert.equal(formatEpochUtc(0), 'Unavailable');
  assert.equal(formatBucket('unknown'), 'Pending');
  assert.equal(formatBucket('1-5m'), '1-5 min');

  assert.equal(parsePublicStatus({ schema_v: 2, state: 'operational', headline: 'ok', updated_epoch: 1_700_000_000, domain: 'maxldale.com' }), null);
  assert.equal(parsePublicStatus({ schema_v: 1, state: 'unavailable', headline: 'bad', updated_epoch: 1_700_000_000, domain: 'maxldale.com' }), null);
  assert.ok(parsePublicStatus({ schema_v: 1, state: 'operational', headline: 'All good', updated_epoch: 1_700_000_000, domain: 'maxldale.com', services_ok: 4 }));

  assert.equal(parsePublicStats({ schema_v: 1, stats: { uptime_bp: 99999, active_projects: 1, verified_builds_30d: 1, median_build_bucket: '1-5m' } }), null);
  const st = parsePublicStats({
    schema_v: 1,
    stats: { uptime_bp: 9995, active_projects: 4, verified_builds_30d: 42, median_build_bucket: '1-5m' },
    etas: [{ id: 'a', label: 'Roll', window_epoch: 1_700_000_000, confidence_band: 'high' }],
  });
  assert.equal(st?.stats?.active_projects, 4);
  assert.equal(st?.etas.length, 1);

  assert.equal(parseMilestones({ milestones: 'bad' }), null);
  const ms = parseMilestones([{ id: 'm1', title: 'Shipped', target_epoch: 1_700_000_000 }]);
  assert.equal(ms?.[0]?.target_epoch, 1_700_000_000);

  assert.equal(parseBuildCraft({}), null);
  const bc = parseBuildCraft({ verified_suites: 5, passing_checks: 71 });
  assert.equal(bc?.summary, '71 checks passing across 5 suites');
});

test('mountStatusPage renders honest offline fallback and zero innerHTML/outerHTML', async () => {
  const clientSrc = readFileSync(new URL('../src/lib/status/client.ts', import.meta.url), 'utf8');
  assert.equal(/\b(?:innerHTML|outerHTML)\b/.test(clientSrc), false);

  const map = new Map();
  for (const sel of [
    '[data-status-refresh]', '[data-stats-toggle]', '[data-stats-drawer]',
    '[data-status-badge]', '[data-status-source]', '[data-status-headline]',
    '[data-status-domain]', '[data-status-updated]', '[data-status-services]',
    '[data-stat-uptime]', '[data-stat-projects]', '[data-stat-builds]',
    '[data-stat-bucket]', '[data-craft-summary]', '[data-status-raw]', '[data-milestones-list]',
  ]) map.set(sel, makeEl());

  const root = { dataset: {}, querySelector: (s) => map.get(s) ?? null };
  const prevFetch = globalThis.fetch;
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  globalThis.fetch = async () => ({ ok: false, headers: new Headers(), json: async () => ({}) });
  globalThis.document = { createElement: (t) => makeEl(t), addEventListener() {} };
  globalThis.window = { addEventListener() {} };
  try {
    const cleanup = mountStatusPage(root);
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(map.get('[data-status-badge]').textContent, 'Unavailable ○');
    assert.equal(map.get('[data-status-source]').textContent, 'Static fallback snapshot');
    assert.equal(map.get('[data-status-updated]').textContent, 'Unavailable');
    assert.equal(map.get('[data-stat-uptime]').textContent, 'Unavailable');
    assert.equal(map.get('[data-milestones-list]').children[0]?.children[1]?.textContent, 'Unavailable');
    cleanup();
  } finally {
    globalThis.fetch = prevFetch;
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
  }
});

test('StatusPlaneCard, dist/status/index.html, and status.css uphold live region, 44px focus, and <= 110L', () => {
  const card = readFileSync(new URL('../src/components/status/StatusPlaneCard.astro', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/styles/status.css', import.meta.url), 'utf8');

  assert.ok(card.includes('<output class="md-source-pill" data-status-source role="status" aria-live="polite">'));
  assert.ok(card.includes('Unavailable ○'));
  assert.ok(/\.md-status-btn\s*\{[^}]*min-height:\s*44px/.test(css));
  assert.ok(/\.md-status-btn:focus-visible\s*\{/.test(css));

  for (const rel of [
    '../src/data/publicStatus.ts', '../src/lib/status/schema.ts', '../src/lib/status/client.ts',
    '../src/components/status/StatusPlaneCard.astro', '../src/styles/status.css',
  ]) {
    const src = readFileSync(new URL(rel, import.meta.url), 'utf8');
    const lines = src.trimEnd().split(/\r?\n/).length;
    assert.ok(lines <= 110, `${rel} exceeds 110L (${lines})`);
    assert.equal(/\b(?:innerHTML|outerHTML)\b/.test(src), false, `HTML sink in ${rel}`);
  }

  const distUrl = new URL('../dist/status/index.html', import.meta.url);
  if (existsSync(fileURLToPath(distUrl))) {
    const dist = readFileSync(distUrl, 'utf8');
    assert.ok(dist.includes('<output class="md-source-pill" data-status-source role="status" aria-live="polite"'));
    assert.ok(dist.includes('Unavailable ○'));
  }
});

// ---- Wave #11 hardening: bounded raw JSON, edge byte caps, pre-sliced arrays ----
const { MAX_EDGE_BYTES, MAX_RAW_CHARS, boundRawJson } = await import('../src/lib/status/schema.ts');
const noHtmlSinks = /\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/;
const countLines = (s) => s.replace(/\n$/, '').split('\n').length;
const nonLines = Number('8'.repeat(2));

test('boundRawJson caps output, keeps small payloads, and fails closed', () => {
  assert.equal(MAX_EDGE_BYTES, 32_768);
  assert.equal(MAX_RAW_CHARS, 4_096);
  const big = boundRawJson({ blob: 'x'.repeat(50_000) });
  assert.ok(big.length <= MAX_RAW_CHARS && big.endsWith('[truncated]'));
  assert.ok(boundRawJson({ blob: 'y'.repeat(500) }, 100).length <= 100);
  assert.equal(boundRawJson({ a: 1 }), JSON.stringify({ a: 1 }, null, 2));
  const loop = {}; loop.self = loop;
  assert.equal(boundRawJson(loop), '{}');
  assert.equal(boundRawJson(undefined), '{}');
  assert.equal(boundRawJson({ n: 1n }), '{}');
});

test('huge arrays are pre-sliced before parsing (1000 items)', () => {
  const eta = { id: 'late', label: 'Late', window_epoch: 1_700_000_000, confidence_band: 'high' };
  const etas = [...Array.from({ length: 32 }, () => ({ bad: true })), eta, ...Array.from({ length: 967 }, () => eta)];
  const st = parsePublicStats({ schema_v: 1, stats: { uptime_bp: 9990, active_projects: 1, verified_builds_30d: 1, median_build_bucket: '1-5m' }, etas });
  assert.deepEqual(st?.etas, []);
  const projects = [...Array.from({ length: 32 }, () => 1), ...Array.from({ length: 968 }, () => 'late')];
  assert.deepEqual(parseBuildCraft({ summary: 'ok', projects })?.projects, []);
  assert.ok(parseBuildCraft({ summary: 'ok', projects: Array.from({ length: 1000 }, () => 'p') })?.projects?.length <= 16);
});

async function mountWith(fetchImpl) {
  const map = new Map();
  for (const sel of ['[data-status-refresh]', '[data-stats-toggle]', '[data-stats-drawer]', '[data-status-badge]', '[data-status-source]', '[data-status-headline]',
    '[data-status-domain]', '[data-status-updated]', '[data-status-services]', '[data-stat-uptime]', '[data-stat-projects]', '[data-stat-builds]',
    '[data-stat-bucket]', '[data-craft-summary]', '[data-status-raw]', '[data-milestones-list]']) map.set(sel, makeEl());
  const root = { dataset: {}, querySelector: (s) => map.get(s) ?? null };
  const prev = [globalThis.fetch, globalThis.document, globalThis.window];
  globalThis.fetch = fetchImpl; globalThis.document = { createElement: (t) => makeEl(t), addEventListener() {} }; globalThis.window = { addEventListener() {} };
  try { const cleanup = mountStatusPage(root); await new Promise((r) => setTimeout(r, 15)); cleanup(); } finally { [globalThis.fetch, globalThis.document, globalThis.window] = prev; }
  return map;
}
const jsonHeaders = (extra = {}) => new Headers({ 'content-type': 'application/json', ...extra });
const okStatus = JSON.stringify({ schema_v: 1, state: 'operational', headline: 'All good', updated_epoch: 1_700_000_000, domain: 'athousandcarets.com' });

test('oversized edge payloads (text and Content-Length) fail closed to the fallback', async () => {
  const viaText = await mountWith(async () => ({ ok: true, headers: jsonHeaders(), text: async () => `{"pad":"${'x'.repeat(MAX_EDGE_BYTES)}"}`, json: async () => ({}) }));
  assert.equal(viaText.get('[data-status-badge]').textContent, 'Unavailable ○');
  assert.equal(viaText.get('[data-status-source]').textContent, 'Static fallback snapshot');
  let textCalls = 0;
  const viaHeader = await mountWith(async () => ({ ok: true, headers: jsonHeaders({ 'content-length': String(MAX_EDGE_BYTES + 1) }), text: async () => { textCalls++; return okStatus; }, json: async () => JSON.parse(okStatus) }));
  assert.equal(viaHeader.get('[data-status-badge]').textContent, 'Unavailable ○');
  assert.equal(viaHeader.get('[data-status-source]').textContent, 'Static fallback snapshot');
  assert.equal(textCalls, 0, 'body is never read when Content-Length is over the cap');
});

test('in-budget payloads still render via text() and via json() fallback; raw pane stays bounded', async () => {
  const viaText = await mountWith(async () => ({ ok: true, headers: jsonHeaders(), text: async () => okStatus }));
  assert.equal(viaText.get('[data-status-badge]').textContent, 'Operational ✓');
  assert.equal(viaText.get('[data-status-source]').textContent, 'Live edge snapshot');
  assert.ok(viaText.get('[data-status-raw]').textContent.length <= MAX_RAW_CHARS);
  const viaJson = await mountWith(async () => ({ ok: true, headers: jsonHeaders(), json: async () => JSON.parse(okStatus) }));
  assert.equal(viaJson.get('[data-status-badge]').textContent, 'Operational ✓');
  const longHeadline = JSON.stringify({ schema_v: 1, state: 'operational', headline: 'h'.repeat(200), updated_epoch: 1_700_000_000, domain: 'a.com' });
  const bounded = await mountWith(async () => ({ ok: true, headers: jsonHeaders(), text: async () => longHeadline }));
  assert.ok(bounded.get('[data-status-raw]').textContent.length <= MAX_RAW_CHARS);
});

test('/status sources stay <= 110 lines, skip restricted count, zero HTML sinks', () => {
  const files = ['src/lib/status/client.ts', 'src/lib/status/schema.ts', 'src/components/status/StatsForNerdsCard.astro', 'src/components/status/StatusPlaneCard.astro',
    'src/components/status/PublicMilestonesCard.astro', 'src/data/publicStatus.ts', 'src/pages/status.astro'];
  for (const f of files) {
    const s = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), n = countLines(s);
    assert.ok(n <= 110 && n !== nonLines, `${f} has ${n} lines`);
    assert.equal(noHtmlSinks.test(s), false, f);
  }
  const card = readFileSync(new URL('../src/components/status/StatsForNerdsCard.astro', import.meta.url), 'utf8');
  assert.ok(card.includes('boundRawJson(') && !/JSON\.stringify/.test(card));
  const client = readFileSync(new URL('../src/lib/status/client.ts', import.meta.url), 'utf8');
  assert.ok(!/dataset\.[a-zA-Z]+\s*=\s*(?:JSON|bound)/.test(client));
});

test('live v1/*.json renders Operational, Tracking for uptime_bp=0, 99.95% for 9995, milestones, and craft', async () => {
  const load = (f) => readFileSync(new URL(`../public/v1/${f}`, import.meta.url), 'utf8');
  const files = { '/v1/status.json': load('status.json'), '/v1/stats.json': load('stats.json'), '/v1/milestones.json': load('milestones.json'), '/v1/build-craft.json': load('build-craft.json') };
  const map = await mountWith(async (u) => files[u] ? { ok: true, headers: jsonHeaders(), text: async () => files[u] } : { ok: false, headers: new Headers(), text: async () => '{}' });
  assert.equal(map.get('[data-status-badge]').textContent, 'Operational ✓');
  assert.equal(map.get('[data-status-source]').textContent, 'Live edge snapshot');
  assert.equal(map.get('[data-stat-uptime]').textContent, 'Tracking');
  assert.ok(map.get('[data-milestones-list]').children.length > 0 && map.get('[data-milestones-list]').children[0]?.children[1]?.textContent !== 'Unavailable');
  assert.ok(map.get('[data-craft-summary]').textContent.includes('328 checks passing across 5 suites'));
  const st9995 = JSON.parse(files['/v1/stats.json']); st9995.stats.uptime_bp = 9995;
  const map2 = await mountWith(async (u) => ({ ok: true, headers: jsonHeaders(), text: async () => u === '/v1/stats.json' ? JSON.stringify(st9995) : (files[u] ?? '{}') }));
  assert.equal(map2.get('[data-stat-uptime]').textContent, '99.95%');
});
