import type { AmbientGlowController } from './ambientGlow';
import type { SmoothClock } from './clock';
import type { TransportController } from './transport';
import type { YTPlayer } from './types';

const IDLE_DECAY_DURATION_MS = 1600;
const TRANSPORT_SYNC_INTERVAL_MS = 100;

export interface PlaybackLoopDeps {
  getPlayer: () => YTPlayer | undefined;
  clock: SmoothClock;
  ambient: AmbientGlowController;
  transport: TransportController;
  onHighlight: (time: number, allowScroll: boolean, beatPulse: number) => void;
  onFrameDelta?: (deltaMs: number) => void;
}

export interface PlaybackLoop {
  isPlaying: () => boolean;
  start: (nowMs: number) => void;
  pause: (nowMs: number) => void;
  stop: () => void;
}

export function createPlaybackLoop(deps: PlaybackLoopDeps): PlaybackLoop {
  let playing = false;
  let rafId: number | undefined;
  let lastFrameMs = 0;
  let lastTransportSyncMs = 0;
  let idleDecayUntilMs = 0;

  const stop = () => {
    if (rafId !== undefined) {
      cancelAnimationFrame(rafId);
      rafId = undefined;
    }
  };

  const tick = (nowMs: number) => {
    const rawDeltaMs = lastFrameMs > 0 ? nowMs - lastFrameMs : 1000 / 60;
    const dtSec = rawDeltaMs / 1000;
    lastFrameMs = nowMs;

    if (playing) {
      if (rawDeltaMs > 0 && rawDeltaMs < 250) {
        deps.onFrameDelta?.(rawDeltaMs);
      }
      const smoothTime = deps.clock.sample(deps.getPlayer(), nowMs);
      deps.transport.updateLoop(smoothTime, true);
      const beatPulse = deps.ambient.update(smoothTime, true, dtSec);
      deps.onHighlight(smoothTime, true, beatPulse);
      if (nowMs - lastTransportSyncMs >= TRANSPORT_SYNC_INTERVAL_MS) {
        deps.transport.syncTime(smoothTime);
        lastTransportSyncMs = nowMs;
      }
      rafId = requestAnimationFrame(tick);
      return;
    }

    if (nowMs < idleDecayUntilMs) {
      const settledTime = deps.getPlayer()?.getCurrentTime?.() ?? 0;
      const beatPulse = deps.ambient.update(settledTime, false, dtSec);
      deps.onHighlight(settledTime, false, beatPulse);
      rafId = requestAnimationFrame(tick);
      return;
    }

    rafId = undefined;
  };

  const ensureLoop = () => {
    if (rafId === undefined) {
      lastFrameMs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  };

  const start = (nowMs: number) => {
    playing = true;
    const pendingTarget = deps.clock.getPendingSeekTarget();
    const startNow = pendingTarget ?? (deps.getPlayer()?.getCurrentTime?.() ?? 0);
    if (pendingTarget === null) deps.clock.seek(startNow, nowMs, false);
    lastTransportSyncMs = 0;
    const beatPulse = deps.ambient.update(startNow, true, 1 / 60);
    deps.onHighlight(startNow, true, beatPulse);
    ensureLoop();
  };

  const pause = (nowMs: number) => {
    playing = false;
    const settled = deps.clock.pause(deps.getPlayer(), nowMs);
    deps.transport.syncTime(settled);
    idleDecayUntilMs = nowMs + IDLE_DECAY_DURATION_MS;
    ensureLoop();
  };

  return { isPlaying: () => playing, start, pause, stop };
}
