import { taperLyricsLegibilityMask } from '../canvasUtils';
import type { LayoutRect } from '../types';

const SMOKE_LYRICS_TAPER = { padFrac: 0.04, sideWidthFrac: 0.36, sideAlpha: 0.62, stackAlpha: 0.66 };

/** Keeps lyrics in `LyricsFlow` (`z-[15]`) and transport controls clean & legible. */
export function protectUiLegibility(
  ctx: CanvasRenderingContext2D,
  lyricsRect: LayoutRect | null,
  vw: number,
  vh: number,
  cw: number,
  ch: number,
  vy: number,
  rh: number,
): void {
  const belowStart = vy + rh * 0.98;
  const belowFadeEnd = Math.min(ch, belowStart + Math.max(24, rh * 0.18));
  if (belowFadeEnd > belowStart) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const botGrad = ctx.createLinearGradient(0, belowStart, 0, belowFadeEnd);
    botGrad.addColorStop(0, 'rgba(0,0,0,0)');
    botGrad.addColorStop(1, 'rgba(0,0,0,0.82)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, belowStart, cw, ch - belowStart);
    ctx.restore();
  }

  taperLyricsLegibilityMask(ctx, lyricsRect, vw, vh, cw, ch, SMOKE_LYRICS_TAPER);
}
