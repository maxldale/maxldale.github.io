import type { ViewportFxQualityState } from './syncViewportFx';
import type { TheaterTierName, TheaterTierOverride } from './viewportFx/theaterTypes';

export interface DevHudFxQualityHandle {
  getQualityState: () => ViewportFxQualityState;
  cycleTierOverride: () => TheaterTierOverride;
  onQualityChange: (listener: () => void) => () => void;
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
): TierControlsHandle | null {
  if (!import.meta.env.DEV || !timecodeHud || !fxQuality) return null;

  const tierWrap = document.createElement('div');
  tierWrap.className = 'flex items-center gap-1.5';

  const tierStatusEl = document.createElement('span');
  tierStatusEl.className = 'text-zinc-400';

  const tierCycleBtn = document.createElement('button');
  tierCycleBtn.type = 'button';
  tierCycleBtn.className =
    'rounded border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-zinc-200 transition hover:bg-zinc-700';
  tierCycleBtn.title = 'Cycle theater FX quality tier (Auto / Lite / Std / High / Ultra)';

  const render = () => {
    const { tier, effectiveQuality, override } = fxQuality.getQualityState();
    const tierLabel = TIER_SHORT_LABELS[tier];
    const effLabel = TIER_SHORT_LABELS[effectiveQuality];
    tierStatusEl.textContent =
      tier === effectiveQuality ? `FX: ${effLabel}` : `FX: ${tierLabel}→${effLabel}`;
    tierCycleBtn.textContent = `Tier: ${OVERRIDE_LABELS[override]}`;
  };

  const onCycleClick = () => {
    fxQuality.cycleTierOverride();
    render();
  };

  tierCycleBtn.addEventListener('click', onCycleClick);
  tierWrap.append(tierStatusEl, tierCycleBtn);
  timecodeHud.appendChild(tierWrap);

  const unsubscribe = fxQuality.onQualityChange(render);
  render();

  return {
    render,
    destroy: () => {
      unsubscribe();
      tierCycleBtn.removeEventListener('click', onCycleClick);
      tierWrap.remove();
    },
  };
}
