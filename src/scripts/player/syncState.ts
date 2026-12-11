import type { LayoutSnapshot } from './geometry';
import { resolveActiveLines, syncLinePhases } from './syncActiveLines';
import { clearLineCueFx, updateCueFxWord } from './syncCueFx';
import { deactivateLine, syncLineBeatPulse } from './syncDom';
import { updateGroupVisuals, updateWordVisuals } from './syncEnvelope';
import { indexLyrics } from './syncIndex';
import type { SyncHighlighter } from './syncTypes';
import { createViewportFxController, type ViewportFxTargets } from './syncViewportFx';

export type { SyncHighlighter } from './syncTypes';

export function createSyncHighlighter(
  lineEls: HTMLElement[],
  wordEls: HTMLElement[],
  viewportFxTargets: ViewportFxTargets = {
    backdropEl: null,
    dialogueEl: null,
    overlayEl: null,
    videoContainer: null,
    videoIrisEl: null,
  },
  getLayoutSnapshot?: () => LayoutSnapshot,
): SyncHighlighter {
  const { lines, globalGroups } = indexLyrics(lineEls, wordEls);
  const viewportFx = createViewportFxController(viewportFxTargets, lines, getLayoutSnapshot);
  let primaryLineIdx = -1;
  const activeLines = new Set<number>();

  const update = (currentTime: number, beatPulse = 0) => {
    const { nextLines, primaryIdx } = resolveActiveLines(lines, globalGroups, currentTime);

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
      const nextLingering = line.end !== undefined && currentTime >= line.end;
      if (line.lastLingering !== nextLingering) {
        if (nextLingering) line.el.dataset.lingering = 'true';
        else line.el.removeAttribute('data-lingering');
        line.lastLingering = nextLingering;
      }
    }

    const lineChanged = primaryIdx !== primaryLineIdx;
    primaryLineIdx = primaryIdx;
    syncLinePhases(lines, currentTime);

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

  return {
    update,
    getPrimaryLineIndex: () => primaryLineIdx,
    repaint: viewportFx.repaint,
    recordFrameDelta: viewportFx.recordFrameDelta,
    getQualityState: viewportFx.getQualityState,
    cycleTierOverride: viewportFx.cycleTierOverride,
    onQualityChange: viewportFx.onQualityChange,
    destroy: viewportFx.destroy,
  };
}
