import type { TheaterRayBurst, TheaterTierName } from '../theaterTypes';
import type { ViewportFxFrame, ViewportFxLayer, ViewportLightState } from '../types';

export type PortalEdgeName = 'top' | 'right' | 'bottom' | 'left';
export type RgbTriplet = [number, number, number];

/** Directional edge light emitted by a single seam of the video viewport portal. */
export interface PortalEdgeLight {
  rgb: RgbTriplet;
  intensity: number;
  rgbEnd?: RgbTriplet;
  sweepRad?: number;
  reachScale?: number;
}

export type PortalEdgeLightMap = Record<PortalEdgeName, PortalEdgeLight>;

export interface PortalLightingFxOptions {
  sampleEdgeLights?: (frame: ViewportFxFrame) => Partial<PortalEdgeLightMap> | null | undefined;
  getRayBursts?: () => readonly TheaterRayBurst[];
}

export interface PortalLightingFxLayer extends ViewportFxLayer {
  prewarm: (qualityTier: TheaterTierName, reducedMotion: boolean, hasRayDemand: boolean) => void;
}

export type ViewportLightStateWithEdges = ViewportLightState & {
  edges?: Partial<PortalEdgeLightMap>;
};

export interface EdgeAnimationConfig {
  phaseOffset: number;
  fps: number;
  flipX: boolean;
  rot: number;
}

export const MAX_LIGHT_CANVAS_WIDTH = 768;
export const PORTAL_EDGES: readonly PortalEdgeName[] = ['top', 'right', 'bottom', 'left'];

export function resolvePortalCanvasWidth(vw: number, tier: TheaterTierName): number {
  switch (tier) {
    case 'lite':
      return 0;
    case 'standard':
      return Math.min(768, Math.max(1, Math.round(vw * 0.52)));
    case 'high':
      return Math.min(1024, Math.max(1, Math.round(vw * 0.65)));
    case 'ultra':
      return Math.min(1280, Math.max(1, Math.round(vw * 0.78)));
  }
}

export function resolveRayScratchSize(tier: TheaterTierName): number {
  switch (tier) {
    case 'lite':
      return 0;
    case 'standard':
      return 256;
    case 'high':
      return 384;
    case 'ultra':
      return 512;
  }
}

/** Per-edge temporal phase & flip offsets so no two edges mirror identical smoke shafts. */
export const EDGE_ANIMATION_CONFIG: Record<PortalEdgeName, EdgeAnimationConfig> = {
  top: { phaseOffset: 0.0, fps: 4.2, flipX: false, rot: 0 },
  right: { phaseOffset: 5.3, fps: 3.9, flipX: false, rot: Math.PI / 2 },
  bottom: { phaseOffset: 10.7, fps: 3.6, flipX: true, rot: Math.PI },
  left: { phaseOffset: 2.9, fps: 4.1, flipX: true, rot: -Math.PI / 2 },
};
