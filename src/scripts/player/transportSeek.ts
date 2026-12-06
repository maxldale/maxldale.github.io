import { formatTimestamp } from '../../utils/media';
import type { PlayerElements, YTPlayer } from './types';

export interface SeekController {
  setDuration: (seconds: number) => void;
  syncTime: (seconds: number) => void;
  destroy: () => void;
}

export interface SeekControllerDeps {
  els: PlayerElements;
  getPlayer: () => YTPlayer | undefined;
  onSyncDevTime: (seconds: number) => void;
  onScrubPreview: (seconds: number) => void;
  onScrubCommit: (seconds: number) => void;
  onBeforeCommit: () => void;
}

export function createSeekController(deps: SeekControllerDeps): SeekController {
  const { currentTimeEl, durationEl, seekSlider } = deps.els;
  let isScrubbing = false;

  const setDuration = (seconds: number) => {
    if (durationEl && seconds > 0) durationEl.textContent = formatTimestamp(seconds);
    if (seekSlider && seconds > 0) seekSlider.max = String(seconds);
  };

  const syncTime = (seconds: number) => {
    deps.onSyncDevTime(seconds);
    if (!isScrubbing && seekSlider) seekSlider.value = String(seconds);
    if (currentTimeEl) currentTimeEl.textContent = formatTimestamp(seconds);
  };

  const onSeekInput = () => {
    if (!seekSlider) return;
    isScrubbing = true;
    const target = Number(seekSlider.value);
    if (currentTimeEl) currentTimeEl.textContent = formatTimestamp(target);
    deps.onSyncDevTime(target);
    deps.onScrubPreview(target);
  };

  const onSeekChange = () => {
    if (!seekSlider) return;
    const target = Number(seekSlider.value);
    deps.onBeforeCommit();
    deps.getPlayer()?.seekTo?.(target, true);
    isScrubbing = false;
    deps.onScrubCommit(target);
  };

  seekSlider?.addEventListener('input', onSeekInput);
  seekSlider?.addEventListener('change', onSeekChange);

  return {
    setDuration,
    syncTime,
    destroy: () => {
      seekSlider?.removeEventListener('input', onSeekInput);
      seekSlider?.removeEventListener('change', onSeekChange);
    },
  };
}
