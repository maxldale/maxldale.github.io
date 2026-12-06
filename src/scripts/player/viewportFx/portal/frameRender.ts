import { type CanvasVideoRect, taperLyricsLegibilityMask } from '../canvasUtils';
import type { LayoutRect } from '../types';
import { drawCleanAirBezelBloom } from './bloomRender';
import type { RaySheetResource } from './raySheet';
import { drawEdgeTyndallRays } from './raysRender';
import { PORTAL_EDGES, type PortalEdgeLightMap } from './types';

const PORTAL_LYRICS_TAPER = { padFrac: 0.03, sideWidthFrac: 0.34, sideAlpha: 0.52, stackAlpha: 0.56 };

export interface PortalFrameDrawParams {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  raySheet: RaySheetResource | null;
  scratchCanvas: HTMLCanvasElement | null;
  scratchCtx: CanvasRenderingContext2D | null;
  lyricsRect: LayoutRect | null;
  edges: PortalEdgeLightMap;
  rect: CanvasVideoRect;
  vw: number;
  vh: number;
  cw: number;
  ch: number;
  currentTime: number;
  tyndallVisibility: number;
  reducedMotion: boolean;
}

export function renderPortalCanvasFrame(p: PortalFrameDrawParams): void {
  const { canvas, ctx, rect, vw, vh, cw, ch, edges, tyndallVisibility } = p;
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }

  ctx.clearRect(0, 0, cw, ch);
  ctx.globalCompositeOperation = 'lighter';
  for (const edge of PORTAL_EDGES) {
    const edgeLight = edges[edge];
    if (edgeLight.intensity <= 0.008) continue;
    drawCleanAirBezelBloom(ctx, edge, edgeLight, rect, tyndallVisibility);
    if (tyndallVisibility > 0.01 && !p.reducedMotion) {
      drawEdgeTyndallRays(
        ctx,
        p.raySheet,
        p.scratchCanvas,
        p.scratchCtx,
        edge,
        edgeLight,
        rect,
        p.currentTime,
        tyndallVisibility,
        p.reducedMotion,
      );
    }
  }

  taperLyricsLegibilityMask(ctx, p.lyricsRect, vw, vh, cw, ch, PORTAL_LYRICS_TAPER);

  // Keep the video interior clean so light spills outward from the screen without hazing the iframe
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  const inset = Math.max(1.5, Math.min(rect.rw, rect.rh) * 0.012);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.92)';
  ctx.fillRect(
    rect.vx + inset,
    rect.vy + inset,
    Math.max(0, rect.rw - inset * 2),
    Math.max(0, rect.rh - inset * 2),
  );
  ctx.restore();
}
