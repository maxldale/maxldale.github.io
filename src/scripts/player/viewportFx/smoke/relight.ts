import type { CanvasVideoRect } from '../canvasUtils';
import type { ViewportLightState } from '../types';

/** Softly feathers `inVideo` smoke inside the video rect so it blends organically with zero hard edges. */
export function featherInVideoBuffer(
  ctx: CanvasRenderingContext2D,
  cw: number,
  ch: number,
  rect: CanvasVideoRect,
): void {
  const { vx, vy, rw, rh } = rect;
  const featherX = Math.max(10, rw * 0.11);
  const featherY = Math.max(10, rh * 0.12);

  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';

  const gradX = ctx.createLinearGradient(vx, 0, vx + rw, 0);
  gradX.addColorStop(0, 'rgba(255,255,255,0)');
  gradX.addColorStop(Math.min(0.25, featherX / Math.max(1, rw)), 'rgba(255,255,255,1)');
  gradX.addColorStop(Math.max(0.75, 1 - featherX / Math.max(1, rw)), 'rgba(255,255,255,1)');
  gradX.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradX;
  ctx.fillRect(0, 0, cw, ch);

  const gradY = ctx.createLinearGradient(0, vy, 0, vy + rh);
  gradY.addColorStop(0, 'rgba(255,255,255,0)');
  gradY.addColorStop(Math.min(0.25, featherY / Math.max(1, rh)), 'rgba(255,255,255,1)');
  gradY.addColorStop(Math.max(0.75, 1 - featherY / Math.max(1, rh)), 'rgba(255,255,255,1)');
  gradY.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradY;
  ctx.fillRect(0, 0, cw, ch);

  ctx.restore();
}

function paintRadialLight(
  ctx: CanvasRenderingContext2D,
  cw: number,
  ch: number,
  cx: number,
  cy: number,
  r0: number,
  r1: number,
  stops: readonly [number, string][],
): void {
  const grad = ctx.createRadialGradient(cx, cy, r0, cx, cy, r1);
  for (const [offset, color] of stops) grad.addColorStop(offset, color);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cw, ch);
}

/** Relights accumulated volumetric smoke (`source-atop`) with portal bounce, police strobes, and muzzle flash. */
export function applyDynamicLightToSmoke(
  ctx: CanvasRenderingContext2D,
  cw: number,
  ch: number,
  rect: CanvasVideoRect,
  light: ViewportLightState,
): void {
  const { vx, vy, rw, rh } = rect;
  const maxDim = Math.max(rw, rh);
  const red = light.policeLevel * light.policeRed;
  const blue = light.policeLevel * light.policeBlue;
  const muzzle = light.muzzleFlash;

  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';

  paintRadialLight(ctx, cw, ch, vx + rw * 0.5, vy + rh * 0.32, rw * 0.08, maxDim * 0.95, [
    [0, 'rgba(244, 242, 236, 0.14)'],
    [0.55, 'rgba(220, 224, 232, 0.06)'],
    [1, 'rgba(180, 188, 200, 0)'],
  ]);

  if (red > 0.01) {
    paintRadialLight(ctx, cw, ch, vx + rw * 0.14, vy + rh * 0.22, rw * 0.04, maxDim * 1.25, [
      [0, `rgba(244, 72, 72, ${(red * 0.54).toFixed(3)})`],
      [0.48, `rgba(220, 66, 82, ${(red * 0.24).toFixed(3)})`],
      [1, 'rgba(220, 66, 82, 0)'],
    ]);
  }
  if (blue > 0.01) {
    paintRadialLight(ctx, cw, ch, vx + rw * 0.86, vy + rh * 0.2, rw * 0.04, maxDim * 1.25, [
      [0, `rgba(68, 148, 255, ${(blue * 0.58).toFixed(3)})`],
      [0.48, `rgba(74, 134, 238, ${(blue * 0.26).toFixed(3)})`],
      [1, 'rgba(74, 134, 238, 0)'],
    ]);
  }
  if (muzzle > 0.01) {
    paintRadialLight(ctx, cw, ch, vx + rw * 0.52, vy + rh * 0.26, rw * 0.04, maxDim * 0.92, [
      [0, `rgba(255, 224, 174, ${(muzzle * 0.5).toFixed(3)})`],
      [0.5, `rgba(245, 178, 114, ${(muzzle * 0.2).toFixed(3)})`],
      [1, 'rgba(245, 178, 114, 0)'],
    ]);
  }
  if (light.exhaustDensity > 0.01) {
    const ex = Math.min(1, light.exhaustDensity);
    paintRadialLight(ctx, cw, ch, vx + rw * 0.5, vy + rh * 0.94, rw * 0.06, maxDim * 0.92, [
      [0, `rgba(232, 158, 76, ${(ex * 0.36).toFixed(3)})`],
      [0.45, `rgba(176, 108, 52, ${(ex * 0.18).toFixed(3)})`],
      [0.82, `rgba(92, 68, 56, ${(ex * 0.08).toFixed(3)})`],
      [1, 'rgba(60, 48, 42, 0)'],
    ]);
  }

  ctx.restore();
}
