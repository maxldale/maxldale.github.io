import type { CanvasVideoRect } from '../canvasUtils';
import { averageEdgeRgb } from './colorMath';
import { PORTAL_EDGES, type PortalEdgeLightMap } from './types';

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
    const [r, g, b] = averageEdgeRgb(e);
    videoContainer.style.setProperty(`--portal-${edge}-rgb`, `${r} ${g} ${b}`);
    videoContainer.style.setProperty(`--portal-${edge}-alpha`, e.intensity.toFixed(3));
  }
}

export function buildPortalCacheKey(
  edges: PortalEdgeLightMap,
  rect: CanvasVideoRect,
  tyndallVisibility: number,
  currentTime: number,
  sheetReady: boolean,
  reducedMotion: boolean,
): string {
  const animTick = !reducedMotion && tyndallVisibility > 0.01 ? Math.round(currentTime * 24) : 0;
  const edgeSig = PORTAL_EDGES.map((edge) => {
    const e = edges[edge];
    const avg = averageEdgeRgb(e);
    return `${e.intensity.toFixed(2)}:${avg[0]},${avg[1]},${avg[2]}`;
  }).join(';');
  const geomSig = `${Math.round(rect.vx)},${Math.round(rect.vy)},${Math.round(rect.rw)},${Math.round(rect.rh)}`;
  return `${edgeSig}|${tyndallVisibility.toFixed(2)}|${animTick}|${sheetReady ? 1 : 0}|${geomSig}|${reducedMotion ? 1 : 0}`;
}
