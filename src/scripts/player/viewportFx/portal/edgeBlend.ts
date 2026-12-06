import { clamp01 } from '../math';
import { blendRgbWeightedInto } from './colorMath';
import type { PortalEdgeLight, RgbTriplet } from './types';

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
