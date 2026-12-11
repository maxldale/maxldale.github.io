import {
  createDevHudController,
  type DevHudClockOffsetHandle,
  type DevHudFxQualityHandle,
} from './devHud';
import { createLoopController } from './loopControl';
import { createCurtainController, type CurtainState } from './transportCurtain';
import { bindTransportKeys } from './transportKeys';
import { createSeekController } from './transportSeek';
import type { PlayerElements, YTNamespace, YTPlayer } from './types';
import { createVolumeController } from './volumeControl';

export type { CurtainState };

export interface TransportCallbacks {
  getPlayer: () => YTPlayer | undefined;
  yt: YTNamespace;
  onScrubPreview: (seconds: number) => void;
  onScrubCommit: (seconds: number) => void;
  onLoopWrap: (startSec: number) => void;
  onLayoutChanged: () => void;
  fxQuality?: DevHudFxQualityHandle;
  clockOffset?: DevHudClockOffsetHandle;
}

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

export function createTransportController(
  els: PlayerElements,
  callbacks: TransportCallbacks,
): TransportController {
  const { playBtn, iconPlay, iconPause, videoOverlay } = els;
  const volume = createVolumeController(els, callbacks.getPlayer);
  const loopControl = createLoopController({
    els, getPlayer: callbacks.getPlayer, volume, onWrapToStart: callbacks.onLoopWrap,
  });
  const devHud = createDevHudController(
    els, callbacks.getPlayer, callbacks.onLayoutChanged, callbacks.fxQuality, callbacks.clockOffset,
  );
  const curtain = createCurtainController({
    els, getPlayer: callbacks.getPlayer,
    cancelLoopTransition: loopControl.cancelTransition, onLoopWrap: callbacks.onLoopWrap,
  });
  const seek = createSeekController({
    els, getPlayer: callbacks.getPlayer, onSyncDevTime: devHud.syncTime,
    onScrubPreview: callbacks.onScrubPreview, onScrubCommit: callbacks.onScrubCommit,
    onBeforeCommit: () => {
      if (curtain.getState() === 'ended') curtain.setState('paused');
      loopControl.cancelTransition();
    },
  });

  const setPlayingUI = (isPlaying: boolean) => {
    if (isPlaying) curtain.setState('playing');
    if (!playBtn || !iconPlay || !iconPause) return;
    playBtn.setAttribute('aria-label', isPlaying ? 'Pause' : 'Play');
    iconPlay.classList.toggle('hidden', isPlaying);
    iconPause.classList.toggle('hidden', !isPlaying);
  };

  const togglePlayPause = () => {
    const player = callbacks.getPlayer();
    if (!player?.getPlayerState) return;
    if (player.getPlayerState() === callbacks.yt.PlayerState.PLAYING) player.pauseVideo();
    else player.playVideo();
  };

  playBtn?.addEventListener('click', togglePlayPause);
  videoOverlay?.addEventListener('click', togglePlayPause);
  const unbindKeys = bindTransportKeys({
    repeatable: els.repeatable, togglePlayPause,
    toggleMute: volume.toggleMute, toggleLoop: loopControl.toggle, toggleDevHud: devHud.toggleHud,
  });

  return {
    setPlayingUI, setCurtainState: curtain.setState, syncTime: seek.syncTime,
    syncVolume: volume.syncVolume, updateLoop: loopControl.update,
    handleEnded: loopControl.handleEnded, cancelLoopTransition: loopControl.cancelTransition,
    setDuration: (seconds) => { loopControl.setDuration(seconds); seek.setDuration(seconds); },
    destroy: () => {
      playBtn?.removeEventListener('click', togglePlayPause);
      videoOverlay?.removeEventListener('click', togglePlayPause);
      unbindKeys(); seek.destroy(); curtain.destroy(); loopControl.destroy(); volume.destroy(); devHud.destroy();
    },
  };
}
