import { clamp01 } from '../math';
import type { TheaterRayBurst } from '../theaterTypes';
import { addEdgeContribution } from './edgeBlend';
import { type BurstEvalScratch, evaluateBurstEnvelopeAndMod } from './rayBurstEval';
import type { PortalEdgeLight, PortalEdgeLightMap } from './types';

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

const EVAL_SCRATCH: BurstEvalScratch = {
  baseIntensity: 0,
  primaryMod: 1,
  secondaryMod: 0.72,
  sweepRad: 0,
  reachScale: 1,
  rayGain: 0.85,
};

export function hasActivePoliceStrobeBurst(
  rayBursts: readonly TheaterRayBurst[] | undefined,
  currentTime: number,
): boolean {
  if (!rayBursts || rayBursts.length === 0) return false;
  for (let i = 0; i < rayBursts.length; i++) {
    const burst = rayBursts[i];
    if (
      burst.kind === 'policeStrobe' &&
      burst.intensity > 0.008 &&
      currentTime >= burst.start &&
      currentTime <= burst.end
    ) {
      return true;
    }
  }
  return false;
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
    if (!evaluateBurstEnvelopeAndMod(EVAL_SCRATCH, burst, i, currentTime, reducedMotion)) continue;

    const primaryIntensity = clamp01(EVAL_SCRATCH.baseIntensity * EVAL_SCRATCH.primaryMod);
    if (primaryIntensity > 0.008) {
      PRIMARY_SCRATCH.rgb[0] = burst.rgb[0];
      PRIMARY_SCRATCH.rgb[1] = burst.rgb[1];
      PRIMARY_SCRATCH.rgb[2] = burst.rgb[2];
      PRIMARY_SCRATCH.rgbEnd =
        !burst.secondaryEdge && burst.secondaryRgb ? burst.secondaryRgb : undefined;
      PRIMARY_SCRATCH.intensity = primaryIntensity;
      PRIMARY_SCRATCH.sweepRad = EVAL_SCRATCH.sweepRad;
      PRIMARY_SCRATCH.reachScale = EVAL_SCRATCH.reachScale;
      addEdgeContribution(map[burst.edge], PRIMARY_SCRATCH);
    }

    let secondaryIntensity = 0;
    if (burst.secondaryEdge) {
      secondaryIntensity = clamp01(EVAL_SCRATCH.baseIntensity * EVAL_SCRATCH.secondaryMod);
      if (secondaryIntensity > 0.008) {
        const secRgb = burst.secondaryRgb ?? burst.rgb;
        SECONDARY_SCRATCH.rgb[0] = secRgb[0];
        SECONDARY_SCRATCH.rgb[1] = secRgb[1];
        SECONDARY_SCRATCH.rgb[2] = secRgb[2];
        SECONDARY_SCRATCH.rgbEnd = undefined;
        SECONDARY_SCRATCH.intensity = secondaryIntensity;
        SECONDARY_SCRATCH.sweepRad = -EVAL_SCRATCH.sweepRad;
        SECONDARY_SCRATCH.reachScale = EVAL_SCRATCH.reachScale * 0.94;
        addEdgeContribution(map[burst.secondaryEdge], SECONDARY_SCRATCH);
      }
    }

    const peakEnergy = Math.max(primaryIntensity, secondaryIntensity);
    burstRayBoost = Math.max(burstRayBoost, clamp01(peakEnergy * EVAL_SCRATCH.rayGain));
  }

  return burstRayBoost;
}
