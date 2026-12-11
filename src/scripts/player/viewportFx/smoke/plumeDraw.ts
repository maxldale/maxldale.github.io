import type { CanvasVideoRect } from '../canvasUtils';
import { clamp01, smoothstep01 } from '../math';
import { drawFlipbookFrame, type SmokeSheetMap } from './sheets';
import { SHEET_FRAMES, type SmokeEmitterSpec } from './types';

export function drawPlume(
  targetCtx: CanvasRenderingContext2D,
  sheets: SmokeSheetMap,
  p: SmokeEmitterSpec,
  age: number,
  rect: CanvasVideoRect,
  alpha: number,
  sizeScale = 1,
  echoPuff = false,
): void {
  const sheet = sheets[p.layer];
  if (!sheet || !sheet.ready) return;

  const { vx, vy, rw, rh } = rect;
  const u = clamp01(age / p.life);
  const sway =
    (Math.sin(age * p.swayFreq + p.swayPhase) * 0.65 +
      Math.cos(age * p.swayFreq * 1.73 + p.swayPhase * 1.4) * 0.35) *
    p.swayAmp *
    rw *
    smoothstep01(u * 2.2);

  const refSpan = p.space === 'inVideo' ? Math.min(rw, rh * (16 / 9)) : rw;
  const px = vx + p.x * rw + p.driftX * rw * Math.pow(u, 0.92) + sway;
  const py = vy + p.y * rh + p.driftY * rh * Math.pow(u, 0.9);
  const size = (p.startScale + (p.endScale - p.startScale) * Math.pow(u, 0.72)) * refSpan * sizeScale;
  const rot = p.tilt * (1 - u * 0.25) + p.spin * u;

  // Normalize 0..15 authoring frame indices onto the active sheet's frame range (16 or 25)
  const sourceMax = p.frameEnd > SHEET_FRAMES - 1 ? 24 : SHEET_FRAMES - 1;
  const targetMax = Math.max(1, sheet.totalFrames - 1);
  const fStart = clamp01(p.frameStart / sourceMax) * targetMax;
  const fEnd = clamp01(p.frameEnd / sourceMax) * targetMax;
  const fFloat = fStart + (fEnd - fStart) * Math.pow(u, 0.86);
  const f0 = Math.max(0, Math.min(targetMax, Math.floor(fFloat)));
  const f1 = Math.min(targetMax, f0 + 1);
  const blend = smoothstep01(fFloat - f0);
  const anchorY = p.layer === 'exhaust' ? 0.56 : p.space === 'escape' ? 0.68 : 0.62;

  targetCtx.save();
  targetCtx.translate(px, py);
  targetCtx.rotate(rot);
  if (p.flipX) targetCtx.scale(-1, 1);
  drawFlipbookFrame(targetCtx, sheet, f0, size, anchorY, alpha * (1 - blend));
  if (f1 !== f0 && blend > 0.01) {
    drawFlipbookFrame(targetCtx, sheet, f1, size, anchorY, alpha * blend);
  }
  targetCtx.restore();

  if (echoPuff && (p.layer === 'volume' || p.layer === 'exhaust') && alpha > 0.14) {
    const echoAlpha = Math.min(0.32, alpha * 0.34);
    const echoF0 = Math.min(targetMax, f0 + 2);
    const echoOffsetX = Math.cos(p.swayPhase) * size * 0.11;
    const echoOffsetY = -size * 0.07;
    targetCtx.save();
    targetCtx.translate(px + echoOffsetX, py + echoOffsetY);
    targetCtx.rotate(rot + (p.flipX ? -0.18 : 0.18));
    if (!p.flipX) targetCtx.scale(-1, 1);
    drawFlipbookFrame(targetCtx, sheet, echoF0, size * 0.84, anchorY, echoAlpha);
    targetCtx.restore();
  }
}
