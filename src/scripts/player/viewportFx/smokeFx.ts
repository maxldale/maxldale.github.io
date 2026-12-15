/** Canvas smoke and exhaust overlay layer controller. */
import type { IndexedLine } from '../syncTypes';
import { getVideoRectInCanvas } from './canvasUtils';
import { renderSmokeFrame, type SmokeDensityScratch, type SmokeRenderBuffers } from './smoke/render';
import { buildSmokeCacheKey, createEmptySmokeSheetMap, disposeSmokeSheets, ensureSheetsForTracks } from './smoke/sheets';
import { indexSmokeCues, probeLiveSmokeTracks } from './smoke/tracks';
import { resolveSmokeCanvasWidth, type SmokeCueTrack, type SmokeFxLayer } from './smoke/types';
import type { ViewportFxFrame, ViewportFxTargets } from './types';

export type {
  SmokeCueTrack, SmokeEmitterSpec, SmokeFxLayer, SmokeLayerKind, SmokeLayerName, SmokeSpace,
} from './smoke/types';

export function createSmokeFxLayer(
  targets: ViewportFxTargets,
  lines: IndexedLine[],
  customTracks?: SmokeCueTrack[],
): SmokeFxLayer {
  const canvas = targets.overlayEl?.querySelector<HTMLCanvasElement>('[data-viewport-fx-smoke]') ?? null;
  const ctx = canvas?.getContext('2d') ?? null;
  if (!canvas || !ctx) {
    return { update: () => {}, reset: () => {}, setCustomTracks: () => {}, prewarm: () => {}, destroy: () => {} };
  }

  let tracks: SmokeCueTrack[] = customTracks && customTracks.length > 0 ? customTracks : indexSmokeCues(lines);
  const inVideoBuffer = document.createElement('canvas');
  const buffers: SmokeRenderBuffers = {
    ctx, inVideoBuffer, inVideoCtx: inVideoBuffer.getContext('2d'),
    sheets: createEmptySmokeSheetMap(), rect: { vx: 0, vy: 0, rw: 0, rh: 0 },
  };
  const densityScratch: SmokeDensityScratch = { smokeDensity: 0, exhaustDensity: 0 };
  let isActive = false;
  let lastKey = '';

  const setInactive = () => {
    densityScratch.smokeDensity = densityScratch.exhaustDensity = 0;
    if (!isActive) return;
    isActive = false;
    lastKey = '';
    canvas.removeAttribute('data-smoke-active');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const update = (frame: ViewportFxFrame) => {
    const { currentTime, light, activeVideoRect, videoRect, viewportWidth, viewportHeight, dpr, qualityTier, reducedMotion } = frame;
    const targetRect = activeVideoRect ?? videoRect;
    const { anyLive, muzzleFlash } = probeLiveSmokeTracks(tracks, currentTime);
    light.muzzleFlash = Math.max(light.muzzleFlash, muzzleFlash);
    if (!anyLive) { setInactive(); return; }

    // Potato-mode zero-WebP guarantee: never fetch sheets on lite or reduced motion
    ensureSheetsForTracks(buffers.sheets, tracks, qualityTier, reducedMotion);

    const key = buildSmokeCacheKey(
      currentTime, light, muzzleFlash, buffers.sheets, targetRect, viewportWidth, qualityTier, reducedMotion,
    );
    if (isActive && key === lastKey) {
      light.smokeDensity = Math.max(light.smokeDensity, densityScratch.smokeDensity);
      light.exhaustDensity = Math.max(light.exhaustDensity, densityScratch.exhaustDensity);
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

    getVideoRectInCanvas(targetRect, vw, vh, cw, ch, buffers.rect);
    renderSmokeFrame(buffers, tracks, frame, vw, vh, cw, ch, densityScratch);
    light.smokeDensity = Math.max(light.smokeDensity, densityScratch.smokeDensity);
    light.exhaustDensity = Math.max(light.exhaustDensity, densityScratch.exhaustDensity);
    if (!isActive) { isActive = true; canvas.dataset.smokeActive = 'true'; }
  };

  return {
    update,
    reset: setInactive,
    setCustomTracks: (nextTracks: SmokeCueTrack[]) => { tracks = nextTracks; lastKey = ''; },
    prewarm: (qualityTier, reducedMotion) => {
      if (tracks.length > 0) ensureSheetsForTracks(buffers.sheets, tracks, qualityTier, reducedMotion);
    },
    destroy: () => { setInactive(); disposeSmokeSheets(buffers.sheets); },
  };
}
