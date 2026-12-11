import {
  disposeFlipbookSheet, type FlipbookGrid, type FlipbookSheetResource,
  type FlipbookSheetSpec, loadFlipbookSheet, upgradeFlipbookSheetToHq,
} from '../flipbookSheet';
import type { TheaterTierName } from '../theaterTypes';
import type { LayoutRect, ViewportLightState } from '../types';
import {
  HQ_SHEET_COLS, HQ_SHEET_FRAMES, HQ_SHEET_ROWS,
  SHEET_COLS, SHEET_FRAMES, SHEET_ROWS, type SmokeCueTrack, type SmokeLayerName,
} from './types';

export type SmokeSheetResource = FlipbookSheetResource;
export type SmokeSheetMap = Record<SmokeLayerName, SmokeSheetResource | null>;

const STANDARD_GRID: FlipbookGrid = { cols: SHEET_COLS, rows: SHEET_ROWS, totalFrames: SHEET_FRAMES };
const HQ_GRID: FlipbookGrid = { cols: HQ_SHEET_COLS, rows: HQ_SHEET_ROWS, totalFrames: HQ_SHEET_FRAMES };

const SHEET_SPECS: Record<SmokeLayerName, FlipbookSheetSpec> = {
  volume: { standardUrl: '/fx/smoke-volume-sheet.webp', hqUrl: '/fx/smoke-volume-sheet-hq.webp', standardGrid: STANDARD_GRID, hqGrid: HQ_GRID },
  wisps: { standardUrl: '/fx/smoke-wisps-sheet.webp', hqUrl: '/fx/smoke-wisps-sheet-hq.webp', standardGrid: STANDARD_GRID, hqGrid: HQ_GRID },
  gun: { standardUrl: '/fx/gunsmoke-sheet.webp', hqUrl: '/fx/gunsmoke-sheet-hq.webp', standardGrid: STANDARD_GRID, hqGrid: HQ_GRID },
  exhaust: { standardUrl: '/fx/exhaust-sheet.webp', hqUrl: '/fx/exhaust-sheet-hq.webp', standardGrid: STANDARD_GRID, hqGrid: HQ_GRID },
};

const ALL_LAYERS: readonly SmokeLayerName[] = ['volume', 'wisps', 'gun', 'exhaust'];

export function createEmptySmokeSheetMap(): SmokeSheetMap {
  return { volume: null, wisps: null, gun: null, exhaust: null };
}

export function buildSmokeCacheKey(
  currentTime: number, light: ViewportLightState, muzzleFlash: number, sheets: SmokeSheetMap,
  videoRect: LayoutRect | null, viewportWidth: number, qualityTier: TheaterTierName, reduced: boolean,
): string {
  const lightSig = `${light.policeLevel.toFixed(2)}|${light.policeRed.toFixed(1)}|${light.policeBlue.toFixed(1)}|${muzzleFlash.toFixed(2)}`;
  const readySig = `${sheets.volume?.ready ? (sheets.volume.hqLoaded ? 2 : 1) : 0}${sheets.wisps?.ready ? (sheets.wisps.hqLoaded ? 2 : 1) : 0}${sheets.gun?.ready ? (sheets.gun.hqLoaded ? 2 : 1) : 0}${sheets.exhaust?.ready ? (sheets.exhaust.hqLoaded ? 2 : 1) : 0}`;
  const rectSig = videoRect
    ? `${Math.round(videoRect.left)},${Math.round(videoRect.top)},${Math.round(videoRect.width)},${Math.round(videoRect.height)}`
    : '0,0,0,0';
  return `${Math.round(currentTime * 30)}|${lightSig}|${readySig}|${rectSig}|${viewportWidth}|${qualityTier}|${reduced ? 1 : 0}`;
}

export function ensureSheetsForTracks(
  sheets: SmokeSheetMap, tracks: readonly SmokeCueTrack[], qualityTier: TheaterTierName, reducedMotion: boolean,
): void {
  if (qualityTier === 'lite' || reducedMotion) return;
  const wantHq = qualityTier === 'high' || qualityTier === 'ultra';
  for (const track of tracks) {
    for (const em of track.emitters) {
      const existing = sheets[em.layer];
      if (!existing) sheets[em.layer] = loadFlipbookSheet(SHEET_SPECS[em.layer], wantHq);
      else if (wantHq && !existing.hqRequested) upgradeFlipbookSheetToHq(existing, SHEET_SPECS[em.layer]);
    }
  }
}

export function disposeSmokeSheets(sheets: SmokeSheetMap): void {
  for (const layer of ALL_LAYERS) {
    disposeFlipbookSheet(sheets[layer]);
    sheets[layer] = null;
  }
}

export function drawFlipbookFrame(
  ctx: CanvasRenderingContext2D, sheet: SmokeSheetResource,
  frameIdx: number, size: number, anchorY: number, alpha: number,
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
