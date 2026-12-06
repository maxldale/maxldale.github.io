import type { LyricsAudioProfile } from '../../types';

export interface AmbientGlowController {
  update: (currentTime: number, isPlaying: boolean, dtSec: number) => number;
  reset: () => void;
}

const RESTING = {
  bass: 0.14,
  mid: 0.1,
  high: 0.08,
  active: 0.32,
};

const ATTACK_TAU_SEC = 0.095;
const RELEASE_TAU_SEC = 0.38;
const ACTIVE_TAU_SEC = 0.45;
const BEAT_DECAY_TAU_SEC = 0.115;
const BEAT_WINDOW_SEC = 0.34;

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function findLatestBeatTime(beats: number[], time: number): number {
  let lo = 0;
  let hi = beats.length - 1;
  let result = -1;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (beats[mid] <= time) {
      result = beats[mid];
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return result;
}

function sampleSpectrum(
  time: number,
  fps: number,
  spectrum: [number, number, number][],
): [number, number, number] {
  if (spectrum.length === 0) return [RESTING.bass, RESTING.mid, RESTING.high];
  const pos = Math.max(0, time * fps);
  const idx = Math.floor(pos);
  if (idx >= spectrum.length - 1) {
    const last = spectrum[spectrum.length - 1];
    return [clamp01(last[0] / 100), clamp01(last[1] / 100), clamp01(last[2] / 100)];
  }
  const frac = pos - idx;
  const a = spectrum[idx];
  const b = spectrum[idx + 1];
  return [
    clamp01((a[0] + (b[0] - a[0]) * frac) / 100),
    clamp01((a[1] + (b[1] - a[1]) * frac) / 100),
    clamp01((a[2] + (b[2] - a[2]) * frac) / 100),
  ];
}

function smoothStep(current: number, target: number, dtSec: number, attackTau: number, releaseTau: number): number {
  const tau = target > current ? attackTau : releaseTau;
  const alpha = 1 - Math.exp(-dtSec / tau);
  return current + (target - current) * alpha;
}

export function createAmbientGlowController(
  ambientEl: HTMLElement | null,
  videoFrameEl: HTMLElement | null,
  syncDotEl: HTMLElement | null,
  profile: LyricsAudioProfile | undefined,
): AmbientGlowController {
  const beats = profile?.beats ?? [];
  const spectrum = profile?.spectrum ?? [];
  const fps = profile?.fps ?? 8;

  let bass = RESTING.bass;
  let mid = RESTING.mid;
  let high = RESTING.high;
  let active = RESTING.active;
  let beatPulse = 0;

  let lastCssKey = '';

  const applyCss = () => {
    const bStr = bass.toFixed(3);
    const mStr = mid.toFixed(3);
    const hStr = high.toFixed(3);
    const pStr = beatPulse.toFixed(3);
    const aStr = active.toFixed(3);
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

    if (syncDotEl) {
      syncDotEl.style.setProperty('--beat-pulse', pStr);
    }
  };

  const update = (currentTime: number, isPlaying: boolean, dtSec: number) => {
    const clampedDt = Math.max(0.001, Math.min(dtSec, 0.1));

    let targetBass = RESTING.bass;
    let targetMid = RESTING.mid;
    let targetHigh = RESTING.high;
    let targetBeat = 0;

    if (isPlaying) {
      if (spectrum.length > 0) {
        const [sb, sm, sh] = sampleSpectrum(currentTime, fps, spectrum);
        // Gentle non-linear boost so subtle dynamics stay immersive without blowing out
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
