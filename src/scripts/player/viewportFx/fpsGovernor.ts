import { detectDeviceQualityTier, stepDownTheaterTier } from './theaterTier';
import type { TheaterTierName, TheaterTierOverride } from './theaterTypes';
import type { ViewportFxQualityState } from './types';

export type { ViewportFxQualityState } from './types';

export interface FpsGovernor {
  getEffectiveQuality: () => TheaterTierName;
  getQualityState: () => ViewportFxQualityState;
  getOverride: () => TheaterTierOverride;
  setBaseTier: (tier: TheaterTierName) => void;
  recordFrameDelta: (deltaMs: number) => void;
  setTierOverride: (next: TheaterTierOverride) => void;
  cycleTierOverride: () => TheaterTierOverride;
  onQualityChange: (listener: () => void) => () => void;
  destroy: () => void;
}

const OVERRIDE_CYCLE: readonly TheaterTierOverride[] = ['auto', 'lite', 'standard', 'high', 'ultra'];
const FPS_WINDOW_SIZE = 45;
const FPS_P90_INDEX = Math.floor(FPS_WINDOW_SIZE * 0.9);
const FPS_P90_THRESHOLD_MS = 25;
const FPS_SLOW_WINDOWS_TO_STEP_DOWN = 2;

export function createFpsGovernor(onOverrideChange: () => void): FpsGovernor {
  let tierOverride: TheaterTierOverride = 'auto';
  let baseTier: TheaterTierName = detectDeviceQualityTier();
  let governorSteps = 0;
  let destroyed = false;
  let sampleCount = 0;
  let consecutiveSlowWindows = 0;

  const qualityListeners = new Set<() => void>();
  const deltaWindow = new Float32Array(FPS_WINDOW_SIZE);
  const sortedWindow = new Float32Array(FPS_WINDOW_SIZE);

  const getEffectiveQuality = (): TheaterTierName =>
    tierOverride !== 'auto'
      ? tierOverride
      : governorSteps > 0
        ? stepDownTheaterTier(baseTier, governorSteps)
        : baseTier;

  const notify = () => { for (const listener of qualityListeners) listener(); };

  const setTierOverride = (next: TheaterTierOverride) => {
    if (destroyed) return;
    tierOverride = next;
    governorSteps = sampleCount = consecutiveSlowWindows = 0;
    if (next === 'auto') baseTier = detectDeviceQualityTier();
    notify();
    onOverrideChange();
  };

  return {
    getEffectiveQuality,
    getQualityState: () => ({ tier: baseTier, effectiveQuality: getEffectiveQuality(), override: tierOverride }),
    getOverride: () => tierOverride,
    setBaseTier: (tier) => { baseTier = tier; notify(); },
    recordFrameDelta: (deltaMs) => {
      if (destroyed || tierOverride !== 'auto' || getEffectiveQuality() === 'lite') return;
      if (deltaMs <= 0 || deltaMs > 250) return;
      deltaWindow[sampleCount++] = deltaMs;
      if (sampleCount < FPS_WINDOW_SIZE) return;
      sortedWindow.set(deltaWindow);
      sortedWindow.sort();
      sampleCount = 0;
      if (sortedWindow[FPS_P90_INDEX] > FPS_P90_THRESHOLD_MS) {
        if (++consecutiveSlowWindows >= FPS_SLOW_WINDOWS_TO_STEP_DOWN) {
          consecutiveSlowWindows = 0;
          const prev = getEffectiveQuality();
          governorSteps++;
          if (getEffectiveQuality() !== prev) notify();
        }
      } else {
        consecutiveSlowWindows = 0;
      }
    },
    setTierOverride,
    cycleTierOverride: () => {
      const next = OVERRIDE_CYCLE[(OVERRIDE_CYCLE.indexOf(tierOverride) + 1) % OVERRIDE_CYCLE.length];
      setTierOverride(next);
      return next;
    },
    onQualityChange: (listener) => {
      qualityListeners.add(listener);
      return () => qualityListeners.delete(listener);
    },
    destroy: () => { destroyed = true; qualityListeners.clear(); },
  };
}
