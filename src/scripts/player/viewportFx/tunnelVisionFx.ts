import { clamp01 } from './math';
import type { IndexedLine } from '../syncTypes';
import { evaluateTunnelEnvelope, indexTunnelRuns } from './tunnelTimeline';
import type { ViewportFxFrame, ViewportFxLayer, ViewportFxTargets } from './types';

const HEARTBEAT_HZ = 1.05;
const BACKDROP_PROPS = [
  '--tunnel-level', '--tunnel-tightness', '--tunnel-cx', '--tunnel-cy', '--tunnel-rx', '--tunnel-ry',
] as const;
const IRIS_PROPS = [
  '--tunnel-level', '--tunnel-tightness', '--tunnel-iris-cx', '--tunnel-iris-cy', '--tunnel-iris-rx', '--tunnel-iris-ry',
] as const;

export function createTunnelVisionFxLayer(
  targets: ViewportFxTargets,
  lines: IndexedLine[],
): ViewportFxLayer {
  const { backdropEl, videoIrisEl } = targets;
  const runs = indexTunnelRuns(lines);
  if ((!backdropEl && !videoIrisEl) || runs.length === 0) {
    return { update: () => {}, reset: () => {} };
  }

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
      for (const prop of IRIS_PROPS) videoIrisEl.style.removeProperty(prop);
    }
  };

  const update = (frame: ViewportFxFrame) => {
    const { currentTime, light, activeVideoRect, videoRect, viewportWidth, viewportHeight, reducedMotion } = frame;
    const { level, tightness } = evaluateTunnelEnvelope(runs, currentTime);
    if (level <= 0.008) { clear(); return; }
    light.tunnelLevel = level;

    const pulse = reducedMotion ? 0 : Math.sin(currentTime * Math.PI * 2 * HEARTBEAT_HZ) * 0.045;
    const tightFinal = clamp01(tightness + pulse);

    const targetRect = activeVideoRect ?? videoRect;
    let cxPx = viewportWidth * 0.35;
    let cyPx = viewportHeight * 0.42;
    let rxPx = viewportWidth * 0.32;
    let ryPx = viewportHeight * 0.32;
    let irisCxPct = 50;
    let irisCyPct = 50;
    let irisRxPct = 68;
    let irisRyPct = 68;

    if (targetRect && targetRect.width > 10 && targetRect.height > 10) {
      cxPx = targetRect.left + targetRect.width * 0.5;
      cyPx = targetRect.top + targetRect.height * 0.5;
      const shrink = 1 - tightFinal * 0.28;
      rxPx = targetRect.width * 0.62 * shrink;
      ryPx = targetRect.height * 0.68 * shrink;
      if (videoRect && videoRect.width > 10 && videoRect.height > 10) {
        irisCxPct = ((cxPx - videoRect.left) / videoRect.width) * 100;
        irisCyPct = ((cyPx - videoRect.top) / videoRect.height) * 100;
        irisRxPct = 68 * (targetRect.width / videoRect.width);
        irisRyPct = 68 * (targetRect.height / videoRect.height);
      }
    }

    const key = `${level.toFixed(2)}|${tightFinal.toFixed(2)}|${Math.round(cxPx)}|${Math.round(cyPx)}|${Math.round(rxPx)}|${Math.round(ryPx)}|${irisRxPct.toFixed(1)}|${irisRyPct.toFixed(1)}`;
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
      videoIrisEl.style.setProperty('--tunnel-iris-cx', `${irisCxPct.toFixed(1)}%`);
      videoIrisEl.style.setProperty('--tunnel-iris-cy', `${irisCyPct.toFixed(1)}%`);
      videoIrisEl.style.setProperty('--tunnel-iris-rx', `${irisRxPct.toFixed(1)}%`);
      videoIrisEl.style.setProperty('--tunnel-iris-ry', `${irisRyPct.toFixed(1)}%`);
    }
  };

  return { update, reset: clear };
}
