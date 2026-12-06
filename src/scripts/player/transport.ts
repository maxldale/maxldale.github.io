import { formatTimestamp } from '../../utils/media';
import { createDevHudController, type DevHudFxQualityHandle } from './devHud';
import { createLoopController } from './loopControl';
import type { PlayerElements, YTNamespace, YTPlayer } from './types';
import { createVolumeController } from './volumeControl';

export interface TransportCallbacks {
  getPlayer: () => YTPlayer | undefined;
  yt: YTNamespace;
  onScrubPreview: (seconds: number) => void;
  onScrubCommit: (seconds: number) => void;
  onLoopWrap: (startSec: number) => void;
  onLayoutChanged: () => void;
  fxQuality?: DevHudFxQualityHandle;
}

export type CurtainState = 'ready' | 'playing' | 'paused' | 'ended';

export interface TransportController {
  setPlayingUI: (isPlaying: boolean) => void;
  setCurtainState: (state: CurtainState) => void;
  setDuration: (seconds: number) => void;
  syncTime: (seconds: number) => void;
  syncVolume: () => void;
  updateLoop: (currentTime: number, isPlaying: boolean) => void;
  handleEnded: () => boolean;
  cancelLoopTransition: () => void;
  destroy: () => void;
}

const INTERACTIVE_TAGS = new Set(['INPUT', 'TEXTAREA', 'BUTTON']);

export function createTransportController(
  els: PlayerElements,
  callbacks: TransportCallbacks,
): TransportController {
  const {
    playBtn,
    iconPlay,
    iconPause,
    videoOverlay,
    videoCurtain,
    curtainLabel,
    curtainIconPlay,
    curtainIconReplay,
    currentTimeEl,
    durationEl,
    seekSlider,
  } = els;
  const volume = createVolumeController(els, callbacks.getPlayer);
  const loopControl = createLoopController({
    els,
    getPlayer: callbacks.getPlayer,
    volume,
    onWrapToStart: callbacks.onLoopWrap,
  });
  const devHud = createDevHudController(
    els,
    callbacks.getPlayer,
    callbacks.onLayoutChanged,
    callbacks.fxQuality,
  );
  let isScrubbing = false;
  let curtainState: CurtainState = 'ready';

  const setCurtainState = (state: CurtainState) => {
    curtainState = state;
    if (!videoCurtain) return;
    videoCurtain.dataset.state = state;
    videoCurtain.setAttribute('aria-hidden', String(state === 'playing'));
    const isEnded = state === 'ended';
    curtainIconPlay?.classList.toggle('hidden', isEnded);
    curtainIconReplay?.classList.toggle('hidden', !isEnded);
    if (curtainLabel) {
      curtainLabel.textContent = isEnded ? 'Replay' : state === 'paused' ? 'Resume' : 'Play';
    }
  };

  const setPlayingUI = (isPlaying: boolean) => {
    if (isPlaying) setCurtainState('playing');
    if (!playBtn || !iconPlay || !iconPause) return;
    playBtn.setAttribute('aria-label', isPlaying ? 'Pause' : 'Play');
    iconPlay.classList.toggle('hidden', isPlaying);
    iconPause.classList.toggle('hidden', !isPlaying);
  };

  const setDuration = (seconds: number) => {
    loopControl.setDuration(seconds);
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

  const handleCurtainClick = () => {
    const player = callbacks.getPlayer();
    if (!player) return;
    if (curtainState === 'ended') {
      loopControl.cancelTransition();
      player.seekTo?.(0, true);
      player.playVideo();
      callbacks.onLoopWrap(0);
      setCurtainState('playing');
      return;
    }
    player.playVideo();
  };

  const handleCurtainKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.code === 'Space') {
      event.preventDefault();
      handleCurtainClick();
    }
  };

  playBtn?.addEventListener('click', togglePlayPause);
  videoOverlay?.addEventListener('click', togglePlayPause);
  videoCurtain?.addEventListener('click', handleCurtainClick);
  videoCurtain?.addEventListener('keydown', handleCurtainKeyDown);

  const onKeyDown = (event: KeyboardEvent) => {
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
    if (!event.ctrlKey && !event.metaKey && !event.altKey && key === 'r' && !isInteractive && els.repeatable) {
      event.preventDefault();
      loopControl.toggle();
      return;
    }
    if (import.meta.env.DEV && event.ctrlKey && !event.metaKey && !event.altKey && key === 'm') {
      event.preventDefault();
      devHud.toggleHud();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const onSeekInput = () => {
    if (!seekSlider) return;
    isScrubbing = true;
    const target = Number(seekSlider.value);
    if (currentTimeEl) currentTimeEl.textContent = formatTimestamp(target);
    devHud.syncTime(target);
    callbacks.onScrubPreview(target);
  };

  const onSeekChange = () => {
    if (!seekSlider) return;
    const target = Number(seekSlider.value);
    if (curtainState === 'ended') setCurtainState('paused');
    loopControl.cancelTransition();
    callbacks.getPlayer()?.seekTo?.(target, true);
    isScrubbing = false;
    callbacks.onScrubCommit(target);
  };

  seekSlider?.addEventListener('input', onSeekInput);
  seekSlider?.addEventListener('change', onSeekChange);

  const destroy = () => {
    playBtn?.removeEventListener('click', togglePlayPause);
    videoOverlay?.removeEventListener('click', togglePlayPause);
    videoCurtain?.removeEventListener('click', handleCurtainClick);
    videoCurtain?.removeEventListener('keydown', handleCurtainKeyDown);
    window.removeEventListener('keydown', onKeyDown);
    seekSlider?.removeEventListener('input', onSeekInput);
    seekSlider?.removeEventListener('change', onSeekChange);
    loopControl.destroy();
    volume.destroy();
    devHud.destroy();
  };

  return {
    setPlayingUI,
    setCurtainState,
    setDuration,
    syncTime,
    syncVolume: volume.syncVolume,
    updateLoop: loopControl.update,
    handleEnded: loopControl.handleEnded,
    cancelLoopTransition: loopControl.cancelTransition,
    destroy,
  };
}
