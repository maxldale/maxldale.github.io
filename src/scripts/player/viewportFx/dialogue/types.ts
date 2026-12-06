import type { ViewportFxLayer } from '../types';

export interface DialogueFxMaskFill {
  kind: 'solid' | 'gradient';
  color: string;
  colorEnd?: string;
  featherPx?: number;
}

export interface DialogueFxCue {
  id: string;
  start: number;
  end: number;
  x: number;
  y: number;
  w: number;
  h: number;
  mode: 'maskReplace' | 'callout';
  text: string;
  speaker?: string;
  accentRgb?: [number, number, number];
  maskFill?: DialogueFxMaskFill;
  style?: 'comic' | 'kinetic' | 'shadowPop';
  effect?: 'pop' | 'shake' | 'tilt3d' | 'float' | 'slam';
  tiltDeg?: { x: number; y: number; z?: number };
  breakout?: boolean;
  shadowDepth?: number;
}

export interface TheaterDialogueFxManifest {
  cues: DialogueFxCue[];
}

export interface DialogueOverlayFxLayer extends ViewportFxLayer {
  setCues: (cues: readonly DialogueFxCue[]) => void;
}

export interface ActiveCueNodes {
  cue: DialogueFxCue;
  maskEl: HTMLDivElement | null;
  cardEl: HTMLDivElement;
  lastKey: string;
}

export interface KineticMotionState {
  opacity: number;
  scale: number;
  tx: number;
  ty: number;
  rx: number;
  ry: number;
  rz: number;
}
