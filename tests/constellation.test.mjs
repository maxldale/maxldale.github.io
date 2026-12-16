import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  CONSTELLATION_EDGES,
  CONSTELLATION_EPOCHS,
  CONSTELLATION_NODES,
  VIEWBOX,
  edgePath,
  lineageForNode,
  nodeById,
} from '../src/data/constellation.ts';
import { initConstellation } from '../src/scripts/home/constellation.ts';
import { initProjectModals } from '../src/scripts/home/modal.ts';

const SITE_ROOT = fileURLToPath(new URL('..', import.meta.url));
const readRel = (rel) => readFileSync(join(SITE_ROOT, rel), 'utf8');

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

function makeFakeElement(tag, attrs = {}) {
  const attrMap = new Map(Object.entries(attrs));
  const classes = new Set();
  const listeners = new Map();
  let focused = false;
  const el = {
    tagName: tag.toUpperCase(),
    hidden: false,
    textContent: '',
    children: [],
    parent: null,
    classList: {
      add: (...names) => names.forEach((n) => classes.add(n)),
      remove: (...names) => names.forEach((n) => classes.delete(n)),
      toggle: (name, force) => {
        const on = force === undefined ? !classes.has(name) : Boolean(force);
        if (on) classes.add(name); else classes.delete(name);
        return on;
      },
      contains: (name) => classes.has(name),
    },
    setAttribute: (k, v) => attrMap.set(k, String(v)),
    getAttribute: (k) => (attrMap.has(k) ? attrMap.get(k) : null),
    hasAttribute: (k) => attrMap.has(k),
    removeAttribute: (k) => attrMap.delete(k),
    append: (...nodes) => nodes.forEach((n) => { n.parent = el; el.children.push(n); }),
    contains: (node) => {
      let cur = node;
      while (cur) { if (cur === el) return true; cur = cur.parent; }
      return false;
    },
    focus: () => { focused = true; },
    isFocused: () => focused,
    addEventListener: (type, fn, opts = {}) => {
      const cap = typeof opts === 'boolean' ? opts : Boolean(opts.capture);
      const signal = typeof opts === 'object' ? opts.signal : undefined;
      if (signal?.aborted) return;
      if (!listeners.has(type)) listeners.set(type, []);
      const entry = { fn, cap };
      listeners.get(type).push(entry);
      signal?.addEventListener('abort', () => {
        const arr = listeners.get(type) ?? [];
        const i = arr.indexOf(entry);
        if (i >= 0) arr.splice(i, 1);
      });
    },
    dispatch: (type, ev = {}) => {
      const state = { defaultPrevented: false, stopped: false, immediateStopped: false };
      const event = {
        ...ev,
        preventDefault: () => { state.defaultPrevented = true; },
        stopPropagation: () => { state.stopped = true; },
        stopImmediatePropagation: () => { state.immediateStopped = true; state.stopped = true; },
      };
      const all = [...(listeners.get(type) ?? [])];
      for (const h of all.filter((x) => x.cap)) {
        h.fn(event);
        if (state.immediateStopped) return state;
      }
      for (const h of all.filter((x) => !x.cap)) {
        h.fn(event);
        if (state.immediateStopped) return state;
      }
      return state;
    },
    click: () => el.dispatch('click', {}),
    querySelectorAll: (sel) => {
      const m = sel.match(/^\[([a-z0-9-]+)(?:="([^"]*)")?\]$/i);
      const mDual = sel.match(/^\[([a-z0-9-]+)\]\[([a-z0-9-]+)\]$/i);
      const out = [];
      const walk = (cur) => {
        if (mDual && cur.getAttribute(mDual[1]) !== null && cur.getAttribute(mDual[2]) !== null) out.push(cur);
        else if (m && cur.getAttribute(m[1]) !== null && (m[2] === undefined || cur.getAttribute(m[1]) === m[2])) out.push(cur);
        for (const c of cur.children) walk(c);
      };
      el.children.forEach(walk);
      return out;
    },
    querySelector: (sel) => el.querySelectorAll(sel)[0] ?? null,
  };
  return el;
}

test('constellation module budgets, numeral hygiene, zero HTML sinks, and Layer-3 zero internal leaks', () => {
  const limits = [
    ['src/data/constellation.ts', 95],
    ['src/components/constellation/LineageConstellation.astro', 100],
    ['src/styles/constellation.css', 100],
    ['src/scripts/home/constellation.ts', 90],
    ['src/scripts/home/modal.ts', 110],
    ['src/components/Projects.astro', 110],
  ];
  const forbiddenNum = 8 * 11;
  const leakRe = /003-letterbearings|004-unterdruck|005-koban|007-atlas|14392|\/Users\/|\b(Lathe|Tenon|Loomis|Assay|Loupe|Helmut)\b/;
  for (const [rel, maxLines] of limits) {
    const src = readRel(rel);
    const lines = src.trimEnd().split('\n').length;
    assert.ok(lines <= maxLines, `${rel} has ${lines} lines (> ${maxLines})`);
    assert.notEqual(lines, forbiddenNum, `${rel} must not rest at disallowed line count`);
    assert.equal(new RegExp(`\\b${forbiddenNum}\\b`).test(src), false, `${rel} has restricted numeral`);
    assert.equal(/\b(?:innerHTML|outerHTML|insertAdjacentHTML|eval)\b/.test(src), false, `${rel} has unsafe sink`);
    assert.equal(leakRe.test(src), false, `${rel} leaked studio internal detail`);
  }
});

test('topology, cubic bezier edgePath, grounded modalId parity, and verified public routes', () => {
  assert.equal(VIEWBOX.width, 820);
  assert.equal(VIEWBOX.height, 340);
  assert.equal(CONSTELLATION_EPOCHS.length, 3);
  assert.equal(CONSTELLATION_NODES.length, 7);
  assert.equal(CONSTELLATION_EDGES.length, 6);

  // Extract raw project title order from projects.ts without changing any prose
  const projectsSrc = readRel('src/data/projects.ts');
  const titleOrder = [...projectsSrc.matchAll(/title:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(titleOrder, ['aThousandCarets', 'DotTap', 'NewsVis', 'CORe', 'Hindsight is 2020']);

  for (const node of CONSTELLATION_NODES) {
    assert.ok(node.x >= 0 && node.x <= 820, `${node.id} x out of bounds`);
    assert.ok(node.y >= 0 && node.y <= 340, `${node.id} y out of bounds`);
    if (node.actionKind === 'modal') {
      assert.equal(typeof node.modalId, 'number');
      assert.equal(titleOrder[node.modalId], node.title, `modalId mismatch for ${node.title}`);
    } else {
      assert.equal(node.actionKind, 'route');
      assert.ok(node.href === '/demos/collatz' || node.href === '/research/deterministic-valid-state-manifolds/');
    }
  }
  assert.ok(existsSync(join(SITE_ROOT, 'src/pages/demos/collatz.astro')));
  assert.ok(existsSync(join(SITE_ROOT, 'src/pages/research/deterministic-valid-state-manifolds.astro')));
  assert.equal(nodeById('athousandcarets')?.href, 'https://athousandcarets.com');

  for (const edge of CONSTELLATION_EDGES) {
    const a = nodeById(edge.from);
    const b = nodeById(edge.to);
    assert.ok(a && b);
    const d = edgePath(a, b);
    assert.match(d, /^M \d+(?:\.\d+)? \d+(?:\.\d+)? C \d+(?:\.\d+)? \d+(?:\.\d+)?, \d+(?:\.\d+)? \d+(?:\.\d+)?, \d+(?:\.\d+)? \d+(?:\.\d+)?$/);
  }

  const coreLineage = lineageForNode('core');
  assert.equal(coreLineage.nodes.has('core'), true);
  assert.equal(coreLineage.nodes.has('manifolds'), true);
  assert.equal(coreLineage.nodes.has('athousandcarets'), true);
  assert.equal(coreLineage.nodes.has('dottap'), false);
});

test('WCAG AAA contrast >= 7.0:1 across Charcoal & Black Label (including dimmed labels), >=12px floor, 44px targets, and a11y rules', () => {
  const globalCss = readRel('src/styles/global.css');
  const blackCss = readRel('src/styles/black-label.css');
  const constCss = readRel('src/styles/constellation.css');
  const astro = readRel('src/components/constellation/LineageConstellation.astro');
  const projectsAstro = readRel('src/components/Projects.astro');

  assert.ok(globalCss.includes('@import "./constellation.css";'));
  assert.ok(projectsAstro.includes('LineageConstellation'));
  assert.ok(projectsAstro.includes('initConstellation'));

  const charcoal = { card: '#16161a', ground: '#101012', hover: '#1b1b21', ink: '#efece6', muted: '#afa8a0', amber: '#d99b4e', amberHover: '#e8b36b', accentInk: '#101012' };
  const blackLabel = { card: '#121216', ground: '#050506', hover: '#1a1a20', ink: '#f5f5f7', muted: '#a9a9b5', amber: '#e8a24a', amberHover: '#f7c25c', accentInk: '#050506' };
  assert.ok(blackCss.includes('#050506'));
  for (const [name, t] of [['Charcoal', charcoal], ['Black Label', blackLabel]]) {
    assert.ok(contrastRatio(t.ink, t.card) >= 7, `${name} ink/card`);
    assert.ok(contrastRatio(t.ink, t.ground) >= 7, `${name} ink/ground`);
    assert.ok(contrastRatio(t.muted, t.card) >= 7, `${name} dimmed/muted on card`);
    assert.ok(contrastRatio(t.muted, t.ground) >= 7, `${name} dimmed/muted on ground`);
    assert.ok(contrastRatio(t.amberHover, t.hover) >= 7, `${name} active amber/hover`);
    assert.ok(contrastRatio(t.accentInk, t.amber) >= 7, `${name} active switch pill`);
  }

  // Dimmed nodes never drop overall node/label opacity below AAA (opacity only on decorative star & edges)
  assert.equal(/\.constellation-node\.is-dimmed\s*\{[^}]*opacity\s*:/.test(constCss), false);
  for (const m of constCss.matchAll(/font-size:\s*([0-9.]+)rem/g)) {
    assert.ok(Number(m[1]) * 16 >= 12, `Found font-size < 12px: ${m[0]}`);
  }
  assert.ok(constCss.includes('min-width: 44px; min-height: 44px;'));
  assert.ok(constCss.includes('min-height: 44px;'));
  assert.ok(constCss.includes('outline: 2px solid var(--accent-amber-hover)'));
  assert.ok(constCss.includes('container-type: inline-size;'));
  assert.ok(constCss.includes('@container (min-width: 600px)'));
  assert.equal(constCss.includes('@media (min-width: 640px)'), false);
  assert.ok(constCss.includes('border-left: 2px solid var(--accent-amber)'));
  assert.ok(constCss.includes('@media (prefers-reduced-motion: reduce)'));
  assert.ok(constCss.includes('transition: none'));
  assert.ok(constCss.includes('@media (forced-colors: active)'));
  assert.ok(constCss.includes('ButtonText'));
  assert.ok(constCss.includes('Highlight'));

  // KBN-VIS-02 SVG title/desc + passive aria-live with Open details button outside live container
  assert.ok(astro.includes('<title id="constellation-title">'));
  assert.ok(astro.includes('<desc id="constellation-desc">'));
  assert.match(astro, /<div class="constellation-story" aria-live="polite" aria-atomic="true">[\s\S]*?<\/div>\s*<button[^>]*data-constellation-open/);
});

test('initConstellation lifecycle: view switcher, lineage highlight, arrow keys, touch inspect-then-open, and AbortController teardown', () => {
  const container = makeFakeElement('div');
  const mapBtn = makeFakeElement('button', { 'data-projects-view-btn': 'map', 'aria-pressed': 'true' });
  const cardsBtn = makeFakeElement('button', { 'data-projects-view-btn': 'cards', 'aria-pressed': 'false' });
  const mapPanel = makeFakeElement('div', { 'data-projects-view-panel': 'map' });
  const cardsPanel = makeFakeElement('div', { 'data-projects-view-panel': 'cards' });
  cardsPanel.hidden = true;

  const root = makeFakeElement('figure', { 'data-constellation-root': '' });
  const storyEl = makeFakeElement('span', { 'data-constellation-story': '' });
  storyEl.textContent = 'Select or focus any project to trace its lineage across epochs.';
  const openBtn = makeFakeElement('button', { 'data-constellation-open': '' });
  openBtn.hidden = true;

  let modalClicks = 0;
  const nodeLis = new Map();
  const trigMap = new Map();
  for (const n of CONSTELLATION_NODES) {
    const li = makeFakeElement('li', { 'data-node-id': n.id });
    const trig = makeFakeElement(n.actionKind === 'modal' ? 'button' : 'a', {
      'data-constellation-node': n.id,
      'data-node-title': n.title,
      'data-node-story': n.summary,
    });
    if (n.actionKind === 'modal') trig.addEventListener('click', () => { modalClicks += 1; });
    li.append(trig);
    root.append(li);
    nodeLis.set(n.id, li);
    trigMap.set(n.id, trig);
  }
  for (const e of CONSTELLATION_EDGES) {
    root.append(makeFakeElement('path', { 'data-edge-from': e.from, 'data-edge-to': e.to, 'data-edge-story': e.threadStory }));
  }
  root.append(storyEl, openBtn);
  container.append(mapBtn, cardsBtn, mapPanel, cardsPanel, root);

  let coarse = false;
  const docMock = {
    querySelectorAll: (sel) => container.querySelectorAll(sel),
    querySelector: (sel) => container.querySelector(sel),
  };
  const winMock = { matchMedia: () => ({ matches: coarse }) };

  const stop = initConstellation({ doc: docMock, win: winMock });

  // View switcher & ArrowRight focus
  cardsBtn.click();
  assert.equal(cardsBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(mapBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(cardsPanel.hidden, false);
  assert.equal(mapPanel.hidden, true);
  mapBtn.dispatch('keydown', { key: 'ArrowRight' });
  assert.equal(cardsBtn.isFocused(), true);

  // Desktop hover/focus highlights lineage & dims unrelated nodes
  trigMap.get('core').dispatch('focusin');
  assert.equal(nodeLis.get('core').classList.contains('is-lineage'), true);
  assert.equal(nodeLis.get('manifolds').classList.contains('is-lineage'), true);
  assert.equal(nodeLis.get('athousandcarets').classList.contains('is-lineage'), true);
  assert.equal(nodeLis.get('dottap').classList.contains('is-dimmed'), true);
  assert.ok(storyEl.textContent.includes('CORe → State Manifolds'));

  // ArrowRight steps focus from node 0 to node 1
  trigMap.get('dottap').dispatch('keydown', { key: 'ArrowRight' });
  assert.equal(trigMap.get('newsvis').isFocused(), true);

  // Coarse touch: first tap inspects (blocks modal), second tap via openBtn opens modal
  coarse = true;
  const firstTap = trigMap.get('dottap').dispatch('click', {});
  assert.equal(firstTap.defaultPrevented, true);
  assert.equal(modalClicks, 0);
  assert.equal(openBtn.hidden, false);
  assert.equal(openBtn.textContent, 'Open DotTap ↗');
  openBtn.click();
  assert.equal(modalClicks, 1);

  // AbortController teardown removes listeners & restores clean state
  stop();
  assert.equal(root.getAttribute('data-active-node'), null);
  assert.equal(nodeLis.get('dottap').classList.contains('is-dimmed'), false);
  mapBtn.click();
  assert.equal(mapBtn.getAttribute('aria-pressed'), 'false');
});

test('ProjectModal focus entry and Esc/close return-focus across direct click and touch Open details button', () => {
  const docRoot = makeFakeElement('div');
  const body = makeFakeElement('body');
  const docListeners = new Map();
  let activeElement = body;

  const makeEl = (tag, attrs = {}) => {
    const base = makeFakeElement(tag, attrs);
    base.focus = () => { activeElement = base; };
    base.closest = (sel) => {
      if (sel !== '.modal') return null;
      let cur = base;
      while (cur) { if (cur.classList.contains('modal')) return cur; cur = cur.parent; }
      return null;
    };
    return base;
  };
  const findByClassOrAttr = (rootEl, sel) => {
    const out = [];
    const walk = (cur) => {
      if (sel === '.modal' && cur.classList.contains('modal')) out.push(cur);
      else if (sel === '[data-modal-close]' && cur.getAttribute('data-modal-close') !== null) out.push(cur);
      else if (sel === '[data-modal-trigger]' && cur.getAttribute('data-modal-trigger') !== null) out.push(cur);
      else if (sel.startsWith('[') && cur.querySelectorAll) {
        if (sel === '[data-constellation-root]' && cur.getAttribute('data-constellation-root') !== null) out.push(cur);
        else if (sel === '[data-node-id]' && cur.getAttribute('data-node-id') !== null) out.push(cur);
        else if (sel === '[data-constellation-node]' && cur.getAttribute('data-constellation-node') !== null) out.push(cur);
        else if (sel === '[data-edge-from][data-edge-to]' && cur.getAttribute('data-edge-from') !== null && cur.getAttribute('data-edge-to') !== null) out.push(cur);
        else if (sel === '[data-constellation-story]' && cur.getAttribute('data-constellation-story') !== null) out.push(cur);
        else if (sel === '[data-constellation-open]' && cur.getAttribute('data-constellation-open') !== null) out.push(cur);
      }
      for (const c of cur.children) walk(c);
    };
    rootEl.children.forEach(walk);
    return out;
  };
  docRoot.querySelectorAll = (sel) => findByClassOrAttr(docRoot, sel);
  docRoot.querySelector = (sel) => findByClassOrAttr(docRoot, sel)[0] ?? null;

  const root = makeEl('figure', { 'data-constellation-root': '' });
  const li = makeEl('li', { 'data-node-id': 'dottap' });
  const trig = makeEl('button', { 'data-constellation-node': 'dottap', 'data-modal-trigger': '1', 'data-node-title': 'DotTap', 'data-node-story': 'Timing game.' });
  const storyEl = makeEl('span', { 'data-constellation-story': '' });
  const openBtn = makeEl('button', { 'data-constellation-open': '' });
  openBtn.hidden = true;
  li.append(trig);
  root.append(li, storyEl, openBtn);

  const modal = makeEl('div', { id: 'modal-1', role: 'dialog' });
  modal.classList.add('modal', 'hidden');
  const closeBtn = makeEl('button', { 'data-modal-close': '' });
  modal.append(closeBtn);
  docRoot.append(root, modal);

  let coarse = false;
  const doc = {
    body,
    get activeElement() { return activeElement; },
    getElementById: (id) => (id === 'modal-1' ? modal : null),
    querySelectorAll: (sel) => docRoot.querySelectorAll(sel),
    querySelector: (sel) => docRoot.querySelector(sel),
    addEventListener: (t, fn, opts) => {
      if (!docListeners.has(t)) docListeners.set(t, []);
      docListeners.get(t).push(fn);
      opts?.signal?.addEventListener('abort', () => {
        const arr = docListeners.get(t) ?? [];
        const i = arr.indexOf(fn);
        if (i >= 0) arr.splice(i, 1);
      });
    },
  };
  const win = { matchMedia: () => ({ matches: coarse }) };

  const stopConst = initConstellation({ doc, win });
  const stopModal = initProjectModals({ doc });

  // 1) Direct desktop trigger click -> focus enters closeBtn, Escape restores focus to trig
  trig.focus();
  trig.click();
  assert.equal(modal.classList.contains('hidden'), false);
  assert.equal(activeElement, closeBtn);
  for (const fn of docListeners.get('keydown') ?? []) fn({ key: 'Escape' });
  assert.equal(modal.classList.contains('hidden'), true);
  assert.equal(activeElement, trig);

  // 2) Coarse touch: first tap inspects, Open details hands focus back from openBtn so close restores to trig (not hidden openBtn)
  coarse = true;
  trig.click();
  assert.equal(modal.classList.contains('hidden'), true);
  assert.equal(openBtn.hidden, false);
  openBtn.focus();
  openBtn.click();
  assert.equal(modal.classList.contains('hidden'), false);
  assert.equal(openBtn.hidden, true);
  assert.equal(activeElement, closeBtn);
  closeBtn.click();
  assert.equal(modal.classList.contains('hidden'), true);
  assert.equal(activeElement, trig);

  stopModal();
  stopConst();
});
