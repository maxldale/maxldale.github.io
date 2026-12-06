import { formatTimestamp } from '../../utils/media';
import { createDevHudController } from './devHud';
import type { PlayerElements, YTNamespace, YTPlayer } from './types';
import { createVolumeController } from './volumeControl';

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
  syncVolume: () => void;
}

const INTERACTIVE_TAGS = new Set(['INPUT', 'TEXTAREA', 'BUTTON']);

export function createTransportController(
  els: PlayerElements,
  callbacks: TransportCallbacks,
): TransportController {
  const { playBtn, iconPlay, iconPause, videoOverlay, currentTimeEl, durationEl, seekSlider } = els;
  const volume = createVolumeController(els, callbacks.getPlayer);
  const devHud = createDevHudController(els, callbacks.getPlayer, callbacks.onLayoutChanged);
  let isScrubbing = false;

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
    devHud.syncTime(seconds);
    if (!isScrubbing && seekSlider) seekSlider.value = String(seconds);
    if (currentTimeEl) currentTimeEl.textContent = formatTimestamp(seconds);
  };

  const togglePlayPause = () => {
    const player = callbacks.getPlayer();
    if (!player?.getPlayerState) return;
    if (player.getPlayerState() === callbacks.yt.PlayerState.PLAYING) player.pauseVideo();
    else player.playVideo();
  };

  playBtn?.addEventListener('click', togglePlayPause);
  videoOverlay?.addEventListener('click', togglePlayPause);

  window.addEventListener('keydown', (event: KeyboardEvent) => {
    const tag = (event.target as HTMLElement | null)?.tagName ?? '';
    const isInteractive = INTERACTIVE_TAGS.has(tag);
    if (event.code === 'Space' && !isInteractive) {
      event.preventDefault();
      togglePlayPause();
      return;
    }
    const key = event.key.toLowerCase();
    if (!event.ctrlKey && !event.metaKey && !event.altKey && key === 'm' && !isInteractive) {
      event.preventDefault();
      volume.toggleMute();
      return;
    }
    if (import.meta.env.DEV && event.ctrlKey && !event.metaKey && !event.altKey && key === 'm') {
      event.preventDefault();
      devHud.toggleHud();
    }
  });

  seekSlider?.addEventListener('input', () => {
    isScrubbing = true;
    const target = Number(seekSlider.value);
    if (currentTimeEl) currentTimeEl.textContent = formatTimestamp(target);
    devHud.syncTime(target);
    callbacks.onScrubPreview(target);
  });

  seekSlider?.addEventListener('change', () => {
    const target = Number(seekSlider.value);
    callbacks.getPlayer()?.seekTo?.(target, true);
    isScrubbing = false;
    callbacks.onScrubCommit(target);
  });

  return { setPlayingUI, setDuration, syncTime, syncVolume: volume.syncVolume };
}
