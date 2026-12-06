import type { ViewportFxLayer } from '../types';

export type SmokeSpace = 'inVideo' | 'escape' | 'crossBorder';
export type SmokeLayerKind = 'volume' | 'wisps' | 'gun';

/** Video-grounded smoke plume emitter in normalized [data-video-container] coordinates (0..1). */
export interface SmokeEmitterSpec {
  id?: string;
  x: number;
  y: number;
  space: SmokeSpace;
  layer: SmokeLayerKind;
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
  kind: 'smoke' | 'gunSmoke';
  start: number;
  end: number;
  until: number;
  hits: number[];
  emitters: SmokeEmitterSpec[];
}

export interface SmokeFxLayer extends ViewportFxLayer {
  setCustomTracks: (tracks: SmokeCueTrack[]) => void;
}

export const SHEET_COLS = 4;
export const SHEET_ROWS = 4;
export const SHEET_FRAMES = SHEET_COLS * SHEET_ROWS;
export const MAX_CANVAS_WIDTH = 960;
export const CAR_SMOKE_TAIL_SEC = 10.5;
export const GUN_SMOKE_TAIL_SEC = 10.0;
export const LONG_GUN_SMOKE_TAIL_SEC = 13.2;
