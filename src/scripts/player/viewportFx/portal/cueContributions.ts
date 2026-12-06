import { clamp01 } from '../math';
import type { ViewportLightState } from '../types';
import { blendRgbWeightedInto } from './colorMath';
import { addEdgeContribution } from './edgeBlend';
import type { PortalEdgeLight, PortalEdgeLightMap, RgbTriplet } from './types';

const POLICE_RED_RGB: RgbTriplet = [239, 68, 68];
const POLICE_BLUE_RGB: RgbTriplet = [59, 130, 246];
const MUZZLE_WARM_PRIMARY: RgbTriplet = [255, 222, 174];
const MUZZLE_WARM_EDGE: RgbTriplet = [248, 190, 126];

const TOP_START_SCRATCH: RgbTriplet = [255, 255, 255];
const TOP_END_SCRATCH: RgbTriplet = [255, 255, 255];
const BOT_START_SCRATCH: RgbTriplet = [255, 255, 255];
const BOT_END_SCRATCH: RgbTriplet = [255, 255, 255];

const CONTRIB_SCRATCH: PortalEdgeLight = {
  rgb: [255, 255, 255],
  intensity: 0,
  sweepRad: 0,
  reachScale: 1,
};

function pushStaticContribution(
  target: PortalEdgeLight,
  rgb: RgbTriplet,
  intensity: number,
  reachScale: number,
  sweepRad = 0,
  rgbEnd?: RgbTriplet,
): void {
  CONTRIB_SCRATCH.rgb[0] = rgb[0];
  CONTRIB_SCRATCH.rgb[1] = rgb[1];
  CONTRIB_SCRATCH.rgb[2] = rgb[2];
  CONTRIB_SCRATCH.rgbEnd = rgbEnd;
  CONTRIB_SCRATCH.intensity = intensity;
  CONTRIB_SCRATCH.sweepRad = sweepRad;
  CONTRIB_SCRATCH.reachScale = reachScale;
  addEdgeContribution(target, CONTRIB_SCRATCH);
}

export function applyPolicePortalLight(
  out: PortalEdgeLightMap,
  light: ViewportLightState,
  currentTime: number,
  reducedMotion: boolean,
): void {
  const red = clamp01(light.policeLevel * light.policeRed);
  const blue = clamp01(light.policeLevel * light.policeBlue);
  if (red <= 0.01 && blue <= 0.01) return;

  const sweep = reducedMotion ? 0 : Math.sin(currentTime * 2.6) * 0.065;
  if (red > 0.01) pushStaticContribution(out.left, POLICE_RED_RGB, red * 0.92, 1.06, sweep);
  if (blue > 0.01) pushStaticContribution(out.right, POLICE_BLUE_RGB, blue * 0.94, 0.96, -sweep);

  const topI = Math.max(red, blue) * 0.88;
  if (topI > 0.01) {
    blendRgbWeightedInto(TOP_START_SCRATCH, POLICE_RED_RGB, red + 0.08, POLICE_BLUE_RGB, blue * 0.18);
    blendRgbWeightedInto(TOP_END_SCRATCH, POLICE_BLUE_RGB, blue + 0.08, POLICE_RED_RGB, red * 0.18);
    pushStaticContribution(out.top, TOP_START_SCRATCH, topI, 1.02, sweep * 0.45, TOP_END_SCRATCH);
  }
  const botI = Math.max(red, blue) * 0.34;
  if (botI > 0.01) {
    blendRgbWeightedInto(BOT_START_SCRATCH, POLICE_RED_RGB, red + 0.1, POLICE_BLUE_RGB, blue * 0.2);
    blendRgbWeightedInto(BOT_END_SCRATCH, POLICE_BLUE_RGB, blue + 0.1, POLICE_RED_RGB, red * 0.2);
    pushStaticContribution(out.bottom, BOT_START_SCRATCH, botI, 0.72, -sweep * 0.25, BOT_END_SCRATCH);
  }
}

export function applyMuzzlePortalLight(out: PortalEdgeLightMap, light: ViewportLightState): void {
  const muzzle = clamp01(light.muzzleFlash);
  if (muzzle <= 0.01) return;
  const nm = clamp01(muzzle / 0.38);
  pushStaticContribution(out.top, MUZZLE_WARM_PRIMARY, nm * 0.72, 0.9, 0, MUZZLE_WARM_EDGE);
  pushStaticContribution(out.right, MUZZLE_WARM_PRIMARY, nm * 0.64, 0.84, 0, MUZZLE_WARM_EDGE);
  pushStaticContribution(out.left, MUZZLE_WARM_EDGE, nm * 0.58, 0.8);
  pushStaticContribution(out.bottom, MUZZLE_WARM_EDGE, nm * 0.38, 0.68);
}
