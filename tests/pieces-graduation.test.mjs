import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  EARNED_TRUTHS_ORIGIN,
  GRADUATED_PIECE_LINKS,
  MAXLDALE_ORIGIN,
  findGraduatedPieceLink,
  isCleanHttpsUrl,
  resolvePieceCanonicalUrl,
} from '../src/lib/piecesGraduation.ts';
import { siteConfig } from '../src/site.config.ts';

const SITE_ROOT = fileURLToPath(new URL('..', import.meta.url));

test('piecesGraduation manifest preserves compat-routes.json parity and zero-tracking URLs', () => {
  const compat = JSON.parse(readFileSync(join(SITE_ROOT, 'compat-routes.json'), 'utf8'));
  assert.equal(compat.routes.length, 33, 'compat-routes.json must preserve all 33 routes');
  assert.equal(siteConfig.companion.origin, 'https://earnedtruths.com');
  assert.equal(EARNED_TRUTHS_ORIGIN, 'https://earnedtruths.com');
  assert.ok(GRADUATED_PIECE_LINKS.length > 0);

  for (const entry of GRADUATED_PIECE_LINKS) {
    assert.equal(findGraduatedPieceLink(entry.slug), entry);
    assert.ok(compat.routes.includes(entry.piecePath), `Missing piece route ${entry.piecePath}`);
    for (const alias of entry.legacyPaths) {
      assert.ok(compat.routes.includes(alias), `Missing legacy route ${alias}`);
    }
    assert.ok(entry.earnedTruthsUrl.startsWith(`${EARNED_TRUTHS_ORIGIN}/essays/`));
    assert.equal(entry.originUrl, `${MAXLDALE_ORIGIN}${entry.piecePath}`);
    assert.equal(isCleanHttpsUrl(entry.earnedTruthsUrl), true);
    assert.equal(isCleanHttpsUrl(entry.originUrl), true);
    assert.equal(resolvePieceCanonicalUrl(entry.slug, entry.originUrl), entry.earnedTruthsUrl);
    assert.equal(resolvePieceCanonicalUrl('if', `${MAXLDALE_ORIGIN}/pieces/if/`), `${MAXLDALE_ORIGIN}/pieces/if/`);

    const mdPath = join(SITE_ROOT, 'src/content/pieces', `${entry.slug}.md`);
    assert.ok(existsSync(mdPath), `Missing source piece markdown: ${mdPath}`);
    const pieceRaw = readFileSync(mdPath, 'utf8');
    assert.match(pieceRaw, /^---[\s\S]*?format:\s*essay/);
  }
});

test('maxldale piece templates and built dist/ preserve live routes, canonical tags, and bidirectional links', () => {
  const templates = [
    'src/lib/piecesGraduation.ts',
    'src/layouts/BaseLayout.astro',
    'src/components/SiteFooter.astro',
    'src/components/pieces/EssayShell.astro',
    'src/components/pieces/PieceCard.astro',
    'src/components/pieces/PieceHeader.astro',
    'src/pages/pieces/[...slug].astro',
  ];
  for (const rel of templates) {
    const src = readFileSync(join(SITE_ROOT, rel), 'utf8');
    assert.equal(/utm_/i.test(src), false, `Tracking parameter found in ${rel}`);
  }

  for (const entry of GRADUATED_PIECE_LINKS) {
    const distPiece = join(SITE_ROOT, 'dist', entry.piecePath.replace(/^\//, ''), 'index.html');
    const distShelf = join(SITE_ROOT, 'dist/pieces/index.html');
    assert.ok(existsSync(distPiece), `Missing built essay page: ${distPiece}`);
    assert.ok(existsSync(distShelf), `Missing built pieces shelf: ${distShelf}`);

    const pieceHtml = readFileSync(distPiece, 'utf8');
    assert.ok(
      pieceHtml.includes(`<link rel="canonical" href="${entry.earnedTruthsUrl}">`),
      `Missing canonical link to ${entry.earnedTruthsUrl} in ${distPiece}`,
    );
    assert.equal(pieceHtml.includes('earned-truths.pages.dev'), false, `Placeholder origin leaked in ${distPiece}`);
    assert.ok(
      pieceHtml.includes(`href="${entry.earnedTruthsUrl}"`),
      `Missing quiet companion link in ${distPiece}`,
    );
    assert.equal(pieceHtml.includes('http-equiv="refresh"'), false, 'Pre-deploy essay route must remain live without redirect');
    assert.equal(/utm_/i.test(pieceHtml), false, `Tracking query param leaked in ${distPiece}`);

    const shelfHtml = readFileSync(distShelf, 'utf8');
    assert.ok(shelfHtml.includes(`href="${entry.piecePath}"`), `Shelf missing live route ${entry.piecePath}`);
    assert.ok(shelfHtml.includes(`href="${entry.earnedTruthsUrl}"`), `Shelf missing companion link ${entry.earnedTruthsUrl}`);
    assert.equal(shelfHtml.includes('earned-truths.pages.dev'), false, `Placeholder origin leaked in ${distShelf}`);
    assert.equal(/utm_/i.test(shelfHtml), false, `Tracking query param leaked in ${distShelf}`);
  }
});
