export interface SyncHighlighter {
  update: (currentTime: number) => { primaryLineIdx: number; lineChanged: boolean };
  getPrimaryLineIndex: () => number;
}

interface IndexedWord {
  el: HTMLElement;
  time: number;
  globalIdx: number;
}

interface IndexedLine {
  el: HTMLElement;
  start: number;
  end: number | undefined;
}

export function createSyncHighlighter(
  lineEls: HTMLElement[],
  wordEls: HTMLElement[],
): SyncHighlighter {
  const lines: IndexedLine[] = lineEls.map((el) => ({
    el,
    start: Number(el.dataset.time || 0),
    end: el.dataset.endTime !== undefined ? Number(el.dataset.endTime) : undefined,
  }));

  // Group word elements by line once so every 40ms playback tick only scans active lines
  const wordsByLine = new Map<number, IndexedWord[]>();
  wordEls.forEach((el, globalIdx) => {
    const lineIdx = Number(el.dataset.lineIndex);
    const list = wordsByLine.get(lineIdx) ?? [];
    list.push({ el, time: Number(el.dataset.time || 0), globalIdx });
    wordsByLine.set(lineIdx, list);
  });

  let primaryLineIdx = -1;
  const activeLines = new Set<number>();
  const activeWords = new Set<number>();

  const update = (currentTime: number) => {
    const nextLines = new Set<number>();
    let latestStartedIdx = -1;

    for (let i = 0; i < lines.length; i++) {
      const { start, end } = lines[i];
      if (currentTime >= start) {
        latestStartedIdx = i;
        if (end !== undefined && currentTime < end) {
          nextLines.add(i);
        }
      }
    }

    if (nextLines.size === 0 && latestStartedIdx >= 0) {
      nextLines.add(latestStartedIdx);
    }

    for (const prevIdx of activeLines) {
      if (!nextLines.has(prevIdx)) {
        const el = lineEls[prevIdx];
        el.classList.remove('bg-zinc-800/70', 'text-zinc-100');
        el.classList.add('text-zinc-400');
        el.removeAttribute('aria-current');
        activeLines.delete(prevIdx);
      }
    }

    for (const nextIdx of nextLines) {
      if (!activeLines.has(nextIdx)) {
        const el = lineEls[nextIdx];
        el.classList.remove('text-zinc-400');
        el.classList.add('bg-zinc-800/70', 'text-zinc-100');
        el.setAttribute('aria-current', 'true');
        activeLines.add(nextIdx);
      }
    }

    const nextPrimaryIdx = nextLines.size > 0 ? Math.max(...nextLines) : -1;
    const lineChanged = nextPrimaryIdx !== primaryLineIdx;
    primaryLineIdx = nextPrimaryIdx;

    const nextWords = new Set<number>();
    for (const lineIdx of nextLines) {
      const lineWords = wordsByLine.get(lineIdx);
      if (!lineWords) continue;

      let matchedGlobalIdx = -1;
      for (const word of lineWords) {
        if (currentTime >= word.time) matchedGlobalIdx = word.globalIdx;
      }
      if (matchedGlobalIdx >= 0) nextWords.add(matchedGlobalIdx);
    }

    for (const prevWordIdx of activeWords) {
      if (!nextWords.has(prevWordIdx)) {
        wordEls[prevWordIdx].classList.remove('text-amber-200', 'bg-amber-300/15');
        activeWords.delete(prevWordIdx);
      }
    }

    for (const nextWordIdx of nextWords) {
      if (!activeWords.has(nextWordIdx)) {
        wordEls[nextWordIdx].classList.add('text-amber-200', 'bg-amber-300/15');
        activeWords.add(nextWordIdx);
      }
    }

    return { primaryLineIdx, lineChanged };
  };

  return {
    update,
    getPrimaryLineIndex: () => primaryLineIdx,
  };
}
