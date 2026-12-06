import type { TheaterTierName } from '../theaterTypes';
import type { LayoutRect, ViewportLightState } from '../types';
import {
  HQ_SHEET_COLS,
  HQ_SHEET_FRAMES,
  HQ_SHEET_ROWS,
  SHEET_COLS,
  SHEET_FRAMES,
  SHEET_ROWS,
  type SmokeCueTrack,
  type SmokeLayerName,
} from './types';

export interface SmokeSheetResource {
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  cols: number;
  rows: number;
  totalFrames: number;
  ready: boolean;
  hqRequested: boolean;
  hqLoaded: boolean;
  disposed: boolean;
}

export type SmokeSheetMap = Record<SmokeLayerName, SmokeSheetResource | null>;

const STANDARD_SHEET_URLS: Record<SmokeLayerName, string> = {
  volume: '/fx/smoke-volume-sheet.webp',
  wisps: '/fx/smoke-wisps-sheet.webp',
  gun: '/fx/gunsmoke-sheet.webp',
  exhaust: '/fx/exhaust-sheet.webp',
};

const HQ_SHEET_URLS: Record<SmokeLayerName, string> = {
  volume: '/fx/smoke-volume-sheet-hq.webp',
  wisps: '/fx/smoke-wisps-sheet-hq.webp',
  gun: '/fx/gunsmoke-sheet-hq.webp',
  exhaust: '/fx/exhaust-sheet-hq.webp',
};

const ALL_LAYERS: readonly SmokeLayerName[] = ['volume', 'wisps', 'gun', 'exhaust'];

export function createEmptySmokeSheetMap(): SmokeSheetMap {
  return { volume: null, wisps: null, gun: null, exhaust: null };
}

export function buildSmokeCacheKey(
  currentTime: number,
  light: ViewportLightState,
  muzzleFlash: number,
  sheets: SmokeSheetMap,
  videoRect: LayoutRect | null,
  viewportWidth: number,
  qualityTier: TheaterTierName,
  reduced: boolean,
): string {
  const lightSig = `${light.policeLevel.toFixed(2)}|${light.policeRed.toFixed(1)}|${light.policeBlue.toFixed(1)}|${muzzleFlash.toFixed(2)}`;
  const readySig = `${sheets.volume?.ready ? (sheets.volume.hqLoaded ? 2 : 1) : 0}${sheets.wisps?.ready ? (sheets.wisps.hqLoaded ? 2 : 1) : 0}${sheets.gun?.ready ? (sheets.gun.hqLoaded ? 2 : 1) : 0}${sheets.exhaust?.ready ? (sheets.exhaust.hqLoaded ? 2 : 1) : 0}`;
  const rectTop = videoRect ? Math.round(videoRect.top) : 0;
  const rectLeft = videoRect ? Math.round(videoRect.left) : 0;
  const rectW = videoRect ? Math.round(videoRect.width) : 0;
  return `${Math.round(currentTime * 30)}|${lightSig}|${readySig}|${rectLeft},${rectTop},${rectW}|${viewportWidth}|${qualityTier}|${reduced ? 1 : 0}`;
}

function finalizeDecodedImage(
  res: SmokeSheetResource,
  img: HTMLImageElement,
  cols: number,
  rows: number,
  totalFrames: number,
  hqLoaded: boolean,
): void {
  if (res.disposed || img.naturalWidth === 0 || img.naturalHeight === 0) return;

  const commitElement = () => {
    if (res.disposed) return;
    res.source = img;
    res.width = img.naturalWidth;
    res.height = img.naturalHeight;
    res.cols = cols;
    res.rows = rows;
    res.totalFrames = totalFrames;
    res.hqLoaded = hqLoaded;
    res.ready = true;
  };

  if (typeof createImageBitmap === 'function') {
    void createImageBitmap(img)
      .then((bitmap) => {
        if (res.disposed) {
          bitmap.close();
          return;
        }
        if (typeof ImageBitmap !== 'undefined' && res.source instanceof ImageBitmap) {
          res.source.close();
        }
        res.source = bitmap;
        res.width = bitmap.width;
        res.height = bitmap.height;
        res.cols = cols;
        res.rows = rows;
        res.totalFrames = totalFrames;
        res.hqLoaded = hqLoaded;
        res.ready = true;
      })
      .catch(commitElement);
  } else {
    commitElement();
  }
}

function loadFlipbook(layer: SmokeLayerName, wantHq: boolean): SmokeSheetResource {
  const img = new Image();
  img.decoding = 'async';
  const res: SmokeSheetResource = {
    source: img,
    width: 0,
    height: 0,
    cols: wantHq ? HQ_SHEET_COLS : SHEET_COLS,
    rows: wantHq ? HQ_SHEET_ROWS : SHEET_ROWS,
    totalFrames: wantHq ? HQ_SHEET_FRAMES : SHEET_FRAMES,
    ready: false,
    hqRequested: wantHq,
    hqLoaded: false,
    disposed: false,
  };

  let loadingHq = wantHq;
  let fellBack = false;

  img.onload = () => {
    const cols = loadingHq ? HQ_SHEET_COLS : SHEET_COLS;
    const rows = loadingHq ? HQ_SHEET_ROWS : SHEET_ROWS;
    const totalFrames = loadingHq ? HQ_SHEET_FRAMES : SHEET_FRAMES;
    finalizeDecodedImage(res, img, cols, rows, totalFrames, loadingHq);
  };

  img.onerror = () => {
    if (res.disposed) return;
    if (loadingHq && !fellBack) {
      fellBack = true;
      loadingHq = false;
      img.src = STANDARD_SHEET_URLS[layer];
    }
  };

  img.src = wantHq ? HQ_SHEET_URLS[layer] : STANDARD_SHEET_URLS[layer];
  if (img.complete && img.naturalWidth > 0) {
    const cols = loadingHq ? HQ_SHEET_COLS : SHEET_COLS;
    const rows = loadingHq ? HQ_SHEET_ROWS : SHEET_ROWS;
    const totalFrames = loadingHq ? HQ_SHEET_FRAMES : SHEET_FRAMES;
    finalizeDecodedImage(res, img, cols, rows, totalFrames, loadingHq);
  }

  return res;
}

function upgradeExistingSheetToHq(res: SmokeSheetResource, layer: SmokeLayerName): void {
  if (res.hqRequested || res.disposed) return;
  res.hqRequested = true;
  const hqImg = new Image();
  hqImg.decoding = 'async';
  hqImg.onload = () => {
    finalizeDecodedImage(res, hqImg, HQ_SHEET_COLS, HQ_SHEET_ROWS, HQ_SHEET_FRAMES, true);
  };
  hqImg.src = HQ_SHEET_URLS[layer];
}

export function ensureSheetsForTracks(
  sheets: SmokeSheetMap,
  tracks: readonly SmokeCueTrack[],
  qualityTier: TheaterTierName,
  reducedMotion: boolean,
): void {
  if (qualityTier === 'lite' || reducedMotion) return;
  const wantHq = qualityTier === 'high' || qualityTier === 'ultra';

  for (const track of tracks) {
    for (const em of track.emitters) {
      const existing = sheets[em.layer];
      if (!existing) {
        sheets[em.layer] = loadFlipbook(em.layer, wantHq);
      } else if (wantHq && !existing.hqRequested) {
        upgradeExistingSheetToHq(existing, em.layer);
      }
    }
  }
}

export function disposeSmokeSheets(sheets: SmokeSheetMap): void {
  for (const layer of ALL_LAYERS) {
    const res = sheets[layer];
    if (!res) continue;
    res.disposed = true;
    if (typeof ImageBitmap !== 'undefined' && res.source instanceof ImageBitmap) {
      res.source.close();
    }
    sheets[layer] = null;
  }
}

export function drawFlipbookFrame(
  ctx: CanvasRenderingContext2D,
  sheet: SmokeSheetResource,
  frameIdx: number,
  size: number,
  anchorY: number,
  alpha: number,
): void {
  if (alpha <= 0.003 || !sheet.ready || sheet.width === 0 || sheet.height === 0) return;
  const clampedIdx = Math.max(0, Math.min(sheet.totalFrames - 1, frameIdx));
  const tileW = sheet.width / sheet.cols;
  const tileH = sheet.height / sheet.rows;
  const col = clampedIdx % sheet.cols;
  const row = Math.floor(clampedIdx / sheet.cols);
  ctx.globalAlpha = alpha;
  ctx.drawImage(sheet.source, col * tileW, row * tileH, tileW, tileH, -size * 0.5, -size * anchorY, size, size);
}
