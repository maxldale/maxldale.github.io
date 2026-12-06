import type { PortalEdgeLightMap, PortalEdgeName, RgbTriplet } from './portalLightingFx';
import type { SmokeCueTrack } from './smokeFx';

export type TheaterTierName = 'lite' | 'standard' | 'high' | 'ultra';
export type TheaterTierOverride = 'auto' | TheaterTierName;

export interface TheaterTierDescriptor {
  url: string;
  format: 'THLT-v1';
  fps: number;
  frameCount: number;
  frameStride: number;
  headerBytes: number;
  perimeterCount: number;
  interiorGrid: { cols: number; rows: number };
  bytes: number;
}

export interface TheaterEdgeStopMap {
  indices: number[];
  direction: 'leftToRight' | 'topToBottom';
}

export interface TheaterLegibilityGuard {
  rightEdgeSpillCap: number;
  lyricsColumnSide: 'left' | 'right';
  cutSnapWindowMs: number;
}

export interface TheaterRayBurst {
  id: string;
  kind: string;
  start: number;
  peak: number;
  end: number;
  rgb: RgbTriplet;
  intensity: number;
  edge: PortalEdgeName;
  secondaryRgb?: RgbTriplet;
  secondaryEdge?: PortalEdgeName;
  modulationHz?: number;
  cutBoundaries?: number[];
  origin?: { x: number; y: number };
  angleDeg?: number;
  spreadDeg?: number;
}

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

export interface TheaterManifest {
  schemaVersion: string;
  bundleVersion: string;
  slug: string;
  youtubeId: string;
  duration: number;
  portalLighting: {
    binaryFormat: 'THLT-v1';
    defaultTier: TheaterTierName;
    tiers: Partial<Record<TheaterTierName, TheaterTierDescriptor>>;
    edgeStopMapping: Partial<Record<TheaterTierName, Record<PortalEdgeName, TheaterEdgeStopMap>>>;
    shotCuts: number[];
    legibilityGuard: TheaterLegibilityGuard;
    rayBursts?: TheaterRayBurst[];
  };
  smokeFx?: {
    tracks?: SmokeCueTrack[];
  };
  dialogueFx?: TheaterDialogueFxManifest;
}

export interface ThltBinaryTrack {
  fps: number;
  perimeterCount: number;
  gridCols: number;
  gridRows: number;
  scalarCount: number;
  frameStride: number;
  frameCount: number;
  data: Uint8Array;
}

export interface TheaterBundleRuntime {
  tier: TheaterTierName;
  manifest: TheaterManifest;
  smokeTracks: SmokeCueTrack[];
  rayBursts: TheaterRayBurst[];
  dialogueFx?: TheaterDialogueFxManifest;
  sampleEdgeLights: (
    currentTime: number,
    isStackedMobile?: boolean,
  ) => Partial<PortalEdgeLightMap> | null;
}
