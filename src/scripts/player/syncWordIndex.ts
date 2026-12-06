import { clamp01 } from './audioMath';
import {
  ACCENT_MIN_HOLD_SEC,
  FALLBACK_WORD_DURATION_SEC,
  HEAVY_LINGER_SEC,
  LEGATO_ATTACK_SEC,
  MUTED_ATTACK_SEC,
  STACCATO_ATTACK_SEC,
  WARMTH_ENERGY_THRESHOLD,
  type GroupWindow,
  type IndexedWord,
  type WordMotion,
} from './syncTypes';

function computeWarmth(
  emphasis: string | undefined,
  isAccent: boolean,
  linger: number,
  groupId: string | undefined,
  energy: number,
): number {
  if (emphasis === 'strong' || isAccent || linger >= HEAVY_LINGER_SEC) return 1;
  if (emphasis === 'muted') return 0;
  if (groupId) return Math.max(0.72, clamp01((energy - 0.35) / 0.5));
  if (linger >= 0.5) return 0.7;
  if (energy >= WARMTH_ENERGY_THRESHOLD) {
    return clamp01((energy - WARMTH_ENERGY_THRESHOLD) / (1 - WARMTH_ENERGY_THRESHOLD)) * 0.72;
  }
  return 0;
}

export function indexWord(
  wordEl: HTMLElement,
  nextEl: HTMLElement | undefined,
  lineStart: number,
  lineEnd: number | undefined,
  isAccent: boolean,
  globalGroups: Map<string, GroupWindow>,
): IndexedWord {
  const start = Number(wordEl.dataset.time ?? lineStart);
  const nextStart = nextEl ? Number(nextEl.dataset.time ?? start) : undefined;
  const rawEnd = wordEl.dataset.endTime !== undefined ? Number(wordEl.dataset.endTime) : undefined;
  const inferredEnd =
    rawEnd ??
    (nextStart !== undefined && nextStart > start ? nextStart : undefined) ??
    (lineEnd !== undefined && lineEnd > start ? lineEnd : start + FALLBACK_WORD_DURATION_SEC);
  const end = Math.max(start + (isAccent ? ACCENT_MIN_HOLD_SEC : 0.05), inferredEnd);

  const rawEnergy = wordEl.dataset.energy !== undefined ? Number(wordEl.dataset.energy) : 0.5;
  const energy = Number.isFinite(rawEnergy) ? clamp01(rawEnergy) : 0.5;
  wordEl.style.setProperty('--word-energy', energy.toFixed(2));

  const emphasis = wordEl.dataset.emphasis;
  const groupId = wordEl.dataset.group || undefined;
  const rawLinger = wordEl.dataset.linger !== undefined ? Number(wordEl.dataset.linger) : 0;
  const linger = Number.isFinite(rawLinger) && rawLinger > 0 ? rawLinger : 0;

  const warmth = computeWarmth(emphasis, isAccent, linger, groupId, energy);
  wordEl.style.setProperty('--word-warmth', warmth.toFixed(2));

  const motion: WordMotion =
    emphasis !== 'muted' && (emphasis === 'strong' || isAccent) ? 'staccato' : 'legato';
  const attackSec =
    motion === 'staccato'
      ? STACCATO_ATTACK_SEC
      : emphasis === 'muted'
        ? MUTED_ATTACK_SEC
        : LEGATO_ATTACK_SEC;
  const decayPower = motion === 'staccato' ? 2.1 : emphasis === 'muted' ? 1.3 : 1.6;

  if (groupId) {
    const existing = globalGroups.get(groupId);
    if (!existing) globalGroups.set(groupId, { start, end, linger });
    else {
      existing.start = Math.min(existing.start, start);
      existing.end = Math.max(existing.end, end);
      existing.linger = Math.max(existing.linger, linger);
    }
  }

  const rawFx = wordEl.dataset.fx;
  const fx = rawFx === 'recoil' || rawFx === 'swell' ? rawFx : undefined;
  const parsedHits = (wordEl.dataset.hits ?? '')
    .split(',')
    .map(Number)
    .filter((n) => Number.isFinite(n) && n >= 0);
  const hits = parsedHits.length > 0 ? parsedHits : [start];

  return {
    el: wordEl, start, end, energy, warmth, linger, attackSec, decayPower, motion, groupId, fx, hits,
    lastState: '', lastMotion: '', lastGlow: '', lastProgress: '', lastPunch: '', lastFxVal: '',
  };
}
