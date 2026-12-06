import type { IndexedLine } from '../syncTypes';
import { getVideoRectInCanvas } from './canvasUtils';
import { renderSmokeFrame } from './smoke/render';
import { buildSmokeCacheKey, ensureSheetsForTracks, type SmokeSheetMap } from './smoke/sheets';
import { indexSmokeCues, probeLiveSmokeTracks } from './smoke/tracks';
import { MAX_CANVAS_WIDTH, type SmokeCueTrack, type SmokeFxLayer } from './smoke/types';
import type { ViewportFxFrame, ViewportFxTargets } from './types';

export type {
  SmokeCueTrack,
  SmokeEmitterSpec,
  SmokeFxLayer,
  SmokeLayerKind,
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
    return { update: () => {}, reset: () => {}, setCustomTracks: () => {} };
  }

  const { videoContainer } = targets;
  const playerRoot = targets.overlayEl?.closest<HTMLElement>('[data-synced-player]') ?? null;
  const lyricsEl = playerRoot?.querySelector<HTMLElement>('[data-lyrics-container], [data-lyrics-flow]') ?? null;
  const sheets: SmokeSheetMap = { volume: null, wisps: null, gun: null };
  let tracks: SmokeCueTrack[] = customTracks && customTracks.length > 0 ? customTracks : indexSmokeCues(lines);
  ensureSheetsForTracks(sheets, tracks);

  const inVideoBuffer = document.createElement('canvas');
  const inVideoCtx = inVideoBuffer.getContext('2d');
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let isActive = false;
  let lastKey = '';
  let lastSmokeDensity = 0;

  const setInactive = () => {
    lastSmokeDensity = 0;
    if (!isActive) return;
    isActive = false;
    lastKey = '';
    canvas.removeAttribute('data-smoke-active');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const update = ({ currentTime, light }: ViewportFxFrame) => {
    const { anyLive, muzzleFlash } = probeLiveSmokeTracks(tracks, currentTime);
    light.muzzleFlash = Math.max(light.muzzleFlash, muzzleFlash);
    if (!anyLive) {
      setInactive();
      return;
    }

    const key = buildSmokeCacheKey(currentTime, light, muzzleFlash, sheets, videoContainer);
    if (isActive && key === lastKey) {
      light.smokeDensity = Math.max(light.smokeDensity, lastSmokeDensity);
      return;
    }
    lastKey = key;

    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const cw = Math.min(MAX_CANVAS_WIDTH, Math.round(vw * 0.62));
    const ch = Math.max(1, Math.round((cw * vh) / vw));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = inVideoBuffer.width = cw;
      canvas.height = inVideoBuffer.height = ch;
    }

    const smokeDensity = renderSmokeFrame({
      ctx, inVideoBuffer, inVideoCtx, sheets, tracks, lyricsEl,
      rect: getVideoRectInCanvas(videoContainer, vw, vh, cw, ch),
      vw, vh, cw, ch, currentTime, light, reduced: reducedMotionQuery.matches,
    });
    lastSmokeDensity = smokeDensity;
    light.smokeDensity = Math.max(light.smokeDensity, smokeDensity);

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
      ensureSheetsForTracks(sheets, tracks);
      lastKey = '';
    },
  };
}
