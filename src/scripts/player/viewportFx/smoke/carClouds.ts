import { clamp01, hash01 } from '../math';
import { SHEET_FRAMES, type SmokeEmitterSpec } from './types';

/** Broad cross-border volumetric clouds & soft in-video cabin haze for `!smoke`. */
export function buildCarCloudEmitters(
  start: number,
  end: number,
  hits: number[],
  seedBase: number,
  stacked: boolean,
): SmokeEmitterSpec[] {
  const emitters: SmokeEmitterSpec[] = [];
  const isBurst = hits.length > 0;
  const span = Math.max(0.8, end - start);
  const stackBoost = stacked ? 1.16 : 1.0;

  const volCount = isBurst ? Math.max(3, hits.length * 2) : stacked ? 6 : 4;
  for (let i = 0; i < volCount; i++) {
    const s = seedBase + i * 31.7;
    const birth = isBurst
      ? hits[i % hits.length] + hash01(s + 1) * 0.45
      : start + (i / Math.max(1, volCount - 1)) * span * 0.88 + hash01(s + 1) * 0.35;
    const progress = clamp01((birth - start) / span);
    const weight = (isBurst ? 1.0 : 0.8 + progress * 0.36) * stackBoost;
    const x = 0.14 + ((i + 0.5) / volCount) * 0.72 + (hash01(s + 2) - 0.5) * 0.14;
    const y = 0.24 + hash01(s + 3) * 0.3;

    emitters.push({
      x: clamp01(x),
      y,
      space: 'crossBorder',
      layer: 'volume',
      birth,
      life: (stacked ? 8.6 : 7.4) + hash01(s + 4) * 3.2,
      driftX: (x - 0.5) * 0.32 + (hash01(s + 5) - 0.5) * 0.16,
      driftY: -(0.3 + hash01(s + 6) * 0.24),
      startScale: 0.62 + hash01(s + 7) * 0.22,
      endScale: 1.14 + hash01(s + 8) * 0.34,
      tilt: (hash01(s + 9) - 0.5) * 0.42,
      spin: (hash01(s + 10) - 0.5) * 0.24,
      swayAmp: 0.035 + hash01(s + 11) * 0.04,
      swayFreq: 0.45 + hash01(s + 12) * 0.4,
      swayPhase: hash01(s + 13) * Math.PI * 2,
      flipX: hash01(s + 14) > 0.5,
      frameStart: hash01(s + 15) * 2.0,
      frameEnd: SHEET_FRAMES - 1,
      peakAlpha: (0.46 + hash01(s + 16) * 0.16) * weight,
    });
  }

  const inVideoCount = stacked ? 4 : 3;
  for (let i = 0; i < inVideoCount; i++) {
    const s = seedBase + 400 + i * 37.3;
    const birth = start + (i / Math.max(1, inVideoCount)) * span * 0.85 + hash01(s + 1) * 0.4;
    const isWisp = i % 2 === 1;
    emitters.push({
      x: 0.2 + hash01(s + 2) * 0.6,
      y: 0.44 + hash01(s + 3) * 0.34,
      space: 'inVideo',
      layer: isWisp ? 'wisps' : 'volume',
      birth,
      life: (stacked ? 7.4 : 6.2) + hash01(s + 4) * 2.8,
      driftX: (hash01(s + 5) - 0.48) * 0.18,
      driftY: -(0.2 + hash01(s + 6) * 0.18),
      startScale: (isWisp ? 0.46 : 0.62) + hash01(s + 7) * 0.18,
      endScale: (isWisp ? 0.86 : 1.08) + hash01(s + 8) * 0.26,
      tilt: (hash01(s + 9) - 0.5) * 0.36,
      spin: (hash01(s + 10) - 0.5) * 0.22,
      swayAmp: 0.028 + hash01(s + 11) * 0.032,
      swayFreq: 0.55 + hash01(s + 12) * 0.45,
      swayPhase: hash01(s + 13) * Math.PI * 2,
      flipX: hash01(s + 14) > 0.5,
      frameStart: 0.5 + hash01(s + 15) * 2.2,
      frameEnd: SHEET_FRAMES - 1,
      peakAlpha: (isWisp ? 0.25 : 0.3) * stackBoost + hash01(s + 16) * 0.07,
    });
  }

  return emitters;
}
