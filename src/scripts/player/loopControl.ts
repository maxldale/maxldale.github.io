import type { PlayerElements, YTPlayer } from './types';
import type { VolumeController } from './volumeControl';

const DEFAULT_FADE_SEC = 1.8;
const END_MARGIN_SEC = 0.45;
const MIN_DURATION_FOR_LOOP_SEC = 4;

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

function easeInOutSine(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 0.5 - 0.5 * Math.cos(Math.PI * c);
}

export function createLoopController(deps: LoopControllerDeps): LoopController {
  const { els, getPlayer, volume, onWrapToStart } = deps;
  const { repeatBtn, videoLoopVeil, repeatable, loopStart, loopEnd, loopFadeSec } = els;
  const fadeOutSec = Math.max(0.25, loopFadeSec ?? DEFAULT_FADE_SEC);
  const fadeInSec = Math.max(0.25, Math.min(fadeOutSec * 0.85, 1.5));
  const startSec = Math.max(0, loopStart ?? 0);

  let enabled = false;
  let duration = 0;
  let phase: 'idle' | 'fadingOut' | 'fadingIn' = 'idle';
  let fadeInStartedAtMs = 0;
  let lastWrapAtMs = 0;
  let lastAppliedGain = 1;
  let lastAppliedVeil = 0;

  const setVeil = (opacity: number) => {
    const clamped = Math.max(0, Math.min(1, opacity));
    if (Math.abs(clamped - lastAppliedVeil) < 0.004 && !(clamped === 0 && lastAppliedVeil !== 0)) {
      return;
    }
    lastAppliedVeil = clamped;
    if (videoLoopVeil) {
      videoLoopVeil.style.opacity = clamped <= 0.001 ? '0' : clamped.toFixed(3);
    }
  };

  const applyGain = (gain: number) => {
    const clamped = Math.max(0, Math.min(1, gain));
    if (Math.abs(clamped - lastAppliedGain) < 0.01 && !(clamped === 1 && lastAppliedGain !== 1)) {
      return;
    }
    lastAppliedGain = clamped;
    volume.setFadeGain(clamped);
  };

  const cancelTransition = () => {
    phase = 'idle';
    applyGain(1);
    setVeil(0);
  };

  const syncButtonUI = () => {
    if (!repeatBtn) return;
    repeatBtn.dataset.active = String(enabled);
    repeatBtn.setAttribute('aria-pressed', String(enabled));
    repeatBtn.setAttribute(
      'aria-label',
      enabled ? 'Disable loop repeat (R)' : 'Enable loop repeat (R)',
    );
  };

  const toggle = () => {
    if (!repeatable) return;
    enabled = !enabled;
    syncButtonUI();
    if (!enabled) cancelTransition();
  };

  const getEffectiveEnd = (): number => {
    if (loopEnd !== undefined && loopEnd > startSec + 1) {
      return duration > 0 ? Math.min(loopEnd, Math.max(startSec + 1, duration - 0.15)) : loopEnd;
    }
    if (duration <= MIN_DURATION_FOR_LOOP_SEC) return 0;
    return Math.max(startSec + 1, duration - END_MARGIN_SEC);
  };

  const triggerWrap = (nowMs: number) => {
    if (nowMs - lastWrapAtMs < 600) return;
    lastWrapAtMs = nowMs;
    phase = 'fadingIn';
    fadeInStartedAtMs = nowMs;
    applyGain(0);
    setVeil(1);
    const player = getPlayer();
    player?.seekTo?.(startSec, true);
    player?.playVideo?.();
    onWrapToStart(startSec);
  };

  const update = (currentTime: number, isPlaying: boolean) => {
    if (!repeatable || !enabled) {
      if (phase !== 'idle') cancelTransition();
      return;
    }

    const nowMs = performance.now();
    if (phase === 'fadingIn') {
      if (!isPlaying) return;
      const elapsedSec = (nowMs - fadeInStartedAtMs) / 1000;
      const progress = Math.min(1, elapsedSec / fadeInSec);
      const eased = easeInOutSine(progress);
      applyGain(eased);
      setVeil(1 - eased);
      if (progress >= 1) {
        phase = 'idle';
        applyGain(1);
        setVeil(0);
      }
      return;
    }

    if (!isPlaying) {
      if (phase !== 'idle') cancelTransition();
      return;
    }

    const effectiveEnd = getEffectiveEnd();
    if (effectiveEnd <= startSec + 1) return;

    const fadeStart = Math.max(startSec, effectiveEnd - fadeOutSec);
    if (currentTime >= effectiveEnd) {
      triggerWrap(nowMs);
      return;
    }

    if (currentTime >= fadeStart) {
      phase = 'fadingOut';
      const progress = Math.min(1, (currentTime - fadeStart) / Math.max(0.15, effectiveEnd - fadeStart));
      const eased = easeInOutSine(progress);
      applyGain(1 - eased);
      setVeil(eased);
    } else if (phase === 'fadingOut') {
      // User scrubbed back before fade window
      cancelTransition();
    }
  };

  const handleEnded = (): boolean => {
    if (!repeatable || !enabled) return false;
    triggerWrap(performance.now());
    return true;
  };

  repeatBtn?.addEventListener('click', toggle);
  syncButtonUI();

  const destroy = () => {
    repeatBtn?.removeEventListener('click', toggle);
    cancelTransition();
  };

  return {
    isEnabled: () => enabled,
    toggle,
    setDuration: (seconds: number) => {
      if (seconds > 0) duration = seconds;
    },
    update,
    handleEnded,
    cancelTransition,
    destroy,
  };
}
