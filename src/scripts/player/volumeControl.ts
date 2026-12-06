import type { PlayerElements, YTPlayer } from './types';

export interface VolumeController {
  syncVolume: () => void;
  toggleMute: () => void;
}

export function createVolumeController(
  els: PlayerElements,
  getPlayer: () => YTPlayer | undefined,
): VolumeController {
  const { muteBtn, iconVolOn, iconVolMuted, volumeSlider } = els;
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
    const player = getPlayer();
    if (!player) return;
    const vol = player.getVolume?.() ?? 100;
    const muted = player.isMuted?.() ?? false;
    if (vol > 0) lastNonZeroVolume = vol;
    setVolumeUI(vol, muted);
  };

  const toggleMute = () => {
    const player = getPlayer();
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

  muteBtn?.addEventListener('click', toggleMute);
  volumeSlider?.addEventListener('input', () => {
    const player = getPlayer();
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

  return { syncVolume, toggleMute };
}
