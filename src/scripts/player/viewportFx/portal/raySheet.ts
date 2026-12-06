import { clamp01 } from '../math';

export const RAY_SHEET_URL = '/fx/portal-rays-sheet.webp';
export const RAY_SHEET_HQ_URL = '/fx/portal-rays-sheet-hq.webp';
export const RAY_SCRATCH_SIZE = 256;
export const RAY_SHEET_COLS = 4;
export const RAY_SHEET_ROWS = 4;
export const RAY_SHEET_FRAMES = RAY_SHEET_COLS * RAY_SHEET_ROWS;
export const RAY_SHEET_HQ_COLS = 5;
export const RAY_SHEET_HQ_ROWS = 5;
export const RAY_SHEET_HQ_FRAMES = RAY_SHEET_HQ_COLS * RAY_SHEET_HQ_ROWS;

export interface RaySheetResource {
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  cols: number;
  rows: number;
  totalFrames: number;
  complete: boolean;
  hqRequested: boolean;
  hqLoaded: boolean;
  disposed: boolean;
}

export interface RayScratchBuffer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
}

function finalizeRayImage(
  res: RaySheetResource,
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
    res.complete = true;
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
        res.complete = true;
      })
      .catch(commitElement);
  } else {
    commitElement();
  }
}

export function loadRaySheet(wantHq = false): RaySheetResource {
  const img = new Image();
  img.decoding = 'async';
  const res: RaySheetResource = {
    source: img,
    width: 0,
    height: 0,
    cols: wantHq ? RAY_SHEET_HQ_COLS : RAY_SHEET_COLS,
    rows: wantHq ? RAY_SHEET_HQ_ROWS : RAY_SHEET_ROWS,
    totalFrames: wantHq ? RAY_SHEET_HQ_FRAMES : RAY_SHEET_FRAMES,
    complete: false,
    hqRequested: wantHq,
    hqLoaded: false,
    disposed: false,
  };

  let loadingHq = wantHq;
  let fellBack = false;

  img.onload = () => {
    const cols = loadingHq ? RAY_SHEET_HQ_COLS : RAY_SHEET_COLS;
    const rows = loadingHq ? RAY_SHEET_HQ_ROWS : RAY_SHEET_ROWS;
    const totalFrames = loadingHq ? RAY_SHEET_HQ_FRAMES : RAY_SHEET_FRAMES;
    finalizeRayImage(res, img, cols, rows, totalFrames, loadingHq);
  };

  img.onerror = () => {
    if (res.disposed) return;
    if (loadingHq && !fellBack) {
      fellBack = true;
      loadingHq = false;
      img.src = RAY_SHEET_URL;
    }
  };

  img.src = wantHq ? RAY_SHEET_HQ_URL : RAY_SHEET_URL;
  if (img.complete && img.naturalWidth > 0) {
    const cols = loadingHq ? RAY_SHEET_HQ_COLS : RAY_SHEET_COLS;
    const rows = loadingHq ? RAY_SHEET_HQ_ROWS : RAY_SHEET_ROWS;
    const totalFrames = loadingHq ? RAY_SHEET_HQ_FRAMES : RAY_SHEET_FRAMES;
    finalizeRayImage(res, img, cols, rows, totalFrames, loadingHq);
  }
  return res;
}

export function upgradeRaySheetToHq(res: RaySheetResource): void {
  if (res.hqRequested || res.disposed) return;
  res.hqRequested = true;
  const hqImg = new Image();
  hqImg.decoding = 'async';
  hqImg.onload = () => {
    finalizeRayImage(res, hqImg, RAY_SHEET_HQ_COLS, RAY_SHEET_HQ_ROWS, RAY_SHEET_HQ_FRAMES, true);
  };
  hqImg.src = RAY_SHEET_HQ_URL;
}

export function disposeRaySheet(res: RaySheetResource | null): void {
  if (!res) return;
  res.disposed = true;
  if (typeof ImageBitmap !== 'undefined' && res.source instanceof ImageBitmap) {
    res.source.close();
  }
}

export function createRayScratchBuffer(initialSize = RAY_SCRATCH_SIZE): RayScratchBuffer {
  const canvas = document.createElement('canvas');
  canvas.width = initialSize;
  canvas.height = initialSize;
  return { canvas, ctx: canvas.getContext('2d') };
}

export function ensureRayScratchSize(scratch: RayScratchBuffer, size: number): void {
  if (size <= 0) return;
  if (scratch.canvas.width !== size || scratch.canvas.height !== size) {
    scratch.canvas.width = size;
    scratch.canvas.height = size;
  }
}

export function drawRayTile(
  ctx: CanvasRenderingContext2D,
  sheet: RaySheetResource,
  frameIdx: number,
  alpha: number,
  flipX: boolean,
  scratchSize: number,
): void {
  if (!sheet.complete || alpha <= 0.003 || sheet.width === 0 || sheet.height === 0) return;
  const tileW = sheet.width / sheet.cols;
  const tileH = sheet.height / sheet.rows;
  const total = sheet.totalFrames;
  const idx = ((frameIdx % total) + total) % total;
  const col = idx % sheet.cols;
  const row = Math.floor(idx / sheet.cols);

  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  if (flipX) {
    ctx.translate(scratchSize, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(sheet.source, col * tileW, row * tileH, tileW, tileH, 0, 0, scratchSize, scratchSize);
  ctx.restore();
}
