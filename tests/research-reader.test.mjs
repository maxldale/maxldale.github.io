import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildLinearDiff } from '../src/lib/research/lineDiff.ts';
import { parseResearchMarkdown } from '../src/lib/research/markdownBlocks.ts';
import { renderInlineMarkdown } from '../src/lib/research/markdownInline.ts';
import {
  buildAddressBarUrl,
  buildShareUrl,
  FULL_READ_ESTIMATES,
  getViewMeta,
  resolveReaderState,
} from '../src/lib/research/manifoldViews.ts';
import { initManifoldReader } from '../src/scripts/research/manifoldReader.ts';

const SITE_ROOT = fileURLToPath(new URL('..', import.meta.url));
const readRel = (rel) => readFileSync(join(SITE_ROOT, rel), 'utf8');

function lum(hex) {
  const c = hex.trim().replace(/^#/, '');
  const [r, g, b] = [0, 2, 4].map((i) => {
    const s = parseInt(c.slice(i, i + 2), 16) / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

function collectIds(blocks, prefix = '') {
  const ids = new Set();
  for (const b of blocks) {
    if (b.kind === 'heading') ids.add(`${prefix}${b.id}`);
    if (b.kind === 'figure' && b.num) ids.add(`${prefix}figure-${b.num}`);
    if (b.kind === 'details' || b.kind === 'blockquote') {
      for (const id of collectIds(b.blocks, prefix)) ids.add(id);
    }
  }
  return ids;
}

function makeEl(tag, attrs = {}) {
  const listeners = new Map();
  const el = {
    tagName: tag.toUpperCase(),
    attributes: new Map(Object.entries(attrs)),
    dataset: {},
    children: [],
    parentElement: null,
    hidden: false,
    open: false,
    tabIndex: 0,
    textContent: '',
    scrolled: false,
    focused: false,
    setAttribute(k, v) { this.attributes.set(k, String(v)); if (k === 'hidden') this.hidden = true; },
    getAttribute(k) { return this.attributes.get(k) ?? null; },
    hasAttribute(k) { return this.attributes.has(k); },
    addEventListener(type, fn) { listeners.set(type, [...(listeners.get(type) ?? []), fn]); },
    async trigger(type, extra = {}) {
      const ev = { target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...extra };
      for (const fn of listeners.get(type) ?? []) await fn(ev);
      let p = this.parentElement;
      while (p) { for (const fn of p.getListeners(type)) await fn(ev); p = p.parentElement; }
      return ev;
    },
    getListeners(type) { return listeners.get(type) ?? []; },
    closest(sel) {
      if (sel === 'a[data-jump-level]' && this.tagName === 'A' && this.dataset.jumpLevel) return this;
      return this.parentElement?.closest?.(sel) ?? null;
    },
    scrollIntoView() { this.scrolled = true; },
    focus() { this.focused = true; },
    append(...kids) { for (const k of kids) { k.parentElement = this; this.children.push(k); } },
  };
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('data-')) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      el.dataset[camel] = String(v);
    }
  }
  return el;
}

test('all 9 manifold markdown views + glossary parse cleanly with zero hygiene leaks and valid jump anchors', () => {
  const files = [
    'public-1m.md', 'public-3m.md', 'public-guide.md',
    'builder-1m.md', 'builder-3m.md', 'builder-guide.md',
    'formal-1m.md', 'formal-3m.md', 'glossary.md', 'v04.md', 'v05.md',
  ];
  const parsed = {};
  const numRe = new RegExp(`\\b${'8' + '8'}\\b`);
  const limitRe = new RegExp(`\\b${100 + 10}\\b`);
  const avoidRe = new RegExp(`\\b(?:${['syn' + 'ergy', 'lever' + 'age', 'so' + 'ak', 'dog' + 'food', 'dog' + 'fooding'].join('|')})\\b`, 'i');
  for (const f of files) {
    const rel = `src/data/research/manifold/${f}`;
    const raw = readRel(rel);
    assert.equal(/\bProprietary\b/i.test(raw), false, `Proprietary notice in ${rel}`);
    assert.equal(limitRe.test(raw), false, `Internal line limit leaked in ${rel}`);
    assert.equal(numRe.test(raw), false, `Restricted integer leaked in ${rel}`);
    assert.equal(avoidRe.test(raw), false, `Restricted prose term in ${rel}`);
    const blocks = parseResearchMarkdown(raw);
    const json = JSON.stringify(blocks);
    assert.equal(/\$(?!\$)[^$\n]+\$|\$\$/.test(json), false, `Raw LaTeX leaked in ${rel}`);
    parsed[f] = { raw, blocks };
  }

  assert.ok(parsed['public-guide.md'].blocks.some((b) => b.kind === 'blockquote'));
  assert.ok(parsed['public-guide.md'].blocks.filter((b) => b.kind === 'details').length >= 4);
  assert.ok(parsed['builder-guide.md'].blocks.filter((b) => b.kind === 'details').length >= 2);
  assert.ok(parsed['glossary.md'].blocks.some((b) => b.kind === 'heading' && b.id === 'glossary-for-curious-readers'));
  assert.ok(parsed['glossary.md'].blocks.some((b) => b.kind === 'table' && b.rows.length === 15));
  assert.ok(parsed['glossary.md'].blocks.some((b) => b.kind === 'heading' && b.id === 'new-in-v0-5'));
  const v05Table = parsed['glossary.md'].blocks.find((b) => b.kind === 'table' && b.rows.length === 3);
  assert.ok(v05Table, 'Expected 3-row v0.5 glossary table');
  const v05TableText = JSON.stringify(v05Table.rows);
  for (const term of ['Proof of Execution (PoE)', 'Clean-Room Sandboxed Connector', 'Three-Part Clarity Contract']) {
    assert.ok(v05TableText.includes(term), `Missing v0.5 glossary term: ${term}`);
  }
  for (const pf of ['public-1m.md', 'public-3m.md', 'public-guide.md']) {
    assert.ok(parsed[pf].raw.includes('Trains on Custom Tracks'), `Missing updated title in ${pf}`);
    assert.equal(/switchyard|guessing machine/i.test(parsed[pf].raw), false, `Stale Switchyard/Guessing Machine wording in ${pf}`);
  }
  assert.ok(parsed['public-1m.md'].raw.includes('bumper cars'));
  assert.ok(parsed['public-3m.md'].raw.includes('straw straight through an onion'));
  assert.ok(parsed['public-guide.md'].raw.includes('bumper cars') && parsed['public-guide.md'].raw.includes('straw straight through an onion'));
  assert.equal(/safe road network/i.test(parsed['glossary.md'].raw), false, 'Stale road-network phrasing in glossary.md');
  assert.ok(parsed['glossary.md'].raw.includes('compact, finite interior'));

  const targetIds = {
    'public:full': collectIds(parsed['public-guide.md'].blocks, 'pub-'),
    'builder:full': collectIds(parsed['builder-guide.md'].blocks, 'bld-'),
    'formal:full': collectIds(parsed['v05.md'].blocks, ''),
  };
  assert.ok(readRel('src/components/research/ManifoldPanelDeck.astro').includes("['formal', 'full', v05Raw]"));
  for (const f of files) {
    for (const m of parsed[f].raw.matchAll(/\(\?level=(public|builder|formal)&pace=(1m|3m|full)(?:#([a-z0-9-]+))?\)/g)) {
      if (m[3]) {
        const key = `${m[1]}:${m[2]}`;
        assert.ok(targetIds[key]?.has(m[3]), `Broken cross-link target ${m[0]} in ${f}`);
      }
    }
  }
});

test('renderInlineMarkdown emits data-jump attributes for cross-links and details summaries render inline math', () => {
  const link = renderInlineMarkdown('[Public §1](?level=public&pace=full#pub-1-the-hidden-tax-inside-modern-software)');
  assert.ok(link.includes('data-jump-level="public"'));
  assert.ok(link.includes('data-jump-pace="full"'));
  assert.ok(link.includes('data-jump-target="pub-1-the-hidden-tax-inside-modern-software"'));

  const nestedEmLink = renderInlineMarkdown('*(Jump → [Public §1](?level=public&pace=full#pub-1-the-hidden-tax-inside-modern-software))*');
  assert.ok(nestedEmLink.includes('<em>(Jump') && nestedEmLink.includes('<a ') && nestedEmLink.includes('>Public §1</a>)</em>'));
  assert.ok(nestedEmLink.includes('data-jump-target="pub-1-the-hidden-tax-inside-modern-software"'));

  const nestedStrongCodeLink = renderInlineMarkdown('**[`§1`](?level=formal&pace=full#abstract):**');
  assert.match(nestedStrongCodeLink, /^<strong><a [^>]+data-jump-target="abstract"[^>]*><code>§1<\/code><\/a>:<\/strong>$/);

  const blocks = parseResearchMarkdown(readRel('src/data/research/manifold/public-guide.md'));
  const detWithMath = blocks.find((b) => b.kind === 'details' && b.summaryHtml.includes('<span class="katex">'));
  assert.ok(detWithMath, 'Expected KaTeX MathML inside <summary> of public-guide.md');
  assert.equal(detWithMath.summaryHtml.includes('$'), false);
});

test('manifoldViews resolves query defaults and share URLs accurately', () => {
  assert.deepEqual(resolveReaderState(''), { level: 'formal', pace: 'full' });
  assert.deepEqual(resolveReaderState('?level=public&pace=3m'), { level: 'public', pace: '3m' });
  assert.deepEqual(resolveReaderState('?level=builder'), { level: 'builder', pace: 'full' });
  assert.deepEqual(resolveReaderState('?pace=1m'), { level: 'formal', pace: '1m' });
  assert.deepEqual(resolveReaderState('?level=bad&pace=xyz'), { level: 'formal', pace: 'full' });
  assert.deepEqual(FULL_READ_ESTIMATES, { public: '~6 min', builder: '~8 min', formal: '~15 min' });
  assert.equal(getViewMeta('public', 'full').idPrefix, 'pub-');
  assert.equal(getViewMeta('builder', 'full').idPrefix, 'bld-');
  assert.equal(getViewMeta('formal', 'full').idPrefix, '');

  const base = 'https://maxldale.com/research/deterministic-valid-state-manifolds/';
  assert.equal(buildAddressBarUrl(base, 'public', '3m'), '/research/deterministic-valid-state-manifolds/?level=public&pace=3m');
  assert.equal(buildAddressBarUrl(`${base}?level=public&pace=3m`, 'formal', 'full'), '/research/deterministic-valid-state-manifolds/');
  assert.equal(buildShareUrl(base, 'formal', 'full'), `${base}?level=formal&pace=full`);
});

test('initManifoldReader switches 3x3 panels, updates history, expands details on jump links, and copies view URLs', async () => {
  const bar = makeEl('aside', { 'data-rr-bar': '' });
  const deck = makeEl('div', { 'data-rr-panels': '' });
  const statusLvl = makeEl('strong', { 'data-rr-status-level': '' });
  const statusPace = makeEl('strong', { 'data-rr-status-pace': '' });
  const est = makeEl('span', { 'data-rr-full-est': '' });
  const live = makeEl('span', { 'data-rr-live': '' });
  const copyBtn = makeEl('button', { 'data-rr-copy': '' });
  const btnsLvl = ['public', 'builder', 'formal'].map((l) => makeEl('button', { 'data-rr-level': l, 'aria-pressed': String(l === 'formal') }));
  const btnsPace = ['1m', '3m', 'full'].map((p) => makeEl('button', { 'data-rr-pace': p, 'aria-pressed': String(p === 'full') }));
  const panels = [];
  for (const l of ['public', 'builder', 'formal']) {
    for (const p of ['1m', '3m', 'full']) {
      const panel = makeEl('section', { id: `panel-${l}-${p}`, 'data-rr-panel': '', 'data-rr-level': l, 'data-rr-pace': p });
      panel.hidden = !(l === 'formal' && p === 'full');
      panels.push(panel);
    }
  }
  const jumpTarget = makeEl('h2', { id: 'bld-2-collapse-pipelines-and-turn-the-cache-into-an-admissibility-gate' });
  const detailsWrap = makeEl('details');
  detailsWrap.append(jumpTarget);
  panels.find((x) => x.dataset.rrLevel === 'builder' && x.dataset.rrPace === 'full').append(detailsWrap);
  const jumpLink = makeEl('a', { href: '?level=builder&pace=full#bld-2-collapse-pipelines-and-turn-the-cache-into-an-admissibility-gate', 'data-jump-level': 'builder', 'data-jump-pace': 'full', 'data-jump-target': jumpTarget.getAttribute('id') });
  panels.find((x) => x.dataset.rrLevel === 'public' && x.dataset.rrPace === '1m').append(jumpLink);
  deck.append(...panels);

  const historyCalls = [];
  const copied = [];
  const win = { location: { search: '', href: 'https://maxldale.com/research/deterministic-valid-state-manifolds/', hash: '' }, history: { replaceState: (_s, _t, u) => { historyCalls.push(u); win.location.href = `https://maxldale.com${u}`; } } };
  const doc = {
    documentElement: { dataset: {} },
    querySelector(sel) {
      if (sel === '[data-rr-bar]') return bar;
      if (sel === '[data-rr-panels]') return deck;
      return null;
    },
    getElementById(id) { return id === jumpTarget.getAttribute('id') ? jumpTarget : null; },
  };
  bar.querySelector = (s) => ({ '[data-rr-full-est]': est, '[data-rr-status-level]': statusLvl, '[data-rr-status-pace]': statusPace, '[data-rr-live]': live, '[data-rr-copy]': copyBtn }[s] ?? null);
  bar.querySelectorAll = (s) => (s === '[data-rr-level]' ? btnsLvl : s === '[data-rr-pace]' ? btnsPace : []);
  deck.querySelectorAll = () => panels;

  initManifoldReader(doc, win, { clipboard: { writeText: async (txt) => { copied.push(txt); } } });
  assert.equal(bar.dataset.bound, '1');
  await btnsLvl[0].trigger('click');
  assert.equal(est.textContent, '(~6 min)');
  assert.equal(btnsLvl[0].getAttribute('aria-pressed'), 'true');
  assert.equal(historyCalls.at(-1), '/research/deterministic-valid-state-manifolds/?level=public&pace=full');

  await btnsPace[0].trigger('click');
  assert.equal(panels.find((x) => x.dataset.rrLevel === 'public' && x.dataset.rrPace === '1m').hidden, false);
  await jumpLink.trigger('click');
  assert.equal(detailsWrap.open, true);
  assert.equal(jumpTarget.scrolled, true);
  assert.equal(jumpTarget.focused, true);

  await copyBtn.trigger('click');
  assert.equal(copied[0], 'https://maxldale.com/research/deterministic-valid-state-manifolds/?level=builder&pace=full');
  assert.equal(copyBtn.dataset.copied, 'true');
});

test('initManifoldReader opens ancestor <details> and focuses/scrolls on default formal+full hash deep links', () => {
  const bar = makeEl('aside', { 'data-rr-bar': '' });
  const deck = makeEl('div', { 'data-rr-panels': '' });
  const panel = makeEl('section', { id: 'panel-formal-full', 'data-rr-panel': '', 'data-rr-level': 'formal', 'data-rr-pace': 'full' });
  const detailsWrap = makeEl('details');
  const target = makeEl('h2', { id: 'target-inside-details' });
  detailsWrap.append(target);
  panel.append(detailsWrap);
  deck.append(panel);

  bar.querySelector = () => null;
  bar.querySelectorAll = () => [];
  deck.querySelectorAll = () => [panel];
  const win = {
    location: {
      search: '',
      href: 'https://maxldale.com/research/deterministic-valid-state-manifolds/#target-inside-details',
      hash: '#target-inside-details',
    },
  };
  const doc = {
    documentElement: { dataset: {} },
    querySelector: (sel) => (sel === '[data-rr-bar]' ? bar : sel === '[data-rr-panels]' ? deck : null),
    getElementById: (id) => (id === 'target-inside-details' ? target : null),
  };

  initManifoldReader(doc, win);
  assert.equal(panel.hidden, false);
  assert.equal(detailsWrap.open, true);
  assert.equal(target.scrolled, true);
  assert.equal(target.focused, true);
  assert.equal(target.getAttribute('tabindex'), '-1');
});

test('research-reader.css enforces WCAG AAA (>= 7.0:1) across all 4 themes and modules respect 110L / zero sinks', () => {
  const css = readRel('src/styles/research-reader.css');
  const blocks = [...css.matchAll(/(:root(?:\[[^\]]+\](?:,\s*:root\[[^\]]+\])*)?)\s*\{([^}]+)\}/g)];
  assert.equal(blocks.length, 4, 'Expected 4 theme blocks in research-reader.css');
  for (const [_, sel, body] of blocks) {
    const vars = Object.fromEntries([...body.matchAll(/(--rr-[a-z-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
    assert.ok(contrast(vars['--rr-ink'], vars['--rr-surface']) >= 7.0, `AAA ink fail on ${sel}`);
    assert.ok(contrast(vars['--rr-muted'], vars['--rr-surface-alt']) >= 7.0, `AAA muted fail on ${sel}`);
    assert.ok(contrast(vars['--rr-link'], vars['--rr-surface-alt']) >= 7.0, `AAA link fail on ${sel}`);
    assert.ok(contrast(vars['--rr-active-ink'], vars['--rr-active-bg']) >= 7.0, `AAA active pill fail on ${sel}`);
    assert.ok(contrast(vars['--rr-ok-ink'], vars['--rr-ok-bg']) >= 7.0, `AAA ok badge fail on ${sel}`);
  }

  assert.match(css, /@media\s*\(pointer:\s*coarse\)\s*\{\s*\.rr-pill,\s*\.rr-copy-btn\s*\{\s*min-height:\s*44px;\s*\}\s*\}/);
  assert.ok(css.indexOf('min-height: 36px') < css.indexOf('@media (pointer: coarse)'), 'coarse pointer 44px rule must follow 36px base .rr-copy-btn');
  const diffCss = readRel('src/styles/research-diff.css');
  assert.match(diffCss, /@media\s*\(pointer:\s*coarse\)\s*\{\s*\.research-details\s*>\s*summary\s*\{[^}]*min-height:\s*44px;/);

  for (const rel of [
    'src/lib/research/manifoldViews.ts', 'src/lib/research/markdownHelpers.ts',
    'src/lib/research/markdownInline.ts', 'src/lib/research/markdownBlocks.ts',
    'src/components/research/ManifoldReaderControls.astro', 'src/components/research/ManifoldPanelDeck.astro',
    'src/components/research/ManifoldGlossary.astro', 'src/components/research/WhitepaperArticle.astro',
    'src/components/research/WhitepaperFigure.astro', 'src/components/research/WhitepaperDraftDiffs.astro',
    'src/scripts/research/manifoldReader.ts', 'src/styles/research.css',
    'src/styles/research-diff.css', 'src/styles/research-reader.css',
    'src/pages/research/deterministic-valid-state-manifolds.astro',
  ]) {
    const src = readRel(rel);
    const lines = src.trimEnd().split(/\r?\n/).length;
    assert.ok(lines <= 110, `${rel} exceeds 110L (${lines})`);
    assert.equal(/\b(?:innerHTML|outerHTML)\b/.test(src), false, `DOM HTML sink in ${rel}`);
  }
});

test('v0.4 -> v0.5 linear diff trail covers PoE and clean-room connectors and is wired in WhitepaperDraftDiffs', () => {
  const v04Raw = readRel('src/data/research/manifold/v04.md');
  const v05Raw = readRel('src/data/research/manifold/v05.md');
  const diff = buildLinearDiff('v0.4', 'v0.5', v04Raw, v05Raw);
  assert.ok(diff.addedCount > 0, 'Expected v0.4 -> v0.5 added lines');
  assert.ok(diff.hunks.length > 0, 'Expected non-empty v0.4 -> v0.5 hunks');
  const insText = diff.hunks.flatMap((h) => h.lines).filter((l) => l.kind === 'ins').map((l) => l.text).join('\n');
  assert.match(insText, /Proof of Execution|PoE/i, 'Expected PoE additions in v0.4 -> v0.5 diff');
  assert.match(insText, /clean-room.*connector/i, 'Expected clean-room connector additions in v0.4 -> v0.5 diff');
  const diffAstro = readRel('src/components/research/WhitepaperDraftDiffs.astro');
  assert.ok(diffAstro.includes('v0.4 → v0.5'), 'WhitepaperDraftDiffs.astro must wire v0.4 → v0.5');
  assert.ok(diffAstro.includes('White Paper v0.4 Baseline'), 'WhitepaperDraftDiffs.astro must include v0.4 snapshot');
});

test('built dist whitepaper page preserves 9 panels, single glossary ID, unique HTML IDs, and zero leaks', () => {
  const distHtmlPath = join(SITE_ROOT, 'dist/research/deterministic-valid-state-manifolds/index.html');
  if (!existsSync(distHtmlPath)) return;
  const html = readFileSync(distHtmlPath, 'utf8');
  assert.equal([...html.matchAll(/data-rr-panel\b/g)].length, 9);
  assert.ok(html.includes('id="panel-formal-full"') && !/id="panel-formal-full"[^>]*\shidden\b/.test(html));
  assert.equal([...html.matchAll(/id="glossary-for-curious-readers"/g)].length, 1);
  assert.ok(html.includes('White Paper v0.4 Baseline'));
  assert.ok(html.includes('v0.3 → v0.4'));
  assert.ok(html.includes('v0.4 → v0.5'));
  assert.ok(html.includes('data-jump-target="pub-1-the-hidden-tax-inside-modern-software"'));
  assert.equal(/\(\s*\):|Jump\s*→\s*\)|Go\s*deeper\s*→\s*\)/.test(html), false, 'Dropped nested link inside built HTML');

  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const dupes = ids.filter((id, idx) => ids.indexOf(id) !== idx);
  assert.deepEqual(dupes, [], `Duplicate HTML id(s) found: ${dupes.join(', ')}`);
  assert.equal(/\b(?:innerHTML|outerHTML)\b/.test(html), false);
});
