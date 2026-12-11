import { type CanvasVideoRect, getVideoRectInCanvas } from './canvasUtils';
import { clamp01, smoothstep } from './math';
import { applyBezelVars, buildPortalCacheKey, clearBezelVars } from './portal/bezelCss';
import { createEmptyEdgeMap, getMaxEdgeIntensity } from './portal/colorMath';
import { composePortalLightingInto } from './portal/compose';
import { renderPortalCanvasFrame } from './portal/frameRender';
import { disposeRaySheet, ensurePortalRayResources, type PortalRayResources } from './portal/raySheet';
import { type PortalLightingFxLayer, type PortalLightingFxOptions, resolvePortalCanvasWidth } from './portal/types';
import type { ViewportFxFrame, ViewportFxTargets } from './types';

export type {
  PortalEdgeLight, PortalEdgeLightMap, PortalEdgeName, PortalLightingFxLayer, PortalLightingFxOptions, RgbTriplet,
} from './portal/types';
export { composePortalEdgeLights } from './portal/compose';

/** Casts bezel bloom and volumetric Tyndall light shafts from the video viewport portal. */
export function createPortalLightingFxLayer(
  targets: ViewportFxTargets,
  options: PortalLightingFxOptions = {},
): PortalLightingFxLayer {
  const { overlayEl, videoContainer } = targets;
  const raysCanvas = overlayEl?.querySelector<HTMLCanvasElement>('[data-viewport-fx-rays]') ?? null;
  const ctx = raysCanvas?.getContext('2d') ?? null;

  const rayResources: PortalRayResources = { sheet: null, scratch: null };
  const edgesScratch = createEmptyEdgeMap();
  const rectScratch: CanvasVideoRect = { vx: 0, vy: 0, rw: 0, rh: 0 };
  let isActive = false;
  let lastKey = '';

  const clearCanvasOnly = () => {
    if (!isActive) return;
    isActive = false;
    if (raysCanvas && ctx) {
      raysCanvas.removeAttribute('data-rays-active');
      ctx.clearRect(0, 0, raysCanvas.width, raysCanvas.height);
    }
  };

  const clear = () => {
    if (!isActive && lastKey === 'off') return;
    lastKey = 'off';
    clearCanvasOnly();
    clearBezelVars(videoContainer);
  };

  const update = (frame: ViewportFxFrame) => {
    const { currentTime, light, activeVideoRect, videoRect, lyricsRect, viewportWidth, viewportHeight, qualityTier, reducedMotion } = frame;
    const targetRect = activeVideoRect ?? videoRect;
    const rayBursts = options.getRayBursts?.();
    const extraEdges = options.sampleEdgeLights?.(frame) ?? null;
    const burstRayBoost = composePortalLightingInto(edgesScratch, frame, reducedMotion, extraEdges, rayBursts);
    if (getMaxEdgeIntensity(edgesScratch) <= 0.008) { clear(); return; }

    const tyndallVisibility = Math.max(smoothstep(0.025, 0.68, clamp01(light.smokeDensity)), clamp01(burstRayBoost * 0.88));
    const hasRayDemand = light.smokeDensity > 0.01 || burstRayBoost > 0.01 || Boolean(rayBursts && rayBursts.length > 0);
    ensurePortalRayResources(rayResources, qualityTier, reducedMotion, raysCanvas !== null, hasRayDemand);

    // Potato-mode guarantee: lightweight CSS bezel glow only on lite tier (zero WebP, zero canvas work)
    if (qualityTier === 'lite') {
      const liteKey = buildPortalCacheKey(edgesScratch, rectScratch, 0, 0, 0, reducedMotion, qualityTier);
      if (liteKey !== lastKey) { lastKey = liteKey; applyBezelVars(videoContainer, edgesScratch); }
      clearCanvasOnly();
      return;
    }

    const vw = Math.max(1, viewportWidth);
    const vh = Math.max(1, viewportHeight);
    const cw = resolvePortalCanvasWidth(vw, qualityTier);
    const ch = Math.max(1, Math.round((cw * vh) / vw));
    const rect = getVideoRectInCanvas(targetRect, vw, vh, cw, ch, rectScratch);
    const sheetState = rayResources.sheet?.ready ? (rayResources.sheet.hqLoaded ? 2 : 1) : 0;
    const key = buildPortalCacheKey(edgesScratch, rect, tyndallVisibility, currentTime, sheetState, reducedMotion, qualityTier);
    if (isActive && key === lastKey) return;
    lastKey = key;

    applyBezelVars(videoContainer, edgesScratch);
    if (!raysCanvas || !ctx || cw <= 0) return;

    renderPortalCanvasFrame({
      canvas: raysCanvas, ctx, raySheet: rayResources.sheet,
      scratchCanvas: rayResources.scratch?.canvas ?? null, scratchCtx: rayResources.scratch?.ctx ?? null,
      lyricsRect, edges: edgesScratch, rect, vw, vh, cw, ch, currentTime, tyndallVisibility, reducedMotion,
    });
    if (!isActive) { isActive = true; raysCanvas.dataset.raysActive = 'true'; }
  };

  return {
    update, reset: clear,
    prewarm: (qualityTier, reducedMotion, hasRayDemand) => {
      ensurePortalRayResources(rayResources, qualityTier, reducedMotion, raysCanvas !== null, hasRayDemand);
    },
    destroy: () => { clear(); disposeRaySheet(rayResources.sheet); rayResources.sheet = null; rayResources.scratch = null; },
  };
}
