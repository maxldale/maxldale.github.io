import { createLoopFadeApplier, getEffectiveLoopEnd, resolveFadeDurations } from './loopFade';
import type { PlayerElements, YTPlayer } from './types';
import type { VolumeController } from './volumeControl';

export interface LoopControllerDeps {
  els: PlayerElements;
  getPlayer: () => YTPlayer | undefined;
  volume: VolumeController;
  onWrapToStart: (startSec: number) => void;
}

export interface LoopController {
  isEnabled: () => boolean;
  toggle: () => void;
  setDuration: (seconds: number) => void;
  update: (currentTime: number, isPlaying: boolean) => void;
  handleEnded: () => boolean;
  cancelTransition: () => void;
  destroy: () => void;
}

export function createLoopController(deps: LoopControllerDeps): LoopController {
  const { els, getPlayer, volume, onWrapToStart } = deps;
  const { repeatBtn, videoLoopVeil, repeatable, loopStart, loopEnd, loopFadeSec } = els;
  const { fadeOutSec, fadeInSec } = resolveFadeDurations(loopFadeSec);
  const startSec = Math.max(0, loopStart ?? 0);
  const fade = createLoopFadeApplier(videoLoopVeil, volume);

  let enabled = false;
  let duration = 0;
  let phase: 'idle' | 'fadingOut' | 'fadingIn' = 'idle';
  let fadeInStartedAtMs = 0;
  let lastWrapAtMs = 0;

  const cancelTransition = () => { phase = 'idle'; fade.reset(); };
  const syncButtonUI = () => {
    if (!repeatBtn) return;
    repeatBtn.dataset.active = String(enabled);
    repeatBtn.setAttribute('aria-pressed', String(enabled));
    repeatBtn.setAttribute('aria-label', enabled ? 'Disable loop repeat (R)' : 'Enable loop repeat (R)');
  };
  const toggle = () => {
    if (!repeatable) return;
    enabled = !enabled;
    syncButtonUI();
    if (!enabled) cancelTransition();
  };
  const triggerWrap = (nowMs: number) => {
    if (nowMs - lastWrapAtMs < 600) return;
    lastWrapAtMs = nowMs;
    phase = 'fadingIn';
    fadeInStartedAtMs = nowMs;
    fade.apply(0, 1);
    const player = getPlayer();
    player?.seekTo?.(startSec, true);
    player?.playVideo?.();
    onWrapToStart(startSec);
  };

  const update = (currentTime: number, isPlaying: boolean) => {
    if (!repeatable || !enabled) { if (phase !== 'idle') cancelTransition(); return; }
    const nowMs = performance.now();
    if (phase === 'fadingIn') {
      if (!isPlaying) return;
      const progress = Math.min(1, (nowMs - fadeInStartedAtMs) / 1000 / fadeInSec);
      fade.applyFadeIn(progress);
      if (progress >= 1) cancelTransition();
      return;
    }
    if (!isPlaying) { if (phase !== 'idle') cancelTransition(); return; }
    const effectiveEnd = getEffectiveLoopEnd(startSec, duration, loopEnd);
    if (effectiveEnd <= startSec + 1) return;
    if (currentTime >= effectiveEnd) { triggerWrap(nowMs); return; }
    const fadeStart = Math.max(startSec, effectiveEnd - fadeOutSec);
    if (currentTime >= fadeStart) {
      phase = 'fadingOut';
      fade.applyFadeOut(Math.min(1, (currentTime - fadeStart) / Math.max(0.15, effectiveEnd - fadeStart)));
    } else if (phase === 'fadingOut') cancelTransition();
  };

  repeatBtn?.addEventListener('click', toggle);
  syncButtonUI();

  return {
    isEnabled: () => enabled, toggle, update, cancelTransition,
    handleEnded: () => { if (!repeatable || !enabled) return false; triggerWrap(performance.now()); return true; },
    setDuration: (seconds: number) => { if (seconds > 0) duration = seconds; },
    destroy: () => { repeatBtn?.removeEventListener('click', toggle); cancelTransition(); },
  };
}
