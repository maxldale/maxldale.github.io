import type { CanvasVideoRect } from '../canvasUtils';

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

export function drawSoftRadialHaze(
  ctx: CanvasRenderingContext2D,
  cw: number,
  ch: number,
  rect: CanvasVideoRect,
  smokeDensity: number,
  exhaustDensity: number,
): void {
  const { vx, vy, rw, rh } = rect;
  if (smokeDensity > 0.01) {
    const grad = ctx.createRadialGradient(
      vx + rw * 0.5, vy + rh * 0.12, rw * 0.08,
      vx + rw * 0.5, vy + rh * 0.12, rw * 0.78,
    );
    grad.addColorStop(0, `rgba(220, 222, 226, ${(smokeDensity * 0.14).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(220, 222, 226, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);
  }
  if (exhaustDensity > 0.01) {
    const exGrad = ctx.createRadialGradient(
      vx + rw * 0.5, vy + rh * 0.92, rw * 0.06,
      vx + rw * 0.5, vy + rh * 0.92, rw * 0.72,
    );
    exGrad.addColorStop(0, `rgba(218, 174, 126, ${(exhaustDensity * 0.14).toFixed(3)})`);
    exGrad.addColorStop(1, 'rgba(218, 174, 126, 0)');
    ctx.fillStyle = exGrad;
    ctx.fillRect(0, 0, cw, ch);
  }
}
