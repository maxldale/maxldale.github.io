import { clamp01 } from './audioMath';
import type { VolumeController } from './volumeControl';

const DEFAULT_FADE_SEC = 1.8;
const END_MARGIN_SEC = 0.45;
const MIN_DURATION_FOR_LOOP_SEC = 4;

export interface LoopFadeApplier {
  apply: (gain: number, veilOpacity: number) => void;
  applyFadeIn: (progress: number) => void;
  applyFadeOut: (progress: number) => void;
  reset: () => void;
}

export function resolveFadeDurations(loopFadeSec?: number): { fadeOutSec: number; fadeInSec: number } {
  const fadeOutSec = Math.max(0.25, loopFadeSec ?? DEFAULT_FADE_SEC);
  return { fadeOutSec, fadeInSec: Math.max(0.25, Math.min(fadeOutSec * 0.85, 1.5)) };
}

export function easeInOutSine(t: number): number {
  return 0.5 - 0.5 * Math.cos(Math.PI * clamp01(t));
}

export function getEffectiveLoopEnd(startSec: number, duration: number, loopEnd?: number): number {
  if (loopEnd !== undefined && loopEnd > startSec + 1) {
    return duration > 0 ? Math.min(loopEnd, Math.max(startSec + 1, duration - 0.15)) : loopEnd;
  }
  if (duration <= MIN_DURATION_FOR_LOOP_SEC) return 0;
  return Math.max(startSec + 1, duration - END_MARGIN_SEC);
}

function shouldApply(next: number, prev: number, eps: number, boundary: number): boolean {
  return Math.abs(next - prev) >= eps || (next === boundary && prev !== boundary);
}

export function createLoopFadeApplier(
  videoLoopVeil: HTMLElement | null,
  volume: VolumeController,
): LoopFadeApplier {
  let lastAppliedGain = 1;
  let lastAppliedVeil = 0;

  const applyGain = (gain: number) => {
    const clamped = clamp01(gain);
    if (!shouldApply(clamped, lastAppliedGain, 0.01, 1)) return;
    lastAppliedGain = clamped;
    volume.setFadeGain(clamped);
  };

  const setVeil = (opacity: number) => {
    const clamped = clamp01(opacity);
    if (!shouldApply(clamped, lastAppliedVeil, 0.004, 0)) return;
    lastAppliedVeil = clamped;
    if (videoLoopVeil) videoLoopVeil.style.opacity = clamped <= 0.001 ? '0' : clamped.toFixed(3);
  };

  const apply = (gain: number, veilOpacity: number) => {
    applyGain(gain);
    setVeil(veilOpacity);
  };

  return {
    apply,
    applyFadeIn: (progress: number) => {
      const eased = easeInOutSine(progress);
      apply(eased, 1 - eased);
    },
    applyFadeOut: (progress: number) => {
      const eased = easeInOutSine(progress);
      apply(1 - eased, eased);
    },
    reset: () => apply(1, 0),
  };
}
