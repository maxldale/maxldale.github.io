import type { GeometryController } from './geometry';
import type { PlayerElements } from './types';

export interface LyricInteractionController {
  isAutoScroll: () => boolean;
  setAutoScroll: (enabled: boolean) => void;
}

export interface LyricBindingCallbacks {
  geometry: GeometryController;
  scrollToActiveLine: () => void;
  onSeekElement: (el: HTMLElement, lineEl: HTMLElement) => void;
}

export function bindLyricInteractions(
  els: PlayerElements,
  cb: LyricBindingCallbacks,
): LyricInteractionController {
  let autoScroll = true;

  const setAutoScroll = (enabled: boolean) => {
    autoScroll = enabled;
    if (!els.syncToggle || !els.syncLabel || !els.syncDot) return;
    els.syncToggle.setAttribute('aria-pressed', String(enabled));
    els.syncLabel.textContent = enabled ? 'Auto-scroll: On' : 'Resume Sync';
    els.syncDot.className = enabled
      ? 'sync-beat-dot h-2 w-2 rounded-full bg-emerald-400'
      : 'sync-beat-dot h-2 w-2 rounded-full bg-amber-400';
  };

  const handleManualScroll = () => {
    if (!cb.geometry.isProgrammaticScroll() && autoScroll) setAutoScroll(false);
  };

  window.addEventListener('wheel', handleManualScroll, { passive: true });
  window.addEventListener('touchmove', handleManualScroll, { passive: true });

  els.syncToggle?.addEventListener('click', () => {
    setAutoScroll(!autoScroll);
    if (autoScroll) cb.scrollToActiveLine();
  });

  els.wordEls.forEach((wordEl) => {
    wordEl.addEventListener('click', (event) => {
      event.stopPropagation();
      const parentLine = els.lineEls[Number(wordEl.dataset.lineIndex)];
      if (parentLine) cb.onSeekElement(wordEl, parentLine);
    });
  });

  els.lineEls.forEach((lineEl) => {
    lineEl.addEventListener('click', () => cb.onSeekElement(lineEl, lineEl));
    lineEl.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        cb.onSeekElement(lineEl, lineEl);
      }
    });
  });

  return { isAutoScroll: () => autoScroll, setAutoScroll };
}
