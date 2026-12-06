import { clamp01, hash01 } from '../math';
import { CAR_EXHAUST_TAIL_SEC, SHEET_FRAMES, type SmokeEmitterSpec } from './types';

/** Heavy lower-bezel tailpipe clouds billowing outward & upward for `!carSmoke` / `exhaust`. */
export function buildCarExhaustEmitters(
  start: number,
  end: number,
  hits: number[],
  seedBase: number,
  stacked: boolean,
): SmokeEmitterSpec[] {
  const emitters: SmokeEmitterSpec[] = [];
  const isBurst = hits.length > 0;
  const span = Math.max(0.9, end - start);
  const stackBoost = stacked ? 1.15 : 1.0;

  // Dense lower-bezel tailpipe billowing plumes escaping outward & rising along the bezel
  const billowCount = isBurst ? Math.max(4, hits.length * 2) : stacked ? 7 : 5;
  for (let i = 0; i < billowCount; i++) {
    const s = seedBase + i * 33.1;
    const birth = isBurst
      ? hits[i % hits.length] + hash01(s + 1) * 0.38
      : start + (i / Math.max(1, billowCount - 1)) * span * 0.86 + hash01(s + 1) * 0.32;
    const progress = clamp01((birth - start) / span);
    const sideBias = i % 2 === 0 ? -1 : 1;
    const x = clamp01(0.5 + sideBias * (0.14 + hash01(s + 2) * 0.34));
    const y = 0.78 + hash01(s + 3) * 0.19;
    const outward = (x - 0.5) * 0.62 + sideBias * (0.12 + hash01(s + 4) * 0.16);

    emitters.push({
      x,
      y,
      space: i % 3 === 0 ? 'escape' : 'crossBorder',
      layer: 'exhaust',
      birth,
      life: (stacked ? 9.4 : 8.2) + hash01(s + 5) * 3.1,
      driftX: outward,
      driftY: -(0.34 + hash01(s + 6) * 0.28),
      startScale: 0.58 + hash01(s + 7) * 0.24,
      endScale: 1.18 + hash01(s + 8) * 0.38,
      tilt: sideBias * (0.28 + hash01(s + 9) * 0.32),
      spin: sideBias * (0.14 + hash01(s + 10) * 0.18),
      swayAmp: 0.032 + hash01(s + 11) * 0.036,
      swayFreq: 0.42 + hash01(s + 12) * 0.36,
      swayPhase: hash01(s + 13) * Math.PI * 2,
      flipX: sideBias < 0 ? hash01(s + 14) > 0.3 : hash01(s + 14) > 0.7,
      frameStart: hash01(s + 15) * 1.8,
      frameEnd: SHEET_FRAMES - 1,
      peakAlpha: (0.48 + hash01(s + 16) * 0.14) * (0.85 + progress * 0.25) * stackBoost,
    });
  }

  // Lower-frame in-video exhaust haze grounding the billow inside the shot
  const groundCount = stacked ? 4 : 3;
  for (let i = 0; i < groundCount; i++) {
    const s = seedBase + 510 + i * 41.7;
    const birth = start + (i / Math.max(1, groundCount)) * span * 0.8 + hash01(s + 1) * 0.35;
    emitters.push({
      x: 0.18 + ((i + 0.5) / groundCount) * 0.64 + (hash01(s + 2) - 0.5) * 0.12,
      y: 0.76 + hash01(s + 3) * 0.18,
      space: 'inVideo',
      layer: 'exhaust',
      birth,
      life: Math.min(CAR_EXHAUST_TAIL_SEC, (stacked ? 8.2 : 7.0) + hash01(s + 4) * 2.6),
      driftX: (hash01(s + 5) - 0.5) * 0.26,
      driftY: -(0.22 + hash01(s + 6) * 0.18),
      startScale: 0.56 + hash01(s + 7) * 0.18,
      endScale: 1.06 + hash01(s + 8) * 0.28,
      tilt: (hash01(s + 9) - 0.5) * 0.38,
      spin: (hash01(s + 10) - 0.5) * 0.22,
      swayAmp: 0.026 + hash01(s + 11) * 0.028,
      swayFreq: 0.48 + hash01(s + 12) * 0.34,
      swayPhase: hash01(s + 13) * Math.PI * 2,
      flipX: hash01(s + 14) > 0.5,
      frameStart: 0.4 + hash01(s + 15) * 2.0,
      frameEnd: SHEET_FRAMES - 1,
      peakAlpha: (0.34 + hash01(s + 16) * 0.09) * stackBoost,
    });
  }

  return emitters;
}
