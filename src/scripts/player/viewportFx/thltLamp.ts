import { clampByte } from './math';
import type { RgbTriplet } from './portalLightingFx';

export function resolveCutAlpha(
  timeSec: number,
  t0: number,
  t1: number,
  rawAlpha: number,
  shotCuts: readonly number[],
): number {
  for (let i = 0; i < shotCuts.length; i++) {
    const cut = shotCuts[i];
    if (cut > t0 && cut <= t1) return timeSec < cut ? 0 : 1;
    if (cut > t1) break;
  }
  return rawAlpha;
}

export function boostChromaInto(
  out: RgbTriplet,
  r: number,
  g: number,
  b: number,
  gain = 1.18,
): RgbTriplet {
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  out[0] = clampByte(lum + (r - lum) * gain);
  out[1] = clampByte(lum + (g - lum) * gain);
  out[2] = clampByte(lum + (b - lum) * gain);
  return out;
}

export function boostChroma(r: number, g: number, b: number, gain = 1.18): RgbTriplet {
  return boostChromaInto([0, 0, 0], r, g, b, gain);
}

export function sampleLampRangeInto(
  out: [number, number, number],
  data: Uint8Array,
  o0: number,
  o1: number,
  alpha: number,
  indices: readonly number[],
  from: number,
  to: number,
): [number, number, number] {
  let r = 0;
  let g = 0;
  let b = 0;
  const count = Math.max(1, to - from);
  const inv = 1 - alpha;
  for (let i = from; i < to; i++) {
    const off = indices[i] * 3;
    r += data[o0 + off] * inv + data[o1 + off] * alpha;
    g += data[o0 + off + 1] * inv + data[o1 + off + 1] * alpha;
    b += data[o0 + off + 2] * inv + data[o1 + off + 2] * alpha;
  }
  out[0] = r / count;
  out[1] = g / count;
  out[2] = b / count;
  return out;
}

export function sampleLampRange(
  data: Uint8Array,
  o0: number,
  o1: number,
  alpha: number,
  indices: readonly number[],
  from: number,
  to: number,
): [number, number, number] {
  return sampleLampRangeInto([0, 0, 0], data, o0, o1, alpha, indices, from, to);
}
