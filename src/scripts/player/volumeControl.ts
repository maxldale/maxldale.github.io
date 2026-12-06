import { clamp01 } from './audioMath';
import type { PlayerElements, YTPlayer } from './types';

export interface VolumeController {
  syncVolume: () => void;
  toggleMute: () => void;
  setFadeGain: (gain: number) => void;
  destroy: () => void;
}

const clampPercent = (value: number): number => Math.round(clamp01(value / 100) * 100);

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
    if (volumeSlider) volumeSlider.value = String(effectivelyMuted ? 0 : Math.round(volume));
  };

  const applyEffectiveVolume = () => {
    const player = getPlayer();
    if (!player) return;
    if (userMuted || userVolume <= 0) { player.mute?.(); return; }
    player.unMute?.();
    player.setVolume?.(clampPercent(userVolume * fadeGain));
  };

  const commitUserVolume = (volume: number, muted: boolean) => {
    userVolume = volume;
    userMuted = muted;
    if (!muted && volume > 0) lastNonZeroVolume = volume;
    applyEffectiveVolume();
    setVolumeUI(volume, muted);
  };

  const syncVolume = () => {
    const player = getPlayer();
    if (!player) return;
    if (fadeGain >= 0.99) {
      userVolume = player.getVolume?.() ?? 100;
      userMuted = player.isMuted?.() ?? false;
      if (userVolume > 0) lastNonZeroVolume = userVolume;
    }
    setVolumeUI(userVolume, userMuted);
  };

  const toggleMute = () => {
    if (!getPlayer()) return;
    if (userMuted || userVolume <= 0) {
      commitUserVolume(lastNonZeroVolume > 0 ? lastNonZeroVolume : 100, false);
    } else {
      if (userVolume > 0) lastNonZeroVolume = userVolume;
      commitUserVolume(userVolume, true);
    }
  };

  const setFadeGain = (gain: number) => {
    fadeGain = clamp01(gain);
    if (!userMuted && userVolume > 0) getPlayer()?.setVolume?.(clampPercent(userVolume * fadeGain));
  };

  const onSliderInput = () => {
    const vol = clampPercent(Number(volumeSlider?.value ?? 100));
    if (vol <= 0) getPlayer()?.setVolume?.(0);
    commitUserVolume(vol, vol <= 0);
  };

  muteBtn?.addEventListener('click', toggleMute);
  volumeSlider?.addEventListener('input', onSliderInput);

  return {
    syncVolume, toggleMute, setFadeGain,
    destroy: () => {
      muteBtn?.removeEventListener('click', toggleMute);
      volumeSlider?.removeEventListener('input', onSliderInput);
    },
  };
}
