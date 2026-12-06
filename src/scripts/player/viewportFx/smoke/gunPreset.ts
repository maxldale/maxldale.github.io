import { hash01 } from '../math';
import { GUN_SMOKE_TAIL_SEC, LONG_GUN_SMOKE_TAIL_SEC, SHEET_FRAMES, type SmokeEmitterSpec } from './types';

function resolveOuterCorditeSpawn(isCross: boolean, s: number) {
  const rEdge = hash01(s + 1);
  if (isCross) {
    const x = 0.22 + hash01(s + 2) * 0.56;
    return { x, y: 0.26 + hash01(s + 3) * 0.22, tilt: (hash01(s + 4) - 0.5) * 0.36, driftX: (x - 0.5) * 0.2 + (hash01(s + 5) - 0.5) * 0.14 };
  }
  if (rEdge < 0.48) {
    return { x: 0.14 + hash01(s + 2) * 0.72, y: 0.08 + hash01(s + 3) * 0.1, tilt: (hash01(s + 4) - 0.5) * 0.32, driftX: (hash01(s + 5) - 0.44) * 0.16 };
  }
  if (rEdge < 0.76) {
    return { x: 0.03 + hash01(s + 2) * 0.05, y: 0.2 + hash01(s + 3) * 0.38, tilt: -0.45 + (hash01(s + 4) - 0.5) * 0.25, driftX: -(0.1 + hash01(s + 5) * 0.12) };
  }
  return { x: 0.92 + hash01(s + 2) * 0.05, y: 0.18 + hash01(s + 3) * 0.38, tilt: 0.45 + (hash01(s + 4) - 0.5) * 0.25, driftX: 0.09 + hash01(s + 5) * 0.1 };
}

/** Subtle, pre-dissipated cordite haze emitters for `!gunSmoke`. */
export function buildGunSmokeEmitters(
  hits: number[],
  longHold: boolean,
  seedBase: number,
): SmokeEmitterSpec[] {
  const emitters: SmokeEmitterSpec[] = [];
  const baseLife = longHold ? LONG_GUN_SMOKE_TAIL_SEC : GUN_SMOKE_TAIL_SEC;
  const perHitOuter = longHold ? 3 : hits.length >= 4 ? 1 : 2;

  hits.forEach((hitTime, hIdx) => {
    const sBase = seedBase + hIdx * 197.3;

    if (longHold || hIdx % 2 === 0) {
      const s = sBase + 13.7;
      emitters.push({
        x: 0.26 + hash01(s + 1) * 0.48,
        y: 0.36 + hash01(s + 2) * 0.28,
        space: 'inVideo',
        layer: 'gun',
        birth: hitTime + 0.38 + hash01(s + 3) * 0.42,
        life: baseLife * (0.86 + hash01(s + 4) * 0.24),
        driftX: (hash01(s + 5) - 0.46) * 0.16,
        driftY: -(0.14 + hash01(s + 6) * 0.14),
        startScale: 0.64 + hash01(s + 7) * 0.18,
        endScale: (longHold ? 1.14 : 0.98) + hash01(s + 8) * 0.24,
        tilt: (hash01(s + 9) - 0.5) * 0.4,
        spin: (hash01(s + 10) - 0.5) * 0.2,
        swayAmp: 0.025 + hash01(s + 11) * 0.025,
        swayFreq: 0.42 + hash01(s + 12) * 0.32,
        swayPhase: hash01(s + 13) * Math.PI * 2,
        flipX: hash01(s + 14) > 0.5,
        frameStart: 0.4 + hash01(s + 15) * 1.6,
        frameEnd: SHEET_FRAMES - 1,
        peakAlpha: (longHold ? 0.44 : 0.3) + hash01(s + 16) * 0.08,
      });
    }

    for (let i = 0; i < perHitOuter; i++) {
      const s = sBase + 80 + i * 29.17;
      const isCross = i === 0;
      emitters.push({
        ...resolveOuterCorditeSpawn(isCross, s),
        space: isCross ? 'crossBorder' : 'escape',
        layer: 'gun',
        birth: hitTime + 0.48 + hash01(s + 6) * 0.58,
        life: baseLife * (0.82 + hash01(s + 7) * 0.26),
        driftY: -(0.18 + hash01(s + 8) * 0.16),
        startScale: 0.58 + hash01(s + 9) * 0.18,
        endScale: (longHold ? 1.1 : 0.94) + hash01(s + 10) * 0.24,
        spin: (hash01(s + 11) - 0.5) * 0.22,
        swayAmp: 0.024 + hash01(s + 12) * 0.026,
        swayFreq: 0.45 + hash01(s + 13) * 0.35,
        swayPhase: hash01(s + 14) * Math.PI * 2,
        flipX: hash01(s + 15) > 0.5,
        frameStart: 0.6 + hash01(s + 16) * 2.0,
        frameEnd: SHEET_FRAMES - 1,
        peakAlpha: (longHold ? 0.42 : 0.26) + hash01(s + 17) * 0.08,
      });
    }
  });

  return emitters;
}
