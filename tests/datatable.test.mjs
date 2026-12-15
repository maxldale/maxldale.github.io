import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { bindDataTable, initDataTables } from '../src/lib/table/bind.ts';
import { extractTableData } from '../src/lib/table/domExtract.ts';
import { extractSelectedMatrix } from '../src/lib/table/select.ts';
import { collapseCellText, serializeHtmlTable, serializeMarkdown, serializeTsv } from '../src/lib/table/serialize.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC_ROOT = join(ROOT, 'src');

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

function parseDtBlock(css, selectorRe) {
  const m = css.match(selectorRe);
  assert.ok(m, `Expected CSS block matching ${selectorRe}`);
  const out = {};
  for (const line of m[1].split('\n')) {
    for (const kv of line.matchAll(/(--dt-[a-z-]+)\s*:\s*([^;]+);/g)) {
      out[kv[1]] = kv[2].trim().toLowerCase();
    }
  }
  return out;
}

function makeNode(tagName, opts = {}) {
  const attrs = new Map(Object.entries(opts.attrs || {}));
  const listeners = new Map();
  const node = {
    nodeType: 1,
    tagName: tagName.toUpperCase(),
    textContent: opts.text ?? '',
    childNodes: [],
    children: [],
    parentNode: null,
    dataset: { ...(opts.dataset || {}) },
    style: {},
    offsetWidth: opts.offsetWidth ?? 74,
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    setAttribute: (k, v) => attrs.set(k, String(v)),
    hasAttribute: (k) => attrs.has(k),
    removeAttribute: (k) => attrs.delete(k),
    classList: {
      contains: (c) => (attrs.get('class') || '').split(/\s+/).includes(c),
    },
    append(...kids) {
      for (const k of kids) {
        k.parentNode = node;
        node.childNodes.push(k);
        if (k.nodeType === 1) node.children.push(k);
      }
      return node;
    },
    querySelector(sel) {
      if (sel === 'table') return findTag(node, 'TABLE');
      const attrMatch = sel.match(/^\[([a-z-]+)(?:="([^"]*)")?\]$/);
      if (attrMatch) return findAttr(node, attrMatch[1], attrMatch[2]);
      if (sel.startsWith('.')) return findClass(node, sel.slice(1));
      return null;
    },
    addEventListener(t, fn) {
      if (!listeners.has(t)) listeners.set(t, []);
      listeners.get(t).push(fn);
    },
    removeEventListener(t, fn) {
      if (listeners.has(t)) listeners.set(t, listeners.get(t).filter((f) => f !== fn));
    },
    dispatch(t, ev = {}) {
      for (const fn of listeners.get(t) ?? []) fn(ev);
    },
  };
  if (opts.children) node.append(...opts.children);
  return node;
}

const textNode = (v) => ({ nodeType: 3, nodeValue: v, textContent: v, parentNode: null });
function findTag(n, t) {
  if (n.tagName === t) return n;
  for (const c of n.children || []) { const f = findTag(c, t); if (f) return f; }
  return null;
}
function findClass(n, cls) {
  if (n.classList?.contains(cls)) return n;
  for (const c of n.children || []) { const f = findClass(c, cls); if (f) return f; }
  return null;
}
function findAttr(n, k, v) {
  if (n.hasAttribute?.(k) && (v === undefined || n.getAttribute(k) === v)) return n;
  for (const c of n.children || []) { const f = findAttr(c, k, v); if (f) return f; }
  return null;
}

function buildSampleTable() {
  const th1 = makeNode('th', { attrs: { scope: 'col', class: 'px-2', style: 'color:red', 'data-col': 'a' }, children: [textNode('Marker\n  Name')] });
  const th2 = makeNode('th', { attrs: { scope: 'col', class: 'dt-num' }, children: [textNode('Count')] });
  const th3 = makeNode('th', { attrs: { scope: 'col', class: 'dt-center' }, children: [textNode('Notes | Detail')] });
  const td1 = makeNode('td', {
    attrs: { id: 'c1', style: 'background:#101012', 'data-x': '1', rowspan: '2' },
    children: [
      makeNode('strong', { attrs: { class: 'bold', style: 'font-weight:900' }, children: [textNode('Alpha\r\n  Row')] }),
      makeNode('span', { attrs: { class: 'sr-only' }, children: [textNode(' hidden hint')] }),
      makeNode('svg', { children: [makeNode('path')] }),
    ],
  });
  const td2 = makeNode('td', { attrs: { class: 'dt-num', colspan: '2' }, children: [textNode('42\titems')] });
  const td3 = makeNode('td', {
    children: [
      makeNode('del', { children: [textNode('old')] }),
      textNode(' '),
      makeNode('ins', { children: [textNode('new')] }),
      textNode(' '),
      makeNode('code', { attrs: { class: 'tag' }, children: [textNode('<tag>')] }),
      textNode(' '),
      makeNode('a', { attrs: { href: '/pieces/sample' }, children: [textNode('Read'), makeNode('span', { attrs: { 'data-table-ignore': '' }, children: [textNode(' skip')] })] }),
    ],
  });
  const td4 = makeNode('td', { children: [makeNode('em', { children: [textNode('calm | steady')] })] });

  const trHead = makeNode('tr', { children: [th1, th2, th3] });
  const trBody1 = makeNode('tr', { children: [td1, td2] });
  const trBody2 = makeNode('tr', { children: [td3, td4] });
  const table = makeNode('table', {
    children: [makeNode('thead', { children: [trHead] }), makeNode('tbody', { children: [trBody1, trBody2] })],
  });
  return { table, th1, th2, th3, td1, td2, td3, td4 };
}

test('serializeTsv, serializeMarkdown, and collapseCellText normalize whitespace and escape GFM pipes', () => {
  assert.equal(collapseCellText('  line1\r\n\tline2   line3  '), 'line1 line2 line3');
  const tsv = serializeTsv({
    headers: ['Col\tA', 'Col\nB'],
    rows: [['one\r\ntwo', '  42  '], ['three', 'four\tfive']],
  });
  assert.equal(tsv, 'Col A\tCol B\none two\t42\nthree\tfour five');
  assert.equal(tsv.endsWith('\n'), false);

  const md = serializeMarkdown({
    headers: ['Name', 'Mode', 'Count'],
    rows: [['Pipe | Value\nWrap', 'Mid', '12']],
    aligns: ['left', 'center', 'right'],
  });
  assert.equal(md, '| Name | Mode | Count |\n| :--- | :---: | ---: |\n| Pipe \\| Value Wrap | Mid | 12 |');

  const headerless = serializeMarkdown({ headers: [], rows: [['A | B', '1'], ['C', '2']], aligns: ['left', 'right'] });
  assert.equal(headerless, '| A \\| B | 1 |\n| :--- | ---: |\n| C | 2 |');
});

test('extractTableData and serializeHtmlTable strip CSS/classes/SVG while keeping structure & phrasing', () => {
  const { table } = buildSampleTable();
  const data = extractTableData(table);
  assert.deepEqual(data.matrix.headers, ['Marker Name', 'Count', 'Notes | Detail']);
  assert.deepEqual(data.matrix.aligns, ['left', 'right', 'center']);
  assert.deepEqual(data.matrix.rows, [
    ['Alpha Row', '42 items'],
    ['old new <tag> Read', 'calm | steady'],
  ]);

  const html = serializeHtmlTable(data.html);
  assert.equal(/\b(style|class|id|data-)=/.test(html), false, `Leaked attr in ${html}`);
  assert.equal(html.includes('<svg'), false);
  assert.equal(html.includes('hidden hint'), false);
  assert.equal(html.includes('skip'), false);
  assert.equal(html.includes('<a '), false);
  assert.ok(html.includes('<th scope="col">Marker Name</th>'));
  assert.ok(html.includes('<td rowspan="2"><strong>Alpha Row</strong></td>'));
  assert.ok(html.includes('<td colspan="2">42 items</td>'));
  assert.ok(html.includes('<del>old</del> <ins>new</ins> <code>&lt;tag&gt;</code> Read'));
  assert.ok(html.includes('<em>calm | steady</em>'));
});

test('selection copy falls through on single cell and intercepts multi-cell dual-MIME copy', () => {
  const { table, th1, td1, td2, td3 } = buildSampleTable();

  const collapsed = { isCollapsed: true, rangeCount: 1, getRangeAt: () => ({ collapsed: true }) };
  assert.equal(extractSelectedMatrix(table, collapsed), null);

  const singleCell = {
    isCollapsed: false,
    rangeCount: 1,
    toString: () => 'Alpha',
    getRangeAt: () => ({ collapsed: false, intersectsNode: (n) => n === td1 }),
  };
  assert.equal(extractSelectedMatrix(table, singleCell), null);

  const tripleClickQuirk = {
    isCollapsed: false,
    rangeCount: 1,
    toString: () => 'Alpha Row',
    getRangeAt: () => ({
      collapsed: false,
      startContainer: td1.childNodes[0],
      startOffset: 0,
      endContainer: td2,
      endOffset: 0,
      intersectsNode: (n) => n === td1 || n === td2,
    }),
  };
  assert.equal(extractSelectedMatrix(table, tripleClickQuirk), null);

  const cmdASel = {
    isCollapsed: false,
    rangeCount: 1,
    toString: () => 'Full page copy\nMarker Name\nAlpha Row',
    getRangeAt: () => ({
      collapsed: false,
      startContainer: makeNode('body'),
      endContainer: td2,
      intersectsNode: () => true,
    }),
  };
  assert.equal(extractSelectedMatrix(table, cmdASel), null, 'Cmd+A spanning outside table must not hijack page copy');

  const multiCell = {
    isCollapsed: false,
    rangeCount: 1,
    toString: () => 'Marker Name\nAlpha Row',
    getRangeAt: () => ({ collapsed: false, intersectsNode: (n) => n === th1 || n === td1 || n === td2 }),
  };
  const actions = makeNode('div', { attrs: { class: 'dt-table-actions', hidden: '' } });
  const mdBtn = makeNode('button', { attrs: { 'data-copy': 'md' }, children: [textNode('Copy MD')] });
  const tsvBtn = makeNode('button', { attrs: { 'data-copy': 'tsv' }, children: [textNode('Copy TSV')] });
  actions.append(mdBtn, tsvBtn);
  const statusEl = makeNode('span', { attrs: { 'data-copy-status': '' } });
  const wrap = makeNode('figure', { attrs: { 'data-dt-table': '' }, children: [actions, table, statusEl] });

  let sel = singleCell;
  const mockDoc = { querySelectorAll: (s) => (s === '[data-dt-table]' ? [wrap] : []) };
  const cleanupAll = initDataTables(mockDoc, { getSelection: () => sel, clipboard: { writeText: async () => {} } });
  assert.equal(actions.hasAttribute('hidden'), false, 'initDataTables must bind & reveal actions');

  let prevented = false;
  wrap.dispatch('copy', { preventDefault() { prevented = true; }, clipboardData: { setData() {} } });
  assert.equal(prevented, false);

  sel = multiCell;
  const written = {};
  wrap.dispatch('copy', {
    preventDefault() { prevented = true; },
    clipboardData: { setData(mime, val) { written[mime] = val; } },
  });
  assert.equal(prevented, true);
  assert.equal(written['text/plain'], 'Marker Name\nAlpha Row\t42 items');
  assert.ok(written['text/html']?.startsWith('<table><thead><tr><th scope="col">Marker Name</th></tr></thead>'));

  sel = {
    isCollapsed: false,
    rangeCount: 1,
    toString: () => '42 items\nold new',
    getRangeAt: () => ({ collapsed: false, intersectsNode: (n) => n === td2 || n === td3 }),
  };
  const bodyWritten = {};
  wrap.dispatch('copy', {
    preventDefault() { prevented = true; },
    clipboardData: { setData(mime, val) { bodyWritten[mime] = val; } },
  });
  assert.equal(bodyWritten['text/plain'], '42 items\nold new <tag> Read');
  assert.equal(bodyWritten['text/html']?.includes('<thead>'), false);
  assert.ok(bodyWritten['text/html']?.startsWith('<table><tbody>'));
  cleanupAll();
});

test('Copy MD / Copy TSV pills bind dual-MIME write, fallback writeText, minWidth lock & live status', async () => {
  const { table } = buildSampleTable();
  const actions = makeNode('div', { attrs: { class: 'dt-table-actions', hidden: '' } });
  const mdBtn = makeNode('button', { attrs: { 'data-copy': 'md' }, text: 'Copy MD', children: [textNode('Copy MD')], offsetWidth: 72 });
  const tsvBtn = makeNode('button', { attrs: { 'data-copy': 'tsv' }, text: 'Copy TSV', children: [textNode('Copy TSV')], offsetWidth: 78 });
  actions.append(mdBtn, tsvBtn);
  const statusEl = makeNode('span', { attrs: { 'data-copy-status': '' } });
  const wrap = makeNode('figure', { children: [actions, table, statusEl] });

  const texts = [];
  const items = [];
  let pendingTimer = null;
  class MockClipboardItem { constructor(map) { this.map = map; } }
  const cleanup = bindDataTable(wrap, {
    clipboard: {
      write: async (arr) => { items.push(arr[0]); },
      writeText: async (txt) => { texts.push(txt); },
    },
    ClipboardItemCtor: MockClipboardItem,
    setTimer: (fn) => { pendingTimer = fn; return 1; },
    clearTimer: () => {},
  });

  mdBtn.dispatch('click');
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(texts[0]?.includes('| Marker Name | Count | Notes \\| Detail |'));
  assert.equal(mdBtn.textContent, '✓ Copied');
  assert.equal(mdBtn.style.minWidth, '72px');
  assert.equal(statusEl.textContent, 'Copied table as Markdown');
  mdBtn.dispatch('click');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(mdBtn.dataset.idleLabel, 'Copy MD');
  assert.equal(mdBtn.style.minWidth, '72px');
  pendingTimer?.();
  assert.equal(mdBtn.textContent, 'Copy MD');
  assert.equal(mdBtn.style.minWidth, '');
  assert.equal(statusEl.textContent, '', 'reset timer must clear live region for repeated announcements');

  tsvBtn.dispatch('click');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(items.length, 1);
  assert.equal(await items[0].map['text/plain'].text(), 'Marker Name\tCount\tNotes | Detail\nAlpha Row\t42 items\nold new <tag> Read\tcalm | steady');
  assert.ok((await items[0].map['text/html'].text()).includes('<table><thead>'));
  assert.equal(statusEl.textContent, 'Copied table as TSV');
  cleanup?.();
  assert.equal(wrap.dataset.tableBound, undefined);

  const fbActions = makeNode('div', { attrs: { class: 'dt-table-actions', hidden: '' } });
  const fbTsv = makeNode('button', { attrs: { 'data-copy': 'tsv' }, children: [textNode('Copy TSV')] });
  fbActions.append(fbTsv);
  const fbStatus = makeNode('span', { attrs: { 'data-copy-status': '' } });
  const fbWrap = makeNode('figure', { children: [fbActions, table, fbStatus] });
  const fbTexts = [];
  bindDataTable(fbWrap, {
    clipboard: {
      write: async () => { throw new Error('denied'); },
      writeText: async (txt) => { fbTexts.push(txt); },
    },
    ClipboardItemCtor: MockClipboardItem,
    setTimer: () => 2,
    clearTimer: () => {},
  });
  fbTsv.dispatch('click');
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(fbTexts[0]?.startsWith('Marker Name\tCount\tNotes | Detail'));
  assert.equal(fbStatus.textContent, 'Copied table as TSV');
});

test('datatable.css WCAG AAA across Dark & Black Label, BaseLayout nofollow, neutral .dt-* & hygiene', () => {
  const css = readFileSync(join(SRC_ROOT, 'styles/datatable.css'), 'utf8');
  const dark = parseDtBlock(css, /:root\s*\{([^}]+)\}/);
  const blackLabel = parseDtBlock(css, /:root\[data-theme="black-label"\]\s*\{([^}]+)\}/);

  for (const [name, t] of [['dark', dark], ['black-label', blackLabel]]) {
    for (const [fg, bg] of [
      ['--dt-ink', '--dt-bg'],
      ['--dt-ink', '--dt-surface'],
      ['--dt-ink', '--dt-card'],
      ['--dt-ink-muted', '--dt-bg'],
      ['--dt-ink-muted', '--dt-surface'],
      ['--dt-ink-muted', '--dt-card'],
      ['--dt-link', '--dt-bg'],
      ['--dt-link', '--dt-surface'],
      ['--dt-link', '--dt-card'],
      ['--dt-ok-ink', '--dt-ok-bg'],
      ['--dt-add-ink', '--dt-add-bg'],
      ['--dt-del-ink', '--dt-del-bg'],
    ]) {
      const ratio = contrastRatio(t[fg], t[bg]);
      assert.ok(ratio >= 7.0, `${name} ${fg} on ${bg} ratio ${ratio.toFixed(2)} < 7.0`);
    }
    const focusRatio = contrastRatio(t['--dt-focus'], t['--dt-bg']);
    assert.ok(focusRatio >= 7.0, `${name} --dt-focus on --dt-bg ratio ${focusRatio.toFixed(2)} < 7.0`);
    const pillActiveRatio = contrastRatio(t['--dt-pill-bd-active'], t['--dt-bg']);
    assert.ok(pillActiveRatio >= 7.0, `${name} --dt-pill-bd-active on --dt-bg ratio ${pillActiveRatio.toFixed(2)} < 7.0`);
  }

  for (const rule of [
    'text-underline-offset: 0.22em',
    'max-width: 260px',
    '@media (pointer: coarse), (hover: none)',
    'pointer: coarse',
    'prefers-reduced-motion: reduce',
    '@media print',
    '.dt-table-actions[hidden]',
    'var(--dt-add-bg)',
    'var(--dt-del-bg)',
  ]) {
    assert.ok(css.includes(rule), `datatable.css missing invariant ${rule}`);
  }

  const tpl = readFileSync(join(SRC_ROOT, 'components/DataTable.astro'), 'utf8');
  for (const marker of [
    'data-dt-table',
    '<table class="dt-table" aria-labelledby={titleId}>',
    'class="dt-table-actions" hidden',
    'class="dt-copy-pill atomic"',
    'tabindex="0" role="region"',
    'role="status" aria-live="polite"',
    '<slot />',
  ]) {
    assert.ok(tpl.includes(marker), `DataTable.astro missing ${marker}`);
  }

  const globalCss = readFileSync(join(SRC_ROOT, 'styles/global.css'), 'utf8');
  const rhythmCss = readFileSync(join(SRC_ROOT, 'styles/rhythm.css'), 'utf8');
  const layout = readFileSync(join(SRC_ROOT, 'layouts/BaseLayout.astro'), 'utf8');
  assert.ok(globalCss.includes('@import "./datatable.css";'));
  assert.ok(rhythmCss.includes(':not(pre) > code:not(.dt-table code)'));
  assert.ok(layout.includes('nofollow?: boolean;'));
  assert.ok(layout.includes('nofollow = false'));
  assert.ok(layout.includes("{noindex && <meta name=\"robots\" content={nofollow ? 'noindex, nofollow' : 'noindex'} />}"));

  const sinkRe = /\b(innerHTML|outerHTML|insertAdjacentHTML|eval)\b/;
  for (const rel of [
    'components/DataTable.astro',
    'layouts/BaseLayout.astro',
    'styles/datatable.css',
    'styles/rhythm.css',
    'styles/global.css',
    'lib/table/types.ts',
    'lib/table/serialize.ts',
    'lib/table/serializeHtml.ts',
    'lib/table/cellDom.ts',
    'lib/table/domExtract.ts',
    'lib/table/select.ts',
    'lib/table/clipboard.ts',
    'lib/table/bind.ts',
  ]) {
    const src = readFileSync(join(SRC_ROOT, rel), 'utf8');
    assert.equal(sinkRe.test(src), false, `Forbidden DOM sink in ${rel}`);
  }
});
