import { getGroupTailSec } from './syncTiming';
import type { GroupWindow, IndexedLine } from './syncTypes';

export interface ActiveLineResolution {
  nextLines: Set<number>;
  primaryIdx: number;
}

export function resolveActiveLines(
  lines: IndexedLine[],
  globalGroups: Map<string, GroupWindow>,
  currentTime: number,
): ActiveLineResolution {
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

  const primaryIdx =
    latestNonAccentStartedIdx >= 0
      ? latestNonAccentStartedIdx
      : nextLines.size > 0
        ? Math.max(...nextLines)
        : -1;

  return { nextLines, primaryIdx };
}

export function syncLinePhases(lines: IndexedLine[], currentTime: number): void {
  for (const line of lines) {
    const nextPhase = line.end !== undefined && currentTime >= line.end ? 'solidified' : '';
    if (line.lastPhase !== nextPhase) {
      if (nextPhase) line.el.dataset.phase = nextPhase;
      else line.el.removeAttribute('data-phase');
      line.lastPhase = nextPhase;
    }
  }
}
