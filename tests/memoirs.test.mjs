import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const SITE_ROOT = fileURLToPath(new URL('..', import.meta.url));
const DOUBLE_EIGHT = new RegExp('8' + '8');

test('dist/memoirs/ builds clean Living Book HTML, index.json, and assets', () => {
  const indexHtmlPath = join(SITE_ROOT, 'dist/memoirs/index.html');
  const indexJsonPath = join(SITE_ROOT, 'dist/memoirs/index.json');
  const cssPath = join(SITE_ROOT, 'dist/memoirs.css');
  const jsPath = join(SITE_ROOT, 'dist/memoirs.js');

  for (const p of [indexHtmlPath, indexJsonPath, cssPath, jsPath]) {
    assert.ok(existsSync(p), `Missing built memoirs artifact: ${p}`);
  }
  assert.equal(existsSync(join(SITE_ROOT, 'dist/memoirs/_template-chapter/index.html')), false);
  assert.equal(existsSync(join(SITE_ROOT, 'dist/memoirs/_template-entry/index.html')), false);
  assert.equal(existsSync(join(SITE_ROOT, 'dist/memoirs/_template-foundational/index.html')), false);
  assert.equal(existsSync(join(SITE_ROOT, 'dist/memoirs/foundation/index.html')), false);
  assert.equal(existsSync(join(SITE_ROOT, 'dist/autobiography/index.html')), false);

  const html = readFileSync(indexHtmlPath, 'utf8');
  for (const want of ['<header', '<main id="main-content"', '<footer', 'aThousandCarets, LLC', 'skip-link', 'Living Book · Work in Progress', 'Foundational Anchor']) {
    assert.ok(html.includes(want), `dist/memoirs/index.html missing ${want}`);
  }
  assert.equal(/utm_/i.test(html), false);
  assert.equal(DOUBLE_EIGHT.test(html), false);

  const jsonRaw = readFileSync(indexJsonPath, 'utf8');
  const data = JSON.parse(jsonRaw);
  assert.equal(data.schema_v, 1);
  assert.equal(data.origin, 'https://maxldale.com');
  assert.equal(data.section, 'memoirs');
  assert.equal(data.living_book, true);
  assert.ok('foundational_id' in data);
  assert.ok('foundational_path' in data);
  assert.ok(Array.isArray(data.entries));
  assert.equal(/utm_/i.test(jsonRaw), false);
  assert.equal(DOUBLE_EIGHT.test(jsonRaw), false);

  const js = readFileSync(jsPath, 'utf8');
  assert.equal(/\b(innerHTML|outerHTML|insertAdjacentHTML|eval|fetch|XMLHttpRequest)\b/.test(js), false);
  assert.equal(DOUBLE_EIGHT.test(js), false);

  const css = readFileSync(cssPath, 'utf8');
  assert.equal(DOUBLE_EIGHT.test(css), false);
});

test('homepage navigation includes quiet /memoirs/ link before #about', () => {
  for (const rel of ['site/pages/index.html', 'dist/index.html']) {
    const html = readFileSync(join(SITE_ROOT, rel), 'utf8');
    const memoirsPos = html.indexOf('href="/memoirs/"');
    const aboutPos = html.indexOf('href="#about"');
    assert.ok(memoirsPos !== -1, `${rel} missing /memoirs/ link`);
    assert.ok(aboutPos !== -1, `${rel} missing #about link`);
    assert.ok(memoirsPos < aboutPos, `${rel} should place /memoirs/ before #about`);
  }
});
