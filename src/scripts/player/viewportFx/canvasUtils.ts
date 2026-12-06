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
  videoContainer: HTMLElement | null,
  vw: number,
  vh: number,
  cw: number,
  ch: number,
): CanvasVideoRect {
  const sx = cw / vw;
  const sy = ch / vh;
  if (videoContainer) {
    const r = videoContainer.getBoundingClientRect();
    if (r.width > 10 && r.height > 10) {
      return { vx: r.left * sx, vy: r.top * sy, rw: r.width * sx, rh: r.height * sy };
    }
  }
  return { vx: cw * 0.08, vy: ch * 0.16, rw: cw * 0.5, rh: ch * 0.42 };
}

/** Softly tapers a viewport FX canvas over the lyrics column so text stays legible. */
export function taperLyricsLegibilityMask(
  ctx: CanvasRenderingContext2D,
  lyricsEl: HTMLElement | null,
  vw: number,
  vh: number,
  cw: number,
  ch: number,
  opts: LyricsTaperOptions,
): void {
  if (!lyricsEl) return;
  const r = lyricsEl.getBoundingClientRect();
  if (r.width < 40 || r.height < 40) return;

  const sx = cw / vw;
  const sy = ch / vh;
  const lx = r.left * sx;
  const ly = r.top * sy;
  const lw = r.width * sx;
  const lh = r.height * sy;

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
