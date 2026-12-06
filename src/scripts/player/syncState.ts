import { clearLineCueFx, updateCueFxWord } from './syncCueFx';
import { deactivateLine, syncLineBeatPulse } from './syncDom';
import { updateGroupVisuals, updateWordVisuals } from './syncEnvelope';
import { indexLyrics } from './syncIndex';
import { getGroupTailSec } from './syncTiming';
import type { SyncHighlighter } from './syncTypes';
import { createViewportFxController } from './syncViewportFx';

export type { SyncHighlighter } from './syncTypes';

export function createSyncHighlighter(
  lineEls: HTMLElement[],
  wordEls: HTMLElement[],
  viewportFxOverlay: HTMLElement | null = null,
): SyncHighlighter {
  const { lines, globalGroups } = indexLyrics(lineEls, wordEls);
  const viewportFx = createViewportFxController(viewportFxOverlay);
  let primaryLineIdx = -1;
  const activeLines = new Set<number>();

  const update = (currentTime: number, beatPulse = 0) => {
    const nextLines = new Set<number>();
    let latestStartedIdx = -1;
    let latestNonAccentStartedIdx = -1;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (currentTime >= line.start) {
        latestStartedIdx = i;
        if (!line.isAccent) latestNonAccentStartedIdx = i;
        const liveUntil = line.releaseEnd ?? line.end;
        if (liveUntil !== undefined && currentTime < liveUntil) nextLines.add(i);
      }
      for (const grp of line.groupEls) {
        const gw = globalGroups.get(grp.groupId);
        if (gw && currentTime >= gw.start && currentTime < gw.end + getGroupTailSec(gw)) {
          nextLines.add(i);
        }
      }
    }

    if (nextLines.size === 0 && latestStartedIdx >= 0) nextLines.add(latestStartedIdx);

    for (const prevIdx of activeLines) {
      if (!nextLines.has(prevIdx)) {
        clearLineCueFx(lines[prevIdx]);
        deactivateLine(lines[prevIdx]);
        activeLines.delete(prevIdx);
      }
    }

    for (const nextIdx of nextLines) {
      const line = lines[nextIdx];
      if (!activeLines.has(nextIdx)) {
        line.el.dataset.active = 'true';
        line.el.setAttribute('aria-current', 'true');
        activeLines.add(nextIdx);
      }
      if (line.end !== undefined && currentTime >= line.end) {
        line.el.dataset.lingering = 'true';
      } else {
        line.el.removeAttribute('data-lingering');
      }
    }

    const nextPrimaryIdx =
      latestNonAccentStartedIdx >= 0 ? latestNonAccentStartedIdx : nextLines.size > 0 ? Math.max(...nextLines) : -1;
    const lineChanged = nextPrimaryIdx !== primaryLineIdx;
    primaryLineIdx = nextPrimaryIdx;

    for (const line of lines) {
      const nextPhase = line.end !== undefined && currentTime >= line.end ? 'solidified' : '';
      if (line.lastPhase !== nextPhase) {
        if (nextPhase) line.el.dataset.phase = nextPhase;
        else line.el.removeAttribute('data-phase');
        line.lastPhase = nextPhase;
      }
    }

    const pulseStr = beatPulse > 0.005 ? beatPulse.toFixed(2) : '';
    for (const lineIdx of nextLines) {
      const line = lines[lineIdx];
      syncLineBeatPulse(line, pulseStr);
      for (const grp of line.groupEls) {
        updateGroupVisuals(grp, globalGroups.get(grp.groupId), currentTime);
      }
      for (const word of line.words) {
        if (updateCueFxWord(line, word, currentTime)) continue;
        const gw = word.groupId ? globalGroups.get(word.groupId) : undefined;
        updateWordVisuals(word, line.isAccent, gw, currentTime);
      }
    }

    viewportFx.update(lines, nextLines, currentTime);
    return { primaryLineIdx, lineChanged };
  };

  return { update, getPrimaryLineIndex: () => primaryLineIdx };
}
