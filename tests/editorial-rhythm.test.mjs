import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  glueEditorialText,
  glueNonBreakingSpaces,
  glueSupText,
  isShortPunchText,
  normalizeWords,
  splitCompoundFigures,
} from '../src/lib/typography/glue.mjs';
import { rehypeEditorialRhythm, transformHastTree } from '../src/lib/typography/rhythmPlugin.mjs';
import { extractNodeText } from '../src/lib/typography/widowPass.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const readRel = (rel) => readFileSync(join(ROOT, rel), 'utf8');

const el = (tagName, children = [], properties = {}) => ({ type: 'element', tagName, properties, children });
const txt = (value) => ({ type: 'text', value });

test('rhythm.css and essay.css uphold uniform leading, em-relative offsets, @container, clamp(), and optical sizing', () => {
  const rhythm = readRel('src/styles/rhythm.css');
  const essay = readRel('src/styles/essay.css');
  const globalCss = readRel('src/styles/global.css');

  assert.ok(globalCss.includes('@import "./rhythm.css";'));
  assert.match(rhythm, /body\s*\{[^}]*line-height:\s*1\.7;/);
  assert.match(rhythm, /\.essay-body[^}]*line-height:\s*1\.8;/);
  assert.match(rhythm, /font-size:\s*clamp\(/);
  assert.match(rhythm, /\.prose-container\s*\{[^}]*width:\s*100%;[^}]*min-width:\s*0;[^}]*container-type:\s*inline-size;\s*container-name:\s*prose;/);
  assert.match(rhythm, /@container\s+prose\s*\(max-width:/);
  assert.match(rhythm, /@container\s+prose\s*\(min-width:/);
  assert.match(rhythm, /font-optical-sizing:\s*auto;/);
  assert.match(rhythm, /sup,\s*sub\s*\{\s*font-size:\s*0\.72em;\s*line-height:\s*0;\s*position:\s*relative;\s*vertical-align:\s*baseline;/);
  assert.match(rhythm, /sup\s*\{\s*top:\s*-0\.45em;\s*\}/);
  assert.match(rhythm, /sub\s*\{\s*bottom:\s*-0\.25em;\s*\}/);
  assert.match(rhythm, /:not\(pre\)\s*>\s*code[^}]*padding-block:\s*0\.05em;[^}]*padding-inline:\s*0\.32em;[^}]*line-height:\s*1;/);
  assert.match(rhythm, /\.katex\s*\{[^}]*line-height:\s*1\.2;/);
  assert.match(rhythm, /\.katex-display\s*\{[^}]*margin-block:[^}]*overflow-x:\s*auto;/);
  assert.match(rhythm, /text-underline-offset:\s*0\.22em;/);
  assert.match(essay, /text-underline-offset:\s*0\.22em;/);
  assert.match(rhythm, /p,\s*li,\s*blockquote,\s*figcaption\s*\{[^}]*text-wrap:\s*pretty;/);
  assert.match(rhythm, /\.prose-punch,\s*\[data-wrap="balance"\]\s*\{[^}]*text-wrap:\s*balance;/);
  assert.match(rhythm, /\.no-split,\s*\.atomic,\s*\[data-atomic\]\s*\{\s*white-space:\s*nowrap;\s*\}/);
  assert.match(rhythm, /@media\s*\(max-width:\s*260px\)/);
  // Zero fragile fixed px offsets on sup/sub/katex/underline
  assert.equal(/(sup|sub|katex|text-underline-offset)[^;]*\dpx/.test(rhythm), false);
});

test('deterministic typography helpers preserve every word verbatim and respect 320px micro-unit bounds', () => {
  const sample = 'The deficit was $2 trillion, debt $40,770,711,005,867.60 (40.77 trillion), at 2 percent.';
  const glued = glueEditorialText(sample);
  assert.equal(normalizeWords(glued), normalizeWords(sample));
  assert.ok(glued.includes('$2\u00A0trillion'));
  assert.ok(glued.includes('(40.77\u00A0trillion)'));
  assert.ok(glued.includes('2\u00A0percent'));
  // Never binds the whole 38-char figure+parenthetical into one atomic run
  const parts = splitCompoundFigures('$40,770,711,005,867.60 (40.77 trillion)');
  assert.equal(parts.some((p) => p.atomic && p.value.length > 22), false);
  assert.equal(glueSupText('Table 1 on pg. 1'), 'Table\u00A01\u00A0on\u00A0pg.\u00A01');
  assert.equal(isShortPunchText('Read that sentence again. Really?'), true);
  assert.equal(isShortPunchText('This paragraph definitely has more than ten distinct words inside it.'), false);
});

test('HAST plugin glues compound units, multi-word sup, cross-node widows, and prose-punch without double-wrapping', () => {
  const tree = {
    type: 'root',
    children: [
      el('p', [
        txt('Deficit was '),
        el('span', [el('strong', [txt('$2 trillion')]), el('sup', [txt('Table 1 on pg. 1')])], { className: ['no-split'] }),
        txt(', inflation at '),
        txt('2 percent'),
        txt(' and debt '),
        el('strong', [txt('$40,770,711,005,867.60 (40.77 trillion)')]),
        txt('.'),
      ]),
      el('p', [txt('They '), el('strong', [txt('can')]), txt(' be.')]),
      el('p', [txt('Use '), el('code', [txt('foo bar')]), txt(' now.')]),
      el('blockquote', [el('p', [txt('Short inside quote.')])]),
      el('ul', [el('li', [txt('Read the '), el('a', [txt('notice')]), txt('.')])]),
    ],
  };

  const beforeText = normalizeWords(extractNodeText(tree));
  rehypeEditorialRhythm()(tree);
  assert.equal(normalizeWords(extractNodeText(tree)), beforeText);

  const p0 = tree.children[0];
  const existingAtomic = p0.children[1];
  assert.equal(existingAtomic.children.some((c) => c.tagName === 'span'), false, 'must not double-wrap existing .no-split');
  assert.equal(extractNodeText(existingAtomic.children[0]), '$2\u00A0trillion');
  assert.ok(existingAtomic.children[1].properties.className.includes('no-split'));
  assert.equal(extractNodeText(existingAtomic.children[1]), 'Table\u00A01\u00A0on\u00A0pg.\u00A01');
  assert.ok(p0.children.some((c) => c.tagName === 'span' && c.properties.className.includes('no-split') && extractNodeText(c) === '2\u00A0percent'));
  assert.ok(extractNodeText(p0).includes('$40,770,711,005,867.60 (40.77\u00A0trillion)'));

  const p1 = tree.children[1];
  assert.ok(p1.properties.className.includes('prose-punch'));
  assert.equal(p1.children[2].value, '\u00A0be.');

  const p2 = tree.children[2];
  assert.equal(extractNodeText(p2.children[1]), 'foo bar', 'must not mutate inside <code>');
  assert.equal(p2.children[2].value, '\u00A0now.');

  const bqP = tree.children[3].children[0];
  assert.equal(bqP.properties.className?.includes('prose-punch') ?? false, false, 'blockquote p must not get prose-punch');

  const li = tree.children[4].children[0];
  assert.equal(li.children[0].value, 'Read the\u00A0');
  assert.equal(glueNonBreakingSpaces('100 percent'), '100\u00A0percent');
});

test('the-age-of-extraction source and dist HTML preserve every word verbatim and enforce 320px micro-unit splits', () => {
  const md = readRel('src/content/pieces/the-age-of-extraction.md');
  assert.equal(md.includes('<span class="no-split">**$40,770,711,005,867.60 (40.77 trillion)**</span>'), false);
  assert.ok(md.includes('**<span class="no-split">$40,770,711,005,867.60</span> <span class="no-split">(40.77 trillion)</span>**'));

  const html = readRel('dist/pieces/the-age-of-extraction/index.html');
  assert.ok(html.includes('<span class="no-split"><strong>$2\u00A0trillion</strong><sup class="no-split">Table\u00A01\u00A0on\u00A0pg.\u00A01</sup></span>'));
  assert.ok(html.includes('<span class="no-split"><strong>$1.14\u00A0trillion</strong><sup class="no-split">Table\u00A03\u00A0on\u00A0pg.\u00A05</sup></span>'));
  assert.ok(html.includes('<strong><span class="no-split">$40,770,711,005,867.60</span> <span class="no-split">(40.77\u00A0trillion)</span></strong>'));
  assert.ok(html.includes('<span class="no-split">2\u00A0percent</span>'));
  assert.ok(html.includes('<p class="prose-punch">Read that sentence again.\u00A0Really?</p>'));
  assert.ok(html.includes('<p class="prose-punch">Please be kind to each\u00A0other.</p>'));
  assert.equal(html.includes('<span class="no-split"><span class="no-split">'), false);

  const cfg = existsSync(join(ROOT, 'astro.config.mjs')) ? readRel('astro.config.mjs') : readRel('obsolete/astro-npm/v1/astro.config.mjs');
  assert.ok(cfg.includes('satteriEditorialRhythm'));
  for (const tplRel of ['src/components/Hero.astro', 'src/components/About.astro', 'src/components/Contact.astro']) {
    assert.ok(readRel(tplRel).includes('prose-container w-full'), `${tplRel} must keep w-full on .prose-container`);
  }
  assert.ok(readRel('dist/index.html').includes('prose-container w-full'));
  assert.equal(transformHastTree({ type: 'root', children: [] }).type, 'root');
});
