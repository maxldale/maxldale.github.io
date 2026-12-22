import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import * as msp from '../koban_gen/memoir_status_policy.mjs';
import * as hsp from '../koban_gen/href_safety_policy.mjs';

const ROOT = new URL('..', import.meta.url).pathname;

function isSafeHrefRef(href) {
  if (!href || /[\u0000-\u001f\u007f\s]/.test(href)) return false;
  if (href.startsWith('/')) {
    return !href.startsWith('//') && !href.includes('//') && !href.includes('..') && !href.includes('\\');
  }
  if (href.startsWith('#')) {
    const frag = href.slice(1);
    return frag.length > 0 && /^[A-Za-z0-9_-]+$/.test(frag);
  }
  if (href.startsWith('https://')) {
    const rest = href.slice('https://'.length);
    const host = rest.split('/')[0] || '';
    return host.length > 0 && !rest.includes('\\') && !/["<>]/.test(href);
  }
  return false;
}

function classifyHref(href) {
  const safe_chars = Boolean(href) && !/[\u0000-\u001f\u007f\s\\]/.test(href);
  const is_root_rel = href.startsWith('/');
  const rel_clean = is_root_rel && !href.startsWith('//') && !href.includes('//') && !href.includes('..');
  const is_hash = href.startsWith('#');
  const frag = is_hash ? href.slice(1) : '';
  const hash_clean = is_hash && frag.length > 0 && /^[A-Za-z0-9_-]+$/.test(frag);
  const is_https = href.startsWith('https://');
  const rest = is_https ? href.slice('https://'.length) : '';
  const host = rest.split('/')[0] || '';
  const https_clean = is_https && host.length > 0 && !/["<>]/.test(href);
  return { safe_chars, is_root_rel, rel_clean, is_hash, hash_clean, is_https, https_clean };
}

test('bind-ts memoir_status_policy matches MemoirStatus visibility and excludes drafts in dist/memoirs/index.json', () => {
  assert.equal(msp.KOBAN_BIND_SCHEMA, 'atc.koban.bind-ts.v1');
  assert.equal(msp.KOBAN_MODULE_NAME, 'memoir_status_policy');
  assert.match(msp.KOBAN_SOURCE_HASH, /^[0-9a-f]{64}$/);
  for (const status of ['draft', 'living', 'published']) {
    for (const include_drafts of [false, true]) {
      const ctx = {
        ...msp.defaultContext(),
        is_draft: status === 'draft',
        is_living: status === 'living',
        is_published: status === 'published',
        include_drafts,
      };
      const vis = msp.tryStep(msp.INITIAL_STATE, msp.Event.Visibility, ctx);
      const cls = msp.tryStep(msp.INITIAL_STATE, msp.Event.Classify, ctx);
      assert.equal(vis.next, status === 'draft' && !include_drafts ? 'skip' : 'include');
      assert.equal(cls.next, status);
      assert.equal(msp.isFinalState(vis.next), true);
    }
  }
  const bad = msp.tryStep(msp.INITIAL_STATE, msp.Event.Classify, { ...msp.defaultContext(), is_draft: true, is_published: true });
  assert.equal(bad.next, 'invalid');
  assert.equal(msp.tryStep(msp.State.Include, msp.Event.Visibility, msp.defaultContext()).ok, false);
  const catalog = JSON.parse(readFileSync(join(ROOT, 'dist/memoirs/index.json'), 'utf8'));
  for (const entry of catalog.entries ?? []) {
    assert.notEqual(entry.status, 'draft', `draft leaked into dist/memoirs/index.json: ${entry.slug}`);
  }
});

test('bind-ts href_safety_policy matches escape.rs is_safe_href across 18 URL vectors', () => {
  assert.equal(hsp.KOBAN_BIND_SCHEMA, 'atc.koban.bind-ts.v1');
  assert.equal(hsp.KOBAN_MODULE_NAME, 'href_safety_policy');
  const vectors = [
    '/', '/memoirs/', '/a/b/c', '//evil.example/', '/a//b', '/../secret', '/a\\b', '/bad space',
    '#anchor-1_ok', '#', '#bad!char', 'https://maxldale.com/memoirs/', 'https://',
    'https://x.com/"q"', 'https://x.com/<tag>', 'http://insecure.example', 'javascript:alert(1)', '',
  ];
  for (const href of vectors) {
    const res = hsp.tryStep(hsp.INITIAL_STATE, hsp.Event.Validate, { ...hsp.defaultContext(), ...classifyHref(href) });
    assert.equal(res.ok, true);
    assert.equal(res.next !== 'deny', isSafeHrefRef(href), `href=${JSON.stringify(href)} got ${res.next}`);
    assert.equal(hsp.isFinalState(res.next), true);
  }
  assert.equal(hsp.tryStep(hsp.State.Deny, hsp.Event.Validate, hsp.defaultContext()).ok, false);
});

test('generated memoir and href bind-ts modules stay <=110L with zero empty catch', () => {
  for (const rel of ['koban_gen/memoir_status_policy.mjs', 'koban_gen/href_safety_policy.mjs']) {
    const src = readFileSync(join(ROOT, rel), 'utf8');
    assert.ok(src.trimEnd().split(/\r?\n/).length <= 110);
    assert.equal(/catch\s*\{\s*\}/.test(src), false);
  }
});
