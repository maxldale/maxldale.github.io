export interface SyncHighlighter {
  update: (currentTime: number, beatPulse?: number) => { primaryLineIdx: number; lineChanged: boolean };
  getPrimaryLineIndex: () => number;
}

type WordVisualState = 'upcoming' | 'active' | 'lingering' | 'spoken';
type WordMotion = 'legato' | 'staccato';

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
  warmth: number;
  linger: number;
  attackSec: number;
  decayPower: number;
  motion: WordMotion;
  groupId: string | undefined;
  lastState: WordVisualState | '';
  lastMotion: WordMotion | '';
  lastGlow: string;
  lastProgress: string;
  lastPunch: string;
}

interface IndexedGroupEl {
  el: HTMLElement;
  groupId: string;
  lastState: string;
  lastGlow: string;
  lastProgress: string;
}

interface IndexedLine {
  el: HTMLElement;
  sectionIdx: number;
  start: number;
  end: number | undefined;
  /** Latest timestamp (including linger/release tail) where any word or group in this line is still decaying. */
  releaseEnd: number | undefined;
  isAccent: boolean;
  words: IndexedWord[];
  groupEls: IndexedGroupEl[];
  lastBeatPulse: string;
  lastPhase: string;
}

const DEFAULT_ROLLING_TAIL_SEC = 0.28;
const GROUP_EXTRA_TAIL_SEC = 0.18;
const ACCENT_MIN_HOLD_SEC = 0.42;
const ACCENT_DECAY_TAIL_SEC = 0.28;
const HEAVY_LINGER_SEC = 1.4;
const STACCATO_PUNCH_SEC = 0.16;
const WARMTH_ENERGY_THRESHOLD = 0.72;
const LEGATO_ATTACK_SEC = 0.055;
const MUTED_ATTACK_SEC = 0.11;
const STACCATO_ATTACK_SEC = 0.02;
const FALLBACK_WORD_DURATION_SEC = 0.35;

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function computeLingerGlow(elapsedTail: number, tailSec: number, defaultPower: number): number {
  const u = clamp01(elapsedTail / Math.max(0.05, tailSec));
  if (tailSec >= HEAVY_LINGER_SEC) {
    // Hold weighty lingers near full glow for the first 25%, then cool slowly like an ember
    const plateau = 0.25;
    if (u <= plateau) return 1 - (u / plateau) * 0.1;
    const coolU = (u - plateau) / (1 - plateau);
    return 0.9 * Math.pow(1 - coolU, 1.25);
  }
  return Math.pow(1 - u, defaultPower);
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
  if (group.lastProgress !== '') {
    group.el.style.removeProperty('--group-progress');
    group.lastProgress = '';
  }
}

function applyGroupVisuals(
  group: IndexedGroupEl,
  state: string,
  glow: number,
  progress: number,
): void {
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
  const progStr = `${Math.round(clamp01(progress) * 100)}%`;
  if (group.lastProgress !== progStr) {
    group.el.style.setProperty('--group-progress', progStr);
    group.lastProgress = progStr;
  }
}

function clearWordVisuals(word: IndexedWord): void {
  if (word.lastState !== '') {
    word.el.removeAttribute('data-state');
    word.lastState = '';
  }
  if (word.lastMotion !== '') {
    word.el.removeAttribute('data-motion');
    word.lastMotion = '';
  }
  if (word.lastGlow !== '') {
    word.el.style.removeProperty('--word-glow');
    word.lastGlow = '';
  }
  if (word.lastProgress !== '') {
    word.el.style.removeProperty('--word-progress');
    word.lastProgress = '';
  }
  if (word.lastPunch !== '') {
    word.el.style.removeProperty('--word-punch');
    word.lastPunch = '';
  }
}

function applyWordVisuals(
  word: IndexedWord,
  state: WordVisualState,
  glow: number,
  progress: number,
  punch = 0,
): void {
  if (state === 'upcoming') {
    clearWordVisuals(word);
    return;
  }

  if (word.lastState !== state) {
    word.el.dataset.state = state;
    word.lastState = state;
  }

  if (word.lastMotion !== word.motion) {
    word.el.dataset.motion = word.motion;
    word.lastMotion = word.motion;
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

  const progressStr =
    state === 'active' || state === 'lingering'
      ? `${Math.round(clamp01(progress) * 124)}%`
      : '';
  if (word.lastProgress !== progressStr) {
    if (progressStr) {
      word.el.style.setProperty('--word-progress', progressStr);
    } else {
      word.el.style.removeProperty('--word-progress');
    }
    word.lastProgress = progressStr;
  }

  const punchStr = punch > 0.01 ? punch.toFixed(2) : '';
  if (word.lastPunch !== punchStr) {
    if (punchStr) {
      word.el.style.setProperty('--word-punch', punchStr);
    } else {
      word.el.style.removeProperty('--word-punch');
    }
    word.lastPunch = punchStr;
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
    const rawLineEnd = el.dataset.endTime !== undefined ? Number(el.dataset.endTime) : undefined;
    const isAccent = el.dataset.accent === 'true';
    // Beat-accent lines (e.g. `Yeah!`, `Hey!`) hold cleanly across the beat instead of flickering
    const lineEnd =
      isAccent && rawLineEnd !== undefined
        ? Math.max(rawLineEnd, lineStart + ACCENT_MIN_HOLD_SEC)
        : rawLineEnd;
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
      const minDur = isAccent ? ACCENT_MIN_HOLD_SEC : 0.05;
      const end = Math.max(start + minDur, inferredEnd);

      const rawEnergy = wordEl.dataset.energy !== undefined ? Number(wordEl.dataset.energy) : 0.5;
      const energy = Number.isFinite(rawEnergy) ? clamp01(rawEnergy) : 0.5;
      wordEl.style.setProperty('--word-energy', energy.toFixed(2));

      const emphasis = wordEl.dataset.emphasis;
      const groupId = wordEl.dataset.group || undefined;
      const rawLinger = wordEl.dataset.linger !== undefined ? Number(wordEl.dataset.linger) : 0;
      const linger = Number.isFinite(rawLinger) && rawLinger > 0 ? rawLinger : 0;

      // Mundane low/normal-energy words stay calm ivory; warmth rises for strong, heavy linger, grouped, or intense peaks
      let warmth = 0;
      if (emphasis === 'strong' || isAccent || linger >= HEAVY_LINGER_SEC) {
        warmth = 1;
      } else if (emphasis === 'muted') {
        warmth = 0;
      } else if (groupId) {
        warmth = Math.max(0.72, clamp01((energy - 0.35) / 0.5));
      } else if (linger >= 0.5) {
        warmth = 0.7;
      } else if (energy >= WARMTH_ENERGY_THRESHOLD) {
        warmth = clamp01((energy - WARMTH_ENERGY_THRESHOLD) / (1 - WARMTH_ENERGY_THRESHOLD)) * 0.72;
      }
      wordEl.style.setProperty('--word-warmth', warmth.toFixed(2));

      // Reserve staccato strikes for explicit **strong** emphasis and beat accents so narration flows smoothly
      const motion: WordMotion =
        emphasis !== 'muted' && (emphasis === 'strong' || isAccent)
          ? 'staccato'
          : 'legato';

      const attackSec =
        motion === 'staccato'
          ? STACCATO_ATTACK_SEC
          : emphasis === 'muted'
            ? MUTED_ATTACK_SEC
            : LEGATO_ATTACK_SEC;

      const decayPower =
        motion === 'staccato' ? 2.1 : emphasis === 'muted' ? 1.3 : 1.6;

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
        warmth,
        linger,
        attackSec,
        decayPower,
        motion,
        groupId,
        lastState: '',
        lastMotion: '',
        lastGlow: '',
        lastProgress: '',
        lastPunch: '',
      };
    });

    const groupEls: IndexedGroupEl[] = Array.from(
      el.querySelectorAll<HTMLElement>('[data-lyric-group]'),
    ).map((groupEl) => ({
      el: groupEl,
      groupId: groupEl.dataset.lyricGroup ?? '',
      lastState: '',
      lastGlow: '',
      lastProgress: '',
    }));

    const sectionIdx = Number(el.dataset.sectionIndex ?? 0);

    return {
      el,
      sectionIdx,
      start: lineStart,
      end: lineEnd,
      releaseEnd: lineEnd,
      isAccent,
      words,
      groupEls,
      lastBeatPulse: '',
      lastPhase: '',
    };
  });

  // Precompute each line's independent release tail so words/groups/accents finish
  // lingering briefly even after the line hands off to the next one
  for (const line of lines) {
    if (line.end === undefined) continue;
    let maxRelease = line.end;
    for (const w of line.words) {
      const wTail = line.isAccent
        ? Math.max(ACCENT_DECAY_TAIL_SEC, w.linger)
        : w.motion === 'staccato'
          ? Math.max(0.24, w.linger)
          : Math.max(DEFAULT_ROLLING_TAIL_SEC, w.linger);
      maxRelease = Math.max(maxRelease, w.end + wTail);
      if (w.groupId) {
        const gw = globalGroups.get(w.groupId);
        if (gw) {
          const gTail = Math.max(DEFAULT_ROLLING_TAIL_SEC + GROUP_EXTRA_TAIL_SEC, gw.linger);
          maxRelease = Math.max(maxRelease, gw.end + gTail);
        }
      }
    }
    line.releaseEnd = maxRelease;
  }

  let primaryLineIdx = -1;
  const activeLines = new Set<number>();

  const update = (currentTime: number, beatPulse = 0) => {
    const nextLines = new Set<number>();
    let latestStartedIdx = -1;
    let latestNonAccentStartedIdx = -1;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const { start, end, releaseEnd } = line;
      if (currentTime >= start) {
        latestStartedIdx = i;
        if (!line.isAccent) latestNonAccentStartedIdx = i;
        // Independent lifecycle: line stays live through its full sustain + release/linger tail
        const liveUntil = releaseEnd ?? end;
        if (liveUntil !== undefined && currentTime < liveUntil) {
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

    // Deactivate lines whose full sustain + release envelope has completed
    for (const prevIdx of activeLines) {
      if (!nextLines.has(prevIdx)) {
        const line = lines[prevIdx];
        line.el.removeAttribute('data-active');
        line.el.removeAttribute('data-lingering');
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

    // Activate newly active lines & distinguish primary sustain vs decaying linger tail
    for (const nextIdx of nextLines) {
      const line = lines[nextIdx];
      const inTailOnly = line.end !== undefined && currentTime >= line.end;
      if (!activeLines.has(nextIdx)) {
        line.el.dataset.active = 'true';
        line.el.setAttribute('aria-current', 'true');
        activeLines.add(nextIdx);
      }
      if (inTailOnly) {
        line.el.dataset.lingering = 'true';
      } else {
        line.el.removeAttribute('data-lingering');
      }
    }

    // Auto-scroll tracks the newest started non-accent line (never jumps back to a decaying line or accent)
    const nextPrimaryIdx =
      latestNonAccentStartedIdx >= 0
        ? latestNonAccentStartedIdx
        : nextLines.size > 0
          ? Math.max(...nextLines)
          : -1;
    const lineChanged = nextPrimaryIdx !== primaryLineIdx;
    primaryLineIdx = nextPrimaryIdx;

    // Every previously covered line stays solidified after settling; unread text ahead stays in initial state
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineFinished = line.end !== undefined && currentTime >= line.end;
      const nextPhase = lineFinished ? 'solidified' : '';
      if (line.lastPhase !== nextPhase) {
        if (nextPhase) {
          line.el.dataset.phase = nextPhase;
        } else {
          line.el.removeAttribute('data-phase');
        }
        line.lastPhase = nextPhase;
      }
    }

    const pulseStr = beatPulse > 0.005 ? beatPulse.toFixed(2) : '';

    // Update ink-only phrase sweep, staccato strikes & complete-thought underlines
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
        const groupDur = Math.max(0.1, groupWin.end - groupWin.start);
        const groupTail = Math.max(DEFAULT_ROLLING_TAIL_SEC + GROUP_EXTRA_TAIL_SEC, groupWin.linger);
        if (currentTime < groupWin.start) {
          clearGroupVisuals(grp);
        } else if (currentTime <= groupWin.end) {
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

      for (const word of line.words) {
        const isStaccato = word.motion === 'staccato';
        const punch =
          isStaccato && currentTime >= word.start
            ? Math.pow(1 - clamp01((currentTime - word.start) / STACCATO_PUNCH_SEC), 1.8)
            : 0;

        const groupWin = word.groupId ? globalGroups.get(word.groupId) : undefined;
        if (groupWin) {
          const groupTail = Math.max(DEFAULT_ROLLING_TAIL_SEC + GROUP_EXTRA_TAIL_SEC, groupWin.linger);
          if (currentTime < word.start) {
            applyWordVisuals(word, 'upcoming', 0, 0, 0);
          } else if (currentTime <= word.end) {
            const wordDur = Math.max(0.06, word.end - word.start);
            const wordProg = isStaccato ? 1 : clamp01((currentTime - word.start) / wordDur);
            const attack = clamp01((currentTime - word.start) / word.attackSec);
            applyWordVisuals(word, 'active', 0.4 + 0.6 * attack, wordProg, punch);
          } else if (currentTime < groupWin.end + groupTail) {
            if (currentTime <= groupWin.end) {
              applyWordVisuals(word, 'lingering', 0.9, 1, punch);
            } else {
              const glow = computeLingerGlow(currentTime - groupWin.end, groupTail, word.decayPower);
              applyWordVisuals(word, 'lingering', glow, 1, 0);
            }
          } else {
            applyWordVisuals(word, 'spoken', 0, 1, 0);
          }
          continue;
        }

        const tailSec = line.isAccent
          ? Math.max(ACCENT_DECAY_TAIL_SEC, word.linger)
          : isStaccato
            ? Math.max(0.24, word.linger)
            : Math.max(DEFAULT_ROLLING_TAIL_SEC, word.linger);

        if (currentTime < word.start) {
          applyWordVisuals(word, 'upcoming', 0, 0, 0);
        } else if (currentTime <= word.end) {
          const dur = Math.max(0.06, word.end - word.start);
          const progress = isStaccato ? 1 : clamp01((currentTime - word.start) / dur);
          const attack = clamp01((currentTime - word.start) / word.attackSec);
          const glow = isStaccato ? 0.55 + 0.45 * attack : 0.35 + 0.65 * attack;
          applyWordVisuals(word, 'active', glow, progress, punch);
        } else if (currentTime < word.end + tailSec) {
          const glow = computeLingerGlow(currentTime - word.end, tailSec, word.decayPower);
          applyWordVisuals(word, 'lingering', glow, 1, punch);
        } else {
          applyWordVisuals(word, 'spoken', 0, 1, 0);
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
