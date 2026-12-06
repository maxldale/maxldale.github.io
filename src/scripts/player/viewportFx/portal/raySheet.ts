import {
  disposeFlipbookSheet, type FlipbookSheetResource, type FlipbookSheetSpec,
  loadFlipbookSheet, upgradeFlipbookSheetToHq,
} from '../flipbookSheet';
import { clamp01 } from '../math';
import type { TheaterTierName } from '../theaterTypes';
import { resolveRayScratchSize } from './types';

export const RAY_SHEET_URL = '/fx/portal-rays-sheet.webp';
export const RAY_SHEET_HQ_URL = '/fx/portal-rays-sheet-hq.webp';
export const RAY_SCRATCH_SIZE = 256;
export const RAY_SHEET_COLS = 4;
export const RAY_SHEET_ROWS = 4;
export const RAY_SHEET_FRAMES = RAY_SHEET_COLS * RAY_SHEET_ROWS;
export const RAY_SHEET_HQ_COLS = 5;
export const RAY_SHEET_HQ_ROWS = 5;
export const RAY_SHEET_HQ_FRAMES = RAY_SHEET_HQ_COLS * RAY_SHEET_HQ_ROWS;

const RAY_SHEET_SPEC: FlipbookSheetSpec = {
  standardUrl: RAY_SHEET_URL,
  hqUrl: RAY_SHEET_HQ_URL,
  standardGrid: { cols: RAY_SHEET_COLS, rows: RAY_SHEET_ROWS, totalFrames: RAY_SHEET_FRAMES },
  hqGrid: { cols: RAY_SHEET_HQ_COLS, rows: RAY_SHEET_HQ_ROWS, totalFrames: RAY_SHEET_HQ_FRAMES },
};

export type RaySheetResource = FlipbookSheetResource;
export interface RayScratchBuffer { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D | null; }
export interface PortalRayResources { sheet: RaySheetResource | null; scratch: RayScratchBuffer | null; }

export const loadRaySheet = (wantHq = false): RaySheetResource => loadFlipbookSheet(RAY_SHEET_SPEC, wantHq);
export const upgradeRaySheetToHq = (res: RaySheetResource): void => upgradeFlipbookSheetToHq(res, RAY_SHEET_SPEC);
export const disposeRaySheet = (res: RaySheetResource | null): void => disposeFlipbookSheet(res);

export function createRayScratchBuffer(initialSize = RAY_SCRATCH_SIZE): RayScratchBuffer {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = initialSize;
  return { canvas, ctx: canvas.getContext('2d') };
}

export function ensurePortalRayResources(
  resources: PortalRayResources,
  qualityTier: TheaterTierName,
  reducedMotion: boolean,
  hasCanvas: boolean,
  hasRayDemand: boolean,
): void {
  if (!hasCanvas || qualityTier === 'lite' || reducedMotion || !hasRayDemand) return;
  const wantHq = qualityTier === 'high' || qualityTier === 'ultra';
  if (!resources.sheet) resources.sheet = loadRaySheet(wantHq);
  else if (wantHq && !resources.sheet.hqRequested) upgradeRaySheetToHq(resources.sheet);

  const scratchSize = resolveRayScratchSize(qualityTier);
  if (scratchSize <= 0) return;
  if (!resources.scratch) {
    resources.scratch = createRayScratchBuffer(scratchSize);
  } else if (resources.scratch.canvas.width !== scratchSize || resources.scratch.canvas.height !== scratchSize) {
    resources.scratch.canvas.width = resources.scratch.canvas.height = scratchSize;
  }
}

export function drawRayTile(
  ctx: CanvasRenderingContext2D, sheet: RaySheetResource,
  frameIdx: number, alpha: number, flipX: boolean, scratchSize: number,
): void {
  if (!sheet.ready || alpha <= 0.003 || sheet.width === 0 || sheet.height === 0) return;
  const tileW = sheet.width / sheet.cols;
  const tileH = sheet.height / sheet.rows;
  const idx = ((frameIdx % sheet.totalFrames) + sheet.totalFrames) % sheet.totalFrames;
  const col = idx % sheet.cols;
  const row = Math.floor(idx / sheet.cols);
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  if (flipX) { ctx.translate(scratchSize, 0); ctx.scale(-1, 1); }
  ctx.drawImage(sheet.source, col * tileW, row * tileH, tileW, tileH, 0, 0, scratchSize, scratchSize);
  ctx.restore();
}
