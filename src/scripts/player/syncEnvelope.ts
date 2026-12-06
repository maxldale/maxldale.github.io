import { clamp01 } from './audioMath';
import { applyGroupVisuals, applyWordVisuals, clearGroupVisuals } from './syncDom';
import { computeLingerGlow, getGroupTailSec, getWordTailSec } from './syncTiming';
import {
  LEGATO_ATTACK_SEC,
  STACCATO_PUNCH_SEC,
  type GroupWindow,
  type IndexedGroupEl,
  type IndexedWord,
} from './syncTypes';

export function updateGroupVisuals(
  grp: IndexedGroupEl,
  groupWin: GroupWindow | undefined,
  currentTime: number,
): void {
  if (!groupWin || currentTime < groupWin.start) {
    clearGroupVisuals(grp);
    return;
  }
  const groupDur = Math.max(0.1, groupWin.end - groupWin.start);
  const groupTail = getGroupTailSec(groupWin);
  if (currentTime <= groupWin.end) {
    const attack = clamp01((currentTime - groupWin.start) / (LEGATO_ATTACK_SEC * 1.4));
    const progress = clamp01((currentTime - groupWin.start) / groupDur);
    applyGroupVisuals(grp, 'active', 0.45 + 0.55 * attack, progress);
  } else if (currentTime < groupWin.end + groupTail) {
    const glow = computeLingerGlow(currentTime - groupWin.end, groupTail, 1.4);
    applyGroupVisuals(grp, 'lingering', glow, 1);
  } else {
    clearGroupVisuals(grp);
  }
}

const GROUP_HOLD_FLOOR = 0.36;
const GROUP_WORD_COOL_SEC = 0.24;

function groupEmberFloor(elapsedSinceWordEnd: number): number {
  const u = clamp01(elapsedSinceWordEnd / GROUP_WORD_COOL_SEC);
  const eased = 0.5 * (1 + Math.cos(Math.PI * u));
  return GROUP_HOLD_FLOOR + (1 - GROUP_HOLD_FLOOR) * eased;
}

export function updateWordVisuals(
  word: IndexedWord,
  isAccent: boolean,
  groupWin: GroupWindow | undefined,
  currentTime: number,
): void {
  const isStaccato = word.motion === 'staccato';
  const punch =
    isStaccato && currentTime >= word.start
      ? Math.pow(1 - clamp01((currentTime - word.start) / STACCATO_PUNCH_SEC), 2)
      : 0;

  if (currentTime < word.start) {
    applyWordVisuals(word, 'upcoming', 0, 0, 0);
    return;
  }

  if (currentTime <= word.end) {
    const dur = Math.max(0.06, word.end - word.start);
    const progress = isStaccato ? 1 : clamp01((currentTime - word.start) / dur);
    const glow = isStaccato
      ? 1
      : 0.72 + 0.28 * clamp01((currentTime - word.start) / word.attackSec);
    applyWordVisuals(word, 'active', glow, progress, punch);
    return;
  }

  if (groupWin) {
    const groupTail = getGroupTailSec(groupWin);
    if (currentTime < groupWin.end + groupTail) {
      if (currentTime <= groupWin.end) {
        const holdGlow = groupEmberFloor(currentTime - word.end);
        applyWordVisuals(word, 'lingering', holdGlow, 1, punch);
      } else {
        const startGlow = groupEmberFloor(Math.max(0, groupWin.end - word.end));
        const decay = computeLingerGlow(currentTime - groupWin.end, groupTail, word.decayPower);
        applyWordVisuals(word, 'lingering', startGlow * decay, 1, 0);
      }
      return;
    }
    applyWordVisuals(word, 'spoken', 0, 1, 0);
    return;
  }

  const tailSec = getWordTailSec(word, isAccent);
  if (currentTime < word.end + tailSec) {
    const glow = computeLingerGlow(currentTime - word.end, tailSec, word.decayPower);
    applyWordVisuals(word, 'lingering', glow, 1, punch);
  } else {
    applyWordVisuals(word, 'spoken', 0, 1, 0);
  }
}
