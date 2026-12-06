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
  syncVolume: () => void;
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
    muteBtn,
    iconVolOn,
    iconVolMuted,
    volumeSlider,
    timecodeHud,
    exactTimeEl,
    copyTimeBtn,
    rateBtns,
  } = els;

  let isScrubbing = false;
  let hudVisible = false;
  let lastExactTimeStr = '0.00';
  let lastNonZeroVolume = 100;

  const setVolumeUI = (volume: number, muted: boolean) => {
    const effectivelyMuted = muted || volume <= 0;
    if (muteBtn) {
      muteBtn.setAttribute('aria-label', effectivelyMuted ? 'Unmute' : 'Mute');
      muteBtn.setAttribute('aria-pressed', String(effectivelyMuted));
    }
    iconVolOn?.classList.toggle('hidden', effectivelyMuted);
    iconVolMuted?.classList.toggle('hidden', !effectivelyMuted);
    if (volumeSlider) {
      volumeSlider.value = String(effectivelyMuted ? 0 : Math.round(volume));
    }
  };

  const syncVolume = () => {
    const player = callbacks.getPlayer();
    if (!player) return;
    const vol = player.getVolume?.() ?? 100;
    const muted = player.isMuted?.() ?? false;
    if (vol > 0) lastNonZeroVolume = vol;
    setVolumeUI(vol, muted);
  };

  const toggleMute = () => {
    const player = callbacks.getPlayer();
    if (!player) return;
    const currentlyMuted = (player.isMuted?.() ?? false) || (player.getVolume?.() ?? 100) <= 0;
    if (currentlyMuted) {
      player.unMute?.();
      const restored = lastNonZeroVolume > 0 ? lastNonZeroVolume : 100;
      player.setVolume?.(restored);
      setVolumeUI(restored, false);
    } else {
      const curVol = player.getVolume?.() ?? 100;
      if (curVol > 0) lastNonZeroVolume = curVol;
      player.mute?.();
      setVolumeUI(curVol, true);
    }
  };

  const setRateUI = (rate: number) => {
    rateBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.rateBtn) === rate));
    });
  };

  const applyPlaybackRate = (rate: number) => {
    callbacks.getPlayer()?.setPlaybackRate?.(rate);
    setRateUI(rate);
  };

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
  muteBtn?.addEventListener('click', toggleMute);

  volumeSlider?.addEventListener('input', () => {
    const player = callbacks.getPlayer();
    const vol = Math.max(0, Math.min(100, Number(volumeSlider.value)));
    if (vol > 0) {
      lastNonZeroVolume = vol;
      player?.unMute?.();
      player?.setVolume?.(vol);
      setVolumeUI(vol, false);
    } else {
      player?.setVolume?.(0);
      player?.mute?.();
      setVolumeUI(0, true);
    }
  });

  window.addEventListener('keydown', (event: KeyboardEvent) => {
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (event.code === 'Space' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'BUTTON') {
      event.preventDefault();
      togglePlayPause();
      return;
    }

    if (
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      event.key.toLowerCase() === 'm' &&
      tag !== 'INPUT' &&
      tag !== 'TEXTAREA' &&
      tag !== 'BUTTON'
    ) {
      event.preventDefault();
      toggleMute();
      return;
    }

    if (import.meta.env.DEV && timecodeHud && event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === 'm') {
      event.preventDefault();
      hudVisible = !hudVisible;
      const player = callbacks.getPlayer();
      applyPlaybackRate(hudVisible ? 0.25 : 1);

      timecodeHud.classList.toggle('hidden', !hudVisible);
      timecodeHud.classList.toggle('flex', hudVisible);
      if (hudVisible && exactTimeEl) {
        const now = player?.getCurrentTime?.() ?? 0;
        lastExactTimeStr = now.toFixed(2);
        exactTimeEl.textContent = `${lastExactTimeStr}s`;
      }
      callbacks.onLayoutChanged();
    }
  });

  if (import.meta.env.DEV) {
    rateBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const rate = Number(btn.dataset.rateBtn);
        if (Number.isFinite(rate) && rate > 0) applyPlaybackRate(rate);
      });
    });

    copyTimeBtn?.addEventListener('click', async () => {
      const player = callbacks.getPlayer();
      const now = player?.getCurrentTime ? player.getCurrentTime().toFixed(2) : lastExactTimeStr;
      const pinText = `@${now}`;
      await navigator.clipboard?.writeText(pinText);
      copyTimeBtn.textContent = `Copied ${pinText}`;
      window.setTimeout(() => {
        copyTimeBtn.textContent = 'Copy @time';
      }, 1200);
    });
  }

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

  return { setPlayingUI, setDuration, syncTime, syncVolume };
}
