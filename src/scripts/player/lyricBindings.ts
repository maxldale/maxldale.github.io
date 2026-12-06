import type { GeometryController } from './geometry';
import type { PlayerElements } from './types';

export interface LyricInteractionController {
  isAutoScroll: () => boolean;
  setAutoScroll: (enabled: boolean) => void;
  destroy: () => void;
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
  const cleanups: Array<() => void> = [];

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
  cleanups.push(() => {
    window.removeEventListener('wheel', handleManualScroll);
    window.removeEventListener('touchmove', handleManualScroll);
  });

  if (els.syncToggle) {
    const onToggleClick = () => {
      setAutoScroll(!autoScroll);
      if (autoScroll) cb.scrollToActiveLine();
    };
    els.syncToggle.addEventListener('click', onToggleClick);
    cleanups.push(() => els.syncToggle?.removeEventListener('click', onToggleClick));
  }

  els.wordEls.forEach((wordEl) => {
    const onWordClick = (event: MouseEvent) => {
      event.stopPropagation();
      const parentLine = els.lineEls[Number(wordEl.dataset.lineIndex)];
      if (parentLine) cb.onSeekElement(wordEl, parentLine);
    };
    wordEl.addEventListener('click', onWordClick);
    cleanups.push(() => wordEl.removeEventListener('click', onWordClick));
  });

  els.lineEls.forEach((lineEl) => {
    const onLineClick = () => cb.onSeekElement(lineEl, lineEl);
    const onLineKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        cb.onSeekElement(lineEl, lineEl);
      }
    };
    lineEl.addEventListener('click', onLineClick);
    lineEl.addEventListener('keydown', onLineKeydown);
    cleanups.push(() => {
      lineEl.removeEventListener('click', onLineClick);
      lineEl.removeEventListener('keydown', onLineKeydown);
    });
  });

  return {
    isAutoScroll: () => autoScroll,
    setAutoScroll,
    destroy: () => {
      while (cleanups.length > 0) cleanups.pop()?.();
    },
  };
}
