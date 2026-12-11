import type { TheaterTierName } from '../theaterTypes';
import type { ViewportFxLayer } from '../types';

export type SmokeSpace = 'inVideo' | 'escape' | 'crossBorder';
export type SmokeLayerName = 'volume' | 'wisps' | 'gun' | 'exhaust';
export type SmokeLayerKind = SmokeLayerName;

/** Video-grounded smoke plume emitter in normalized [data-video-container] coordinates (0..1). */
export interface SmokeEmitterSpec {
  id?: string;
  x: number;
  y: number;
  space: SmokeSpace;
  layer: SmokeLayerName;
  birth: number;
  life: number;
  driftX: number;
  driftY: number;
  startScale: number;
  endScale: number;
  tilt: number;
  spin: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  flipX: boolean;
  frameStart: number;
  frameEnd: number;
  peakAlpha: number;
}

export interface SmokeCueTrack {
  id?: string;
  kind: 'smoke' | 'gunSmoke' | 'carSmoke';
  start: number;
  end: number;
  until: number;
  hits: number[];
  emitters: SmokeEmitterSpec[];
}

export interface SmokeFxLayer extends ViewportFxLayer {
  setCustomTracks: (tracks: SmokeCueTrack[]) => void;
  prewarm: (qualityTier: TheaterTierName, reducedMotion: boolean) => void;
}

export interface SmokeTierTuning {
  opacityScale: number;
  sizeScale: number;
  densityMult: number;
  echoPuff: boolean;
}

export const SMOKE_TIER_TUNING: Record<TheaterTierName, SmokeTierTuning> = {
  lite: { opacityScale: 0.85, sizeScale: 1.0, densityMult: 0.42, echoPuff: false },
  standard: { opacityScale: 1.0, sizeScale: 1.0, densityMult: 0.42, echoPuff: false },
  high: { opacityScale: 1.25, sizeScale: 1.08, densityMult: 0.62, echoPuff: false },
  ultra: { opacityScale: 1.45, sizeScale: 1.16, densityMult: 0.62, echoPuff: true },
};

export function resolveSmokeCanvasWidth(vw: number, dpr: number, tier: TheaterTierName): number {
  switch (tier) {
    case 'lite':
      return Math.min(480, Math.max(1, Math.round(vw * 0.42)));
    case 'standard':
      return Math.min(960, Math.max(1, Math.round(vw * 0.62)));
    case 'high':
      return Math.min(1440, Math.max(1, Math.round(vw * Math.min(dpr, 1.35) * 0.78)));
    case 'ultra':
      return Math.min(1920, Math.max(1, Math.round(vw * Math.min(dpr, 1.5) * 0.92)));
  }
}

export const SHEET_COLS = 4;
export const SHEET_ROWS = 4;
export const SHEET_FRAMES = SHEET_COLS * SHEET_ROWS;
export const HQ_SHEET_COLS = 5;
export const HQ_SHEET_ROWS = 5;
export const HQ_SHEET_FRAMES = HQ_SHEET_COLS * HQ_SHEET_ROWS;
export const MAX_CANVAS_WIDTH = 960;
export const CAR_SMOKE_TAIL_SEC = 10.5;
export const CAR_EXHAUST_TAIL_SEC = 11.5;
export const GUN_SMOKE_TAIL_SEC = 10.0;
export const LONG_GUN_SMOKE_TAIL_SEC = 13.2;
