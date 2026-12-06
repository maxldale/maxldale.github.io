import { clamp01 } from './math';
import type { PortalEdgeLight, PortalEdgeLightMap, PortalEdgeName, RgbTriplet } from './portalLightingFx';
import type { TheaterEdgeStopMap, TheaterLegibilityGuard, ThltBinaryTrack } from './theaterTypes';
import { boostChromaInto, resolveCutAlpha, sampleLampRangeInto } from './thltLamp';

const EDGES: readonly PortalEdgeName[] = ['top', 'right', 'bottom', 'left'];

export interface ThltSampleScratch {
  edges: Record<PortalEdgeName, PortalEdgeLight>;
  rgbEndPool: Record<PortalEdgeName, RgbTriplet>;
  result: Partial<PortalEdgeLightMap>;
  lampA: [number, number, number];
  lampB: [number, number, number];
}

export function createThltSampleScratch(): ThltSampleScratch {
  return {
    edges: {
      top: { rgb: [255, 255, 255], intensity: 0, reachScale: 0.92 },
      right: { rgb: [255, 255, 255], intensity: 0, reachScale: 0.92 },
      bottom: { rgb: [255, 255, 255], intensity: 0, reachScale: 0.92 },
      left: { rgb: [255, 255, 255], intensity: 0, reachScale: 0.92 },
    },
    rgbEndPool: {
      top: [255, 255, 255],
      right: [255, 255, 255],
      bottom: [255, 255, 255],
      left: [255, 255, 255],
    },
    result: {},
    lampA: [0, 0, 0],
    lampB: [0, 0, 0],
  };
}

const DEFAULT_SCRATCH = createThltSampleScratch();

function buildEdgeLightInto(
  scratch: ThltSampleScratch,
  edge: PortalEdgeName,
  data: Uint8Array,
  o0: number,
  o1: number,
  alpha: number,
  indices: readonly number[],
  cap: number,
): PortalEdgeLight | null {
  if (indices.length === 0) return null;
  const split = indices.length >= 2 ? Math.ceil(indices.length / 2) : indices.length;
  const c1 = sampleLampRangeInto(scratch.lampA, data, o0, o1, alpha, indices, 0, split);
  const hasEnd = indices.length >= 2;
  const c2 = hasEnd
    ? sampleLampRangeInto(scratch.lampB, data, o0, o1, alpha, indices, split, indices.length)
    : c1;

  const ar = (c1[0] + c2[0]) * 0.5;
  const ag = (c1[1] + c2[1]) * 0.5;
  const ab = (c1[2] + c2[2]) * 0.5;
  const luma = (0.2126 * ar + 0.7152 * ag + 0.0722 * ab) / 255;
  const chroma = (Math.max(ar, ag, ab) - Math.min(ar, ag, ab)) / 255;
  if (luma < 0.045 && chroma < 0.06) return null;

  const intensity = Math.min(cap, clamp01(Math.pow(luma, 0.85) * 0.58 + chroma * 0.34));
  if (intensity <= 0.012) return null;

  const target = scratch.edges[edge];
  boostChromaInto(target.rgb, c1[0], c1[1], c1[2]);
  if (hasEnd) {
    target.rgbEnd = boostChromaInto(scratch.rgbEndPool[edge], c2[0], c2[1], c2[2]);
  } else {
    target.rgbEnd = undefined;
  }
  target.intensity = intensity;
  target.reachScale = 0.92;
  return target;
}

export function sampleThltEdgeLights(
  track: ThltBinaryTrack,
  edgeMapping: Record<PortalEdgeName, TheaterEdgeStopMap>,
  shotCuts: readonly number[],
  guard: TheaterLegibilityGuard,
  currentTime: number,
  isStackedMobile = false,
  scratch: ThltSampleScratch = DEFAULT_SCRATCH,
): Partial<PortalEdgeLightMap> | null {
  if (currentTime < 0) return null;
  const pos = Math.max(0, Math.min(track.frameCount - 1, currentTime * track.fps));
  const i0 = Math.floor(pos);
  const i1 = Math.min(track.frameCount - 1, i0 + 1);
  const alpha = resolveCutAlpha(currentTime, i0 / track.fps, i1 / track.fps, pos - i0, shotCuts);

  const o0 = i0 * track.frameStride;
  const o1 = i1 * track.frameStride;
  const cappedEdge: PortalEdgeName = isStackedMobile ? 'bottom' : guard.lyricsColumnSide;
  const result = scratch.result;
  let anyLit = false;

  for (const edge of EDGES) {
    const cap = edge === cappedEdge ? guard.rightEdgeSpillCap : 0.78;
    const sampled = buildEdgeLightInto(
      scratch,
      edge,
      track.data,
      o0,
      o1,
      alpha,
      edgeMapping[edge]?.indices ?? [],
      cap,
    );
    if (sampled) {
      result[edge] = sampled;
      anyLit = true;
    } else {
      result[edge] = undefined;
    }
  }
  return anyLit ? result : null;
}
