import { getVideoRectInCanvas } from './canvasUtils';
import { clamp01, smoothstep } from './math';
import { applyBezelVars, buildPortalCacheKey, clearBezelVars } from './portal/bezelCss';
import { composePortalEdgeLights } from './portal/compose';
import { renderPortalCanvasFrame } from './portal/frameRender';
import { createRayScratchBuffer, loadRaySheet, RAY_SHEET_URL } from './portal/raySheet';
import { MAX_LIGHT_CANVAS_WIDTH, PORTAL_EDGES, type PortalLightingFxOptions } from './portal/types';
import type { ViewportFxFrame, ViewportFxLayer, ViewportFxTargets } from './types';

export type {
  PortalEdgeLight,
  PortalEdgeLightMap,
  PortalEdgeName,
  PortalLightingFxOptions,
  RgbTriplet,
} from './portal/types';
export { composePortalEdgeLights } from './portal/compose';

/**
 * Casts clean-air bezel bloom and smoke-driven volumetric Tyndall light shafts from the video
 * viewport portal into the surrounding theater room while updating directional bezel reflections.
 */
export function createPortalLightingFxLayer(
  targets: ViewportFxTargets,
  options: PortalLightingFxOptions = {},
): ViewportFxLayer {
  const { overlayEl, videoContainer } = targets;
  const raysCanvas = overlayEl?.querySelector<HTMLCanvasElement>('[data-viewport-fx-rays]') ?? null;
  const ctx = raysCanvas?.getContext('2d') ?? null;
  const playerRoot = overlayEl?.closest<HTMLElement>('[data-synced-player]') ?? null;
  const lyricsEl = playerRoot?.querySelector<HTMLElement>('[data-lyrics-container], [data-lyrics-flow]') ?? null;
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const raySheet = raysCanvas ? loadRaySheet(RAY_SHEET_URL) : null;
  const scratch = raysCanvas && ctx ? createRayScratchBuffer() : null;

  let isActive = false;
  let lastKey = '';

  const clear = () => {
    if (!isActive && lastKey === 'off') return;
    isActive = false;
    lastKey = 'off';
    if (raysCanvas && ctx) {
      raysCanvas.removeAttribute('data-rays-active');
      ctx.clearRect(0, 0, raysCanvas.width, raysCanvas.height);
    }
    clearBezelVars(videoContainer);
  };

  const update = (frame: ViewportFxFrame) => {
    const { currentTime, light } = frame;
    const reducedMotion = reducedMotionQuery.matches;
    const edges = composePortalEdgeLights(frame, reducedMotion, options.sampleEdgeLights?.(frame) ?? null);
    const maxIntensity = Math.max(...PORTAL_EDGES.map((e) => edges[e].intensity));
    if (maxIntensity <= 0.008) {
      clear();
      return;
    }

    const tyndallVisibility = smoothstep(0.025, 0.68, clamp01(light.smokeDensity));
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const cw = Math.min(MAX_LIGHT_CANVAS_WIDTH, Math.round(vw * 0.52));
    const ch = Math.max(1, Math.round((cw * vh) / vw));
    const rect = getVideoRectInCanvas(videoContainer, vw, vh, cw, ch);
    const key = buildPortalCacheKey(edges, rect, tyndallVisibility, currentTime, Boolean(raySheet?.complete), reducedMotion);
    if (isActive && key === lastKey) return;
    lastKey = key;

    applyBezelVars(videoContainer, edges);
    if (!raysCanvas || !ctx) return;

    renderPortalCanvasFrame({
      canvas: raysCanvas,
      ctx,
      raySheet,
      scratchCanvas: scratch?.canvas ?? null,
      scratchCtx: scratch?.ctx ?? null,
      lyricsEl,
      edges,
      rect,
      vw,
      vh,
      cw,
      ch,
      currentTime,
      tyndallVisibility,
      reducedMotion,
    });

    if (!isActive) {
      isActive = true;
      raysCanvas.dataset.raysActive = 'true';
    }
  };

  return { update, reset: clear };
}
