import type { CanvasVideoRect } from '../canvasUtils';
import type { TheaterTierName } from '../theaterTypes';
import { averageEdgeRgbInto } from './colorMath';
import { PORTAL_EDGES, type PortalEdgeLightMap, type RgbTriplet } from './types';

const AVG_SCRATCH: RgbTriplet = [255, 255, 255];

export function clearBezelVars(videoContainer: HTMLElement | null): void {
  if (!videoContainer) return;
  videoContainer.removeAttribute('data-portal-lit');
  for (const edge of PORTAL_EDGES) {
    videoContainer.style.removeProperty(`--portal-${edge}-rgb`);
    videoContainer.style.removeProperty(`--portal-${edge}-alpha`);
  }
}

export function applyBezelVars(
  videoContainer: HTMLElement | null,
  edges: PortalEdgeLightMap,
): void {
  if (!videoContainer) return;
  videoContainer.dataset.portalLit = 'true';
  for (const edge of PORTAL_EDGES) {
    const e = edges[edge];
    const [r, g, b] = averageEdgeRgbInto(AVG_SCRATCH, e);
    videoContainer.style.setProperty(`--portal-${edge}-rgb`, `${r} ${g} ${b}`);
    videoContainer.style.setProperty(`--portal-${edge}-alpha`, e.intensity.toFixed(3));
  }
}

export function buildPortalCacheKey(
  edges: PortalEdgeLightMap,
  rect: CanvasVideoRect,
  tyndallVisibility: number,
  currentTime: number,
  sheetState: number,
  reducedMotion: boolean,
  qualityTier: TheaterTierName,
): string {
  const animTick = !reducedMotion && tyndallVisibility > 0.01 ? Math.round(currentTime * 24) : 0;
  let edgeSig = '';
  for (let i = 0; i < PORTAL_EDGES.length; i++) {
    const e = edges[PORTAL_EDGES[i]];
    const avg = averageEdgeRgbInto(AVG_SCRATCH, e);
    if (i > 0) edgeSig += ';';
    edgeSig += `${e.intensity.toFixed(2)}:${avg[0]},${avg[1]},${avg[2]}`;
  }
  const geomSig = `${Math.round(rect.vx)},${Math.round(rect.vy)},${Math.round(rect.rw)},${Math.round(rect.rh)}`;
  return `${edgeSig}|${tyndallVisibility.toFixed(2)}|${animTick}|${sheetState}|${geomSig}|${reducedMotion ? 1 : 0}|${qualityTier}`;
}
