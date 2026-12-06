import type { YTPlayer } from './types';

export interface SmoothClock {
  sample: (player: YTPlayer | undefined, nowMs: number) => number;
  seek: (seconds: number, nowMs: number) => void;
  pause: (player: YTPlayer | undefined, nowMs: number) => number;
}

const MAX_EXTRAPOLATION_SEC = 0.35;
const HARD_RESYNC_DELTA_SEC = 0.45;
const SOFT_BLEND_FACTOR = 0.65;

/**
 * Interpolates smooth 60fps playback time over YouTube IFrame API's ~200-250ms
 * getCurrentTime() ticks, respecting playbackRate and clamping during buffering.
 */
export function createSmoothClock(): SmoothClock {
  let anchorYtTime = 0;
  let anchorPerfMs = 0;
  let lastRawYtTime = -1;
  let lastEstimatedTime = 0;
  let lastRate = 1;

  const seek = (seconds: number, nowMs: number) => {
    const safe = Number.isFinite(seconds) && seconds >= 0 ? seconds : 0;
    anchorYtTime = safe;
    lastRawYtTime = safe;
    lastEstimatedTime = safe;
    anchorPerfMs = nowMs;
  };

  const pause = (player: YTPlayer | undefined, nowMs: number) => {
    const raw = player?.getCurrentTime?.();
    const settled = typeof raw === 'number' && Number.isFinite(raw) ? raw : lastEstimatedTime;
    seek(settled, nowMs);
    return settled;
  };

  const sample = (player: YTPlayer | undefined, nowMs: number) => {
    const raw = player?.getCurrentTime?.();
    const rate = player?.getPlaybackRate?.() ?? lastRate;
    if (Number.isFinite(rate) && rate > 0) lastRate = rate;

    if (typeof raw === 'number' && Number.isFinite(raw)) {
      if (anchorPerfMs === 0) {
        seek(raw, nowMs);
        return raw;
      }

      if (Math.abs(raw - lastRawYtTime) > 0.001) {
        const delta = raw - lastEstimatedTime;
        if (Math.abs(delta) > HARD_RESYNC_DELTA_SEC) {
          anchorYtTime = raw;
        } else {
          anchorYtTime = lastEstimatedTime + delta * SOFT_BLEND_FACTOR;
        }
        anchorPerfMs = nowMs;
        lastRawYtTime = raw;
      }
    }

    const elapsedSec = Math.max(0, Math.min((nowMs - anchorPerfMs) / 1000, MAX_EXTRAPOLATION_SEC));
    lastEstimatedTime = Math.max(0, anchorYtTime + elapsedSec * lastRate);
    return lastEstimatedTime;
  };

  return { sample, seek, pause };
}
