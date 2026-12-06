import type { ViewportLightState } from '../types';
import { SHEET_COLS, SHEET_ROWS, type SmokeCueTrack, type SmokeLayerKind } from './types';

export type SmokeSheetMap = Record<SmokeLayerKind, HTMLImageElement | null>;

export function buildSmokeCacheKey(
  currentTime: number,
  light: ViewportLightState,
  muzzleFlash: number,
  sheets: SmokeSheetMap,
  videoContainer: HTMLElement | null,
): string {
  const lightSig = `${light.policeLevel.toFixed(2)}|${light.policeRed.toFixed(1)}|${light.policeBlue.toFixed(1)}|${muzzleFlash.toFixed(2)}`;
  const readySig = `${sheets.volume?.complete ? 1 : 0}${sheets.wisps?.complete ? 1 : 0}${sheets.gun?.complete ? 1 : 0}`;
  const rectTop = videoContainer ? Math.round(videoContainer.getBoundingClientRect().top) : 0;
  return `${Math.round(currentTime * 30)}|${lightSig}|${readySig}|${rectTop}|${window.innerWidth}`;
}

const SHEET_URLS: Record<SmokeLayerKind, string> = {
  volume: '/fx/smoke-volume-sheet.webp',
  wisps: '/fx/smoke-wisps-sheet.webp',
  gun: '/fx/gunsmoke-sheet.webp',
};

function loadFlipbook(src: string): HTMLImageElement {
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  return img;
}

export function ensureSheetsForTracks(sheets: SmokeSheetMap, tracks: SmokeCueTrack[]): void {
  for (const track of tracks) {
    for (const em of track.emitters) {
      if (!sheets[em.layer]) sheets[em.layer] = loadFlipbook(SHEET_URLS[em.layer]);
    }
  }
}

export function drawFlipbookFrame(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLImageElement,
  frameIdx: number,
  size: number,
  anchorY: number,
  alpha: number,
): void {
  if (alpha <= 0.003 || !sheet.complete || sheet.naturalWidth === 0) return;
  const tileW = sheet.naturalWidth / SHEET_COLS;
  const tileH = sheet.naturalHeight / SHEET_ROWS;
  const col = frameIdx % SHEET_COLS;
  const row = Math.floor(frameIdx / SHEET_COLS);
  ctx.globalAlpha = alpha;
  ctx.drawImage(sheet, col * tileW, row * tileH, tileW, tileH, -size * 0.5, -size * anchorY, size, size);
}
