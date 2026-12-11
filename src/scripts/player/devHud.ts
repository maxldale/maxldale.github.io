import {
  mountTierControls,
  type DevHudClockOffsetHandle,
  type DevHudFxQualityHandle,
} from './devHudTier';
import type { PlayerElements, YTPlayer } from './types';

export type { DevHudClockOffsetHandle, DevHudFxQualityHandle };

export interface DevHudController {
  syncTime: (seconds: number) => void;
  toggleHud: () => void;
  destroy: () => void;
}

export function createDevHudController(
  els: PlayerElements,
  getPlayer: () => YTPlayer | undefined,
  onLayoutChanged: () => void,
  fxQuality?: DevHudFxQualityHandle,
  clockOffset?: DevHudClockOffsetHandle,
): DevHudController {
  const { timecodeHud, exactTimeEl, copyTimeBtn, rateBtns } = els;
  let hudVisible = false;
  let lastExactTimeStr = '0.00';
  const cleanups: Array<() => void> = [];

  const applyPlaybackRate = (rate: number) => {
    getPlayer()?.setPlaybackRate?.(rate);
    rateBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.rateBtn) === rate));
    });
  };

  const syncTime = (seconds: number) => {
    lastExactTimeStr = seconds.toFixed(2);
    if (hudVisible && exactTimeEl) exactTimeEl.textContent = `${lastExactTimeStr}s`;
  };

  const tierControls = import.meta.env.DEV ? mountTierControls(timecodeHud, fxQuality, clockOffset) : null;
  if (tierControls) cleanups.push(tierControls.destroy);

  const toggleHud = () => {
    if (!import.meta.env.DEV || !timecodeHud) return;
    hudVisible = !hudVisible;
    applyPlaybackRate(hudVisible ? 0.25 : 1);
    timecodeHud.classList.toggle('hidden', !hudVisible);
    timecodeHud.classList.toggle('flex', hudVisible);
    if (hudVisible && exactTimeEl) {
      const now = getPlayer()?.getCurrentTime?.() ?? 0;
      lastExactTimeStr = now.toFixed(2);
      exactTimeEl.textContent = `${lastExactTimeStr}s`;
    }
    if (hudVisible) tierControls?.render();
    onLayoutChanged();
  };

  if (import.meta.env.DEV) {
    rateBtns.forEach((btn) => {
      const onRateClick = () => {
        const rate = Number(btn.dataset.rateBtn);
        if (Number.isFinite(rate) && rate > 0) applyPlaybackRate(rate);
      };
      btn.addEventListener('click', onRateClick);
      cleanups.push(() => btn.removeEventListener('click', onRateClick));
    });

    if (copyTimeBtn) {
      const onCopyClick = async () => {
        const player = getPlayer();
        const now = player?.getCurrentTime ? player.getCurrentTime().toFixed(2) : lastExactTimeStr;
        const pinText = `@${now}`;
        await navigator.clipboard?.writeText(pinText);
        copyTimeBtn.textContent = `Copied ${pinText}`;
        window.setTimeout(() => { copyTimeBtn.textContent = 'Copy @time'; }, 1200);
      };
      copyTimeBtn.addEventListener('click', onCopyClick);
      cleanups.push(() => copyTimeBtn.removeEventListener('click', onCopyClick));
    }
  }

  return {
    syncTime,
    toggleHud,
    destroy: () => {
      while (cleanups.length > 0) cleanups.pop()?.();
    },
  };
}
