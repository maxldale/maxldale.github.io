export const EARNED_TRUTHS_ORIGIN = 'https://earned-truths.pages.dev' as const;
export const MAXLDALE_ORIGIN = 'https://maxldale.com' as const;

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
    earnedTruthsUrl: 'https://earned-truths.pages.dev/essays/the-age-of-extraction',
    originUrl: 'https://maxldale.com/pieces/the-age-of-extraction/',
    status: 'pre-deploy-companion',
    companionLabel: 'Earned Truths',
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
