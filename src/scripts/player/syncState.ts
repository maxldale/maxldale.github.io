export interface SyncHighlighter {
  update: (currentTime: number, beatPulse?: number) => { primaryLineIdx: number; lineChanged: boolean };
  getPrimaryLineIndex: () => number;
}

type WordVisualState = 'upcoming' | 'active' | 'lingering' | 'spoken';

interface GroupWindow {
  start: number;
  end: number;
  linger: number;
}

interface IndexedWord {
  el: HTMLElement;
  start: number;
  end: number;
  energy: number;
  linger: number;
  groupId: string | undefined;
  lastState: WordVisualState | '';
  lastGlow: string;
  lastProgress: string;
}

interface IndexedGroupEl {
  el: HTMLElement;
  groupId: string;
  lastState: string;
  lastGlow: string;
}

interface IndexedLine {
  el: HTMLElement;
  start: number;
  end: number | undefined;
  words: IndexedWord[];
  groupEls: IndexedGroupEl[];
  lastBeatPulse: string;
}

const DEFAULT_ROLLING_TAIL_SEC = 0.24;
const GROUP_EXTRA_TAIL_SEC = 0.22;
const ATTACK_RAMP_SEC = 0.045;
const FALLBACK_WORD_DURATION_SEC = 0.35;

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function clearGroupVisuals(group: IndexedGroupEl): void {
  if (group.lastState !== '') {
    group.el.removeAttribute('data-group-state');
    group.lastState = '';
  }
  if (group.lastGlow !== '') {
    group.el.style.removeProperty('--group-glow');
    group.lastGlow = '';
  }
}

function applyGroupVisuals(group: IndexedGroupEl, state: string, glow: number): void {
  if (!state) {
    clearGroupVisuals(group);
    return;
  }
  if (group.lastState !== state) {
    group.el.dataset.groupState = state;
    group.lastState = state;
  }
  const glowStr = glow > 0.005 ? glow.toFixed(2) : '';
  if (group.lastGlow !== glowStr) {
    if (glowStr) {
      group.el.style.setProperty('--group-glow', glowStr);
    } else {
      group.el.style.removeProperty('--group-glow');
    }
    group.lastGlow = glowStr;
  }
}

function clearWordVisuals(word: IndexedWord): void {
  if (word.lastState !== '') {
    word.el.removeAttribute('data-state');
    word.lastState = '';
  }
  if (word.lastGlow !== '') {
    word.el.style.removeProperty('--word-glow');
    word.lastGlow = '';
  }
  if (word.lastProgress !== '') {
    word.el.style.removeProperty('--word-progress');
    word.lastProgress = '';
  }
}

function applyWordVisuals(
  word: IndexedWord,
  state: WordVisualState,
  glow: number,
  progress: number,
): void {
  if (state === 'upcoming') {
    clearWordVisuals(word);
    return;
  }

  if (word.lastState !== state) {
    word.el.dataset.state = state;
    word.lastState = state;
  }

  const glowStr = glow > 0.005 ? glow.toFixed(2) : '';
  if (word.lastGlow !== glowStr) {
    if (glowStr) {
      word.el.style.setProperty('--word-glow', glowStr);
    } else {
      word.el.style.removeProperty('--word-glow');
    }
    word.lastGlow = glowStr;
  }

  const progressStr = state === 'active' || state === 'lingering' ? `${Math.round(progress * 100)}%` : '';
  if (word.lastProgress !== progressStr) {
    if (progressStr) {
      word.el.style.setProperty('--word-progress', progressStr);
    } else {
      word.el.style.removeProperty('--word-progress');
    }
    word.lastProgress = progressStr;
  }
}

export function createSyncHighlighter(
  lineEls: HTMLElement[],
  wordEls: HTMLElement[],
): SyncHighlighter {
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
    const lineEnd = el.dataset.endTime !== undefined ? Number(el.dataset.endTime) : undefined;
    const rawWords = rawWordsByLine.get(lineIdx) ?? [];

    const words: IndexedWord[] = rawWords.map((wordEl, idx) => {
      const start = Number(wordEl.dataset.time ?? lineStart);
      const nextEl = rawWords[idx + 1];
      const nextStart = nextEl ? Number(nextEl.dataset.time ?? start) : undefined;
      const rawEnd = wordEl.dataset.endTime !== undefined ? Number(wordEl.dataset.endTime) : undefined;
      const inferredEnd =
        rawEnd ??
        (nextStart !== undefined && nextStart > start ? nextStart : undefined) ??
        (lineEnd !== undefined && lineEnd > start ? lineEnd : start + FALLBACK_WORD_DURATION_SEC);
      const end = Math.max(start + 0.05, inferredEnd);

      const rawEnergy = wordEl.dataset.energy !== undefined ? Number(wordEl.dataset.energy) : 0.5;
      const energy = Number.isFinite(rawEnergy) ? clamp01(rawEnergy) : 0.5;
      wordEl.style.setProperty('--word-energy', energy.toFixed(2));

      const rawLinger = wordEl.dataset.linger !== undefined ? Number(wordEl.dataset.linger) : 0;
      const linger = Number.isFinite(rawLinger) && rawLinger > 0 ? rawLinger : 0;

      const groupId = wordEl.dataset.group || undefined;
      if (groupId) {
        const existing = globalGroups.get(groupId);
        if (!existing) {
          globalGroups.set(groupId, { start, end, linger });
        } else {
          existing.start = Math.min(existing.start, start);
          existing.end = Math.max(existing.end, end);
          existing.linger = Math.max(existing.linger, linger);
        }
      }

      return {
        el: wordEl,
        start,
        end,
        energy,
        linger,
        groupId,
        lastState: '',
        lastGlow: '',
        lastProgress: '',
      };
    });

    const groupEls: IndexedGroupEl[] = Array.from(
      el.querySelectorAll<HTMLElement>('[data-lyric-group]'),
    ).map((groupEl) => ({
      el: groupEl,
      groupId: groupEl.dataset.lyricGroup ?? '',
      lastState: '',
      lastGlow: '',
    }));

    return {
      el,
      start: lineStart,
      end: lineEnd,
      words,
      groupEls,
      lastBeatPulse: '',
    };
  });

  let primaryLineIdx = -1;
  const activeLines = new Set<number>();

  const update = (currentTime: number, beatPulse = 0) => {
    const nextLines = new Set<number>();
    let latestStartedIdx = -1;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const { start, end } = line;
      if (currentTime >= start) {
        latestStartedIdx = i;
        if (end !== undefined && currentTime < end) {
          nextLines.add(i);
        }
      }
      // Keep every line of an active/lingering multi-line `{...}` complete thought lit together
      for (const grp of line.groupEls) {
        const groupWin = globalGroups.get(grp.groupId);
        if (!groupWin) continue;
        const groupTail = Math.max(DEFAULT_ROLLING_TAIL_SEC + GROUP_EXTRA_TAIL_SEC, groupWin.linger);
        if (currentTime >= groupWin.start && currentTime < groupWin.end + groupTail) {
          nextLines.add(i);
        }
      }
    }

    if (nextLines.size === 0 && latestStartedIdx >= 0) {
      nextLines.add(latestStartedIdx);
    }

    // Deactivate lines that are no longer active
    for (const prevIdx of activeLines) {
      if (!nextLines.has(prevIdx)) {
        const line = lines[prevIdx];
        line.el.removeAttribute('data-active');
        line.el.removeAttribute('aria-current');
        if (line.lastBeatPulse !== '') {
          line.el.style.removeProperty('--beat-pulse');
          line.lastBeatPulse = '';
        }
        for (const word of line.words) {
          clearWordVisuals(word);
        }
        for (const grp of line.groupEls) {
          clearGroupVisuals(grp);
        }
        activeLines.delete(prevIdx);
      }
    }

    // Activate newly active lines
    for (const nextIdx of nextLines) {
      if (!activeLines.has(nextIdx)) {
        const line = lines[nextIdx];
        line.el.dataset.active = 'true';
        line.el.setAttribute('aria-current', 'true');
        activeLines.add(nextIdx);
      }
    }

    const nextPrimaryIdx = nextLines.size > 0 ? Math.max(...nextLines) : -1;
    const lineChanged = nextPrimaryIdx !== primaryLineIdx;
    primaryLineIdx = nextPrimaryIdx;

    const pulseStr = beatPulse > 0.005 ? beatPulse.toFixed(2) : '';

    // Update progressive sweep + rolling glow + unified complete-thought group ribbons
    for (const lineIdx of nextLines) {
      const line = lines[lineIdx];

      if (line.lastBeatPulse !== pulseStr) {
        if (pulseStr) {
          line.el.style.setProperty('--beat-pulse', pulseStr);
        } else {
          line.el.style.removeProperty('--beat-pulse');
        }
        line.lastBeatPulse = pulseStr;
      }

      for (const grp of line.groupEls) {
        const groupWin = globalGroups.get(grp.groupId);
        if (!groupWin) {
          clearGroupVisuals(grp);
          continue;
        }
        const groupTail = Math.max(DEFAULT_ROLLING_TAIL_SEC + GROUP_EXTRA_TAIL_SEC, groupWin.linger);
        if (currentTime < groupWin.start) {
          clearGroupVisuals(grp);
        } else if (currentTime <= groupWin.end) {
          const attack = clamp01((currentTime - groupWin.start) / (ATTACK_RAMP_SEC * 1.6));
          applyGroupVisuals(grp, 'active', 0.45 + 0.55 * attack);
        } else if (currentTime < groupWin.end + groupTail) {
          const fadeU = (currentTime - groupWin.end) / groupTail;
          const glow = Math.pow(1 - clamp01(fadeU), 1.45);
          applyGroupVisuals(grp, 'lingering', glow);
        } else {
          applyGroupVisuals(grp, 'spoken', 0);
        }
      }

      for (const word of line.words) {
        const groupWin = word.groupId ? globalGroups.get(word.groupId) : undefined;

        if (groupWin) {
          const groupTail = Math.max(DEFAULT_ROLLING_TAIL_SEC + GROUP_EXTRA_TAIL_SEC, groupWin.linger);
          if (currentTime < groupWin.start) {
            applyWordVisuals(word, 'upcoming', 0, 0);
          } else if (currentTime <= groupWin.end) {
            const wordDur = Math.max(0.06, word.end - word.start);
            const wordProg =
              currentTime < word.start
                ? 0.2
                : clamp01((currentTime - word.start) / wordDur);
            const isLeadWord = currentTime >= word.start && currentTime <= word.end + 0.14;
            const attack = clamp01((currentTime - groupWin.start) / ATTACK_RAMP_SEC);
            const baseGlow = isLeadWord ? 1 : currentTime >= word.end ? 0.82 : 0.56;
            applyWordVisuals(word, 'active', baseGlow * (0.45 + 0.55 * attack), wordProg);
          } else if (currentTime < groupWin.end + groupTail) {
            const fadeU = (currentTime - groupWin.end) / groupTail;
            const glow = Math.pow(1 - clamp01(fadeU), 1.45);
            applyWordVisuals(word, 'lingering', glow, 1);
          } else {
            applyWordVisuals(word, 'spoken', 0, 1);
          }
          continue;
        }

        const tailSec = Math.max(DEFAULT_ROLLING_TAIL_SEC, word.linger);
        if (currentTime < word.start) {
          applyWordVisuals(word, 'upcoming', 0, 0);
        } else if (currentTime <= word.end) {
          const dur = Math.max(0.06, word.end - word.start);
          const progress = clamp01((currentTime - word.start) / dur);
          const attack = clamp01((currentTime - word.start) / ATTACK_RAMP_SEC);
          const glow = 0.38 + 0.62 * attack;
          applyWordVisuals(word, 'active', glow, progress);
        } else if (currentTime < word.end + tailSec) {
          const fadeU = (currentTime - word.end) / tailSec;
          const glow = Math.pow(1 - clamp01(fadeU), 1.65);
          applyWordVisuals(word, 'lingering', glow, 1);
        } else {
          applyWordVisuals(word, 'spoken', 0, 1);
        }
      }
    }

    return { primaryLineIdx, lineChanged };
  };

  return {
    update,
    getPrimaryLineIndex: () => primaryLineIdx,
  };
}
