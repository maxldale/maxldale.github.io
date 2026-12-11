import type { LayoutRect } from './types';

export { computeActiveVideoRect } from './activeRect';

export interface CanvasVideoRect {
  vx: number;
  vy: number;
  rw: number;
  rh: number;
}

export interface LyricsTaperOptions {
  padFrac: number;
  sideWidthFrac: number;
  sideAlpha: number;
  stackAlpha: number;
}

export function getVideoRectInCanvas(
  videoRect: LayoutRect | null,
  vw: number,
  vh: number,
  cw: number,
  ch: number,
  out?: CanvasVideoRect,
): CanvasVideoRect {
  const sx = cw / vw;
  const sy = ch / vh;
  const target = out ?? { vx: 0, vy: 0, rw: 0, rh: 0 };
  if (videoRect && videoRect.width > 10 && videoRect.height > 10) {
    target.vx = videoRect.left * sx;
    target.vy = videoRect.top * sy;
    target.rw = videoRect.width * sx;
    target.rh = videoRect.height * sy;
    return target;
  }
  target.vx = cw * 0.08;
  target.vy = ch * 0.16;
  target.rw = cw * 0.5;
  target.rh = ch * 0.42;
  return target;
}

/** Softly tapers a viewport FX canvas over the lyrics column so text stays legible. */
export function taperLyricsLegibilityMask(
  ctx: CanvasRenderingContext2D,
  lyricsRect: LayoutRect | null,
  vw: number,
  vh: number,
  cw: number,
  ch: number,
  opts: LyricsTaperOptions,
): void {
  if (!lyricsRect || lyricsRect.width < 40 || lyricsRect.height < 40) return;

  const sx = cw / vw;
  const sy = ch / vh;
  const lx = lyricsRect.left * sx;
  const ly = lyricsRect.top * sy;
  const lw = lyricsRect.width * sx;
  const lh = lyricsRect.height * sy;

  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  if (lx > cw * 0.42) {
    const pad = cw * opts.padFrac;
    const grad = ctx.createLinearGradient(lx - pad, 0, lx + lw * opts.sideWidthFrac, 0);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, `rgba(0, 0, 0, ${opts.sideAlpha})`);
    ctx.fillStyle = grad;
    ctx.fillRect(lx - pad, 0, lw + pad * 2, ch);
  } else {
    const pad = ch * opts.padFrac;
    const grad = ctx.createLinearGradient(0, ly - pad, 0, ly + Math.min(lh * 0.25, ch * 0.14));
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, `rgba(0, 0, 0, ${opts.stackAlpha})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, ly - pad, cw, ch - (ly - pad));
  }
  ctx.restore();
}
