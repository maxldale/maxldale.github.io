import type { ViewportFxQualityState } from './syncViewportFx';
import type { TheaterTierName, TheaterTierOverride } from './viewportFx/theaterTypes';

export interface DevHudFxQualityHandle {
  getQualityState: () => ViewportFxQualityState;
  cycleTierOverride: () => TheaterTierOverride;
  onQualityChange: (listener: () => void) => () => void;
}

export interface DevHudClockOffsetHandle {
  getOffsetMs: () => number;
  setOffsetMs: (offsetMs: number) => void;
}

export interface TierControlsHandle {
  render: () => void;
  destroy: () => void;
}

export const TIER_SHORT_LABELS: Record<TheaterTierName, string> = {
  lite: 'Lite',
  standard: 'Std',
  high: 'High',
  ultra: 'Ultra',
};

export const OVERRIDE_LABELS: Record<TheaterTierOverride, string> = {
  auto: 'Auto',
  lite: 'Lite',
  standard: 'Std',
  high: 'High',
  ultra: 'Ultra',
};

export function mountTierControls(
  timecodeHud: HTMLElement | null,
  fxQuality?: DevHudFxQualityHandle,
  clockOffset?: DevHudClockOffsetHandle,
): TierControlsHandle | null {
  if (!import.meta.env.DEV || !timecodeHud || (!fxQuality && !clockOffset)) return null;

  const tierWrap = document.createElement('div');
  tierWrap.className = 'flex items-center gap-1.5';
  const cleanups: Array<() => void> = [];
  const renderers: Array<() => void> = [];

  if (fxQuality) {
    const tierStatusEl = document.createElement('span');
    tierStatusEl.className = 'text-zinc-400';
    const tierCycleBtn = document.createElement('button');
    tierCycleBtn.type = 'button';
    tierCycleBtn.className =
      'rounded border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-zinc-200 transition hover:bg-zinc-700';
    tierCycleBtn.title = 'Cycle theater FX quality tier (Auto / Lite / Std / High / Ultra)';

    const renderTier = () => {
      const { tier, effectiveQuality, override } = fxQuality.getQualityState();
      const tierLabel = TIER_SHORT_LABELS[tier];
      const effLabel = TIER_SHORT_LABELS[effectiveQuality];
      tierStatusEl.textContent =
        tier === effectiveQuality ? `FX: ${effLabel}` : `FX: ${tierLabel}→${effLabel}`;
      tierCycleBtn.textContent = `Tier: ${OVERRIDE_LABELS[override]}`;
    };
    const onCycleClick = () => { fxQuality.cycleTierOverride(); renderTier(); };
    tierCycleBtn.addEventListener('click', onCycleClick);
    tierWrap.append(tierStatusEl, tierCycleBtn);
    const unsub = fxQuality.onQualityChange(renderTier);
    cleanups.push(unsub, () => tierCycleBtn.removeEventListener('click', onCycleClick));
    renderers.push(renderTier);
  }

  if (clockOffset) {
    const btnClass = 'rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 text-zinc-200 hover:bg-zinc-700';
    const minusBtn = document.createElement('button');
    minusBtn.type = 'button'; minusBtn.className = btnClass; minusBtn.textContent = '-20ms';
    const offsetEl = document.createElement('span');
    offsetEl.className = 'text-zinc-400';
    const plusBtn = document.createElement('button');
    plusBtn.type = 'button'; plusBtn.className = btnClass; plusBtn.textContent = '+20ms';
    const renderOffset = () => {
      const ms = clockOffset.getOffsetMs();
      offsetEl.textContent = `Sync: ${ms >= 0 ? '+' : ''}${ms}ms`;
    };
    const nudge = (delta: number) => () => { clockOffset.setOffsetMs(clockOffset.getOffsetMs() + delta); renderOffset(); };
    const onMinus = nudge(-20), onPlus = nudge(20);
    minusBtn.addEventListener('click', onMinus);
    plusBtn.addEventListener('click', onPlus);
    tierWrap.append(minusBtn, offsetEl, plusBtn);
    cleanups.push(() => minusBtn.removeEventListener('click', onMinus), () => plusBtn.removeEventListener('click', onPlus));
    renderers.push(renderOffset);
  }

  const render = () => { for (const fn of renderers) fn(); };
  timecodeHud.appendChild(tierWrap);
  render();

  return {
    render,
    destroy: () => {
      while (cleanups.length > 0) cleanups.pop()?.();
      tierWrap.remove();
    },
  };
}
