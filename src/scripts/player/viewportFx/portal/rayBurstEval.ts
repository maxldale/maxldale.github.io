import { clamp01, smoothstep01 } from '../math';
import type { TheaterRayBurst } from '../theaterTypes';

export interface BurstKindProfile {
  reachScale: number;
  rayGain: number;
  sweepAmp: number;
}

export interface BurstEvalScratch {
  baseIntensity: number;
  primaryMod: number;
  secondaryMod: number;
  sweepRad: number;
  reachScale: number;
  rayGain: number;
}

export const BURST_KIND_PROFILES: Record<string, BurstKindProfile> = {
  lumaFlash: { reachScale: 1.2, rayGain: 0.96, sweepAmp: 0.025 },
  warmFlash: { reachScale: 1.18, rayGain: 0.94, sweepAmp: 0.03 },
  chromaticBurst: { reachScale: 1.16, rayGain: 0.92, sweepAmp: 0.035 },
  muzzleCandidate: { reachScale: 1.22, rayGain: 1.0, sweepAmp: 0.02 },
  headlightSweep: { reachScale: 1.26, rayGain: 0.95, sweepAmp: 0.14 },
  policeStrobe: { reachScale: 1.04, rayGain: 0.76, sweepAmp: 0.0 },
};

const DEFAULT_PROFILE: BurstKindProfile = { reachScale: 1.12, rayGain: 0.85, sweepAmp: 0.05 };

export function evaluateCutFactor(burst: TheaterRayBurst, currentTime: number): number {
  const cuts = burst.cutBoundaries;
  if (!cuts || cuts.length === 0) return 1;

  const isModulated = typeof burst.modulationHz === 'number' && burst.modulationHz > 0;
  for (let i = 0; i < cuts.length; i++) {
    const cut = cuts[i];
    if ((cut > burst.peak && currentTime >= cut) || (cut < burst.peak && currentTime < cut)) {
      // Impulse bursts clamp strictly across hard shot cuts; sustained strobes attenuate cleanly
      return isModulated ? 0.68 : 0;
    }
  }
  return 1;
}

export function evaluateBurstEnvelopeAndMod(
  out: BurstEvalScratch,
  burst: TheaterRayBurst,
  index: number,
  currentTime: number,
  reducedMotion: boolean,
): boolean {
  const cutFactor = evaluateCutFactor(burst, currentTime);
  if (cutFactor <= 0.004) return false;

  const attackSpan = Math.max(0.035, burst.peak - burst.start);
  const releaseSpan = Math.max(0.05, burst.end - burst.peak);
  const env =
    currentTime <= burst.peak
      ? smoothstep01((currentTime - burst.start) / attackSpan)
      : Math.pow(1 - clamp01((currentTime - burst.peak) / releaseSpan), 1.45);
  const baseIntensity = clamp01(burst.intensity * env * cutFactor);
  if (baseIntensity <= 0.008) return false;

  const profile = BURST_KIND_PROFILES[burst.kind] ?? DEFAULT_PROFILE;
  const progress = clamp01((currentTime - burst.start) / Math.max(0.05, burst.end - burst.start));

  let primaryMod = 1;
  let secondaryMod = 0.72;
  if (typeof burst.modulationHz === 'number' && burst.modulationHz > 0) {
    if (reducedMotion) {
      primaryMod = 0.62;
      secondaryMod = 0.58;
    } else {
      const wave = Math.sin(Math.max(0, currentTime - burst.start) * Math.PI * 2 * burst.modulationHz);
      primaryMod = 0.25 + 0.75 * Math.max(0, wave);
      secondaryMod = 0.25 + 0.75 * Math.max(0, -wave);
    }
  }

  // Keep edge-anchored rays flush with the bezel; only headlight sweeps pan subtly across their edge
  const dynamicSweep = reducedMotion || profile.sweepAmp <= 0
    ? 0
    : burst.kind === 'headlightSweep'
      ? Math.sin((progress - 0.5) * Math.PI) * profile.sweepAmp
      : Math.sin(currentTime * 2.2 + index * 1.3) * profile.sweepAmp;

  out.baseIntensity = baseIntensity;
  out.primaryMod = primaryMod;
  out.secondaryMod = secondaryMod;
  out.sweepRad = dynamicSweep;
  out.reachScale = profile.reachScale;
  out.rayGain = profile.rayGain;
  return true;
}
