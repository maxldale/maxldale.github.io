import { VIEWPORT_FX_NAMES, type ViewportFx } from '../../types';
import { getGroupTailSec, getWordTailSec } from './syncTiming';
import {
  ACCENT_MIN_HOLD_SEC,
  type GroupWindow,
  type IndexedGroupEl,
  type IndexedLine,
} from './syncTypes';
import { indexWord } from './syncWordIndex';

export function indexLyrics(
  lineEls: HTMLElement[],
  wordEls: HTMLElement[],
): { lines: IndexedLine[]; globalGroups: Map<string, GroupWindow> } {
  const rawWordsByLine = new Map<number, HTMLElement[]>();
  wordEls.forEach((el) => {
    const lineIdx = Number(el.dataset.lineIndex);
    const list = rawWordsByLine.get(lineIdx) ?? [];
    list.push(el);
    rawWordsByLine.set(lineIdx, list);
  });

  const globalGroups = new Map<string, GroupWindow>();
  const lines: IndexedLine[] = lineEls.map((el, lineIdx) => {
    const lineStart = Number(el.dataset.time || 0);
    const rawLineEnd = el.dataset.endTime !== undefined ? Number(el.dataset.endTime) : undefined;
    const isAccent = el.dataset.accent === 'true';
    const lineEnd =
      isAccent && rawLineEnd !== undefined
        ? Math.max(rawLineEnd, lineStart + ACCENT_MIN_HOLD_SEC)
        : rawLineEnd;
    const rawWords = rawWordsByLine.get(lineIdx) ?? [];
    const words = rawWords.map((w, idx) =>
      indexWord(w, rawWords[idx + 1], lineStart, lineEnd, isAccent, globalGroups),
    );
    const groupEls: IndexedGroupEl[] = Array.from(
      el.querySelectorAll<HTMLElement>('[data-lyric-group]'),
    ).map((groupEl) => ({
      el: groupEl, groupId: groupEl.dataset.lyricGroup ?? '',
      lastState: '', lastGlow: '', lastProgress: '',
    }));

    const validFx = new Set<string>(VIEWPORT_FX_NAMES);
    const viewportFx: ViewportFx[] = (el.dataset.viewportFx ?? '')
      .split(/\s+/)
      .filter((tok): tok is ViewportFx => validFx.has(tok));
    return {
      el, sectionIdx: Number(el.dataset.sectionIndex ?? 0), start: lineStart, end: lineEnd,
      releaseEnd: lineEnd, isAccent, viewportFx, words, groupEls,
      lastBeatPulse: '', lastPhase: '', lastLingering: false,
      lastRecoil: '', lastCrimson: '', lastSwell: '',
    };
  });

  for (const line of lines) {
    if (line.end === undefined) continue;
    let maxRelease = line.end;
    for (const w of line.words) {
      maxRelease = Math.max(maxRelease, w.end + getWordTailSec(w, line.isAccent));
      const gw = w.groupId ? globalGroups.get(w.groupId) : undefined;
      if (gw) maxRelease = Math.max(maxRelease, gw.end + getGroupTailSec(gw));
    }
    line.releaseEnd = maxRelease;
  }

  return { lines, globalGroups };
}
