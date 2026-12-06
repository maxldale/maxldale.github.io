import { type CanvasVideoRect, getVideoRectInCanvas } from './canvasUtils';
import { clamp01, smoothstep } from './math';
import { applyBezelVars, buildPortalCacheKey, clearBezelVars } from './portal/bezelCss';
import { createEmptyEdgeMap } from './portal/colorMath';
import { composePortalLightingInto } from './portal/compose';
import { renderPortalCanvasFrame } from './portal/frameRender';
import {
  createRayScratchBuffer,
  disposeRaySheet,
  ensureRayScratchSize,
  loadRaySheet,
  type RayScratchBuffer,
  type RaySheetResource,
  upgradeRaySheetToHq,
} from './portal/raySheet';
import {
  PORTAL_EDGES,
  type PortalLightingFxOptions,
  resolvePortalCanvasWidth,
  resolveRayScratchSize,
} from './portal/types';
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
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Lazy-loaded only when smoke or manifest rayBursts require it (never on lite or reduced motion)
  let raySheet: RaySheetResource | null = null;
  let scratch: RayScratchBuffer | null = null;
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
    const { currentTime, light, videoRect, lyricsRect, viewportWidth, viewportHeight, qualityTier } = frame;
    const reducedMotion = reducedMotionQuery.matches;
    const rayBursts = options.getRayBursts?.();
    const extraEdges = options.sampleEdgeLights?.(frame) ?? null;
    const burstRayBoost = composePortalLightingInto(
      edgesScratch,
      frame,
      reducedMotion,
      extraEdges,
      rayBursts,
    );

    let maxIntensity = 0;
    for (let i = 0; i < PORTAL_EDGES.length; i++) {
      const intensity = edgesScratch[PORTAL_EDGES[i]].intensity;
      if (intensity > maxIntensity) maxIntensity = intensity;
    }
    if (maxIntensity <= 0.008) {
      clear();
      return;
    }

    const smokeTyndall = smoothstep(0.025, 0.68, clamp01(light.smokeDensity));
    const tyndallVisibility = Math.max(smokeTyndall, clamp01(burstRayBoost * 0.88));
    const wantHq = qualityTier === 'high' || qualityTier === 'ultra';
    const shouldLoadRaySheet =
      raysCanvas !== null &&
      qualityTier !== 'lite' &&
      !reducedMotion &&
      (light.smokeDensity > 0.01 || burstRayBoost > 0.01 || Boolean(rayBursts && rayBursts.length > 0));

    if (shouldLoadRaySheet) {
      if (!raySheet) {
        raySheet = loadRaySheet(wantHq);
      } else if (wantHq && !raySheet.hqRequested) {
        upgradeRaySheetToHq(raySheet);
      }
      const scratchSize = resolveRayScratchSize(qualityTier);
      if (scratchSize > 0) {
        if (!scratch) {
          scratch = createRayScratchBuffer(scratchSize);
        } else {
          ensureRayScratchSize(scratch, scratchSize);
        }
      }
    }

    // Potato-mode guarantee: lightweight CSS bezel glow only on lite tier (zero WebP, zero canvas work)
    if (qualityTier === 'lite') {
      const liteKey = buildPortalCacheKey(edgesScratch, rectScratch, 0, 0, 0, reducedMotion, qualityTier);
      if (liteKey !== lastKey) {
        lastKey = liteKey;
        applyBezelVars(videoContainer, edgesScratch);
      }
      clearCanvasOnly();
      return;
    }

    const vw = Math.max(1, viewportWidth);
    const vh = Math.max(1, viewportHeight);
    const cw = resolvePortalCanvasWidth(vw, qualityTier);
    const ch = Math.max(1, Math.round((cw * vh) / vw));
    const rect = getVideoRectInCanvas(videoRect, vw, vh, cw, ch, rectScratch);
    const sheetState = raySheet?.complete ? (raySheet.hqLoaded ? 2 : 1) : 0;
    const key = buildPortalCacheKey(
      edgesScratch,
      rect,
      tyndallVisibility,
      currentTime,
      sheetState,
      reducedMotion,
      qualityTier,
    );
    if (isActive && key === lastKey) return;
    lastKey = key;

    applyBezelVars(videoContainer, edgesScratch);
    if (!raysCanvas || !ctx || cw <= 0) return;

    renderPortalCanvasFrame({
      canvas: raysCanvas,
      ctx,
      raySheet,
      scratchCanvas: scratch?.canvas ?? null,
      scratchCtx: scratch?.ctx ?? null,
      lyricsRect,
      edges: edgesScratch,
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

  return {
    update,
    reset: clear,
    destroy: () => {
      clear();
      disposeRaySheet(raySheet);
      raySheet = null;
      scratch = null;
    },
  };
}
