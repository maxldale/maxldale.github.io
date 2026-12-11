import type { LayoutSnapshot } from '../geometry';
import type { IndexedLine } from '../syncTypes';
import { computeActiveVideoRect } from './canvasUtils';
import type { TheaterTierName, TheaterVideoMeta } from './theaterTypes';
import type { LayoutRect, ViewportFxFrame, ViewportLightState } from './types';

export const EMPTY_ACTIVE_INDICES = new Set<number>();

export function createActiveRectScratch(): LayoutRect {
  return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
}

export function isStackedMobileLayout(frame: ViewportFxFrame): boolean {
  if (frame.viewportWidth < 1024) return true;
  return Boolean(frame.lyricsRect && frame.videoRect && frame.lyricsRect.top >= frame.videoRect.bottom - 16);
}

export function createLightScratch(): ViewportLightState {
  return {
    policeLevel: 0,
    policeRed: 0,
    policeBlue: 0,
    muzzleFlash: 0,
    tunnelLevel: 0,
    smokeDensity: 0,
    exhaustDensity: 0,
  };
}

export function resetLightScratch(light: ViewportLightState): void {
  light.policeLevel = 0;
  light.policeRed = 0;
  light.policeBlue = 0;
  light.muzzleFlash = 0;
  light.tunnelLevel = 0;
  light.smokeDensity = 0;
  light.exhaustDensity = 0;
}

export function createFallbackLayoutSnapshot(): LayoutSnapshot {
  return {
    videoRect: null,
    lyricsRect: null,
    viewportWidth: Math.max(1, window.innerWidth),
    viewportHeight: Math.max(1, window.innerHeight),
    dpr: Math.max(1, window.devicePixelRatio || 1),
  };
}

export function createFrameScratch(
  lines: IndexedLine[],
  light: ViewportLightState,
  fallback: LayoutSnapshot,
  qualityTier: TheaterTierName,
  reducedMotion: boolean,
): ViewportFxFrame {
  return {
    lines,
    activeIndices: EMPTY_ACTIVE_INDICES,
    currentTime: 0,
    light,
    videoRect: null,
    activeVideoRect: null,
    lyricsRect: null,
    viewportWidth: fallback.viewportWidth,
    viewportHeight: fallback.viewportHeight,
    dpr: fallback.dpr,
    qualityTier,
    reducedMotion,
  };
}

export function populateFrameScratch(
  frame: ViewportFxFrame,
  lines: IndexedLine[],
  activeIndices: Set<number>,
  currentTime: number,
  layout: LayoutSnapshot,
  qualityTier: TheaterTierName,
  reducedMotion: boolean,
  videoMeta?: TheaterVideoMeta | null,
  activeRectScratch?: LayoutRect,
): void {
  frame.lines = lines;
  frame.activeIndices = activeIndices;
  frame.currentTime = currentTime;
  frame.videoRect = layout.videoRect;
  frame.activeVideoRect = computeActiveVideoRect(layout.videoRect, videoMeta, activeRectScratch);
  frame.lyricsRect = layout.lyricsRect;
  frame.viewportWidth = layout.viewportWidth;
  frame.viewportHeight = layout.viewportHeight;
  frame.dpr = layout.dpr;
  frame.qualityTier = qualityTier;
  frame.reducedMotion = reducedMotion;
}
