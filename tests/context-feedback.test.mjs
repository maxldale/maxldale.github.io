import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { captureAnchor, extractCleanSnippet, placeNonOccludingPopover, shouldDimOverlay } from '../src/lib/feedback/anchor.ts';
import { mountContextFeedback } from '../src/lib/feedback/mountFeedback.ts';
import {
  buildCleanFeedbackNote,
  normalizeRoute,
  scrubReplyToFailClosed,
  scrubTextFailClosed,
  shouldInterceptContextMenu,
} from '../src/lib/feedback/redact.ts';
import {
  buildSubmissionPayload,
  FEEDBACK_ENDPOINT,
  PRIVACY_NOTICE,
  PUBLIC_FEEDBACK_RELAY_ENABLED,
  submitFeedback,
  utf8ByteLength,
} from '../src/lib/feedback/submit.ts';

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

function makeEl(tag, attrs = {}) {
  const map = new Map(Object.entries(attrs));
  const listeners = new Map();
  const el = {
    tagName: tag.toUpperCase(),
    dataset: {},
    style: {},
    children: [],
    hidden: map.has('hidden'),
    disabled: false,
    value: map.get('value') ?? '',
    textContent: '',
    isConnected: true,
    offsetWidth: 320,
    offsetHeight: 300,
    focused: 0,
    focus() { el.focused += 1; },
    setAttribute(k, v) { map.set(k, String(v)); if (k === 'hidden') el.hidden = true; if (k === 'data-relay-enabled') el.dataset.relayEnabled = String(v); },
    getAttribute(k) { return map.has(k) ? map.get(k) : null; },
    contains(n) { return n === el || el.children.some((c) => c.contains?.(n)); },
    closest(sel) {
      const m = sel.match(/\[data-fb="([^"]+)"\]/);
      if (m && map.get('data-fb') === m[1]) return el;
      return null;
    },
    querySelector(sel) {
      const m = sel.match(/\[data-fb="([^"]+)"\]/);
      if (!m) return null;
      const walk = (node) => {
        if (node.getAttribute?.('data-fb') === m[1]) return node;
        for (const ch of node.children ?? []) { const hit = walk(ch); if (hit) return hit; }
        return null;
      };
      return walk(el);
    },
    addEventListener(type, fn) { listeners.set(type, [...(listeners.get(type) ?? []), fn]); },
    async trigger(type, ev = {}) { for (const fn of listeners.get(type) ?? []) await fn({ target: el, preventDefault() {}, ...ev }); },
  };
  for (const [k, v] of map) {
    if (k.startsWith('data-')) el.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v;
  }
  return el;
}

function makePopoverHarness(relay = 'false') {
  const root = makeEl('div', { id: 'atc-context-feedback', 'data-fb': 'root', 'data-site': 'maxldale', 'data-relay-enabled': relay });
  const pin = makeEl('div', { 'data-fb': 'pin', hidden: '' });
  const popover = makeEl('div', { 'data-fb': 'popover', hidden: '' });
  const chip = makeEl('p', { 'data-fb': 'chip' });
  const snippet = makeEl('p', { 'data-fb': 'snippet' });
  const note = makeEl('textarea', { 'data-fb': 'note', 'data-no-persist': '' });
  const replyToggle = makeEl('button', { 'data-fb': 'reply-toggle', 'aria-expanded': 'false' });
  const replyPanel = makeEl('div', { 'data-fb': 'reply-panel', hidden: '' });
  const reply = makeEl('input', { 'data-fb': 'reply', 'data-no-persist': '' });
  const hp = makeEl('input', { 'data-fb': 'hp', 'data-no-persist': '', 'aria-hidden': 'true', tabindex: '-1' });
  const send = makeEl('button', { 'data-fb': 'send' });
  const copy = makeEl('button', { 'data-fb': 'copy' });
  const status = makeEl('p', { 'data-fb': 'status', hidden: '' });
  const live = makeEl('span', { 'data-fb': 'live' });
  replyPanel.children = [reply];
  popover.children = [chip, snippet, note, replyToggle, replyPanel, hp, send, copy, status, live];
  root.children = [pin, popover];

  const docListeners = new Map(), winListeners = new Map(), copied = [];
  const triggerBtn = makeEl('button', { 'data-fb': 'open-trigger' });
  const mainEl = makeEl('main', { id: 'main-content' });
  mainEl.textContent = 'Essay paragraph';
  const doc = {
    body: makeEl('body'),
    activeElement: null,
    getElementById: (id) => (id === 'main-content' ? mainEl : null),
    addEventListener: (t, fn) => docListeners.set(t, [...(docListeners.get(t) ?? []), fn]),
    dispatch: async (t, ev) => { for (const fn of docListeners.get(t) ?? []) await fn(ev); },
  };
  const win = {
    innerWidth: 1000, innerHeight: 800,
    location: { pathname: '/pieces/the-age-of-extraction/?ref=test#top' },
    navigator: { clipboard: { writeText: async (s) => copied.push(s) } },
    setTimeout: () => 1, clearTimeout: () => {},
    addEventListener: (t, fn) => winListeners.set(t, [...(winListeners.get(t) ?? []), fn]),
    dispatch: async (t, ev) => { for (const fn of winListeners.get(t) ?? []) await fn(ev); },
  };
  return { root, pin, popover, note, replyToggle, replyPanel, reply, hp, send, copy, status, live, doc, win, triggerBtn, copied };
}

test('shouldInterceptContextMenu, normalizeRoute, scrubTextFailClosed, and scrubReplyToFailClosed', () => {
  assert.equal(shouldInterceptContextMenu({ shiftKey: false, isEditable: false }), true);
  assert.equal(shouldInterceptContextMenu({ shiftKey: true, isEditable: false }), false);
  assert.equal(shouldInterceptContextMenu({ shiftKey: false, isEditable: true }), false);

  assert.equal(normalizeRoute('/pieces/foo?bar=1#baz'), '/pieces/foo');
  assert.equal(normalizeRoute('/../../etc/%20passwd'), '/etc/20passwd');
  assert.equal(normalizeRoute(''), '/');
  const longRoute = normalizeRoute(`/${'a'.repeat(150)}`);
  assert.equal(longRoute.length, 120);
  assert.equal(longRoute.includes('…'), false);
  assert.match(longRoute, /^\/[a-zA-Z0-9/_.-]{0,119}$/);

  const ghToken = ['ghp', 'A1b2C3d4E5f6G7h8I9j0K1l2'].join('_');
  assert.equal(scrubTextFailClosed(`Token ${ghToken}`).blocked, true);
  assert.equal(scrubReplyToFailClosed(`Secret ${ghToken}`).blocked, true);

  const replyEmail = scrubReplyToFailClosed('reader@example.org', 120);
  assert.equal(replyEmail.blocked, false);
  assert.equal(replyEmail.text, 'reader@example.org');
  const replyHandle = scrubReplyToFailClosed('@maxldale\u200B', 120);
  assert.equal(replyHandle.text, '@maxldale');
  assert.equal(scrubReplyToFailClosed('/' + 'Users/alice/notes.txt', 120).text, '[redacted]');

  const noteOut = buildCleanFeedbackNote(
    { route: '/research/deterministic-valid-state-manifolds/?x=1', selector: 'article > h2', xPct: 42.34, yPct: 18.76, rawSnippet: 'Abstract.' },
    'Found typo',
    'reader@example.org',
  );
  assert.equal('mailtoHref' in noteOut, false);
  assert.ok(noteOut.markdown.includes('### Page Feedback (/research/deterministic-valid-state-manifolds/)'));
  assert.ok(noteOut.markdown.includes('- **Reply-To:** reader@example.org'));
});

test('extractCleanSnippet and captureAnchor strip script, style, and noscript nodes across cloneNode and tree paths', () => {
  assert.equal(extractCleanSnippet(null), '');
  assert.equal(extractCleanSnippet({ tagName: 'SCRIPT', textContent: 'const x = 1;' }), '');
  assert.equal(extractCleanSnippet({ tagName: 'style', textContent: 'body{color:red}' }), '');
  assert.equal(extractCleanSnippet({ tagName: 'noscript', textContent: 'Turn on JS' }), '');
  assert.equal(extractCleanSnippet({ nodeType: 3, nodeValue: 'Leaf text' }), 'Leaf text');

  const cloneKids = [
    { tagName: 'SPAN', textContent: 'Visible intro' },
    { tagName: 'SCRIPT', textContent: 'window.__inlineTest = 1;' },
    { tagName: 'STYLE', textContent: '.secret { color: red; }' },
    { tagName: 'NOSCRIPT', textContent: 'Enable JS' },
    { tagName: 'SPAN', textContent: ' Visible tail' },
  ];
  for (const k of cloneKids) k.remove = () => { const i = cloneKids.indexOf(k); if (i >= 0) cloneKids.splice(i, 1); };
  const clone = {
    get textContent() { return cloneKids.map((k) => k.textContent).join(''); },
    querySelectorAll(sel) {
      assert.equal(sel, 'script, style, noscript');
      return cloneKids.filter((k) => ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(k.tagName));
    },
  };
  const cloneTarget = {
    tagName: 'DIV',
    textContent: 'Visible intro window.__inlineTest = 1; .secret { color: red; } Enable JS Visible tail',
    cloneNode(deep) { assert.equal(deep, true); return clone; },
  };
  assert.equal(extractCleanSnippet(cloneTarget), 'Visible intro Visible tail');

  const treeTarget = {
    tagName: 'ARTICLE',
    textContent: 'leaked script inline',
    childNodes: [
      { nodeType: 3, nodeValue: 'Alpha' },
      { tagName: 'SCRIPT', textContent: 'const secret = 1;' },
      { tagName: 'STYLE', textContent: 'body{}' },
      { tagName: 'NOSCRIPT', textContent: 'Fallback' },
      { tagName: 'P', children: [{ tagName: 'SPAN', textContent: 'Beta' }, { tagName: 'SCRIPT', textContent: 'hidden' }, { tagName: 'SPAN', textContent: 'Gamma' }] },
    ],
  };
  assert.equal(extractCleanSnippet(treeTarget), 'Alpha Beta Gamma');
  assert.equal(extractCleanSnippet({ tagName: 'SECTION', textContent: 'leaked', children: [{ tagName: 'SCRIPT', textContent: 'bad' }, { tagName: 'P', textContent: 'Clean child' }, { tagName: 'STYLE', textContent: 'css' }] }), 'Clean child');
  assert.equal(extractCleanSnippet({ tagName: 'MAIN', textContent: 'leaked', children: [{ tagName: 'SCRIPT', textContent: 'bad' }, { tagName: 'NOSCRIPT', textContent: 'off' }] }), '');
  assert.equal(extractCleanSnippet({ tagName: 'MAIN', textContent: 'Flat paragraph', children: [] }), 'Flat paragraph');

  const fakeWin = { innerWidth: 1000, innerHeight: 800, location: { pathname: '/pieces/test' } };
  const anchored = captureAnchor(treeTarget, 200, 100, fakeWin);
  assert.equal(anchored.rawSnippet, 'Alpha Beta Gamma');
  assert.equal(captureAnchor({ tagName: 'SCRIPT', textContent: 'bad' }, 10, 10, fakeWin).rawSnippet, '');
});

test('buildSubmissionPayload enforces 7-key flat contract, byte ceiling, and fail-closed gates', () => {
  assert.equal(PUBLIC_FEEDBACK_RELAY_ENABLED, true);
  assert.equal(PRIVACY_NOTICE, "No email required · No tracking cookies · Private 30-day retention · Please don't include sensitive personal info.");
  const anchor = { route: `/pieces/${'x'.repeat(140)}?q=1`, selector: 'main > p', xPct: 10, yPct: 20, rawSnippet: 'Snippet' };
  const empty = buildSubmissionPayload({ site: 'maxldale', anchor, rawNote: '   ' });
  assert.equal(empty.ok, false);
  assert.equal(empty.reason, 'empty_note');

  const secret = buildSubmissionPayload({ site: 'maxldale', anchor, rawNote: ['Bearer', 'super_secret_token_987654321'].join(' ') });
  assert.equal(secret.ok, false);
  assert.equal(secret.reason, 'blocked');

  const huge = buildSubmissionPayload({ site: 'maxldale', anchor, rawNote: '😀'.repeat(600) });
  assert.equal(huge.ok, false);
  assert.equal(huge.reason, 'too_large');

  const okRes = buildSubmissionPayload({
    site: 'maxldale', anchor, rawNote: 'Line 1\r\nLine 2 contact a@b.com\u200B',
    replyTo: 'reader@example.com', replyOpen: true, hpField: '',
  });
  assert.equal(okRes.ok, true);
  assert.deepEqual(Object.keys(okRes.payload).sort(), ['context_chip', 'hp_field', 'note', 'reply_to', 'route', 'site', 'snippet']);
  assert.equal(okRes.payload.route.length, 120);
  assert.equal(okRes.payload.route.includes('…'), false);
  assert.equal(okRes.payload.note.includes('a@b.com'), false);
  assert.equal(okRes.payload.reply_to, 'reader@example.com');
  assert.ok(utf8ByteLength(okRes.body) <= 2048);
});

test('mountContextFeedback handles LIV-07 OFF fallback, Add reply-to toggle, and LIV-07 ON 202/429/503/timeout draft safety', async () => {
  const h = makePopoverHarness('false');
  let fetchCalls = 0;
  mountContextFeedback(h.root, { doc: h.doc, win: h.win, fetchImpl: async () => { fetchCalls += 1; return new Response(null, { status: 202 }); } });
  await h.doc.dispatch('click', { target: h.triggerBtn, preventDefault() {} });
  assert.equal(h.popover.hidden, false);

  await h.send.trigger('click');
  assert.equal(fetchCalls, 0);
  assert.equal(h.note.focused, 2);
  assert.match(h.status.textContent, /Please add a brief note/);

  h.note.value = 'Crisp typography!';
  await h.send.trigger('click');
  assert.equal(fetchCalls, 0);
  assert.equal(h.copied.length, 1);
  assert.equal(h.note.value, 'Crisp typography!');
  assert.match(h.status.textContent, /Direct send isn't active yet/);

  await h.replyToggle.trigger('click');
  assert.equal(h.replyToggle.getAttribute('aria-expanded'), 'true');
  assert.equal(h.replyPanel.hidden, false);
  h.reply.value = 'reader@example.org';

  // Enable LIV-07 relay dynamically and exercise 429, 503, timeout, network error, and 202
  h.root.setAttribute('data-relay-enabled', 'true');
  const hOn = makePopoverHarness('true');
  let nextHandler = async () => new Response(JSON.stringify({ ok: false }), { status: 429 });
  const requests = [];
  mountContextFeedback(hOn.root, {
    doc: hOn.doc, win: hOn.win, timeoutMs: 25,
    fetchImpl: async (url, init) => { requests.push({ url, init }); return nextHandler(url, init); },
  });
  await hOn.doc.dispatch('click', { target: hOn.triggerBtn, preventDefault() {} });
  await hOn.replyToggle.trigger('click');
  hOn.note.value = 'Great pacing';
  hOn.reply.value = 'reader@example.org';

  await hOn.send.trigger('click');
  assert.equal(requests[0].url, FEEDBACK_ENDPOINT);
  assert.equal(hOn.note.value, 'Great pacing');
  assert.equal(hOn.reply.value, 'reader@example.org');
  assert.match(hOn.status.textContent, /Too many quick sends/);

  nextHandler = async () => new Response(null, { status: 503 });
  await hOn.send.trigger('click');
  assert.equal(hOn.note.value, 'Great pacing');
  assert.match(hOn.status.textContent, /unavailable/);

  nextHandler = (_u, init) => new Promise((_res, rej) => { init.signal.addEventListener('abort', () => rej(Object.assign(new Error('Aborted'), { name: 'AbortError' }))); });
  await hOn.send.trigger('click');
  assert.equal(hOn.note.value, 'Great pacing');
  assert.match(hOn.status.textContent, /timed out/);

  nextHandler = async () => { throw new Error('offline'); };
  await hOn.send.trigger('click');
  assert.equal(hOn.note.value, 'Great pacing');
  assert.match(hOn.status.textContent, /unavailable/);

  nextHandler = async () => new Response(JSON.stringify({ ok: true }), { status: 202 });
  await hOn.send.trigger('click');
  assert.equal(hOn.note.value, '');
  assert.equal(hOn.reply.value, '');
  assert.equal(hOn.replyPanel.hidden, true);
  assert.equal(hOn.status.textContent, 'Feedback sent — thank you!');

  const slowTimeout = await submitFeedback('{"a":1}', {
    timeoutMs: 15,
    fetchImpl: (_u, init) => new Promise((_res, rej) => { init.signal.addEventListener('abort', () => rej(Object.assign(new Error('Abort'), { name: 'AbortError' }))); }),
  });
  assert.equal(slowTimeout.kind, 'timeout');
});

test('feedback.css enforces AAA, >=12px floor, 44px targets, <=110L ceiling, and built dist zero-mailto popover', () => {
  const css = readRel('src/styles/feedback.css');
  const blocks = [...css.matchAll(/(:root(?:\[[^\]]+\](?:,\s*:root\[[^\]]+\])*)?)\s*\{([^}]+)\}/g)];
  assert.equal(blocks.length, 5);
  for (const [_, sel, body] of blocks) {
    const vars = Object.fromEntries([...body.matchAll(/(--fb-[a-z-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
    assert.ok(contrast(vars['--fb-ink'], vars['--fb-surface']) >= 7.0, `AAA ink fail on ${sel}`);
    assert.ok(contrast(vars['--fb-muted'], vars['--fb-surface']) >= 7.0, `AAA muted/surface fail on ${sel}`);
    assert.ok(contrast(vars['--fb-accent-ink'], vars['--fb-accent']) >= 7.0, `AAA primary btn fail on ${sel}`);
    assert.ok(contrast(vars['--fb-status-ok'], vars['--fb-surface']) >= 7.0, `AAA ok fail on ${sel}`);
    assert.ok(contrast(vars['--fb-err'], vars['--fb-surface']) >= 7.0, `AAA err fail on ${sel}`);
  }
  for (const m of css.matchAll(/font-size:\s*([\d.]+)rem/g)) {
    assert.ok(Number(m[1]) >= 0.75, `feedback.css font-size ${m[1]}rem below 12px (0.75rem)`);
  }
  assert.ok(css.includes('@media (pointer: coarse)') && css.includes('min-height: 44px') && css.includes('@media (forced-colors: active)'));

  const astroSrc = readRel('src/components/feedback/ContextFeedback.astro');
  assert.equal(astroSrc.includes('mailto:'), false);
  const forbiddenPair = Number('8' + '8');
  for (const rel of ['src/components/feedback/ContextFeedback.astro', 'src/lib/feedback/anchor.ts', 'src/lib/feedback/redact.ts', 'src/lib/feedback/submit.ts', 'src/lib/feedback/mountFeedback.ts', 'src/styles/feedback.css']) {
    const src = readRel(rel);
    const lines = src.trimEnd().split(/\r?\n/).length;
    assert.ok(lines <= 110 && lines !== forbiddenPair, `${rel} invalid lines (${lines})`);
    assert.equal(/\b(?:innerHTML|outerHTML)\b/.test(src), false);
  }

  for (const rel of ['dist/index.html', 'dist/pieces/index.html', 'dist/research/deterministic-valid-state-manifolds/index.html']) {
    const fullPath = join(SITE_ROOT, rel);
    if (!existsSync(fullPath)) continue;
    const html = readFileSync(fullPath, 'utf8');
    const fbSlice = html.slice(html.indexOf('id="atc-context-feedback"'), html.indexOf('id="atc-context-feedback"') + 3000);
    assert.equal(fbSlice.includes('mailto:'), false, `Popover must have zero mailto: in ${rel}`);
    assert.ok(fbSlice.includes('data-site="maxldale"') && fbSlice.includes('data-relay-enabled="true"'));
    assert.ok(fbSlice.includes('Send Feedback') && fbSlice.includes('Copy Clean Note') && fbSlice.includes('Add reply-to (optional)'));
    assert.ok(fbSlice.replace(/&#39;|&apos;/g, "'").includes(PRIVACY_NOTICE), `Missing MODPA/FTC notice in ${rel}`);
  }
});

test('placeNonOccludingPopover clears cursor at 4 corners and mountFeedback dims at 25% on drift', async () => {
  const [w, h, vw, vh, gap] = [336, 340, 1000, 800, 14];
  for (const [cx, cy] of [[40, 40], [960, 40], [40, 760], [960, 760]]) {
    const p = placeNonOccludingPopover(cx, cy, w, h, vw, vh, gap, 12);
    const contains = cx >= p.left && cx <= p.left + w && cy >= p.top && cy <= p.top + h;
    assert.equal(contains, false, `popover occluded (${cx}, ${cy}) at ${JSON.stringify(p)}`);
    const dx = Math.max(p.left - cx, cx - (p.left + w), 0);
    const dy = Math.max(p.top - cy, cy - (p.top + h), 0);
    assert.ok(dx >= gap || dy >= gap, `popover clearance < ${gap}px at (${cx}, ${cy})`);
  }
  assert.equal(shouldDimOverlay(10, 10, { left: 100, top: 100, right: 436, bottom: 440 }, 80, 80), true);
  assert.equal(shouldDimOverlay(110, 110, { left: 100, top: 100, right: 436, bottom: 440 }, 80, 80), false);

  const fx = makePopoverHarness('false');
  mountContextFeedback(fx.root, { doc: fx.doc, win: fx.win });
  await fx.doc.dispatch('contextmenu', { target: fx.doc.body, clientX: 80, clientY: 80, shiftKey: false, preventDefault() {} });
  assert.equal(fx.popover.hidden, false);
  assert.equal(fx.popover.style.opacity, '');
  await fx.doc.dispatch('pointermove', { clientX: 900, clientY: 700 });
  assert.equal(fx.popover.style.opacity, '0.25');
  await fx.popover.trigger('pointerenter');
  assert.equal(fx.popover.style.opacity, '');
  await fx.doc.dispatch('pointermove', { clientX: 900, clientY: 700 });
  assert.equal(fx.popover.style.opacity, '0.25');
  await fx.note.trigger('input');
  assert.equal(fx.popover.style.opacity, '');
});
