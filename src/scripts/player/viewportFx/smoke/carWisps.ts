import { hash01 } from '../math';
import { SHEET_FRAMES, type SmokeEmitterSpec } from './types';

/** Delicate curling rim wisps escaping along the top, left, and right bezel seams. */
export function buildCarRimWispEmitters(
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
  const wispCount = isBurst ? hits.length * 3 : stacked ? 7 : 5;

  for (let i = 0; i < wispCount; i++) {
    const s = seedBase + 800 + i * 29.9;
    const rEdge = hash01(s + 1);
    let x: number;
    let y: number;
    let baseTilt: number;
    let driftX: number;
    let driftY: number;

    if (rEdge < 0.46) {
      x = 0.08 + hash01(s + 2) * 0.84;
      y = 0.06 + hash01(s + 3) * 0.1;
      baseTilt = (hash01(s + 4) - 0.5) * 0.36;
      driftX = (x - 0.5) * 0.2 + (hash01(s + 5) - 0.5) * 0.14;
      driftY = -(0.22 + hash01(s + 6) * 0.2);
    } else if (rEdge < 0.74) {
      x = 0.02 + hash01(s + 2) * 0.05;
      y = 0.16 + hash01(s + 3) * 0.46;
      baseTilt = -0.5 + (hash01(s + 4) - 0.5) * 0.28;
      driftX = -(0.12 + hash01(s + 5) * 0.14);
      driftY = -(0.2 + hash01(s + 6) * 0.18);
    } else {
      x = 0.93 + hash01(s + 2) * 0.05;
      y = 0.14 + hash01(s + 3) * 0.44;
      baseTilt = 0.5 + (hash01(s + 4) - 0.5) * 0.28;
      driftX = 0.1 + hash01(s + 5) * 0.12;
      driftY = -(0.22 + hash01(s + 6) * 0.18);
    }

    const birth = isBurst
      ? hits[i % hits.length] + hash01(s + 7) * 0.3
      : start + (i / Math.max(1, wispCount - 1)) * span * 0.94 + hash01(s + 7) * 0.32;

    emitters.push({
      x,
      y,
      space: 'escape',
      layer: 'wisps',
      birth,
      life: (stacked ? 6.8 : 5.8) + hash01(s + 8) * 2.6,
      driftX,
      driftY,
      startScale: 0.44 + hash01(s + 9) * 0.16,
      endScale: 0.88 + hash01(s + 10) * 0.3,
      tilt: baseTilt,
      spin: (hash01(s + 11) - 0.5) * 0.3,
      swayAmp: 0.03 + hash01(s + 12) * 0.038,
      swayFreq: 0.65 + hash01(s + 13) * 0.55,
      swayPhase: hash01(s + 14) * Math.PI * 2,
      flipX: hash01(s + 15) > 0.5,
      frameStart: hash01(s + 16) * 2.2,
      frameEnd: SHEET_FRAMES - 1,
      peakAlpha: (0.36 + hash01(s + 17) * 0.14) * stackBoost,
    });
  }

  return emitters;
}
