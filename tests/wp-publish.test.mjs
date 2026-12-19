import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const SITE_ROOT = fileURLToPath(new URL('..', import.meta.url));
const DOUBLE_EIGHT = new RegExp(`\\b${'8' + '8'}\\b`);
const LINE_CONST = new RegExp(`\\b${100 + 10}\\b`);
const PRIVATE_RE = /(?:\/Users\/|\.gemini\/|Helmut|Keel|tools\/carets|registry\/roster|docs\/whitepapers|tier2_gated_paths)/i;

test('built /research/, WP-00 (v0.6.3), WP-06 (v0.3.0), /white-papers/ redirect, and research.css satisfy public invariants', () => {
  const required = [
    'dist/research/index.html',
    'dist/research/deterministic-valid-state-manifolds-v06/index.html',
    'dist/research/delta-zero-bijective-grammars/index.html',
    'dist/research/deterministic-valid-state-manifolds/index.html',
    'dist/white-papers/index.html',
    'dist/research.css',
  ];
  for (const rel of required) {
    assert.ok(existsSync(join(SITE_ROOT, rel)), `Missing built artifact: ${rel}`);
  }

  const redir = readFileSync(join(SITE_ROOT, 'dist/white-papers/index.html'), 'utf8');
  assert.ok(redir.includes('http-equiv="refresh" content="0;url=/research/"'));
  assert.ok(redir.includes('href="https://maxldale.com/research/"'));

  const cssSrc = readFileSync(join(SITE_ROOT, 'site/assets/research.css'), 'utf8');
  assert.ok(cssSrc.trimEnd().split(/\r?\n/).length <= 110, 'research.css must stay <= 110 lines');
  assert.equal(DOUBLE_EIGHT.test(cssSrc), false);
  assert.equal(/\bProprietary\b/.test(cssSrc), false);
  for (const css of [cssSrc, readFileSync(join(SITE_ROOT, 'dist/research.css'), 'utf8')]) {
    assert.equal(css.includes('0.72rem'), false, 'research.css must not use sub-12px 0.72rem');
    for (const token of ['0.75rem', 'forced-colors', 'prefers-reduced-motion']) {
      assert.ok(css.includes(token), `research.css missing ${token}`);
    }
  }

  const idxHtml = readFileSync(join(SITE_ROOT, 'dist/research/index.html'), 'utf8');
  for (const want of ['<main', '<footer', 'aThousandCarets, LLC', 'WP-00', 'WP-06', 'v0.6.3', 'v0.3.0', 'v0.5.0', '<table>', 'athousandcarets.com/research/']) {
    assert.ok(idxHtml.includes(want), `dist/research/index.html missing ${want}`);
  }
  const seriesUrls = [...idxHtml.matchAll(/href="(https:\/\/athousandcarets\.com\/research\/[^"]*)"/g)].map((m) => m[1]);
  assert.ok(seriesUrls.length >= 8, 'expected companion series links in dist/research/index.html');
  for (const url of seriesUrls) {
    assert.ok(url.endsWith('/'), `companion series link missing trailing slash: ${url}`);
  }

  const pages = [
    ['dist/research/index.html', idxHtml],
    ['dist/research/deterministic-valid-state-manifolds-v06/index.html', readFileSync(join(SITE_ROOT, 'dist/research/deterministic-valid-state-manifolds-v06/index.html'), 'utf8')],
    ['dist/research/delta-zero-bijective-grammars/index.html', readFileSync(join(SITE_ROOT, 'dist/research/delta-zero-bijective-grammars/index.html'), 'utf8')],
  ];
  for (const [rel, html] of pages) {
    for (const mark of ['<main', '<footer', 'aThousandCarets, LLC', '<table>', 'athousandcarets.com/research/']) {
      assert.ok(html.includes(mark), `${rel} missing ${mark}`);
    }
    assert.equal(LINE_CONST.test(html), false, `${rel} leaked line ceiling constant`);
    assert.equal(DOUBLE_EIGHT.test(html), false, `${rel} leaked restricted integer`);
    assert.equal(/\bProprietary\b/.test(html), false, `${rel} leaked Proprietary`);
    assert.equal(/utm_/i.test(html), false, `${rel} leaked utm_`);
    assert.equal(PRIVATE_RE.test(html), false, `${rel} leaked private path/codename`);
  }

  for (const rel of ['dist/research/deterministic-valid-state-manifolds-v06/index.html', 'dist/research/delta-zero-bijective-grammars/index.html']) {
    const html = readFileSync(join(SITE_ROOT, rel), 'utf8');
    assert.ok(html.includes('<details class="wp-layer" open>'), `${rel} missing Onion-Model <details> layer`);
    assert.ok(html.includes('<div class="wp-layer-actions">'), `${rel} missing .wp-layer-actions`);
    const summaries = [...html.matchAll(/<summary\b[^>]*>([\s\S]*?)<\/summary>/g)];
    assert.ok(summaries.length >= 1, `${rel} missing <summary>`);
    for (const [, inner] of summaries) {
      assert.equal(/(?:<a\s|<button\s)/i.test(inner), false, `${rel} has interactive element inside <summary>`);
    }
  }
  const wp00Html = readFileSync(join(SITE_ROOT, 'dist/research/deterministic-valid-state-manifolds-v06/index.html'), 'utf8');
  assert.ok(wp00Html.includes('v0.6.3') && wp00Html.includes('v0.5 to v0.6.3 Revision Summary'));
  for (const stale of ['Drop-In Delta', 'Drop-In Merge Checklist', '(single-screen modules)']) {
    assert.equal(wp00Html.includes(stale), false, `WP-00 HTML still contains ${stale}`);
  }
  assert.ok(readFileSync(join(SITE_ROOT, 'dist/research/delta-zero-bijective-grammars/index.html'), 'utf8').includes('v0.3.0'));
});

test('homepage navigation includes quiet /research/ link beside /memoirs/ without data-nav-target', () => {
  for (const rel of ['site/pages/index.html', 'dist/index.html']) {
    const html = readFileSync(join(SITE_ROOT, rel), 'utf8');
    const memoirsPos = html.indexOf('href="/memoirs/"');
    const researchPos = html.indexOf('href="/research/"');
    const aboutPos = html.indexOf('href="#about"');
    assert.ok(memoirsPos !== -1 && researchPos !== -1 && aboutPos !== -1, `${rel} missing nav links`);
    assert.ok(memoirsPos < researchPos && researchPos < aboutPos, `${rel} must place /research/ between /memoirs/ and #about`);
    assert.equal(/href="\/research\/"[^>]*data-nav-target/.test(html), false, `${rel} /research/ must omit data-nav-target`);
  }
});
