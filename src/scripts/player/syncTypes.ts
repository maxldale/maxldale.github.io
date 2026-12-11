import type { ViewportFx } from '../../types';
import type { ViewportFxQualityState } from './syncViewportFx';
import type { TheaterTierOverride } from './viewportFx/theaterTypes';

export interface SyncHighlighter {
  update: (currentTime: number, beatPulse?: number) => { primaryLineIdx: number; lineChanged: boolean };
  getPrimaryLineIndex: () => number;
  repaint: () => void;
  recordFrameDelta: (deltaMs: number) => void;
  getQualityState: () => ViewportFxQualityState;
  cycleTierOverride: () => TheaterTierOverride;
  onQualityChange: (listener: () => void) => () => void;
  destroy: () => void;
}

export type WordVisualState = 'upcoming' | 'active' | 'lingering' | 'spoken';
export type WordMotion = 'legato' | 'staccato';
export type CueFx = 'recoil' | 'swell';

export interface GroupWindow {
  start: number;
  end: number;
  linger: number;
}

export interface IndexedWord {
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
  fx: CueFx | undefined;
  hits: number[];
  lastState: WordVisualState | '';
  lastMotion: WordMotion | '';
  lastGlow: string;
  lastProgress: string;
  lastPunch: string;
  lastFxVal: string;
}

export interface IndexedGroupEl {
  el: HTMLElement;
  groupId: string;
  lastState: string;
  lastGlow: string;
  lastProgress: string;
}

export interface IndexedLine {
  el: HTMLElement;
  sectionIdx: number;
  start: number;
  end: number | undefined;
  releaseEnd: number | undefined;
  isAccent: boolean;
  viewportFx: ViewportFx[];
  words: IndexedWord[];
  groupEls: IndexedGroupEl[];
  lastBeatPulse: string;
  lastPhase: string;
  lastLingering: boolean;
  lastRecoil: string;
  lastCrimson: string;
  lastSwell: string;
}

export const DEFAULT_ROLLING_TAIL_SEC = 0.28;
export const GROUP_EXTRA_TAIL_SEC = 0.18;
export const ACCENT_MIN_HOLD_SEC = 0.42;
export const ACCENT_DECAY_TAIL_SEC = 0.28;
export const HEAVY_LINGER_SEC = 1.4;
export const STACCATO_PUNCH_SEC = 0.16;
export const WARMTH_ENERGY_THRESHOLD = 0.72;
export const LEGATO_ATTACK_SEC = 0.055;
export const MUTED_ATTACK_SEC = 0.11;
export const STACCATO_ATTACK_SEC = 0.02;
export const FALLBACK_WORD_DURATION_SEC = 0.35;
