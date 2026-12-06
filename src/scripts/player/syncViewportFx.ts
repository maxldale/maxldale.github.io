import type { LayoutSnapshot } from './geometry';
import type { IndexedLine } from './syncTypes';
import { createDialogueOverlayFxLayer } from './viewportFx/dialogueOverlayFx';
import { createFpsGovernor } from './viewportFx/fpsGovernor';
import {
  createFallbackLayoutSnapshot, createFrameScratch, createLightScratch,
  EMPTY_ACTIVE_INDICES, isStackedMobileLayout, populateFrameScratch, resetLightScratch,
} from './viewportFx/frameState';
import { createPoliceFxLayer } from './viewportFx/policeFx';
import { createPortalLightingFxLayer } from './viewportFx/portalLightingFx';
import { createSmokeFxLayer } from './viewportFx/smokeFx';
import { loadTheaterBundle } from './viewportFx/theaterBundle';
import type { TheaterBundleRuntime, TheaterRayBurst } from './viewportFx/theaterTypes';
import { createTunnelVisionFxLayer } from './viewportFx/tunnelVisionFx';
import type { ViewportFxController, ViewportFxLayer, ViewportFxTargets } from './viewportFx/types';

export type { ViewportFxController, ViewportFxQualityState, ViewportFxTargets } from './viewportFx/types';

const EMPTY_RAY_BURSTS: readonly TheaterRayBurst[] = [];

export function createViewportFxController(
  targets: ViewportFxTargets,
  lines: IndexedLine[],
  getLayoutSnapshot?: () => LayoutSnapshot,
): ViewportFxController {
  let runtimeBundle: TheaterBundleRuntime | null = null;
  let destroyed = false;
  let cancelBundleFetch: (() => void) | null = null;
  let lastLines = lines;
  let lastActiveIndices: Set<number> = EMPTY_ACTIVE_INDICES;
  let lastTime = 0;
  let hasUpdatedOnce = false;

  const reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
  let reducedMotion = reducedMotionQuery?.matches ?? false;
  const smokeLayer = createSmokeFxLayer(targets, lines);
  const dialogueLayer = createDialogueOverlayFxLayer(targets);
  const layers: ViewportFxLayer[] = [
    createPoliceFxLayer(targets), createTunnelVisionFxLayer(targets, lines), smokeLayer,
    createPortalLightingFxLayer(targets, {
      sampleEdgeLights: (f) => runtimeBundle?.sampleEdgeLights(f.currentTime, isStackedMobileLayout(f)) ?? null,
      getRayBursts: () => runtimeBundle?.rayBursts ?? EMPTY_RAY_BURSTS,
    }),
    dialogueLayer,
  ];

  const lightScratch = createLightScratch();
  const fallbackSnapshot = createFallbackLayoutSnapshot();
  const governor = createFpsGovernor(() => { fetchForCurrentOverride(); repaint(); });
  const frameScratch = createFrameScratch(lines, lightScratch, fallbackSnapshot, governor.getEffectiveQuality(), reducedMotion);

  const runLayers = (allLines: IndexedLine[], activeIndices: Set<number>, currentTime: number) => {
    if (destroyed) return;
    lastLines = allLines; lastActiveIndices = activeIndices; lastTime = currentTime; hasUpdatedOnce = true;
    resetLightScratch(lightScratch);
    const layout = getLayoutSnapshot ? getLayoutSnapshot() : fallbackSnapshot;
    populateFrameScratch(frameScratch, allLines, activeIndices, currentTime, layout, governor.getEffectiveQuality(), reducedMotion);
    for (let i = 0; i < layers.length; i++) layers[i].update(frameScratch);
  };
  const repaint = () => { if (!destroyed && hasUpdatedOnce) runLayers(lastLines, lastActiveIndices, lastTime); };
  const onReducedMotionChange = (e: MediaQueryListEvent) => { reducedMotion = e.matches; repaint(); };
  reducedMotionQuery?.addEventListener('change', onReducedMotionChange);

  const fetchForCurrentOverride = () => {
    cancelBundleFetch?.();
    cancelBundleFetch = null;
    if (!targets.theaterManifestUrl || destroyed) return;
    cancelBundleFetch = loadTheaterBundle(targets.theaterManifestUrl, (bundle) => {
      if (destroyed) return;
      runtimeBundle = bundle;
      if (bundle.smokeTracks.length > 0) smokeLayer.setCustomTracks(bundle.smokeTracks);
      if (bundle.dialogueFx?.cues) dialogueLayer.setCues(bundle.dialogueFx.cues);
      governor.setBaseTier(bundle.tier);
      repaint();
    }, { override: governor.getOverride() });
  };
  fetchForCurrentOverride();

  return {
    update: runLayers, repaint,
    reset: () => { for (const layer of layers) layer.reset(); },
    recordFrameDelta: governor.recordFrameDelta, getQualityState: governor.getQualityState,
    setTierOverride: governor.setTierOverride, cycleTierOverride: governor.cycleTierOverride,
    onQualityChange: governor.onQualityChange,
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      reducedMotionQuery?.removeEventListener('change', onReducedMotionChange);
      cancelBundleFetch?.(); cancelBundleFetch = null;
      governor.destroy();
      for (const layer of layers) (layer.destroy ? layer.destroy() : layer.reset());
    },
  };
}
