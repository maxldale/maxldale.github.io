import type { TheaterRayBurst } from '../theaterTypes';
import type { ViewportFxFrame } from '../types';
import { createEmptyEdgeMap, resetEdgeMap } from './colorMath';
import { applyMuzzlePortalLight, applyPolicePortalLight } from './cueContributions';
import { addEdgeContribution } from './edgeBlend';
import { applyRayBurstsToEdgeMap, hasActivePoliceStrobeBurst } from './rayBursts';
import {
  PORTAL_EDGES,
  type PortalEdgeLightMap,
  type ViewportLightStateWithEdges,
} from './types';

/**
 * Merges continuous video edge-light samples, discrete room cues, and manifest `rayBursts`
 * into a reusable `PortalEdgeLightMap`, returning the directional `burstRayBoost` (0..1).
 */
export function composePortalLightingInto(
  out: PortalEdgeLightMap,
  frame: ViewportFxFrame,
  reducedMotion: boolean,
  extraEdges?: Partial<PortalEdgeLightMap> | null,
  rayBursts?: readonly TheaterRayBurst[],
): number {
  const { currentTime, light } = frame;
  resetEdgeMap(out);

  const attachedEdges = (light as ViewportLightStateWithEdges).edges;
  if (attachedEdges) {
    for (const edge of PORTAL_EDGES) {
      const sample = attachedEdges[edge];
      if (sample && sample.intensity > 0.004) addEdgeContribution(out[edge], sample);
    }
  }
  if (extraEdges) {
    for (const edge of PORTAL_EDGES) {
      const sample = extraEdges[edge];
      if (sample && sample.intensity > 0.004) addEdgeContribution(out[edge], sample);
    }
  }

  const burstRayBoost = applyRayBurstsToEdgeMap(out, rayBursts, currentTime, reducedMotion);
  // Suppress fallback 1.15 Hz police portal light whenever a bundle policeStrobe burst covers `t`
  if (!hasActivePoliceStrobeBurst(rayBursts, currentTime)) {
    applyPolicePortalLight(out, light, currentTime, reducedMotion);
  }
  applyMuzzlePortalLight(out, light);
  return burstRayBoost;
}

/** Merges continuous video edge-light samples with discrete room cues into one PortalEdgeLightMap. */
export function composePortalEdgeLights(
  frame: ViewportFxFrame,
  reducedMotion: boolean,
  extraEdges?: Partial<PortalEdgeLightMap> | null,
  rayBursts?: readonly TheaterRayBurst[],
): PortalEdgeLightMap {
  const map = createEmptyEdgeMap();
  composePortalLightingInto(map, frame, reducedMotion, extraEdges, rayBursts);
  return map;
}
