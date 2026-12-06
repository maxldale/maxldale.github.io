import type { PlayerElements, YTPlayer } from './types';

export interface VolumeController {
  syncVolume: () => void;
  toggleMute: () => void;
  setFadeGain: (gain: number) => void;
  destroy: () => void;
}

export function createVolumeController(
  els: PlayerElements,
  getPlayer: () => YTPlayer | undefined,
): VolumeController {
  const { muteBtn, iconVolOn, iconVolMuted, volumeSlider } = els;
  let lastNonZeroVolume = 100;
  let userVolume = 100;
  let userMuted = false;
  let fadeGain = 1;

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

  const applyEffectiveVolume = () => {
    const player = getPlayer();
    if (!player) return;
    if (userMuted || userVolume <= 0) {
      player.mute?.();
      return;
    }
    player.unMute?.();
    player.setVolume?.(Math.round(Math.max(0, Math.min(100, userVolume * fadeGain))));
  };

  const syncVolume = () => {
    const player = getPlayer();
    if (!player) return;
    const vol = player.getVolume?.() ?? 100;
    const muted = player.isMuted?.() ?? false;
    if (fadeGain >= 0.99) {
      userVolume = vol;
      userMuted = muted;
      if (vol > 0) lastNonZeroVolume = vol;
    }
    setVolumeUI(userVolume, userMuted);
  };

  const toggleMute = () => {
    const player = getPlayer();
    if (!player) return;
    const currentlyMuted = userMuted || userVolume <= 0;
    if (currentlyMuted) {
      const restored = lastNonZeroVolume > 0 ? lastNonZeroVolume : 100;
      userVolume = restored;
      userMuted = false;
      applyEffectiveVolume();
      setVolumeUI(restored, false);
    } else {
      if (userVolume > 0) lastNonZeroVolume = userVolume;
      userMuted = true;
      player.mute?.();
      setVolumeUI(userVolume, true);
    }
  };

  const setFadeGain = (gain: number) => {
    fadeGain = Math.max(0, Math.min(1, gain));
    if (!userMuted && userVolume > 0) {
      getPlayer()?.setVolume?.(Math.round(Math.max(0, Math.min(100, userVolume * fadeGain))));
    }
  };

  const onSliderInput = () => {
    const player = getPlayer();
    const vol = Math.max(0, Math.min(100, Number(volumeSlider?.value ?? 100)));
    userVolume = vol;
    if (vol > 0) {
      lastNonZeroVolume = vol;
      userMuted = false;
      applyEffectiveVolume();
      setVolumeUI(vol, false);
    } else {
      userMuted = true;
      player?.setVolume?.(0);
      player?.mute?.();
      setVolumeUI(0, true);
    }
  };

  muteBtn?.addEventListener('click', toggleMute);
  volumeSlider?.addEventListener('input', onSliderInput);

  const destroy = () => {
    muteBtn?.removeEventListener('click', toggleMute);
    volumeSlider?.removeEventListener('input', onSliderInput);
  };

  return { syncVolume, toggleMute, setFadeGain, destroy };
}
