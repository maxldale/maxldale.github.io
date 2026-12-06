import type { PortalEdgeLightMap, PortalEdgeName, RgbTriplet } from './portalLightingFx';
import type { SmokeCueTrack } from './smokeFx';

export type TheaterTierName = 'lite' | 'standard' | 'high';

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
    tiers: Record<TheaterTierName, TheaterTierDescriptor>;
    edgeStopMapping: Record<TheaterTierName, Record<PortalEdgeName, TheaterEdgeStopMap>>;
    shotCuts: number[];
    legibilityGuard: TheaterLegibilityGuard;
    rayBursts?: TheaterRayBurst[];
  };
  smokeFx?: {
    tracks?: SmokeCueTrack[];
  };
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
  sampleEdgeLights: (currentTime: number) => Partial<PortalEdgeLightMap> | null;
}
