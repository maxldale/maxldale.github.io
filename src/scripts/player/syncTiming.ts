import { clamp01 } from './audioMath';
import {
  ACCENT_DECAY_TAIL_SEC,
  DEFAULT_ROLLING_TAIL_SEC,
  GROUP_EXTRA_TAIL_SEC,
  HEAVY_LINGER_SEC,
  type GroupWindow,
  type IndexedWord,
} from './syncTypes';

export function getGroupTailSec(groupWin: GroupWindow): number {
  return Math.max(DEFAULT_ROLLING_TAIL_SEC + GROUP_EXTRA_TAIL_SEC, groupWin.linger);
}

export function getWordTailSec(word: IndexedWord, isAccent: boolean): number {
  if (isAccent) return Math.max(ACCENT_DECAY_TAIL_SEC, word.linger);
  if (word.motion === 'staccato') return Math.max(0.24, word.linger);
  return Math.max(DEFAULT_ROLLING_TAIL_SEC, word.linger);
}

export function computeLingerGlow(
  elapsedTail: number,
  tailSec: number,
  defaultPower: number,
): number {
  const u = clamp01(elapsedTail / Math.max(0.05, tailSec));
  if (tailSec >= HEAVY_LINGER_SEC) {
    // Smooth cosine ease-out with gentle warm hold and zero-slope finish into zinc-200
    const shaped = Math.pow(u, 1.35);
    return 0.5 * (1 + Math.cos(Math.PI * shaped));
  }
  const smooth = 0.5 * (1 + Math.cos(Math.PI * u));
  return Math.pow(smooth, Math.max(0.85, defaultPower * 0.65));
}
