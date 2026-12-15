import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  buildStoppingHistogram,
  collatzStep,
  computeCollatzChain,
  formatCompactBigInt,
  parsePositiveBigInt,
} from '../src/lib/collatz.ts';
import { buildReverseTree } from '../src/lib/collatz-tree.ts';
import { initCollatzExplorer } from '../src/lib/collatz-render.ts';

const SITE_ROOT = fileURLToPath(new URL('..', import.meta.url));

function contrastRatio(fgHex, bgHex) {
  const lum = hex => {
    const raw = hex.replace('#', '');
    const [r, g, b] = [0, 2, 4].map(i => {
      const s = parseInt(raw.slice(i, i + 2), 16) / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const l1 = lum(fgHex), l2 = lum(bgHex);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function parseHexVars(block) {
  const out = {};
  for (const m of block.matchAll(/--([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    out[m[1]] = m[2].toLowerCase();
  }
  return out;
}

test('exact BigInt Collatz chain computes classic orbits, huge BigInts, and rejects invalid input', () => {
  assert.equal(parsePositiveBigInt('0'), null);
  assert.equal(parsePositiveBigInt('-17'), null);
  assert.equal(parsePositiveBigInt('3.14'), null);
  assert.equal(parsePositiveBigInt('abc'), null);
  assert.equal(parsePositiveBigInt('1,024'), 1024n);
  assert.equal(parsePositiveBigInt('1'.repeat(61)), null);

  const one = computeCollatzChain(1n);
  assert.equal(one.steps, 0);
  assert.equal(one.peak, 1n);

  // Famous n = 27 orbit: 111 steps, peak 9232, glide 96
  const c27 = computeCollatzChain(27n);
  assert.equal(c27.steps, 111);
  assert.equal(c27.peak, 9232n);
  assert.equal(c27.glide, 96);
  assert.equal(c27.oddSteps + c27.evenSteps, 111);
  assert.equal(c27.values[c27.values.length - 1], 1n);
  assert.equal(c27.truncated, false);

  // Exact BigInt arithmetic well above Number.MAX_SAFE_INTEGER
  const huge = (1n << 64n) + 1n;
  const cHuge = computeCollatzChain(huge, 400);
  assert.equal(cHuge.values[0], huge);
  assert.equal(cHuge.values[1], 3n * huge + 1n);
  assert.equal(cHuge.values[2], (3n * huge + 1n) / 2n);
  assert.match(formatCompactBigInt(huge), /digits\)/);

  // Step cap truncates cleanly without looping forever
  const capped = computeCollatzChain(27n, 10);
  assert.equal(capped.steps, 10);
  assert.equal(capped.truncated, true);
});

test('stopping-time histogram invariants hold deterministically across ranges', () => {
  const h100 = buildStoppingHistogram(100, 10);
  assert.equal(h100.limit, 100);
  assert.equal(h100.championN, 97);
  assert.equal(h100.maxSteps, 118);
  assert.equal(h100.bins.reduce((acc, b) => acc + b.count, 0), 100);

  const h1000 = buildStoppingHistogram(1000, 12);
  assert.equal(h1000.championN, 871);
  assert.equal(h1000.maxSteps, 178);
  assert.equal(h1000.bins.reduce((acc, b) => acc + b.count, 0), 1000);
});

test('reverse tree rooted at 1 preserves exact Collatz predecessor invariant on every edge', () => {
  const tree = buildReverseTree(7);
  assert.equal(tree.maxDepth, 7);
  assert.equal(tree.nodes[0].value, 1n);
  const byId = new Map(tree.nodes.map(n => [n.id, n]));
  assert.equal(byId.size, tree.nodes.length, 'duplicate node IDs forbidden');
  assert.ok(byId.has('16') && byId.has('5') && byId.has('10') && byId.has('3'));

  for (const edge of tree.edges) {
    const parent = byId.get(edge.fromId);
    const child = byId.get(edge.toId);
    assert.ok(parent && child);
    assert.equal(collatzStep(child.value), parent.value, `edge ${child.id} -> ${parent.id} broke collatzStep`);
    assert.equal(child.depth, parent.depth + 1);
  }
  for (const node of tree.nodes) {
    assert.ok(Number.isFinite(node.x) && Number.isFinite(node.y));
  }
});

test('Collatz DOM/SVG controller renders with zero HTML sinks and handles interactive clicks & errors', () => {
  const makeNode = (tag, id = '', dataset = {}) => {
    const attrs = new Map(), listeners = new Map();
    const node = {
      tagName: tag.toUpperCase(),
      id,
      dataset: { ...dataset },
      className: '',
      value: id === 'collatz-n' ? '27' : id === 'collatz-hist-limit' ? '100' : id === 'collatz-tree-depth' ? '5' : '',
      textContent: '',
      children: [],
      get firstChild() { return node.children[0] || null; },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: k => attrs.get(k) ?? null,
      append: (...xs) => node.children.push(...xs),
      removeChild: x => { node.children = node.children.filter(c => c !== x); },
      addEventListener: (t, fn) => {
        if (!listeners.has(t)) listeners.set(t, []);
        listeners.get(t).push(fn);
      },
      trigger: (t, evt = {}) => { for (const fn of listeners.get(t) || []) fn(evt); },
    };
    Object.defineProperty(node, 'innerHTML', {
      get() { throw new Error('innerHTML forbidden'); },
      set() { throw new Error('innerHTML forbidden'); },
    });
    return node;
  };

  const ids = [
    'collatz-form', 'collatz-n', 'collatz-status', 'collatz-chips',
    'collatz-traj-svg', 'collatz-hist-svg', 'collatz-tree-svg',
    'collatz-hist-limit', 'collatz-hist-meta', 'collatz-tree-depth',
    'collatz-tree-meta', 'collatz-surface-btn',
    'cz-stat-steps', 'cz-stat-peak', 'cz-stat-parity', 'cz-stat-glide',
  ];
  const byId = new Map(ids.map(id => [id, makeNode('div', id)]));
  const presetBtn = makeNode('button', '', { preset: '97' });
  const root = {
    dataset: { collatzSurface: 'dark' },
    querySelector: sel => (sel.startsWith('#') ? byId.get(sel.slice(1)) || null : null),
    querySelectorAll: sel => (sel === '[data-preset]' ? [presetBtn] : []),
  };
  const doc = {
    createElement: tag => makeNode(tag),
    createElementNS: (_ns, tag) => makeNode(tag),
  };

  const ctl = initCollatzExplorer(root, doc);
  assert.ok(ctl);
  assert.equal(byId.get('cz-stat-steps').textContent, '111');
  assert.equal(byId.get('cz-stat-peak').textContent, '9232');
  assert.ok(byId.get('collatz-traj-svg').children.length >= 3);
  assert.ok(byId.get('collatz-hist-svg').children.length >= 3);
  assert.ok(byId.get('collatz-tree-svg').children.length >= 3);

  // Preset click switches to 97 (118 steps)
  presetBtn.trigger('click');
  assert.equal(byId.get('cz-stat-steps').textContent, '118');

  // Invalid input reports accessible error cleanly
  assert.equal(ctl.inspect('0'), false);
  assert.equal(byId.get('collatz-status').dataset.kind, 'error');

  // Surface toggle flips Dark <-> Light AAA
  byId.get('collatz-surface-btn').trigger('click');
  assert.equal(root.dataset.collatzSurface, 'light');
});

test('Collatz CSS meets WCAG AAA (>= 7.0:1) on Dark, Black Label OLED, and Light surfaces with zero sinks', () => {
  const css = readFileSync(join(SITE_ROOT, 'src/styles/collatz.css'), 'utf8');
  const darkMatch = css.match(/\.collatz-shell\s*\{([^}]+)\}/);
  const oledMatch = css.match(/:root\[data-theme="black-label"\]\s+\.collatz-shell[^{]*\{([^}]+)\}/);
  const lightMatch = css.match(/\.collatz-shell\[data-collatz-surface="light"\]\s*\{([^}]+)\}/);
  assert.ok(darkMatch && oledMatch && lightMatch);

  const dark = parseHexVars(darkMatch[1]);
  const oled = { ...dark, ...parseHexVars(oledMatch[1]) };
  const light = { ...dark, ...parseHexVars(lightMatch[1]) };
  const pairs = [
    ['cz-ink', 'cz-bg'],
    ['cz-ink', 'cz-card'],
    ['cz-ink', 'cz-node-bg'],
    ['cz-muted', 'cz-bg'],
    ['cz-muted', 'cz-card'],
    ['cz-accent-ink', 'cz-accent'],
    ['cz-err-ink', 'cz-err-bg'],
  ];
  for (const [label, vars] of [['dark', dark], ['black-label', oled], ['light', light]]) {
    for (const [fg, bg] of pairs) {
      const ratio = contrastRatio(vars[fg], vars[bg]);
      assert.ok(ratio >= 7.0, `${label} --${fg} on --${bg} contrast ${ratio.toFixed(2)}:1 < 7.0:1 (WCAG AAA)`);
    }
  }

  const sinkRe = /\b(innerHTML|outerHTML|insertAdjacentHTML|eval)\b|set:html/;
  for (const rel of [
    'src/lib/collatz.ts',
    'src/lib/collatz-tree.ts',
    'src/lib/collatz-svg.ts',
    'src/lib/collatz-render.ts',
    'src/components/CollatzExplorer.astro',
    'src/pages/demos/collatz.astro',
    'src/styles/collatz.css',
  ]) {
    const src = readFileSync(join(SITE_ROOT, rel), 'utf8');
    assert.equal(sinkRe.test(src), false, `Forbidden HTML sink in ${rel}`);
  }
  const comp = readFileSync(join(SITE_ROOT, 'src/components/CollatzExplorer.astro'), 'utf8');
  assert.ok(comp.includes('© 2026 aThousandCarets, LLC.') && comp.includes('All rights reserved.'));
  assert.ok(comp.includes('data-atomic'));

  const globalCss = readFileSync(join(SITE_ROOT, 'src/styles/global.css'), 'utf8');
  assert.match(globalCss, /h1,\s*h2,\s*h3,\s*h4\s*\{\s*text-wrap:\s*balance;\s*\}/);
  assert.match(globalCss, /p,\s*li\s*\{\s*text-wrap:\s*pretty;\s*\}/);
  assert.match(globalCss, /\.atomic,\s*\[data-atomic\]\s*\{\s*white-space:\s*nowrap;\s*\}/);
  assert.match(globalCss, /@media\s*\(max-width:\s*260px\)\s*\{[^}]*\.atomic,\s*\[data-atomic\]\s*\{[^}]*white-space:\s*normal;[^}]*overflow-wrap:\s*break-word;/);
  assert.ok(readFileSync(join(SITE_ROOT, 'src/components/SiteFooter.astro'), 'utf8').includes('data-atomic'));
});
