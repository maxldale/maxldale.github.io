import { clamp01, smoothstep01 } from '../math';
import type { TheaterRayBurst } from '../theaterTypes';
import { addEdgeContribution } from './colorMath';
import type { PortalEdgeLight, PortalEdgeLightMap } from './types';

interface BurstKindProfile {
  reachScale: number;
  rayGain: number;
  sweepAmp: number;
}

const BURST_KIND_PROFILES: Record<string, BurstKindProfile> = {
  lumaFlash: { reachScale: 1.2, rayGain: 0.96, sweepAmp: 0.04 },
  warmFlash: { reachScale: 1.18, rayGain: 0.94, sweepAmp: 0.05 },
  chromaticBurst: { reachScale: 1.16, rayGain: 0.92, sweepAmp: 0.07 },
  muzzleCandidate: { reachScale: 1.22, rayGain: 1.0, sweepAmp: 0.04 },
  headlightSweep: { reachScale: 1.26, rayGain: 0.95, sweepAmp: 0.22 },
  policeStrobe: { reachScale: 1.08, rayGain: 0.78, sweepAmp: 0.08 },
};

const DEFAULT_PROFILE: BurstKindProfile = { reachScale: 1.12, rayGain: 0.85, sweepAmp: 0.05 };

const PRIMARY_SCRATCH: PortalEdgeLight = {
  rgb: [255, 255, 255],
  intensity: 0,
  sweepRad: 0,
  reachScale: 1,
};

const SECONDARY_SCRATCH: PortalEdgeLight = {
  rgb: [255, 255, 255],
  intensity: 0,
  sweepRad: 0,
  reachScale: 1,
};

function evaluateCutFactor(burst: TheaterRayBurst, currentTime: number): number {
  const cuts = burst.cutBoundaries;
  if (!cuts || cuts.length === 0) return 1;

  const isModulated = typeof burst.modulationHz === 'number' && burst.modulationHz > 0;
  let crossedCut = false;
  for (let i = 0; i < cuts.length; i++) {
    const cut = cuts[i];
    if ((cut > burst.peak && currentTime >= cut) || (cut < burst.peak && currentTime < cut)) {
      crossedCut = true;
      break;
    }
  }
  if (!crossedCut) return 1;
  // Impulse bursts clamp strictly across hard shot cuts; sustained strobes attenuate cleanly
  return isModulated ? 0.68 : 0;
}

/**
 * Samples active manifest `rayBursts` at `currentTime`, injecting edge light onto `map`
 * and returning a directional `burstRayBoost` (0..1) so dramatic bursts cast Tyndall shafts
 * even in clean air.
 */
export function applyRayBurstsToEdgeMap(
  map: PortalEdgeLightMap,
  rayBursts: readonly TheaterRayBurst[] | undefined,
  currentTime: number,
  reducedMotion: boolean,
): number {
  if (!rayBursts || rayBursts.length === 0) return 0;
  let burstRayBoost = 0;

  for (let i = 0; i < rayBursts.length; i++) {
    const burst = rayBursts[i];
    if (currentTime < burst.start || currentTime > burst.end) continue;

    const cutFactor = evaluateCutFactor(burst, currentTime);
    if (cutFactor <= 0.004) continue;

    const attackSpan = Math.max(0.035, burst.peak - burst.start);
    const releaseSpan = Math.max(0.05, burst.end - burst.peak);
    const env =
      currentTime <= burst.peak
        ? smoothstep01((currentTime - burst.start) / attackSpan)
        : Math.pow(1 - clamp01((currentTime - burst.peak) / releaseSpan), 1.45);
    const baseIntensity = clamp01(burst.intensity * env * cutFactor);
    if (baseIntensity <= 0.008) continue;

    const profile = BURST_KIND_PROFILES[burst.kind] ?? DEFAULT_PROFILE;
    const progress = clamp01((currentTime - burst.start) / Math.max(0.05, burst.end - burst.start));

    let primaryMod = 1;
    let secondaryMod = 0.72;
    if (typeof burst.modulationHz === 'number' && burst.modulationHz > 0) {
      if (reducedMotion) {
        primaryMod = 0.62;
        secondaryMod = 0.58;
      } else {
        const wave = Math.sin(currentTime * Math.PI * 2 * burst.modulationHz);
        primaryMod = 0.25 + 0.75 * Math.max(0, wave);
        secondaryMod = 0.25 + 0.75 * Math.max(0, -wave);
      }
    }

    const baseAngle = typeof burst.angleDeg === 'number' ? ((burst.angleDeg * Math.PI) / 180) * 0.35 : 0;
    const dynamicSweep = reducedMotion
      ? 0
      : burst.kind === 'headlightSweep'
        ? Math.sin((progress - 0.5) * Math.PI) * profile.sweepAmp
        : Math.sin(currentTime * 2.6 + i * 1.3) * profile.sweepAmp;
    const sweepRad = baseAngle + dynamicSweep;

    const primaryIntensity = clamp01(baseIntensity * primaryMod);
    if (primaryIntensity > 0.008) {
      PRIMARY_SCRATCH.rgb[0] = burst.rgb[0];
      PRIMARY_SCRATCH.rgb[1] = burst.rgb[1];
      PRIMARY_SCRATCH.rgb[2] = burst.rgb[2];
      PRIMARY_SCRATCH.rgbEnd =
        !burst.secondaryEdge && burst.secondaryRgb ? burst.secondaryRgb : undefined;
      PRIMARY_SCRATCH.intensity = primaryIntensity;
      PRIMARY_SCRATCH.sweepRad = sweepRad;
      PRIMARY_SCRATCH.reachScale = profile.reachScale;
      addEdgeContribution(map[burst.edge], PRIMARY_SCRATCH);
    }

    let secondaryIntensity = 0;
    if (burst.secondaryEdge) {
      secondaryIntensity = clamp01(baseIntensity * secondaryMod);
      if (secondaryIntensity > 0.008) {
        const secRgb = burst.secondaryRgb ?? burst.rgb;
        SECONDARY_SCRATCH.rgb[0] = secRgb[0];
        SECONDARY_SCRATCH.rgb[1] = secRgb[1];
        SECONDARY_SCRATCH.rgb[2] = secRgb[2];
        SECONDARY_SCRATCH.rgbEnd = undefined;
        SECONDARY_SCRATCH.intensity = secondaryIntensity;
        SECONDARY_SCRATCH.sweepRad = -sweepRad;
        SECONDARY_SCRATCH.reachScale = profile.reachScale * 0.94;
        addEdgeContribution(map[burst.secondaryEdge], SECONDARY_SCRATCH);
      }
    }

    const peakEnergy = Math.max(primaryIntensity, secondaryIntensity);
    burstRayBoost = Math.max(burstRayBoost, clamp01(peakEnergy * profile.rayGain));
  }

  return burstRayBoost;
}
