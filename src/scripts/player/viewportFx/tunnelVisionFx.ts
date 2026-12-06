import { clamp01 } from '../audioMath';
import type { IndexedLine } from '../syncTypes';
import { evaluateTunnelEnvelope, indexTunnelRuns } from './tunnelTimeline';
import type { ViewportFxFrame, ViewportFxLayer, ViewportFxTargets } from './types';

const HEARTBEAT_HZ = 1.05;
const BACKDROP_PROPS = [
  '--tunnel-level',
  '--tunnel-tightness',
  '--tunnel-cx',
  '--tunnel-cy',
  '--tunnel-rx',
  '--tunnel-ry',
] as const;

export function createTunnelVisionFxLayer(
  targets: ViewportFxTargets,
  lines: IndexedLine[],
): ViewportFxLayer {
  const { backdropEl, videoContainer, videoIrisEl } = targets;
  const runs = indexTunnelRuns(lines);
  if ((!backdropEl && !videoIrisEl) || runs.length === 0) {
    return { update: () => {}, reset: () => {} };
  }

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let lastKey = '';

  const clear = () => {
    if (lastKey === 'off') return;
    lastKey = 'off';
    if (backdropEl) {
      backdropEl.removeAttribute('data-tunnel-active');
      for (const prop of BACKDROP_PROPS) backdropEl.style.removeProperty(prop);
    }
    if (videoIrisEl) {
      videoIrisEl.removeAttribute('data-tunnel-active');
      videoIrisEl.style.removeProperty('--tunnel-level');
      videoIrisEl.style.removeProperty('--tunnel-tightness');
    }
  };

  const update = ({ currentTime, light }: ViewportFxFrame) => {
    const { level, tightness } = evaluateTunnelEnvelope(runs, currentTime);
    if (level <= 0.008) {
      clear();
      return;
    }
    light.tunnelLevel = level;

    const pulse = reducedMotionQuery.matches
      ? 0
      : Math.sin(currentTime * Math.PI * 2 * HEARTBEAT_HZ) * 0.045;
    const tightFinal = clamp01(tightness + pulse);

    let cxPx = window.innerWidth * 0.35;
    let cyPx = window.innerHeight * 0.42;
    let rxPx = window.innerWidth * 0.32;
    let ryPx = window.innerHeight * 0.32;

    if (videoContainer) {
      const r = videoContainer.getBoundingClientRect();
      if (r.width > 10 && r.height > 10) {
        cxPx = r.left + r.width * 0.5;
        cyPx = r.top + r.height * 0.5;
        const shrink = 1 - tightFinal * 0.28;
        rxPx = r.width * 0.62 * shrink;
        ryPx = r.height * 0.68 * shrink;
      }
    }

    const key = `${level.toFixed(2)}|${tightFinal.toFixed(2)}|${Math.round(cxPx)}|${Math.round(cyPx)}|${Math.round(rxPx)}`;
    if (key === lastKey) return;
    lastKey = key;

    if (backdropEl) {
      backdropEl.dataset.tunnelActive = 'true';
      backdropEl.style.setProperty('--tunnel-level', level.toFixed(2));
      backdropEl.style.setProperty('--tunnel-tightness', tightFinal.toFixed(2));
      backdropEl.style.setProperty('--tunnel-cx', `${Math.round(cxPx)}px`);
      backdropEl.style.setProperty('--tunnel-cy', `${Math.round(cyPx)}px`);
      backdropEl.style.setProperty('--tunnel-rx', `${Math.round(rxPx)}px`);
      backdropEl.style.setProperty('--tunnel-ry', `${Math.round(ryPx)}px`);
    }
    if (videoIrisEl) {
      videoIrisEl.dataset.tunnelActive = 'true';
      videoIrisEl.style.setProperty('--tunnel-level', level.toFixed(2));
      videoIrisEl.style.setProperty('--tunnel-tightness', tightFinal.toFixed(2));
    }
  };

  return { update, reset: clear };
}
