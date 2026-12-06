import type { LayoutSnapshot } from './geometry';
import type { IndexedLine } from './syncTypes';
import { createDialogueOverlayFxLayer } from './viewportFx/dialogueOverlayFx';
import { createPoliceFxLayer } from './viewportFx/policeFx';
import { createPortalLightingFxLayer } from './viewportFx/portalLightingFx';
import { createSmokeFxLayer } from './viewportFx/smokeFx';
import {
  detectDeviceQualityTier,
  loadTheaterBundle,
  stepDownTheaterTier,
} from './viewportFx/theaterBundle';
import type {
  TheaterBundleRuntime,
  TheaterRayBurst,
  TheaterTierName,
  TheaterTierOverride,
} from './viewportFx/theaterTypes';
import { createTunnelVisionFxLayer } from './viewportFx/tunnelVisionFx';
import type {
  ViewportFxFrame,
  ViewportFxLayer,
  ViewportFxTargets,
  ViewportLightState,
} from './viewportFx/types';

export interface ViewportFxQualityState {
  tier: TheaterTierName;
  effectiveQuality: TheaterTierName;
  override: TheaterTierOverride;
}

export interface ViewportFxController {
  update: (lines: IndexedLine[], activeIndices: Set<number>, currentTime: number) => void;
  repaint: () => void;
  reset: () => void;
  recordFrameDelta: (deltaMs: number) => void;
  getQualityState: () => ViewportFxQualityState;
  setTierOverride: (override: TheaterTierOverride) => void;
  cycleTierOverride: () => TheaterTierOverride;
  onQualityChange: (listener: () => void) => () => void;
  destroy: () => void;
}

export type { ViewportFxTargets } from './viewportFx/types';

const OVERRIDE_CYCLE: readonly TheaterTierOverride[] = ['auto', 'lite', 'standard', 'high', 'ultra'];
const FPS_WINDOW_SIZE = 45;
const FPS_P90_INDEX = Math.floor(FPS_WINDOW_SIZE * 0.9);
const FPS_P90_THRESHOLD_MS = 25;
const FPS_SLOW_WINDOWS_TO_STEP_DOWN = 2;
const EMPTY_RAY_BURSTS: readonly TheaterRayBurst[] = [];
const EMPTY_ACTIVE_INDICES = new Set<number>();

function isStackedMobileLayout(frame: ViewportFxFrame): boolean {
  if (frame.viewportWidth < 1024) return true;
  if (frame.lyricsRect && frame.videoRect) {
    return frame.lyricsRect.top >= frame.videoRect.bottom - 16;
  }
  return false;
}

export function createViewportFxController(
  targets: ViewportFxTargets,
  lines: IndexedLine[],
  getLayoutSnapshot?: () => LayoutSnapshot,
): ViewportFxController {
  let runtimeBundle: TheaterBundleRuntime | null = null;
  let tierOverride: TheaterTierOverride = 'auto';
  let baseTier: TheaterTierName = detectDeviceQualityTier();
  let governorSteps = 0;
  let destroyed = false;
  let cancelBundleFetch: (() => void) | null = null;

  const qualityListeners = new Set<() => void>();
  const deltaWindow = new Float32Array(FPS_WINDOW_SIZE);
  const sortedWindow = new Float32Array(FPS_WINDOW_SIZE);
  let sampleCount = 0;
  let consecutiveSlowWindows = 0;

  let lastLines: IndexedLine[] = lines;
  let lastActiveIndices: Set<number> = EMPTY_ACTIVE_INDICES;
  let lastTime = 0;
  let hasUpdatedOnce = false;

  const getEffectiveQuality = (): TheaterTierName => {
    if (tierOverride !== 'auto') return tierOverride;
    return governorSteps > 0 ? stepDownTheaterTier(baseTier, governorSteps) : baseTier;
  };

  const notifyQualityChange = () => {
    for (const listener of qualityListeners) listener();
  };

  const smokeLayer = createSmokeFxLayer(targets, lines);
  const dialogueLayer = createDialogueOverlayFxLayer(targets);
  const portalLayer = createPortalLightingFxLayer(targets, {
    sampleEdgeLights: (frame) =>
      runtimeBundle?.sampleEdgeLights(frame.currentTime, isStackedMobileLayout(frame)) ?? null,
    getRayBursts: () => runtimeBundle?.rayBursts ?? EMPTY_RAY_BURSTS,
  });

  const layers: ViewportFxLayer[] = [
    createPoliceFxLayer(targets),
    createTunnelVisionFxLayer(targets, lines),
    smokeLayer,
    portalLayer,
    dialogueLayer,
  ];

  // Reusable per-frame scratch state (zero per-frame heap allocations)
  const lightScratch: ViewportLightState = {
    policeLevel: 0,
    policeRed: 0,
    policeBlue: 0,
    muzzleFlash: 0,
    tunnelLevel: 0,
    smokeDensity: 0,
    exhaustDensity: 0,
  };

  const fallbackSnapshot: LayoutSnapshot = {
    videoRect: null,
    lyricsRect: null,
    viewportWidth: Math.max(1, window.innerWidth),
    viewportHeight: Math.max(1, window.innerHeight),
    dpr: Math.max(1, window.devicePixelRatio || 1),
  };

  const frameScratch: ViewportFxFrame = {
    lines,
    activeIndices: EMPTY_ACTIVE_INDICES,
    currentTime: 0,
    light: lightScratch,
    videoRect: null,
    lyricsRect: null,
    viewportWidth: fallbackSnapshot.viewportWidth,
    viewportHeight: fallbackSnapshot.viewportHeight,
    dpr: fallbackSnapshot.dpr,
    qualityTier: getEffectiveQuality(),
  };

  const runLayers = (allLines: IndexedLine[], activeIndices: Set<number>, currentTime: number) => {
    if (destroyed) return;
    lastLines = allLines;
    lastActiveIndices = activeIndices;
    lastTime = currentTime;
    hasUpdatedOnce = true;

    lightScratch.policeLevel = 0;
    lightScratch.policeRed = 0;
    lightScratch.policeBlue = 0;
    lightScratch.muzzleFlash = 0;
    lightScratch.tunnelLevel = 0;
    lightScratch.smokeDensity = 0;
    lightScratch.exhaustDensity = 0;

    const layout = getLayoutSnapshot ? getLayoutSnapshot() : fallbackSnapshot;
    frameScratch.lines = allLines;
    frameScratch.activeIndices = activeIndices;
    frameScratch.currentTime = currentTime;
    frameScratch.videoRect = layout.videoRect;
    frameScratch.lyricsRect = layout.lyricsRect;
    frameScratch.viewportWidth = layout.viewportWidth;
    frameScratch.viewportHeight = layout.viewportHeight;
    frameScratch.dpr = layout.dpr;
    frameScratch.qualityTier = getEffectiveQuality();

    for (let i = 0; i < layers.length; i++) {
      layers[i].update(frameScratch);
    }
  };

  const repaint = () => {
    if (destroyed || !hasUpdatedOnce) return;
    runLayers(lastLines, lastActiveIndices, lastTime);
  };

  const fetchForCurrentOverride = () => {
    cancelBundleFetch?.();
    cancelBundleFetch = null;
    if (!targets.theaterManifestUrl || destroyed) return;

    cancelBundleFetch = loadTheaterBundle(
      targets.theaterManifestUrl,
      (bundle) => {
        if (destroyed) return;
        runtimeBundle = bundle;
        baseTier = bundle.tier;
        if (bundle.smokeTracks.length > 0) {
          smokeLayer.setCustomTracks(bundle.smokeTracks);
        }
        if (bundle.dialogueFx?.cues) {
          dialogueLayer.setCues(bundle.dialogueFx.cues);
        }
        notifyQualityChange();
        repaint();
      },
      { override: tierOverride },
    );
  };

  fetchForCurrentOverride();

  const recordFrameDelta = (deltaMs: number) => {
    if (destroyed || tierOverride !== 'auto') return;
    if (getEffectiveQuality() === 'lite') return;
    if (deltaMs <= 0 || deltaMs > 250) return;

    deltaWindow[sampleCount++] = deltaMs;
    if (sampleCount < FPS_WINDOW_SIZE) return;

    sortedWindow.set(deltaWindow);
    sortedWindow.sort();
    const p90 = sortedWindow[FPS_P90_INDEX];
    sampleCount = 0;

    if (p90 > FPS_P90_THRESHOLD_MS) {
      consecutiveSlowWindows++;
      if (consecutiveSlowWindows >= FPS_SLOW_WINDOWS_TO_STEP_DOWN) {
        consecutiveSlowWindows = 0;
        const prev = getEffectiveQuality();
        governorSteps++;
        if (getEffectiveQuality() !== prev) {
          notifyQualityChange();
        }
      }
    } else {
      consecutiveSlowWindows = 0;
    }
  };

  const setTierOverride = (next: TheaterTierOverride) => {
    if (destroyed) return;
    tierOverride = next;
    governorSteps = 0;
    sampleCount = 0;
    consecutiveSlowWindows = 0;
    if (next === 'auto') {
      baseTier = detectDeviceQualityTier();
    }
    notifyQualityChange();
    fetchForCurrentOverride();
    repaint();
  };

  const cycleTierOverride = (): TheaterTierOverride => {
    const idx = OVERRIDE_CYCLE.indexOf(tierOverride);
    const next = OVERRIDE_CYCLE[(idx + 1) % OVERRIDE_CYCLE.length];
    setTierOverride(next);
    return next;
  };

  return {
    update: runLayers,
    repaint,
    reset: () => {
      for (const layer of layers) layer.reset();
    },
    recordFrameDelta,
    getQualityState: () => ({
      tier: baseTier,
      effectiveQuality: getEffectiveQuality(),
      override: tierOverride,
    }),
    setTierOverride,
    cycleTierOverride,
    onQualityChange: (listener: () => void) => {
      qualityListeners.add(listener);
      return () => {
        qualityListeners.delete(listener);
      };
    },
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      cancelBundleFetch?.();
      cancelBundleFetch = null;
      qualityListeners.clear();
      for (const layer of layers) {
        if (layer.destroy) layer.destroy();
        else layer.reset();
      }
    },
  };
}
