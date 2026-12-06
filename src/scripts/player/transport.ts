import { formatTimestamp } from '../../utils/media';
import type { PlayerElements, YTNamespace, YTPlayer } from './types';

export interface TransportCallbacks {
  getPlayer: () => YTPlayer | undefined;
  yt: YTNamespace;
  onScrubPreview: (seconds: number) => void;
  onScrubCommit: (seconds: number) => void;
  onLayoutChanged: () => void;
}

export interface TransportController {
  setPlayingUI: (isPlaying: boolean) => void;
  setDuration: (seconds: number) => void;
  syncTime: (seconds: number) => void;
}

export function createTransportController(
  els: PlayerElements,
  callbacks: TransportCallbacks,
): TransportController {
  const {
    playBtn,
    iconPlay,
    iconPause,
    videoOverlay,
    currentTimeEl,
    durationEl,
    seekSlider,
    timecodeHud,
    exactTimeEl,
    copyTimeBtn,
  } = els;

  let isScrubbing = false;
  let hudVisible = false;
  let lastExactTimeStr = '0.00';

  const setPlayingUI = (isPlaying: boolean) => {
    if (!playBtn || !iconPlay || !iconPause) return;
    playBtn.setAttribute('aria-label', isPlaying ? 'Pause' : 'Play');
    iconPlay.classList.toggle('hidden', isPlaying);
    iconPause.classList.toggle('hidden', !isPlaying);
  };

  const setDuration = (seconds: number) => {
    if (durationEl && seconds > 0) durationEl.textContent = formatTimestamp(seconds);
    if (seekSlider && seconds > 0) seekSlider.max = String(seconds);
  };

  const syncTime = (seconds: number) => {
    lastExactTimeStr = seconds.toFixed(2);
    if (hudVisible && exactTimeEl) exactTimeEl.textContent = `${lastExactTimeStr}s`;
    if (!isScrubbing && seekSlider) seekSlider.value = String(seconds);
    if (currentTimeEl) currentTimeEl.textContent = formatTimestamp(seconds);
  };

  const togglePlayPause = () => {
    const player = callbacks.getPlayer();
    if (!player?.getPlayerState) return;
    if (player.getPlayerState() === callbacks.yt.PlayerState.PLAYING) {
      player.pauseVideo();
    } else {
      player.playVideo();
    }
  };

  playBtn?.addEventListener('click', togglePlayPause);
  videoOverlay?.addEventListener('click', togglePlayPause);

  window.addEventListener('keydown', (event: KeyboardEvent) => {
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (event.code === 'Space' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'BUTTON') {
      event.preventDefault();
      togglePlayPause();
      return;
    }

    if (event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === 'm') {
      event.preventDefault();
      hudVisible = !hudVisible;
      const player = callbacks.getPlayer();
      if (hudVisible) player?.setPlaybackRate?.(0.25);

      if (timecodeHud) {
        timecodeHud.classList.toggle('hidden', !hudVisible);
        timecodeHud.classList.toggle('flex', hudVisible);
        if (hudVisible && exactTimeEl) {
          const now = player?.getCurrentTime?.() ?? 0;
          lastExactTimeStr = now.toFixed(2);
          exactTimeEl.textContent = `${lastExactTimeStr}s`;
        }
        callbacks.onLayoutChanged();
      }
    }
  });

  copyTimeBtn?.addEventListener('click', async () => {
    const player = callbacks.getPlayer();
    const now = player?.getCurrentTime ? player.getCurrentTime().toFixed(2) : lastExactTimeStr;
    await navigator.clipboard?.writeText(now);
    copyTimeBtn.textContent = 'Copied!';
    window.setTimeout(() => {
      copyTimeBtn.textContent = 'Copy';
    }, 1200);
  });

  seekSlider?.addEventListener('input', () => {
    isScrubbing = true;
    const target = Number(seekSlider.value);
    if (currentTimeEl) currentTimeEl.textContent = formatTimestamp(target);
    if (hudVisible && exactTimeEl) exactTimeEl.textContent = `${target.toFixed(2)}s`;
    callbacks.onScrubPreview(target);
  });

  seekSlider?.addEventListener('change', () => {
    const target = Number(seekSlider.value);
    callbacks.getPlayer()?.seekTo?.(target, true);
    isScrubbing = false;
    callbacks.onScrubCommit(target);
  });

  return { setPlayingUI, setDuration, syncTime };
}
