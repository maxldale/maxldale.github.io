import type { TheaterDialogueFxManifest } from './dialogue/types';
import type { PortalEdgeLightMap, PortalEdgeName, RgbTriplet } from './portal/types';
import type { SmokeCueTrack } from './smoke/types';

export type { DialogueFxCue, DialogueFxMaskFill, TheaterDialogueFxManifest } from './dialogue/types';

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

export interface TheaterVideoCropBox { top?: number; bottom?: number; left?: number; right?: number; }

export interface TheaterVideoMeta {
  width?: number;
  height?: number;
  nativeFps?: number;
  cropBox?: TheaterVideoCropBox;
  shotCount?: number;
}

export interface TheaterManifest {
  schemaVersion: string;
  bundleVersion: string;
  slug: string;
  youtubeId: string;
  duration: number;
  video?: TheaterVideoMeta;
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
    cues?: Array<{ id: string; kind?: string; provenance?: { source?: string; confidence?: number } }>;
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
  videoMeta?: TheaterVideoMeta;
  smokeTracks: SmokeCueTrack[];
  rayBursts: TheaterRayBurst[];
  dialogueFx?: TheaterDialogueFxManifest;
  sampleEdgeLights: (
    currentTime: number,
    isStackedMobile?: boolean,
  ) => Partial<PortalEdgeLightMap> | null;
}
