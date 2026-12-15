import { siteConfig } from '../site.config.ts';

export const EARNED_TRUTHS_ORIGIN = siteConfig.companion.origin;
export const MAXLDALE_ORIGIN = siteConfig.siteOrigin;

export type GraduationStatus = 'pre-deploy-companion' | 'graduated';

export interface GraduatedPieceLink {
  slug: string;
  piecePath: `/pieces/${string}/`;
  legacyPaths: readonly string[];
  earnedTruthsSlug: string;
  earnedTruthsPath: `/essays/${string}`;
  earnedTruthsUrl: `${typeof EARNED_TRUTHS_ORIGIN}/essays/${string}`;
  originUrl: `${typeof MAXLDALE_ORIGIN}/pieces/${string}/`;
  status: GraduationStatus;
  companionLabel: string;
}

export const GRADUATED_PIECE_LINKS: readonly GraduatedPieceLink[] = [
  {
    slug: 'the-age-of-extraction',
    piecePath: '/pieces/the-age-of-extraction/',
    legacyPaths: [
      '/essay/the-age-of-extraction/',
      '/essays/the-age-of-extraction/',
    ],
    earnedTruthsSlug: 'the-age-of-extraction',
    earnedTruthsPath: '/essays/the-age-of-extraction',
    earnedTruthsUrl: `${EARNED_TRUTHS_ORIGIN}/essays/the-age-of-extraction`,
    originUrl: `${MAXLDALE_ORIGIN}/pieces/the-age-of-extraction/`,
    status: 'pre-deploy-companion',
    companionLabel: siteConfig.companion.label,
  },
];

export function findGraduatedPieceLink(slug: string): GraduatedPieceLink | undefined {
  return GRADUATED_PIECE_LINKS.find((entry) => entry.slug === slug);
}

export function resolvePieceCanonicalUrl(slug: string, fallbackUrl: string): string {
  return findGraduatedPieceLink(slug)?.earnedTruthsUrl ?? fallbackUrl;
}

export function isCleanHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && parsed.search === '' && parsed.hash === '';
  } catch {
    return false;
  }
}
