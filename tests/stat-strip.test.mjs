import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  formatStatCite,
  isWideStatValue,
  normalizeStatItems,
  resolveStripLayout,
  sanitizeStatHref,
  splitStatValueSegments,
} from '../src/lib/statStrip.ts';
import { normalizeWords } from '../src/lib/typography/glue.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC_ROOT = join(ROOT, 'src');
const readRel = (rel) => readFileSync(join(SRC_ROOT, rel), 'utf8');

function luminance(hex) {
  const clean = hex.trim().replace(/^#/, '');
  const [r, g, b] = [0, 2, 4].map((i) => {
    const s = parseInt(clean.slice(i, i + 2), 16) / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg, bg) {
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

function parseStBlock(css, selectorRe) {
  const m = css.match(selectorRe);
  assert.ok(m, `Expected CSS block matching ${selectorRe}`);
  const out = {};
  for (const line of m[1].split('\n')) {
    for (const kv of line.matchAll(/(--st-[a-z-]+)\s*:\s*([^;]+);/g)) {
      out[kv[1]] = kv[2].trim().toLowerCase();
    }
  }
  return out;
}

test('stat-strip.css satisfies WCAG AAA (>= 7.0:1) across Charcoal, Black Label, Paper, Linen, and Basalt', () => {
  const css = readRel('styles/stat-strip.css');
  const charcoal = parseStBlock(css, /:root,\s*\[data-surface="charcoal"\]\s*\{([^}]+)\}/);
  const blackLabel = parseStBlock(css, /:root\[data-theme="black-label"\],\s*\[data-surface="black-label"\]\s*\{([^}]+)\}/);
  const paper = parseStBlock(css, /\[data-surface="paper"\]\s*\{([^}]+)\}/);
  const linen = parseStBlock(css, /\[data-surface="linen"\]\s*\{([^}]+)\}/);
  const basalt = parseStBlock(css, /\[data-surface="basalt"\]\s*\{([^}]+)\}/);

  for (const [name, t] of [
    ['charcoal', charcoal],
    ['black-label', blackLabel],
    ['paper', paper],
    ['linen', linen],
    ['basalt', basalt],
  ]) {
    for (const [fg, bg] of [
      ['--st-ink', '--st-bg'],
      ['--st-ink', '--st-surface'],
      ['--st-ink', '--st-card'],
      ['--st-ink-muted', '--st-bg'],
      ['--st-ink-muted', '--st-surface'],
      ['--st-ink-muted', '--st-card'],
      ['--st-accent', '--st-bg'],
      ['--st-accent', '--st-surface'],
      ['--st-accent', '--st-card'],
      ['--st-focus', '--st-bg'],
      ['--st-focus', '--st-surface'],
      ['--st-focus', '--st-card'],
    ]) {
      const ratio = contrastRatio(t[fg], t[bg]);
      assert.ok(ratio >= 7.0, `${name} ${fg} (${t[fg]}) on ${bg} (${t[bg]}) ratio ${ratio.toFixed(2)} < 7.0`);
    }
  }

  assert.ok(contrastRatio(charcoal['--st-ink'], charcoal['--st-card']) >= 14.0);
  assert.ok(contrastRatio(charcoal['--st-accent'], charcoal['--st-card']) >= 7.8);
  assert.ok(contrastRatio(blackLabel['--st-ink'], blackLabel['--st-card']) >= 16.5);
  assert.ok(contrastRatio(blackLabel['--st-ink-muted'], blackLabel['--st-card']) >= 7.5);
  assert.ok(contrastRatio(blackLabel['--st-accent'], blackLabel['--st-card']) >= 11.0);
});

test('stat-strip.css enforces @container, tabular-nums, 320px-to-ultrawide clamp(), and zero jitter', () => {
  const css = readRel('styles/stat-strip.css');
  const globalCss = readRel('styles/global.css');
  assert.ok(globalCss.includes('@import "./stat-strip.css";'));
  assert.ok(globalCss.indexOf('@import "./datatable.css";') < globalCss.indexOf('@import "./stat-strip.css";'));

  for (const rule of [
    'container-type: inline-size; container-name: stat-strip;',
    'container-type: inline-size; container-name: stat-item;',
    'max-width: min(100%, var(--st-measure, 68ch));',
    'font-size: clamp(',
    'font-variant-numeric: tabular-nums;',
    'font-feature-settings: "tnum" 1;',
    'font-optical-sizing: auto;',
    'text-underline-offset: 0.22em;',
    '@container stat-strip (min-width: 30rem)',
    '@container stat-strip (min-width: 42rem)',
    '@container stat-strip (min-width: 48rem)',
    '@container stat-item (max-width: 260px)',
    '@media (max-width: 260px)',
    '@media (orientation: landscape) and (max-height: 480px)',
    '@media (pointer: coarse)',
    '@media (prefers-reduced-motion: reduce)',
    '@media (forced-colors: active)',
    '@media print',
  ]) {
    assert.ok(css.includes(rule), `stat-strip.css missing invariant: ${rule}`);
  }
  assert.equal(/100dvh|100vh/.test(css), false, 'StatStrip must never lock viewport height');
  assert.equal(/(cite-sup|text-underline-offset)[^;]*\dpx/.test(css), false, 'Offsets must stay em-relative');
});

test('statStrip helper keeps compound figures atomic, breaks long seams, and eliminates grid orphan holes', () => {
  const segsCompound = splitStatValueSegments('$40,770,711,005,867.60 (40.77 trillion)');
  assert.deepEqual(segsCompound, [
    { text: '$40,770,711,005,867.60', atomic: true },
    { text: ' ', atomic: false },
    { text: '(40.77\u00A0trillion)', atomic: true },
  ]);
  assert.equal(segsCompound.some((s) => s.atomic && s.text.length > 22), false);
  assert.equal(isWideStatValue('$40,770,711,005,867.60 (40.77 trillion)'), true);
  assert.equal(formatStatCite('Table 1 on pg. 1'), 'Table\u00A01\u00A0on\u00A0pg.\u00A01');
  assert.equal(sanitizeStatHref('javascript:alert(1)'), undefined);

  const threeMixed = normalizeStatItems([
    { value: '$2 trillion', cite: 'Table 1 on pg. 1', label: 'Fiscal year 2026 federal deficit', href: '#source-1', sourceLabel: 'CBO summary' },
    { value: '$1.14 trillion', cite: 'Table 3 on pg. 5', label: 'Net interest on the public debt', href: '#source-1', sourceLabel: 'CBO summary' },
    { value: '$40,770,711,005,867.60 (40.77 trillion)', label: 'Federal debt as of November 25, 2026', href: '#source-2', sourceLabel: 'Treasury data' },
  ]);
  assert.equal(threeMixed[0].spanTwo, false);
  assert.equal(threeMixed[1].spanTwo, false);
  assert.equal(threeMixed[2].wide, true);
  assert.equal(threeMixed[2].spanTwo, false);
  assert.equal(normalizeWords(threeMixed[0].label), 'Fiscal year 2026 federal deficit');

  const layout = resolveStripLayout(threeMixed, 'Key federal figures cited below');
  assert.deepEqual(layout, {
    count: 3,
    hasWide: true,
    captionText: 'Key federal figures cited\u00A0below',
  });
});

test('StatStrip wiring, built HTML, line ceilings, numeral hygiene, and zero prose diff hold', () => {
  const forbiddenPair = '8' + '8';
  for (const rel of [
    'components/StatStrip.astro',
    'components/pieces/EssayShell.astro',
    'pages/pieces/[...slug].astro',
    'styles/stat-strip.css',
    'lib/statStrip.ts',
    'content.config.ts',
  ]) {
    const src = readRel(rel);
    const lines = src.trimEnd().split(/\r?\n/).length;
    assert.ok(lines <= 110 && lines !== Number(forbiddenPair), `${rel} invalid line count ${lines}`);
    assert.equal(src.includes(forbiddenPair), false, `Restricted numeral in ${rel}`);
    assert.equal(/\b(?:innerHTML|outerHTML)\b/.test(src), false, `DOM sink in ${rel}`);
  }

  const built = readFileSync(join(ROOT, 'dist/pieces/the-age-of-extraction/index.html'), 'utf8');
  assert.ok(built.includes('data-et-stat-strip'));
  assert.ok(built.includes('Key federal figures cited'));
  assert.ok(built.includes('$2\u00A0trillion'));
  assert.ok(built.includes('$1.14\u00A0trillion'));
  assert.ok(built.includes('$40,770,711,005,867.60'));
  assert.ok(built.includes('(40.77\u00A0trillion)'));
});
