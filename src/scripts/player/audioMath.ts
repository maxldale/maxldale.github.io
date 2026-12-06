export function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function smoothStep(
  current: number,
  target: number,
  dtSec: number,
  attackTau: number,
  releaseTau: number,
): number {
  const tau = target > current ? attackTau : releaseTau;
  const alpha = 1 - Math.exp(-dtSec / tau);
  return current + (target - current) * alpha;
}

export function findLatestBeatTime(beats: number[], time: number): number {
  let lo = 0;
  let hi = beats.length - 1;
  let result = -1;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (beats[mid] <= time) {
      result = beats[mid];
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return result;
}

export function sampleSpectrum(
  time: number,
  fps: number,
  spectrum: [number, number, number][],
  fallback: readonly [number, number, number],
): [number, number, number] {
  if (spectrum.length === 0) return [fallback[0], fallback[1], fallback[2]];
  const pos = Math.max(0, time * fps);
  const idx = Math.floor(pos);
  if (idx >= spectrum.length - 1) {
    const last = spectrum[spectrum.length - 1];
    return [clamp01(last[0] / 100), clamp01(last[1] / 100), clamp01(last[2] / 100)];
  }
  const frac = pos - idx;
  const a = spectrum[idx];
  const b = spectrum[idx + 1];
  return [
    clamp01((a[0] + (b[0] - a[0]) * frac) / 100),
    clamp01((a[1] + (b[1] - a[1]) * frac) / 100),
    clamp01((a[2] + (b[2] - a[2]) * frac) / 100),
  ];
}
