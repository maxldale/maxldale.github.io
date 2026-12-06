import type { LyricsAudioProfile } from '../../types';
import { findLatestBeatTime, sampleSpectrum, smoothStep } from './audioMath';

export interface AmbientGlowController {
  update: (currentTime: number, isPlaying: boolean, dtSec: number) => number;
  reset: () => void;
}

const RESTING = { bass: 0.14, mid: 0.1, high: 0.08, active: 0.32 } as const;
const RESTING_SPECTRUM: readonly [number, number, number] = [
  RESTING.bass,
  RESTING.mid,
  RESTING.high,
];

const ATTACK_TAU_SEC = 0.095;
const RELEASE_TAU_SEC = 0.38;
const ACTIVE_TAU_SEC = 0.45;
const BEAT_DECAY_TAU_SEC = 0.115;
const BEAT_WINDOW_SEC = 0.34;

export function createAmbientGlowController(
  ambientEl: HTMLElement | null,
  videoFrameEl: HTMLElement | null,
  syncDotEl: HTMLElement | null,
  profile: LyricsAudioProfile | undefined,
): AmbientGlowController {
  const beats = profile?.beats ?? [];
  const spectrum = profile?.spectrum ?? [];
  const fps = profile?.fps ?? 8;

  let bass: number = RESTING.bass;
  let mid: number = RESTING.mid;
  let high: number = RESTING.high;
  let active: number = RESTING.active;
  let beatPulse = 0;
  let lastCssKey = '';

  const applyCss = () => {
    const [bStr, mStr, hStr, pStr, aStr] = [bass, mid, high, beatPulse, active].map((v) =>
      v.toFixed(3),
    );
    const key = `${bStr}|${mStr}|${hStr}|${pStr}|${aStr}`;
    if (key === lastCssKey) return;
    lastCssKey = key;

    if (ambientEl) {
      ambientEl.style.setProperty('--spec-bass', bStr);
      ambientEl.style.setProperty('--spec-mid', mStr);
      ambientEl.style.setProperty('--spec-high', hStr);
      ambientEl.style.setProperty('--beat-pulse', pStr);
      ambientEl.style.setProperty('--ambient-active', aStr);
    }
    if (videoFrameEl) {
      videoFrameEl.style.setProperty('--spec-bass', bStr);
      videoFrameEl.style.setProperty('--beat-pulse', pStr);
    }
    syncDotEl?.style.setProperty('--beat-pulse', pStr);
  };

  const update = (currentTime: number, isPlaying: boolean, dtSec: number) => {
    const clampedDt = Math.max(0.001, Math.min(dtSec, 0.1));
    let targetBass: number = RESTING.bass;
    let targetMid: number = RESTING.mid;
    let targetHigh: number = RESTING.high;
    let targetBeat = 0;

    if (isPlaying) {
      if (spectrum.length > 0) {
        const [sb, sm, sh] = sampleSpectrum(currentTime, fps, spectrum, RESTING_SPECTRUM);
        targetBass = 0.12 + Math.pow(sb, 0.9) * 0.88;
        targetMid = 0.1 + Math.pow(sm, 0.95) * 0.85;
        targetHigh = 0.08 + Math.pow(sh, 1.0) * 0.82;
      } else {
        targetBass = 0.34;
        targetMid = 0.26;
        targetHigh = 0.18;
      }

      if (beats.length > 0) {
        const latestBeat = findLatestBeatTime(beats, currentTime);
        const sinceBeat = latestBeat >= 0 ? currentTime - latestBeat : Infinity;
        if (sinceBeat >= 0 && sinceBeat < BEAT_WINDOW_SEC) {
          targetBeat = Math.exp(-sinceBeat / BEAT_DECAY_TAU_SEC);
        }
      }
    }

    bass = smoothStep(bass, targetBass, clampedDt, ATTACK_TAU_SEC, RELEASE_TAU_SEC);
    mid = smoothStep(mid, targetMid, clampedDt, ATTACK_TAU_SEC, RELEASE_TAU_SEC);
    high = smoothStep(high, targetHigh, clampedDt, ATTACK_TAU_SEC, RELEASE_TAU_SEC);
    active = smoothStep(active, isPlaying ? 1 : RESTING.active, clampedDt, ACTIVE_TAU_SEC, ACTIVE_TAU_SEC);
    beatPulse = smoothStep(beatPulse, targetBeat, clampedDt, 0.025, 0.14);

    applyCss();
    return beatPulse;
  };

  const reset = () => {
    bass = RESTING.bass;
    mid = RESTING.mid;
    high = RESTING.high;
    active = RESTING.active;
    beatPulse = 0;
    lastCssKey = '';
    applyCss();
  };

  applyCss();
  return { update, reset };
}
