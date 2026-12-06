import type { PlayerElements, YTPlayer } from './types';

export interface DevHudController {
  syncTime: (seconds: number) => void;
  toggleHud: () => void;
}

export function createDevHudController(
  els: PlayerElements,
  getPlayer: () => YTPlayer | undefined,
  onLayoutChanged: () => void,
): DevHudController {
  const { timecodeHud, exactTimeEl, copyTimeBtn, rateBtns } = els;
  let hudVisible = false;
  let lastExactTimeStr = '0.00';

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
    onLayoutChanged();
  };

  if (import.meta.env.DEV) {
    rateBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const rate = Number(btn.dataset.rateBtn);
        if (Number.isFinite(rate) && rate > 0) applyPlaybackRate(rate);
      });
    });

    copyTimeBtn?.addEventListener('click', async () => {
      const player = getPlayer();
      const now = player?.getCurrentTime ? player.getCurrentTime().toFixed(2) : lastExactTimeStr;
      const pinText = `@${now}`;
      await navigator.clipboard?.writeText(pinText);
      copyTimeBtn.textContent = `Copied ${pinText}`;
      window.setTimeout(() => {
        copyTimeBtn.textContent = 'Copy @time';
      }, 1200);
    });
  }

  return { syncTime, toggleHud };
}
