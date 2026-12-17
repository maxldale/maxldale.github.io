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
