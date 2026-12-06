import { clamp01 } from '../math';
import { PORTAL_EDGES, type PortalEdgeLight, type PortalEdgeLightMap, type RgbTriplet } from './types';

export function createEmptyEdge(): PortalEdgeLight {
  return { rgb: [255, 255, 255], intensity: 0, sweepRad: 0, reachScale: 1 };
}

export function createEmptyEdgeMap(): PortalEdgeLightMap {
  return {
    top: createEmptyEdge(),
    right: createEmptyEdge(),
    bottom: createEmptyEdge(),
    left: createEmptyEdge(),
  };
}

export function resetEdgeLight(edge: PortalEdgeLight): void {
  edge.rgb[0] = 255;
  edge.rgb[1] = 255;
  edge.rgb[2] = 255;
  edge.rgbEnd = undefined;
  edge.intensity = 0;
  edge.sweepRad = 0;
  edge.reachScale = 1;
}

export function resetEdgeMap(map: PortalEdgeLightMap): void {
  for (const edge of PORTAL_EDGES) resetEdgeLight(map[edge]);
}

export function blendRgbWeightedInto(
  out: RgbTriplet,
  a: RgbTriplet,
  wa: number,
  b: RgbTriplet,
  wb: number,
): RgbTriplet {
  const sum = wa + wb;
  if (sum <= 1e-5) {
    out[0] = 255;
    out[1] = 255;
    out[2] = 255;
    return out;
  }
  out[0] = Math.round((a[0] * wa + b[0] * wb) / sum);
  out[1] = Math.round((a[1] * wa + b[1] * wb) / sum);
  out[2] = Math.round((a[2] * wa + b[2] * wb) / sum);
  return out;
}

export function blendRgbWeighted(a: RgbTriplet, wa: number, b: RgbTriplet, wb: number): RgbTriplet {
  return blendRgbWeightedInto([255, 255, 255], a, wa, b, wb);
}

export function averageEdgeRgbInto(out: RgbTriplet, edge: PortalEdgeLight): RgbTriplet {
  if (!edge.rgbEnd) {
    out[0] = edge.rgb[0];
    out[1] = edge.rgb[1];
    out[2] = edge.rgb[2];
    return out;
  }
  out[0] = Math.round((edge.rgb[0] + edge.rgbEnd[0]) * 0.5);
  out[1] = Math.round((edge.rgb[1] + edge.rgbEnd[1]) * 0.5);
  out[2] = Math.round((edge.rgb[2] + edge.rgbEnd[2]) * 0.5);
  return out;
}

export function averageEdgeRgb(edge: PortalEdgeLight): RgbTriplet {
  return averageEdgeRgbInto([255, 255, 255], edge);
}

const SCRATCH_END_RGB: RgbTriplet = [255, 255, 255];

export function addEdgeContribution(target: PortalEdgeLight, source: PortalEdgeLight): void {
  const addI = clamp01(source.intensity);
  if (addI <= 0.004) return;

  const prevI = target.intensity;
  const nextI = clamp01(1 - (1 - prevI) * (1 - addI));

  if (prevI <= 0.004) {
    target.rgb[0] = source.rgb[0];
    target.rgb[1] = source.rgb[1];
    target.rgb[2] = source.rgb[2];
    if (source.rgbEnd) {
      if (target.rgbEnd) {
        target.rgbEnd[0] = source.rgbEnd[0];
        target.rgbEnd[1] = source.rgbEnd[1];
        target.rgbEnd[2] = source.rgbEnd[2];
      } else {
        target.rgbEnd = [source.rgbEnd[0], source.rgbEnd[1], source.rgbEnd[2]];
      }
    } else {
      target.rgbEnd = undefined;
    }
    target.intensity = addI;
    target.sweepRad = source.sweepRad ?? 0;
    target.reachScale = source.reachScale ?? 1;
    return;
  }

  const prevEnd = target.rgbEnd ?? target.rgb;
  const srcEnd = source.rgbEnd ?? source.rgb;
  blendRgbWeightedInto(SCRATCH_END_RGB, prevEnd, prevI, srcEnd, addI);
  blendRgbWeightedInto(target.rgb, target.rgb, prevI, source.rgb, addI);
  const hasGradient =
    Math.abs(target.rgb[0] - SCRATCH_END_RGB[0]) > 4 ||
    Math.abs(target.rgb[1] - SCRATCH_END_RGB[1]) > 4 ||
    Math.abs(target.rgb[2] - SCRATCH_END_RGB[2]) > 4;

  if (hasGradient) {
    if (target.rgbEnd) {
      target.rgbEnd[0] = SCRATCH_END_RGB[0];
      target.rgbEnd[1] = SCRATCH_END_RGB[1];
      target.rgbEnd[2] = SCRATCH_END_RGB[2];
    } else {
      target.rgbEnd = [SCRATCH_END_RGB[0], SCRATCH_END_RGB[1], SCRATCH_END_RGB[2]];
    }
  } else {
    target.rgbEnd = undefined;
  }
  target.intensity = nextI;
  target.sweepRad = ((target.sweepRad ?? 0) * prevI + (source.sweepRad ?? 0) * addI) / (prevI + addI);
  target.reachScale =
    ((target.reachScale ?? 1) * prevI + (source.reachScale ?? 1) * addI) / (prevI + addI);
}
