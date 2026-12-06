import { PORTAL_EDGES, type PortalEdgeLight, type PortalEdgeLightMap, type RgbTriplet } from './types';

export { addEdgeContribution } from './edgeBlend';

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

export function getMaxEdgeIntensity(map: PortalEdgeLightMap): number {
  let maxIntensity = 0;
  for (let i = 0; i < PORTAL_EDGES.length; i++) {
    const intensity = map[PORTAL_EDGES[i]].intensity;
    if (intensity > maxIntensity) maxIntensity = intensity;
  }
  return maxIntensity;
}
