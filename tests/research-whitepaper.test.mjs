import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compileLatexToMathMl } from '../src/lib/research/katexMath.ts';
import { buildLinearDiff } from '../src/lib/research/lineDiff.ts';
import { parseResearchMarkdown } from '../src/lib/research/markdownBlocks.ts';
import { renderInlineMarkdown, toTableCell } from '../src/lib/research/markdownInline.ts';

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

test('katexMath and markdownInline render bold+code, bold+math, and table math cleanly', () => {
  const inlineOut = renderInlineMarkdown('Submanifold $\\mathcal{V} \\ll 2^N$ and $O(1)$ dispatch.');
  assert.ok(inlineOut.includes('<span class="katex"><math'));
  assert.ok(inlineOut.includes('𝒱'));
  assert.ok(inlineOut.includes('encoding="application/x-tex"'));
  assert.equal(inlineOut.includes('$'), false);

  const boldCode = renderInlineMarkdown('**`Admit` (Cache Hit):**');
  assert.equal(boldCode.includes('**'), false);
  assert.ok(boldCode.startsWith('<strong><code>Admit</code>'));

  const boldMath = renderInlineMarkdown('**Internal Stage Fusion ($A \\to B$):**');
  assert.equal(boldMath.includes('**'), false);
  assert.ok(boldMath.startsWith('<strong>Internal Stage') && boldMath.includes('(<span class="katex">'));

  assert.equal(
    toTableCell('Nanosecond / microsecond ($\\text{ns}/\\mu\\text{s}$)'),
    'Nanosecond / microsecond (ns/μs)',
  );

  const blockOut = compileLatexToMathMl(
    '\\begin{aligned}\n\\mathcal{S}_{\\text{raw}} &= \\{0, 1\\}^N \\\\\n\\mathcal{V} &\\subset \\mathcal{S}_{\\text{raw}}\n\\end{aligned}',
    true,
  );
  assert.ok(blockOut.includes('<div class="katex-display">'));
  assert.ok(blockOut.includes('<mtable class="katex-aligned">'));
  assert.ok(blockOut.includes('display="block"'));
  assert.equal(blockOut.includes('$'), false);

  for (const rel of [
    'src/data/research/manifold/v01.md',
    'src/data/research/manifold/v02.md',
    'src/data/research/manifold/v03.md',
    'src/data/research/manifold/v04.md',
  ]) {
    const blocks = parseResearchMarkdown(readRel(rel));
    const serialized = JSON.stringify(blocks);
    assert.equal(/\$(?!\$)[^$\n]+\$|\$\$/.test(serialized), false, `Raw math delimiter leaked in ${rel}`);
  }
});

test('lineDiff builds deterministic linear diffs across v0.1 -> v0.2 -> v0.3 -> v0.4', () => {
  const v01 = readRel('src/data/research/manifold/v01.md');
  const v02 = readRel('src/data/research/manifold/v02.md');
  const v03 = readRel('src/data/research/manifold/v03.md');
  const v04 = readRel('src/data/research/manifold/v04.md');

  const d12 = buildLinearDiff('v0.1', 'v0.2', v01, v02);
  assert.ok(d12.addedCount > 0 && d12.removedCount > 0 && d12.hunks.length > 0);
  assert.ok(d12.hunks.some((h) => h.lines.some((l) => l.kind === 'ins' && l.text.includes('Empirical Baseline'))));

  const d23 = buildLinearDiff('v0.2', 'v0.3', v02, v03);
  assert.ok(d23.addedCount > 50 && d23.removedCount > 10 && d23.hunks.length >= 5);
  assert.ok(d23.hunks.some((h) => h.lines.some((l) => l.kind === 'ins' && l.text.includes('01-admissibility-dag.svg'))));

  const d34 = buildLinearDiff('v0.3', 'v0.4', v03, v04);
  assert.ok(d34.addedCount > 0 && d34.removedCount > 0 && d34.hunks.length > 0);
  assert.ok(d34.hunks.some((h) => h.lines.some((l) => l.kind === 'ins' && l.text.includes('Generated-Only'))));
  assert.ok(d34.hunks.some((h) => h.lines.some((l) => l.kind === 'ins' && l.text.toLowerCase().includes('non-crash'))));
});

test('public drafts, sequential Fig 1..5 assets, modules, AAA diff tokens, and unlisted posture hold', () => {
  const v01 = readRel('src/data/research/manifold/v01.md');
  const v02 = readRel('src/data/research/manifold/v02.md');
  const v03 = readRel('src/data/research/manifold/v03.md');
  const v04 = readRel('src/data/research/manifold/v04.md');

  for (const [name, text] of [['v01.md', v01], ['v02.md', v02], ['v03.md', v03], ['v04.md', v04]]) {
    assert.equal(/\bProprietary\b/i.test(text), false, `Unexpected Proprietary notice in ${name}`);
    assert.ok(text.includes('Maximilian Dale'));
    assert.ok(text.includes('© 2026 aThousandCarets, LLC. All rights reserved.'));
  }
  for (const [name, text] of [['v03.md', v03], ['v04.md', v04]]) {
    for (const stage of ['local', 'ephemeral', 'staging', 'production']) {
      assert.ok(text.includes(stage), `${name} missing promotion stage ${stage}`);
    }
    assert.equal(/\b110\b/.test(text), false, `${name} should describe single-screen discipline without line constants`);
  }

  const expectedFiles = [
    '01-admissibility-dag',
    '05-merkle-provenance-dag',
    '02-promotion-envelope',
    '03-bijective-dual-surface',
    '04-two-loop-control',
  ];
  for (const [name, text] of [['v03.md', v03], ['v04.md', v04]]) {
    const parsedBlocks = parseResearchMarkdown(text);
    const figs = parsedBlocks.filter((b) => b.kind === 'figure');
    assert.equal(figs.length, 5, `${name} expected 5 figures`);
    figs.forEach((fig, idx) => {
      assert.equal(fig.num, idx + 1);
      assert.equal(fig.svgSrc, `/research/whitepaper/${expectedFiles[idx]}.svg`);
      assert.equal(fig.pngSrc, `/research/whitepaper/${expectedFiles[idx]}.png`);
      assert.ok(existsSync(join(SITE_ROOT, 'public', fig.svgSrc.slice(1))));
      assert.ok(existsSync(join(SITE_ROOT, 'public', fig.pngSrc.slice(1))));
    });
    const tables = parsedBlocks.filter((b) => b.kind === 'table');
    assert.equal(tables.length, 6, `${name} expected 6 tables`);
  }

  const diffCss = readRel('src/styles/research-diff.css');
  const wpTokens = Object.fromEntries(
    [...diffCss.matchAll(/(--wp-[a-z-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]),
  );
  assert.ok(contrastRatio(wpTokens['--wp-add-ink'], wpTokens['--wp-add-bg']) >= 7.0);
  assert.ok(contrastRatio(wpTokens['--wp-del-ink'], wpTokens['--wp-del-bg']) >= 7.0);

  const codeModules = [
    'src/lib/research/katexSymbols.ts',
    'src/lib/research/katexMath.ts',
    'src/lib/research/markdownInline.ts',
    'src/lib/research/markdownHelpers.ts',
    'src/lib/research/markdownBlocks.ts',
    'src/lib/research/lineDiff.ts',
    'src/styles/research.css',
    'src/styles/research-diff.css',
    'src/components/research/WhitepaperFigure.astro',
    'src/components/research/WhitepaperArticle.astro',
    'src/components/research/WhitepaperDraftDiffs.astro',
    'src/pages/research/deterministic-valid-state-manifolds.astro',
  ];
  for (const rel of codeModules) {
    const src = readRel(rel);
    const lines = src.trimEnd().split(/\r?\n/).length;
    assert.ok(lines <= 110, `${rel} exceeds single-screen ceiling (${lines} lines)`);
    assert.equal(/\b(?:innerHTML|outerHTML)\b/.test(src), false, `DOM HTML sink in ${rel}`);
  }

  const compat = JSON.parse(readRel('compat-routes.json'));
  assert.equal(compat.routes.includes('/research/deterministic-valid-state-manifolds/'), false, 'Research route must stay unlisted');
  for (const navRel of ['src/components/SiteHeader.astro', 'src/components/SiteFooter.astro', 'src/pages/index.astro', 'src/pages/pieces/index.astro']) {
    assert.equal(readRel(navRel).includes('deterministic-valid-state-manifolds'), false, `Unlisted route leaked into ${navRel}`);
  }

  const distHtmlPath = join(SITE_ROOT, 'dist/research/deterministic-valid-state-manifolds/index.html');
  if (existsSync(distHtmlPath)) {
    const html = readFileSync(distHtmlPath, 'utf8');
    assert.ok(html.includes('<meta name="robots" content="noindex, nofollow">'));
    assert.ok(html.includes('class="dt-table-wrap"'));
    assert.ok(html.includes('<span class="katex">') && html.includes('<div class="katex-display">'));
    assert.ok(html.includes('<ins class="research-diff-line">') && html.includes('<del class="research-diff-line">'));
    assert.ok(html.includes('Maximilian Dale') && html.includes('aThousandCarets, LLC') && html.includes('All rights reserved.'));
    assert.equal(/\bProprietary\b/i.test(html), false);
    assert.equal(html.includes('href="/pieces/"'), false, 'Unlisted page header must not expose /pieces/ nav link');

    const htmlProseOnly = html
      .replace(/<annotation[^>]*>[\s\S]*?<\/annotation>/g, '')
      .replace(/<(?:ins|del|span) class="research-diff-line[^"]*">[\s\S]*?<\/(?:ins|del|span)>/g, '');
    assert.equal(/\\begin\{aligned\}|\\mathcal\{|\$\$|\\mus\b/.test(htmlProseOnly), false, 'Raw LaTeX leaked in built HTML');
    assert.equal(/\*\*/.test(htmlProseOnly), false, 'Unparsed bold markdown asterisks leaked in built HTML');
    assert.ok(html.includes('White Paper v0.4'));
    assert.ok(html.includes('v0.1 → v0.2'));
    assert.ok(html.includes('v0.2 → v0.3'));
    assert.ok(html.includes('v0.3 → v0.4'));
    assert.ok(html.includes('Full Sanitized Draft Snapshot: v0.3'));
    for (const file of expectedFiles) {
      assert.ok(html.includes(`/research/whitepaper/${file}.svg`));
      assert.ok(html.includes(`/research/whitepaper/${file}.png`));
    }
  }
});
