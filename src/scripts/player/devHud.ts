import type { ViewportFxQualityState } from './syncViewportFx';
import type { PlayerElements, YTPlayer } from './types';
import type { TheaterTierName, TheaterTierOverride } from './viewportFx/theaterTypes';

export interface DevHudFxQualityHandle {
  getQualityState: () => ViewportFxQualityState;
  cycleTierOverride: () => TheaterTierOverride;
  onQualityChange: (listener: () => void) => () => void;
}

export interface DevHudController {
  syncTime: (seconds: number) => void;
  toggleHud: () => void;
  destroy: () => void;
}

const TIER_SHORT_LABELS: Record<TheaterTierName, string> = {
  lite: 'Lite',
  standard: 'Std',
  high: 'High',
  ultra: 'Ultra',
};

const OVERRIDE_LABELS: Record<TheaterTierOverride, string> = {
  auto: 'Auto',
  lite: 'Lite',
  standard: 'Std',
  high: 'High',
  ultra: 'Ultra',
};

export function createDevHudController(
  els: PlayerElements,
  getPlayer: () => YTPlayer | undefined,
  onLayoutChanged: () => void,
  fxQuality?: DevHudFxQualityHandle,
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

  let tierStatusEl: HTMLSpanElement | null = null;
  let tierCycleBtn: HTMLButtonElement | null = null;

  const renderTierState = () => {
    if (!fxQuality || !tierStatusEl || !tierCycleBtn) return;
    const { tier, effectiveQuality, override } = fxQuality.getQualityState();
    const tierLabel = TIER_SHORT_LABELS[tier];
    const effLabel = TIER_SHORT_LABELS[effectiveQuality];
    tierStatusEl.textContent =
      tier === effectiveQuality ? `FX: ${effLabel}` : `FX: ${tierLabel}→${effLabel}`;
    tierCycleBtn.textContent = `Tier: ${OVERRIDE_LABELS[override]}`;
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
    if (hudVisible) renderTierState();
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
        window.setTimeout(() => {
          copyTimeBtn.textContent = 'Copy @time';
        }, 1200);
      };
      copyTimeBtn.addEventListener('click', onCopyClick);
      cleanups.push(() => copyTimeBtn.removeEventListener('click', onCopyClick));
    }

    if (timecodeHud && fxQuality) {
      const tierWrap = document.createElement('div');
      tierWrap.className = 'flex items-center gap-1.5';

      tierStatusEl = document.createElement('span');
      tierStatusEl.className = 'text-zinc-400';

      tierCycleBtn = document.createElement('button');
      tierCycleBtn.type = 'button';
      tierCycleBtn.className =
        'rounded border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-zinc-200 transition hover:bg-zinc-700';
      tierCycleBtn.title = 'Cycle theater FX quality tier (Auto / Lite / Std / High / Ultra)';

      const onCycleClick = () => {
        fxQuality.cycleTierOverride();
        renderTierState();
      };
      tierCycleBtn.addEventListener('click', onCycleClick);
      tierWrap.append(tierStatusEl, tierCycleBtn);
      timecodeHud.appendChild(tierWrap);

      const unsubscribe = fxQuality.onQualityChange(renderTierState);
      renderTierState();
      cleanups.push(() => {
        unsubscribe();
        tierCycleBtn?.removeEventListener('click', onCycleClick);
        tierWrap.remove();
      });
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
