import type { IndexedLine } from '../syncTypes';
import { type CanvasVideoRect, getVideoRectInCanvas } from './canvasUtils';
import { renderSmokeFrame } from './smoke/render';
import {
  buildSmokeCacheKey,
  createEmptySmokeSheetMap,
  disposeSmokeSheets,
  ensureSheetsForTracks,
  type SmokeSheetMap,
} from './smoke/sheets';
import { indexSmokeCues, probeLiveSmokeTracks } from './smoke/tracks';
import {
  resolveSmokeCanvasWidth,
  type SmokeCueTrack,
  type SmokeFxLayer,
} from './smoke/types';
import type { ViewportFxFrame, ViewportFxTargets } from './types';

export type {
  SmokeCueTrack,
  SmokeEmitterSpec,
  SmokeFxLayer,
  SmokeLayerKind,
  SmokeLayerName,
  SmokeSpace,
} from './smoke/types';

export function createSmokeFxLayer(
  targets: ViewportFxTargets,
  lines: IndexedLine[],
  customTracks?: SmokeCueTrack[],
): SmokeFxLayer {
  const canvas = targets.overlayEl?.querySelector<HTMLCanvasElement>('[data-viewport-fx-smoke]') ?? null;
  const ctx = canvas?.getContext('2d') ?? null;
  if (!canvas || !ctx) {
    return { update: () => {}, reset: () => {}, setCustomTracks: () => {}, destroy: () => {} };
  }

  const sheets: SmokeSheetMap = createEmptySmokeSheetMap();
  let tracks: SmokeCueTrack[] = customTracks && customTracks.length > 0 ? customTracks : indexSmokeCues(lines);
  const rectScratch: CanvasVideoRect = { vx: 0, vy: 0, rw: 0, rh: 0 };

  const inVideoBuffer = document.createElement('canvas');
  const inVideoCtx = inVideoBuffer.getContext('2d');
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let isActive = false;
  let lastKey = '';
  let lastSmokeDensity = 0;
  let lastExhaustDensity = 0;

  const setInactive = () => {
    lastSmokeDensity = 0;
    lastExhaustDensity = 0;
    if (!isActive) return;
    isActive = false;
    lastKey = '';
    canvas.removeAttribute('data-smoke-active');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const update = (frame: ViewportFxFrame) => {
    const { currentTime, light, videoRect, lyricsRect, viewportWidth, viewportHeight, dpr, qualityTier } = frame;
    const { anyLive, muzzleFlash } = probeLiveSmokeTracks(tracks, currentTime);
    light.muzzleFlash = Math.max(light.muzzleFlash, muzzleFlash);
    if (!anyLive) {
      setInactive();
      return;
    }

    const reduced = reducedMotionQuery.matches;
    // Potato-mode zero-WebP guarantee: never fetch sheets on lite or reduced motion
    ensureSheetsForTracks(sheets, tracks, qualityTier, reduced);

    const key = buildSmokeCacheKey(
      currentTime,
      light,
      muzzleFlash,
      sheets,
      videoRect,
      viewportWidth,
      qualityTier,
      reduced,
    );
    if (isActive && key === lastKey) {
      light.smokeDensity = Math.max(light.smokeDensity, lastSmokeDensity);
      light.exhaustDensity = Math.max(light.exhaustDensity, lastExhaustDensity);
      return;
    }
    lastKey = key;

    const vw = Math.max(1, viewportWidth);
    const vh = Math.max(1, viewportHeight);
    const cw = resolveSmokeCanvasWidth(vw, dpr, qualityTier);
    const ch = Math.max(1, Math.round((cw * vh) / vw));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = inVideoBuffer.width = cw;
      canvas.height = inVideoBuffer.height = ch;
    }

    const { smokeDensity, exhaustDensity } = renderSmokeFrame({
      ctx,
      inVideoBuffer,
      inVideoCtx,
      sheets,
      tracks,
      lyricsRect,
      rect: getVideoRectInCanvas(videoRect, vw, vh, cw, ch, rectScratch),
      vw,
      vh,
      cw,
      ch,
      currentTime,
      light,
      qualityTier,
      reduced,
    });
    lastSmokeDensity = smokeDensity;
    lastExhaustDensity = exhaustDensity;
    light.smokeDensity = Math.max(light.smokeDensity, smokeDensity);
    light.exhaustDensity = Math.max(light.exhaustDensity, exhaustDensity);

    if (!isActive) {
      isActive = true;
      canvas.dataset.smokeActive = 'true';
    }
  };

  return {
    update,
    reset: setInactive,
    setCustomTracks: (nextTracks: SmokeCueTrack[]) => {
      tracks = nextTracks;
      lastKey = '';
    },
    destroy: () => {
      setInactive();
      disposeSmokeSheets(sheets);
    },
  };
}
