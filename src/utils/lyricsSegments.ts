import type { LyricEmphasis, LyricLine, LyricWord } from '../types';

export interface IndexedWordToken {
  word: LyricWord;
  wordIdx: number;
}

export interface WordCluster {
  items: IndexedWordToken[];
  spaceBefore: boolean;
}

export type LineSegment =
  | { kind: 'cluster'; cluster: WordCluster }
  | {
      kind: 'group';
      groupId: string;
      emphasis?: LyricEmphasis;
      clusters: WordCluster[];
      spaceBefore: boolean;
    };

/**
 * Binds each word together with its attached leading/trailing punctuation (`spaceBefore === false`)
 * so the browser can never break a line between a word and its `,`, `.`, `?"`, `!"`, or `"`.
 */
export function buildWordClusters(items: IndexedWordToken[]): WordCluster[] {
  const clusters: WordCluster[] = [];

  for (const item of items) {
    const prevCluster = clusters[clusters.length - 1];
    const prevTok = prevCluster?.items[prevCluster.items.length - 1]?.word;
    const attachesToPrev = Boolean(prevCluster) && item.word.spaceBefore === false;
    const afterEmDashWordBreak =
      attachesToPrev && prevTok?.text === '—' && item.word.type === 'word';

    if (attachesToPrev && !afterEmDashWordBreak) {
      prevCluster.items.push(item);
    } else {
      clusters.push({
        items: [item],
        spaceBefore: item.wordIdx > 0 && item.word.spaceBefore !== false,
      });
    }
  }

  return clusters;
}

export function segmentLineWords(lineWords: LyricWord[]): LineSegment[] {
  const indexed: IndexedWordToken[] = lineWords.map((word, wordIdx) => ({ word, wordIdx }));
  const allClusters = buildWordClusters(indexed);
  const segments: LineSegment[] = [];

  let i = 0;
  while (i < allClusters.length) {
    const first = allClusters[i];
    const groupId = first.items.find((it) => it.word.group)?.word.group;
    if (!groupId) {
      segments.push({ kind: 'cluster', cluster: first });
      i += 1;
      continue;
    }

    const clusters: WordCluster[] = [];
    let groupEmphasis: LyricEmphasis | undefined;

    while (i < allClusters.length) {
      const c = allClusters[i];
      if (c.items.some((it) => it.word.group === groupId)) {
        clusters.push(c);
        for (const it of c.items) {
          if (it.word.emphasis === 'strong') groupEmphasis = 'strong';
          else if (!groupEmphasis && it.word.emphasis) groupEmphasis = it.word.emphasis;
        }
        i += 1;
        continue;
      }
      const isPurePunct = c.items.every((it) => it.word.type === 'punctuation');
      const nextHasSameGroup =
        i + 1 < allClusters.length &&
        allClusters[i + 1].items.some((it) => it.word.group === groupId);
      if (isPurePunct && nextHasSameGroup) {
        clusters.push(c);
        i += 1;
        continue;
      }
      break;
    }

    segments.push({
      kind: 'group',
      groupId,
      emphasis: groupEmphasis,
      clusters,
      spaceBefore: clusters[0].spaceBefore,
    });
  }

  return segments;
}

export function computeLineSectionIndices(lyrics: LyricLine[]): number[] {
  let currentSectionIdx = -1;
  return lyrics.map((line) => {
    if (line.section || currentSectionIdx < 0) currentSectionIdx += 1;
    return currentSectionIdx;
  });
}
