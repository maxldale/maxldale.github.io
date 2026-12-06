import { clamp01 } from '../math';
import type { ViewportFxFrame } from '../types';
import { addEdgeContribution, blendRgbWeighted, createEmptyEdge } from './colorMath';
import {
  PORTAL_EDGES,
  type PortalEdgeLightMap,
  type RgbTriplet,
  type ViewportLightStateWithEdges,
} from './types';

const POLICE_RED_RGB: RgbTriplet = [239, 68, 68];
const POLICE_BLUE_RGB: RgbTriplet = [59, 130, 246];
const MUZZLE_WARM_PRIMARY: RgbTriplet = [255, 222, 174];
const MUZZLE_WARM_EDGE: RgbTriplet = [248, 190, 126];

/** Merges continuous video edge-light samples with discrete room cues into one PortalEdgeLightMap. */
export function composePortalEdgeLights(
  frame: ViewportFxFrame,
  reducedMotion: boolean,
  extraEdges?: Partial<PortalEdgeLightMap> | null,
): PortalEdgeLightMap {
  const { currentTime, light } = frame;
  const map: PortalEdgeLightMap = {
    top: createEmptyEdge(),
    right: createEmptyEdge(),
    bottom: createEmptyEdge(),
    left: createEmptyEdge(),
  };

  const attachedEdges = (light as ViewportLightStateWithEdges).edges;
  for (const sourceMap of [attachedEdges, extraEdges]) {
    if (!sourceMap) continue;
    for (const edge of PORTAL_EDGES) {
      const sample = sourceMap[edge];
      if (sample && sample.intensity > 0.004) addEdgeContribution(map[edge], sample);
    }
  }

  const sweep = reducedMotion ? 0 : Math.sin(currentTime * 2.6) * 0.065;
  const red = clamp01(light.policeLevel * light.policeRed);
  const blue = clamp01(light.policeLevel * light.policeBlue);
  if (red > 0.01 || blue > 0.01) {
    if (red > 0.01) {
      addEdgeContribution(map.left, {
        rgb: POLICE_RED_RGB, intensity: red * 0.92, sweepRad: sweep, reachScale: 1.06,
      });
    }
    if (blue > 0.01) {
      addEdgeContribution(map.right, {
        rgb: POLICE_BLUE_RGB, intensity: blue * 0.94, sweepRad: -sweep, reachScale: 0.96,
      });
    }
    const topI = Math.max(red, blue) * 0.88;
    if (topI > 0.01) {
      addEdgeContribution(map.top, {
        rgb: blendRgbWeighted(POLICE_RED_RGB, red + 0.08, POLICE_BLUE_RGB, blue * 0.18),
        rgbEnd: blendRgbWeighted(POLICE_BLUE_RGB, blue + 0.08, POLICE_RED_RGB, red * 0.18),
        intensity: topI,
        sweepRad: sweep * 0.45,
        reachScale: 1.02,
      });
    }
    const botI = Math.max(red, blue) * 0.34;
    if (botI > 0.01) {
      addEdgeContribution(map.bottom, {
        rgb: blendRgbWeighted(POLICE_RED_RGB, red + 0.1, POLICE_BLUE_RGB, blue * 0.2),
        rgbEnd: blendRgbWeighted(POLICE_BLUE_RGB, blue + 0.1, POLICE_RED_RGB, red * 0.2),
        intensity: botI,
        sweepRad: -sweep * 0.25,
        reachScale: 0.72,
      });
    }
  }

  const muzzle = clamp01(light.muzzleFlash);
  if (muzzle > 0.01) {
    const nm = clamp01(muzzle / 0.38);
    addEdgeContribution(map.top, {
      rgb: MUZZLE_WARM_PRIMARY, rgbEnd: MUZZLE_WARM_EDGE, intensity: nm * 0.72, reachScale: 0.9,
    });
    addEdgeContribution(map.right, {
      rgb: MUZZLE_WARM_PRIMARY, rgbEnd: MUZZLE_WARM_EDGE, intensity: nm * 0.64, reachScale: 0.84,
    });
    addEdgeContribution(map.left, {
      rgb: MUZZLE_WARM_EDGE, intensity: nm * 0.58, reachScale: 0.8,
    });
    addEdgeContribution(map.bottom, {
      rgb: MUZZLE_WARM_EDGE, intensity: nm * 0.38, reachScale: 0.68,
    });
  }

  return map;
}
