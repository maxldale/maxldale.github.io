import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const ROOT = new URL('..', import.meta.url).pathname;
const DIST = join(ROOT, 'dist');

function routeToFile(route) {
  if (route === '/') return 'index.html';
  if (route === '/404.html') return '404.html';
  return join(route.replace(/^\/+|\/+$/g, ''), 'index.html');
}

function collectHtml(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) collectHtml(full, out);
    else if (name.endsWith('.html')) out.push(full);
  }
  return out;
}

test('built dist/index.html and compat-routes.json satisfy public invariants', () => {
  const indexHtml = readFileSync(join(DIST, 'index.html'), 'utf8');
  assert.ok(indexHtml.length > 200, 'dist/index.html must be non-empty');
  assert.match(indexHtml, /aThousandCarets/, 'dist/index.html must include LLC attribution');
  const compat = JSON.parse(readFileSync(join(ROOT, 'compat-routes.json'), 'utf8'));
  assert.ok(compat && typeof compat === 'object' && Array.isArray(compat.routes), 'compat-routes.json invalid');
  assert.ok(compat.routes.includes('/koban-shell/'), 'compat-routes.json must require /koban-shell/');
  assert.ok(existsSync(join(DIST, '_headers')) || existsSync(join(ROOT, 'public', '_headers')), '_headers must exist');
  for (const route of compat.routes) {
    const target = join(DIST, routeToFile(route));
    assert.ok(existsSync(target), `missing required route ${route}`);
    assert.ok(statSync(target).size >= compat.min_bytes, `route ${route} below min_bytes`);
  }
});

test('dist koban-shell and minted skip edge _headers and emit receipts while root stays Astro-free', () => {
  for (const rel of ['koban-shell/_headers', 'koban-shell/maxldale_site.site.emit.json', 'minted/project_modal/project_modal.wasm-ui.emit.json', 'minted/site_theme/site_theme.style.emit.json']) {
    assert.equal(existsSync(join(DIST, rel)), false, `dist/${rel} must not ship`);
  }
  for (const name of ['index.html', 'maxldale_site.css', 'maxldale_site.boot.js', 'maxldale_site.wasm']) {
    assert.ok(readFileSync(join(DIST, 'koban-shell', name)).equals(readFileSync(join(ROOT, 'site/koban-shell', name))), `dist/koban-shell/${name} mismatch`);
  }
  for (const legacy of ['package.json', 'package-lock.json', 'astro.config.mjs', 'tsconfig.json', 'node_modules', '.astro']) {
    assert.equal(existsSync(join(ROOT, legacy)), false, `legacy ${legacy} must stay absent from root`);
  }
});

test('all built dist HTML stylesheets resolve and public output avoids internal leak markers', () => {
  const htmlFiles = collectHtml(DIST);
  assert.ok(htmlFiles.length >= 40, `expected >=40 built HTML files, got ${htmlFiles.length}`);
  const cssRe = /<link[^>]+rel="stylesheet"[^>]+href="(\/[^"?#]+)"/g;
  const leakRe = /Proprietary\s*&\s*Confidential|\/Users\//;
  for (const file of htmlFiles) {
    const html = readFileSync(file, 'utf8');
    assert.equal(leakRe.test(html), false, `internal leak marker in ${file}`);
    for (const m of html.matchAll(cssRe)) {
      const assetPath = join(DIST, m[1].replace(/^\/+/, ''));
      assert.ok(existsSync(assetPath), `broken stylesheet ${m[1]} in ${file}`);
    }
  }
});
