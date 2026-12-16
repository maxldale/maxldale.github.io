import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  buildCleanFeedbackNote,
  FEEDBACK_EMAIL,
  scrubTextFailClosed,
  shouldInterceptContextMenu,
} from '../src/lib/feedback/redact.ts';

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

test('shouldInterceptContextMenu respects Shift+Right-Click escape hatch and editable targets', () => {
  assert.equal(shouldInterceptContextMenu({ shiftKey: false, isEditable: false }), true);
  assert.equal(shouldInterceptContextMenu({ shiftKey: true, isEditable: false }), false);
  assert.equal(shouldInterceptContextMenu({ shiftKey: false, isEditable: true }), false);
  assert.equal(shouldInterceptContextMenu({ shiftKey: true, isEditable: true }), false);
});

test('scrubTextFailClosed hard-blocks secrets and redacts local paths and emails', () => {
  const ghToken = ['ghp', 'A1b2C3d4E5f6G7h8I9j0K1l2'].join('_');
  const stripeKey = ['sk', 'live', '9a8b7c6d5e4f3a2b1c0d'].join('_');
  const localPath = ['', 'Users', 'reader', 'private.txt'].join('/');
  const email = ['reader', 'example.org'].join('@');

  const ghRes = scrubTextFailClosed(`Token ${ghToken} leaked`);
  assert.equal(ghRes.blocked, true);
  assert.equal(ghRes.text.includes('ghp_'), false);
  assert.ok(ghRes.text.includes('withheld'));

  const stripeRes = scrubTextFailClosed(`Key ${stripeKey} here`);
  assert.equal(stripeRes.blocked, true);
  assert.equal(stripeRes.text.includes('live_'), false);

  const piiRes = scrubTextFailClosed(`Email ${email} at ${localPath}`);
  assert.equal(piiRes.blocked, false);
  assert.equal(piiRes.redactedCount, 2);
  assert.equal(piiRes.text.includes(email), false);
  assert.equal(piiRes.text.includes('reader/private.txt'), false);
  assert.equal(piiRes.text, 'Email [redacted] at [redacted]');
});

test('buildCleanFeedbackNote emits local-only markdown, mailto href, and scrubs notes', () => {
  const localPath = ['', 'Users', 'demo', 'file.md'].join('/');
  const out = buildCleanFeedbackNote(
    {
      route: '/research/deterministic-valid-state-manifolds/',
      selector: 'article > h2#abstract',
      xPct: 42.34,
      yPct: 18.76,
      rawSnippet: 'Deterministic valid-state manifolds abstract text.',
    },
    `Found typo near ${localPath}`,
  );

  assert.equal(FEEDBACK_EMAIL, 'inquiries@athousandcarets.com');
  assert.ok(out.markdown.includes('### Page Feedback (/research/deterministic-valid-state-manifolds/)'));
  assert.ok(out.markdown.includes('`article > h2#abstract` at (42.3%, 18.8%)'));
  assert.ok(out.markdown.includes('Local-Only · Zero Tracking'));
  assert.ok(out.markdown.includes('Found typo near [redacted]'));
  assert.equal(out.markdown.includes('demo/file.md'), false);
  assert.ok(out.mailtoHref.startsWith(`mailto:${FEEDBACK_EMAIL}?subject=`));
  assert.ok(out.mailtoHref.includes('&body='));
  assert.equal(decodeURIComponent(out.mailtoHref).includes('demo/file.md'), false);
  assert.ok(out.previewChip.includes('/research/deterministic-valid-state-manifolds/'));
});

test('feedback.css satisfies WCAG AAA across all themes, 44px coarse targets, reduced motion, and <=110L ceiling', () => {
  const css = readRel('src/styles/feedback.css');
  const blocks = [...css.matchAll(/(:root(?:\[[^\]]+\](?:,\s*:root\[[^\]]+\])*)?)\s*\{([^}]+)\}/g)];
  assert.equal(blocks.length, 5, 'Expected default + black-label + sunlit-linen + hc-dark + hc-light theme blocks');
  for (const theme of ['black-label', 'sunlit-linen', 'hc-dark', 'hc-light']) {
    assert.ok(css.includes(`data-theme="${theme}"`), `Missing theme selector for ${theme}`);
  }
  for (const [_, sel, body] of blocks) {
    const vars = Object.fromEntries([...body.matchAll(/(--fb-[a-z-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
    assert.ok(contrast(vars['--fb-ink'], vars['--fb-surface']) >= 7.0, `AAA ink fail on ${sel}`);
    assert.ok(contrast(vars['--fb-secondary'], vars['--fb-surface']) >= 7.0, `AAA secondary fail on ${sel}`);
    assert.ok(contrast(vars['--fb-muted'], vars['--fb-surface']) >= 7.0, `AAA muted/surface fail on ${sel}`);
    assert.ok(contrast(vars['--fb-muted'], vars['--fb-field']) >= 7.0, `AAA muted/field fail on ${sel}`);
    assert.ok(contrast(vars['--fb-accent'], vars['--fb-field']) >= 7.0, `AAA accent/field fail on ${sel}`);
    assert.ok(contrast(vars['--fb-accent-ink'], vars['--fb-accent']) >= 7.0, `AAA primary btn fail on ${sel}`);
    assert.ok(contrast(vars['--fb-badge-ink'], vars['--fb-badge-bg']) >= 7.0, `AAA badge fail on ${sel}`);
  }

  assert.ok(css.includes('flex-wrap: wrap'));
  assert.ok(css.includes('@media (pointer: coarse)'));
  assert.ok(css.includes('min-height: 44px'));
  assert.ok(css.indexOf('min-height: 36px') < css.indexOf('@media (pointer: coarse)'));
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));
  assert.ok(css.includes('@media print'));

  const feedbackAstro = readRel('src/components/feedback/ContextFeedback.astro');
  const mountTs = readRel('src/lib/feedback/mountFeedback.ts');
  assert.ok(feedbackAstro.includes('role="status" aria-live="polite" data-fb="live"'));
  assert.ok(mountTs.includes("root.dataset.fbBound === '1'"));
  assert.ok(mountTs.includes('[data-fb="live"]'));

  for (const rel of [
    'src/components/feedback/ContextFeedback.astro',
    'src/lib/feedback/anchor.ts',
    'src/lib/feedback/redact.ts',
    'src/lib/feedback/mountFeedback.ts',
    'src/styles/feedback.css',
    'src/layouts/BaseLayout.astro',
    'src/components/SiteFooter.astro',
  ]) {
    const src = readRel(rel);
    const lines = src.trimEnd().split(/\r?\n/).length;
    assert.ok(lines <= 110, `${rel} exceeds 110L (${lines})`);
    assert.equal(/\b(?:innerHTML|outerHTML)\b/.test(src), false, `DOM HTML sink in ${rel}`);
  }
});

test('built dist pages include ContextFeedback widget, zero-tracking badge, and footer trigger across routes', () => {
  const routes = [
    'dist/index.html',
    'dist/pieces/index.html',
    'dist/research/deterministic-valid-state-manifolds/index.html',
  ];
  for (const rel of routes) {
    const fullPath = join(SITE_ROOT, rel);
    if (!existsSync(fullPath)) continue;
    const html = readFileSync(fullPath, 'utf8');
    assert.ok(html.includes('id="atc-context-feedback"'), `Missing feedback root in ${rel}`);
    assert.ok(html.includes('Local-Only · Zero Tracking'), `Missing privacy badge in ${rel}`);
    assert.ok(html.includes('Shift+Right-Click for browser menu'), `Missing shift-click hint in ${rel}`);
    assert.ok(html.includes('Copy Clean Note') && html.includes('Email Feedback'), `Missing action buttons in ${rel}`);
    assert.ok(html.includes(`mailto:${FEEDBACK_EMAIL}`), `Missing feedback email in ${rel}`);
    assert.ok(html.includes('data-fb="open-trigger"') && html.includes('Share feedback'), `Missing footer trigger in ${rel}`);
  }
});
