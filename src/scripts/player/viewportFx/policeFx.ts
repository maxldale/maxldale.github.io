import { clamp01 } from './math';
import type { IndexedLine } from '../syncTypes';
import { hasActivePoliceStrobeBurst } from './portal/rayBursts';
import type { TheaterRayBurst } from './theaterTypes';
import type { ViewportFxFrame, ViewportFxLayer, ViewportFxTargets } from './types';

export interface PoliceFxOptions {
  getRayBursts?: () => readonly TheaterRayBurst[];
}

const POLICE_CYCLE_HZ = 1.15;
const ATTACK_SEC = 0.45;
const RELEASE_SEC = 0.65;

function lineItsThePoliceIntensity(line: IndexedLine, currentTime: number): number {
  if (!line.viewportFx.includes('itsThePolice')) return 0;
  const end = line.end ?? line.start + 4;
  const relEnd = line.releaseEnd ?? end + RELEASE_SEC;
  if (currentTime < line.start || currentTime > relEnd) return 0;

  const hasSwell = line.words.some((w) => w.fx === 'swell');
  if (hasSwell) {
    const u = clamp01((currentTime - line.start) / Math.max(0.5, end - line.start));
    const swell = Math.pow(u, 1.85);
    if (currentTime <= end) return swell;
    const tailU = clamp01((currentTime - end) / Math.max(0.2, relEnd - end));
    return swell * 0.5 * (1 + Math.cos(Math.PI * tailU));
  }

  if (currentTime <= end) {
    return clamp01((currentTime - line.start) / ATTACK_SEC);
  }
  const tailU = clamp01((currentTime - end) / Math.max(0.2, relEnd - end));
  return 0.5 * (1 + Math.cos(Math.PI * tailU));
}

export function createPoliceFxLayer(
  targets: ViewportFxTargets,
  options: PoliceFxOptions = {},
): ViewportFxLayer {
  const { overlayEl } = targets;
  let lastKey = '';

  const apply = (level: number, redSide: number, blueSide: number) => {
    if (!overlayEl) return;
    const active = level > 0.008;
    const key = active ? `${level.toFixed(2)}|${redSide.toFixed(2)}|${blueSide.toFixed(2)}` : 'off';
    if (key === lastKey) return;
    lastKey = key;

    if (!active) {
      overlayEl.removeAttribute('data-viewport-fx');
      overlayEl.style.removeProperty('--its-the-police-level');
      overlayEl.style.removeProperty('--its-the-police-red');
      overlayEl.style.removeProperty('--its-the-police-blue');
      return;
    }

    overlayEl.dataset.viewportFx = 'itsThePolice';
    overlayEl.style.setProperty('--its-the-police-level', level.toFixed(2));
    overlayEl.style.setProperty('--its-the-police-red', redSide.toFixed(2));
    overlayEl.style.setProperty('--its-the-police-blue', blueSide.toFixed(2));
  };

  const update = ({ lines, activeIndices, currentTime, light }: ViewportFxFrame) => {
    // Suppress fallback 1.15 Hz siren whenever a video/bundle policeStrobe rayBurst covers `t`
    if (hasActivePoliceStrobeBurst(options.getRayBursts?.(), currentTime)) {
      apply(0, 0, 0);
      return;
    }

    let level = 0;
    let cueStart = currentTime;
    for (const idx of activeIndices) {
      const line = lines[idx];
      const lineLevel = lineItsThePoliceIntensity(line, currentTime);
      if (lineLevel > level) {
        level = lineLevel;
        cueStart = line.start;
      }
    }
    if (level <= 0.008) {
      apply(0, 0, 0);
      return;
    }
    const elapsed = Math.max(0, currentTime - cueStart);
    const wave = Math.sin(elapsed * Math.PI * 2 * POLICE_CYCLE_HZ);
    const redSide = 0.25 + 0.75 * Math.max(0, wave);
    const blueSide = 0.25 + 0.75 * Math.max(0, -wave);
    light.policeLevel = level;
    light.policeRed = redSide;
    light.policeBlue = blueSide;
    apply(level, redSide, blueSide);
  };

  return { update, reset: () => apply(0, 0, 0) };
}
