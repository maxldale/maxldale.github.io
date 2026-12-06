import { clamp01 } from './math';
import type { PortalEdgeLight, PortalEdgeLightMap, PortalEdgeName } from './portalLightingFx';
import type { TheaterEdgeStopMap, TheaterLegibilityGuard, ThltBinaryTrack } from './theaterTypes';
import { boostChroma, resolveCutAlpha, sampleLampRange } from './thltLamp';

const EDGES: readonly PortalEdgeName[] = ['top', 'right', 'bottom', 'left'];

function buildEdgeLight(
  data: Uint8Array,
  o0: number,
  o1: number,
  alpha: number,
  indices: readonly number[],
  cap: number,
): PortalEdgeLight | null {
  if (indices.length === 0) return null;
  const split = indices.length >= 2 ? Math.ceil(indices.length / 2) : indices.length;
  const [r1, g1, b1] = sampleLampRange(data, o0, o1, alpha, indices, 0, split);
  const hasEnd = indices.length >= 2;
  const [r2, g2, b2] = hasEnd
    ? sampleLampRange(data, o0, o1, alpha, indices, split, indices.length)
    : [r1, g1, b1];

  const ar = (r1 + r2) * 0.5;
  const ag = (g1 + g2) * 0.5;
  const ab = (b1 + b2) * 0.5;
  const luma = (0.2126 * ar + 0.7152 * ag + 0.0722 * ab) / 255;
  const chroma = (Math.max(ar, ag, ab) - Math.min(ar, ag, ab)) / 255;
  if (luma < 0.045 && chroma < 0.06) return null;

  const intensity = Math.min(cap, clamp01(Math.pow(luma, 0.85) * 0.58 + chroma * 0.34));
  if (intensity <= 0.012) return null;

  const rgb = boostChroma(r1, g1, b1);
  const rgbEnd = hasEnd ? boostChroma(r2, g2, b2) : undefined;
  return { rgb, rgbEnd, intensity, reachScale: 0.92 };
}

export function sampleThltEdgeLights(
  track: ThltBinaryTrack,
  edgeMapping: Record<PortalEdgeName, TheaterEdgeStopMap>,
  shotCuts: readonly number[],
  guard: TheaterLegibilityGuard,
  currentTime: number,
): Partial<PortalEdgeLightMap> | null {
  if (currentTime < 0) return null;
  const pos = Math.max(0, Math.min(track.frameCount - 1, currentTime * track.fps));
  const i0 = Math.floor(pos);
  const i1 = Math.min(track.frameCount - 1, i0 + 1);
  const alpha = resolveCutAlpha(currentTime, i0 / track.fps, i1 / track.fps, pos - i0, shotCuts);

  const o0 = i0 * track.frameStride;
  const o1 = i1 * track.frameStride;
  const result: Partial<PortalEdgeLightMap> = {};
  let anyLit = false;

  for (const edge of EDGES) {
    const cap = edge === guard.lyricsColumnSide ? guard.rightEdgeSpillCap : 0.78;
    const sampled = buildEdgeLight(track.data, o0, o1, alpha, edgeMapping[edge]?.indices ?? [], cap);
    if (sampled) {
      result[edge] = sampled;
      anyLit = true;
    }
  }
  return anyLit ? result : null;
}
