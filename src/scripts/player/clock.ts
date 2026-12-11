import type { YTPlayer } from './types';

export interface SmoothClock {
  sample: (player: YTPlayer | undefined, nowMs: number) => number;
  seek: (seconds: number, nowMs: number, awaitPlayerTick?: boolean) => void;
  pause: (player: YTPlayer | undefined, nowMs: number) => number;
  getAudioOffsetMs: () => number;
  setAudioOffsetMs: (offsetMs: number) => void;
  getPendingSeekTarget: () => number | null;
}

const MAX_EXTRAPOLATION_SEC = 0.28;
const HARD_RESYNC_DELTA_SEC = 0.075;
const SOFT_BLEND_FACTOR = 0.82;
const PENDING_SEEK_TOLERANCE_SEC = 0.35;
const PENDING_SEEK_TIMEOUT_MS = 1200;
const MAX_AUDIO_OFFSET_MS = 500;

function clampOffsetMs(ms: number): number {
  return Number.isFinite(ms) ? Math.max(-MAX_AUDIO_OFFSET_MS, Math.min(MAX_AUDIO_OFFSET_MS, Math.round(ms))) : 0;
}

/**
 * Interpolates smooth 60fps playback time over YouTube IFrame API's ~200-250ms
 * getCurrentTime() ticks, clamping drift to <=75ms and holding pending seeks.
 */
export function createSmoothClock(initialOffsetMs = 0): SmoothClock {
  let anchorYtTime = 0;
  let anchorPerfMs = 0;
  let lastRawYtTime = -1;
  let lastEstimatedTime = 0;
  let lastRate = 1;
  let pendingSeekTarget: number | null = null;
  let pendingSeekSetMs = 0;
  let audioOffsetMs = clampOffsetMs(initialOffsetMs);

  const applyOffset = (rawTime: number) => Math.max(0, rawTime + audioOffsetMs / 1000);

  const seek = (seconds: number, nowMs: number, awaitPlayerTick = false) => {
    const safe = Number.isFinite(seconds) && seconds >= 0 ? seconds : 0;
    anchorYtTime = safe;
    lastEstimatedTime = safe;
    anchorPerfMs = nowMs;
    if (awaitPlayerTick) {
      pendingSeekTarget = safe;
      pendingSeekSetMs = nowMs;
      lastRawYtTime = -1;
    } else {
      pendingSeekTarget = null;
      lastRawYtTime = safe;
    }
  };

  const pause = (player: YTPlayer | undefined, nowMs: number) => {
    const raw = player?.getCurrentTime?.();
    const settled = typeof raw === 'number' && Number.isFinite(raw) ? raw : lastEstimatedTime;
    seek(settled, nowMs, false);
    return applyOffset(settled);
  };

  const sample = (player: YTPlayer | undefined, nowMs: number) => {
    const raw = player?.getCurrentTime?.();
    const rate = player?.getPlaybackRate?.() ?? lastRate;
    if (Number.isFinite(rate) && rate > 0) lastRate = rate;

    if (pendingSeekTarget !== null) {
      const hasRaw = typeof raw === 'number' && Number.isFinite(raw);
      const nearTarget = hasRaw && Math.abs(raw - pendingSeekTarget) <= PENDING_SEEK_TOLERANCE_SEC;
      const timedOut = nowMs - pendingSeekSetMs >= PENDING_SEEK_TIMEOUT_MS;
      if (nearTarget || (timedOut && hasRaw)) {
        pendingSeekTarget = null;
        anchorYtTime = raw;
        anchorPerfMs = nowMs;
        lastRawYtTime = raw;
        lastEstimatedTime = raw;
        return applyOffset(raw);
      }
      return applyOffset(pendingSeekTarget);
    }

    if (typeof raw === 'number' && Number.isFinite(raw)) {
      if (anchorPerfMs === 0) {
        seek(raw, nowMs, false);
        return applyOffset(raw);
      }
      if (Math.abs(raw - lastRawYtTime) > 0.001) {
        const delta = raw - lastEstimatedTime;
        anchorYtTime = Math.abs(delta) > HARD_RESYNC_DELTA_SEC
          ? raw
          : lastEstimatedTime + delta * SOFT_BLEND_FACTOR;
        anchorPerfMs = nowMs;
        lastRawYtTime = raw;
      }
    }

    const elapsedSec = Math.max(0, Math.min((nowMs - anchorPerfMs) / 1000, MAX_EXTRAPOLATION_SEC));
    lastEstimatedTime = Math.max(0, anchorYtTime + elapsedSec * lastRate);
    return applyOffset(lastEstimatedTime);
  };

  return {
    sample,
    seek,
    pause,
    getAudioOffsetMs: () => audioOffsetMs,
    setAudioOffsetMs: (offsetMs: number) => { audioOffsetMs = clampOffsetMs(offsetMs); },
    getPendingSeekTarget: () => pendingSeekTarget,
  };
}
