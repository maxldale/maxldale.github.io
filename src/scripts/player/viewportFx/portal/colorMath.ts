import { clamp01 } from '../math';
import type { PortalEdgeLight, RgbTriplet } from './types';

export function createEmptyEdge(): PortalEdgeLight {
  return { rgb: [255, 255, 255], intensity: 0, reachScale: 1 };
}

export function blendRgbWeighted(a: RgbTriplet, wa: number, b: RgbTriplet, wb: number): RgbTriplet {
  const sum = wa + wb;
  if (sum <= 1e-5) return [255, 255, 255];
  return [
    Math.round((a[0] * wa + b[0] * wb) / sum),
    Math.round((a[1] * wa + b[1] * wb) / sum),
    Math.round((a[2] * wa + b[2] * wb) / sum),
  ];
}

export function averageEdgeRgb(edge: PortalEdgeLight): RgbTriplet {
  if (!edge.rgbEnd) return edge.rgb;
  return [
    Math.round((edge.rgb[0] + edge.rgbEnd[0]) * 0.5),
    Math.round((edge.rgb[1] + edge.rgbEnd[1]) * 0.5),
    Math.round((edge.rgb[2] + edge.rgbEnd[2]) * 0.5),
  ];
}

export function addEdgeContribution(target: PortalEdgeLight, source: PortalEdgeLight): void {
  const addI = clamp01(source.intensity);
  if (addI <= 0.004) return;

  const prevI = target.intensity;
  const nextI = clamp01(1 - (1 - prevI) * (1 - addI));

  if (prevI <= 0.004) {
    target.rgb = [...source.rgb] as RgbTriplet;
    target.rgbEnd = source.rgbEnd ? ([...source.rgbEnd] as RgbTriplet) : undefined;
    target.intensity = addI;
    target.sweepRad = source.sweepRad ?? 0;
    target.reachScale = source.reachScale ?? 1;
    return;
  }

  const prevEnd = target.rgbEnd ?? target.rgb;
  const srcEnd = source.rgbEnd ?? source.rgb;
  target.rgb = blendRgbWeighted(target.rgb, prevI, source.rgb, addI);
  const blendedEnd = blendRgbWeighted(prevEnd, prevI, srcEnd, addI);
  const hasGradient =
    Math.abs(target.rgb[0] - blendedEnd[0]) > 4 ||
    Math.abs(target.rgb[1] - blendedEnd[1]) > 4 ||
    Math.abs(target.rgb[2] - blendedEnd[2]) > 4;
  target.rgbEnd = hasGradient ? blendedEnd : undefined;
  target.intensity = nextI;
  target.sweepRad = ((target.sweepRad ?? 0) * prevI + (source.sweepRad ?? 0) * addI) / (prevI + addI);
  target.reachScale =
    ((target.reachScale ?? 1) * prevI + (source.reachScale ?? 1) * addI) / (prevI + addI);
}
