import { clamp01 } from '../math';

export const RAY_SHEET_URL = '/fx/portal-rays-sheet.webp';
export const RAY_SCRATCH_SIZE = 256;
export const RAY_SHEET_COLS = 4;
export const RAY_SHEET_ROWS = 4;
export const RAY_SHEET_FRAMES = RAY_SHEET_COLS * RAY_SHEET_ROWS;

export interface RaySheetResource {
  img: HTMLImageElement;
  complete: boolean;
}

export function loadRaySheet(url: string): RaySheetResource {
  const img = new Image();
  img.decoding = 'async';
  const res: RaySheetResource = { img, complete: false };
  img.onload = () => {
    res.complete = img.naturalWidth > 0 && img.naturalHeight > 0;
  };
  img.src = url;
  if (img.complete && img.naturalWidth > 0) res.complete = true;
  return res;
}

export function createRayScratchBuffer(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
} {
  const canvas = document.createElement('canvas');
  canvas.width = RAY_SCRATCH_SIZE;
  canvas.height = RAY_SCRATCH_SIZE;
  return { canvas, ctx: canvas.getContext('2d') };
}

export function drawRayTile(
  ctx: CanvasRenderingContext2D,
  sheet: RaySheetResource,
  frameIdx: number,
  alpha: number,
  flipX: boolean,
): void {
  if (!sheet.complete || alpha <= 0.003) return;
  const tileW = sheet.img.naturalWidth / RAY_SHEET_COLS;
  const tileH = sheet.img.naturalHeight / RAY_SHEET_ROWS;
  const idx = ((frameIdx % RAY_SHEET_FRAMES) + RAY_SHEET_FRAMES) % RAY_SHEET_FRAMES;
  const col = idx % RAY_SHEET_COLS;
  const row = Math.floor(idx / RAY_SHEET_COLS);

  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  if (flipX) {
    ctx.translate(RAY_SCRATCH_SIZE, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(sheet.img, col * tileW, row * tileH, tileW, tileH, 0, 0, RAY_SCRATCH_SIZE, RAY_SCRATCH_SIZE);
  ctx.restore();
}
