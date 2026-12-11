import type { CanvasVideoRect } from '../canvasUtils';
import { clamp01 } from '../math';
import { drawRayTile, type RaySheetResource } from './raySheet';
import { EDGE_ANIMATION_CONFIG, type PortalEdgeLight, type PortalEdgeName } from './types';

const PORTAL_RIM_ANCHOR_V = 0.942;

/** Composites pre-baked Beer-Lambert volumetric Tyndall shafts anchored flush to a bezel edge. */
export function drawEdgeTyndallRays(
  c: CanvasRenderingContext2D,
  raySheet: RaySheetResource | null,
  scratchCanvas: HTMLCanvasElement | null,
  scratchCtx: CanvasRenderingContext2D | null,
  edge: PortalEdgeName,
  edgeLight: PortalEdgeLight,
  rect: CanvasVideoRect,
  currentTime: number,
  tyndallVisibility: number,
  reducedMotion: boolean,
): void {
  if (!raySheet?.ready || !scratchCanvas || !scratchCtx) return;
  if (edgeLight.intensity <= 0.01 || tyndallVisibility <= 0.01) return;

  const scratchSize = scratchCanvas.width;
  if (scratchSize <= 0) return;

  const anim = EDGE_ANIMATION_CONFIG[edge];
  const { vx, vy, rw, rh } = rect;
  const isHorizontal = edge === 'top' || edge === 'bottom';
  const totalFrames = raySheet.totalFrames;
  const frameScale = totalFrames / 16;
  const frameFloat = reducedMotion
    ? anim.phaseOffset * frameScale
    : (anim.phaseOffset + currentTime * anim.fps) * frameScale;
  const f0 = Math.floor(frameFloat) % totalFrames;
  const f1 = (f0 + 1) % totalFrames;
  const blend = reducedMotion ? 0 : frameFloat - Math.floor(frameFloat);

  scratchCtx.clearRect(0, 0, scratchSize, scratchSize);
  scratchCtx.globalCompositeOperation = 'source-over';
  drawRayTile(scratchCtx, raySheet, f0, 1 - blend, anim.flipX, scratchSize);
  if (blend > 0.015) drawRayTile(scratchCtx, raySheet, f1, blend, anim.flipX, scratchSize);

  scratchCtx.globalCompositeOperation = 'source-atop';
  scratchCtx.globalAlpha = 1;
  const startRgb = edge === 'bottom' || edge === 'left' ? (edgeLight.rgbEnd ?? edgeLight.rgb) : edgeLight.rgb;
  const endRgb = edge === 'bottom' || edge === 'left' ? edgeLight.rgb : (edgeLight.rgbEnd ?? edgeLight.rgb);
  if (edgeLight.rgbEnd) {
    const grad = scratchCtx.createLinearGradient(0, 0, scratchSize, 0);
    grad.addColorStop(0.12, `rgb(${startRgb[0]}, ${startRgb[1]}, ${startRgb[2]})`);
    grad.addColorStop(0.88, `rgb(${endRgb[0]}, ${endRgb[1]}, ${endRgb[2]})`);
    scratchCtx.fillStyle = grad;
  } else {
    scratchCtx.fillStyle = `rgb(${startRgb[0]}, ${startRgb[1]}, ${startRgb[2]})`;
  }
  scratchCtx.fillRect(0, 0, scratchSize, scratchSize);
  scratchCtx.globalCompositeOperation = 'source-over';

  const ax = edge === 'left' ? vx : edge === 'right' ? vx + rw : vx + rw * 0.5;
  const ay = edge === 'top' ? vy : edge === 'bottom' ? vy + rh : vy + rh * 0.5;
  const drawW = isHorizontal ? rw * 1.3 : rh * 1.36;
  const baseDepth =
    edge === 'top'
      ? Math.max(rw * 0.68, rh * 0.86)
      : edge === 'bottom'
        ? Math.max(rw * 0.36, rh * 0.46)
        : Math.max(rw * 0.58, rh * 0.78);
  const drawH = baseDepth * (edgeLight.reachScale ?? 1);
  const edgeGain = edge === 'bottom' ? 0.42 : edge === 'right' ? 0.74 : 0.88;
  const rayAlpha = clamp01(edgeLight.intensity * tyndallVisibility * edgeGain);
  if (rayAlpha <= 0.005) return;

  c.save();
  c.translate(ax, ay);
  const clampedSweep = reducedMotion ? 0 : Math.max(-0.14, Math.min(0.14, edgeLight.sweepRad ?? 0));
  c.rotate(anim.rot + clampedSweep);
  c.globalAlpha = rayAlpha;
  c.drawImage(scratchCanvas, -drawW * 0.5, -drawH * PORTAL_RIM_ANCHOR_V, drawW, drawH);
  c.restore();
}
