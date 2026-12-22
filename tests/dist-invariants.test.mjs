import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const ROOT = new URL('..', import.meta.url).pathname;

test('built dist/index.html and compat-routes.json satisfy public invariants', () => {
  const indexHtml = readFileSync(join(ROOT, 'dist', 'index.html'), 'utf8');
  assert.ok(indexHtml.length > 200, 'dist/index.html must be non-empty');
  assert.match(indexHtml, /aThousandCarets/, 'dist/index.html must include LLC attribution');
  const compat = JSON.parse(readFileSync(join(ROOT, 'compat-routes.json'), 'utf8'));
  assert.ok(compat && typeof compat === 'object', 'compat-routes.json must parse as JSON');
  assert.ok(existsSync(join(ROOT, 'dist', '_headers')) || existsSync(join(ROOT, 'public', '_headers')), '_headers must exist');
});
