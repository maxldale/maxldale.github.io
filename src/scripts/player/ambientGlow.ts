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
      videoFrameEl.style.setProperty('--spec-mid', mStr);
      videoFrameEl.style.setProperty('--spec-high', hStr);
      videoFrameEl.style.setProperty('--beat-pulse', pStr);
    }
    syncDotEl?.style.setProperty('--beat-pulse', pStr);
  };

  const update = (currentTime: number, isPlaying: boolean, dtSec: number) => {
    const dt = Math.max(0.001, Math.min(dtSec, 0.1));
    let [tBass, tMid, tHigh, tBeat] = [RESTING.bass as number, RESTING.mid as number, RESTING.high as number, 0];

    if (isPlaying) {
      if (spectrum.length > 0) {
        const [sb, sm, sh] = sampleSpectrum(currentTime, fps, spectrum, RESTING_SPECTRUM);
        [tBass, tMid, tHigh] = [0.12 + Math.pow(sb, 0.9) * 0.88, 0.1 + Math.pow(sm, 0.95) * 0.85, 0.08 + sh * 0.82];
      } else {
        [tBass, tMid, tHigh] = [0.34, 0.26, 0.18];
      }

      if (beats.length > 0) {
        const latestBeat = findLatestBeatTime(beats, currentTime);
        const sinceBeat = latestBeat >= 0 ? currentTime - latestBeat : Infinity;
        if (sinceBeat >= 0 && sinceBeat < BEAT_WINDOW_SEC) tBeat = Math.exp(-sinceBeat / BEAT_DECAY_TAU_SEC);
      }
    }

    bass = smoothStep(bass, tBass, dt, ATTACK_TAU_SEC, RELEASE_TAU_SEC);
    mid = smoothStep(mid, tMid, dt, ATTACK_TAU_SEC, RELEASE_TAU_SEC);
    high = smoothStep(high, tHigh, dt, ATTACK_TAU_SEC, RELEASE_TAU_SEC);
    active = smoothStep(active, isPlaying ? 1 : RESTING.active, dt, ACTIVE_TAU_SEC, ACTIVE_TAU_SEC);
    beatPulse = smoothStep(beatPulse, tBeat, dt, 0.025, 0.14);
    applyCss();
    return beatPulse;
  };

  const reset = () => {
    [bass, mid, high, active, beatPulse, lastCssKey] = [RESTING.bass, RESTING.mid, RESTING.high, RESTING.active, 0, ''];
    applyCss();
  };

  applyCss();
  return { update, reset };
}
