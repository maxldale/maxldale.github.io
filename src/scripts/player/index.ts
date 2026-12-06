import { createAmbientGlowController } from './ambientGlow';
import { createSmoothClock } from './clock';
import { createGeometryController } from './geometry';
import { createSyncHighlighter } from './syncState';
import { createTransportController } from './transport';
import { queryPlayerElements, type YTNamespace, type YTPlayer } from './types';
import { whenYouTubeApiReady } from './youtubeApi';

const IDLE_DECAY_DURATION_MS = 1600;
const TRANSPORT_SYNC_INTERVAL_MS = 100;

function mountPlayer(root: HTMLElement, yt: YTNamespace): void {
  if (root.dataset.initialized === 'true') return;
  root.dataset.initialized = 'true';

  const els = queryPlayerElements(root);
  const geometry = createGeometryController(els);
  const highlighter = createSyncHighlighter(els.lineEls, els.wordEls);
  const clock = createSmoothClock();
  const ambient = createAmbientGlowController(
    els.ambientGlow,
    els.videoContainer,
    els.syncDot,
    els.audioProfile,
  );

  let autoScroll = true;
  let isPlaying = false;
  let rafId: number | undefined;
  let lastFrameMs = 0;
  let lastTransportSyncMs = 0;
  let idleDecayUntilMs = 0;
  let player: YTPlayer | undefined;

  const setAutoScroll = (enabled: boolean) => {
    autoScroll = enabled;
    if (!els.syncToggle || !els.syncLabel || !els.syncDot) return;
    els.syncToggle.setAttribute('aria-pressed', String(enabled));
    els.syncLabel.textContent = enabled ? 'Auto-scroll: On' : 'Resume Sync';
    els.syncDot.className = enabled
      ? 'sync-beat-dot h-2 w-2 rounded-full bg-emerald-400'
      : 'sync-beat-dot h-2 w-2 rounded-full bg-amber-400';
  };

  const scrollToActiveLine = () => {
    if (els.lineEls.length === 0) return;
    const idx = highlighter.getPrimaryLineIndex();
    geometry.scrollToLine(els.lineEls[idx >= 0 ? idx : 0]);
  };

  const updateHighlight = (currentTime: number, allowScroll = true, beatPulse = 0) => {
    if (!els.hasTimestamps) return;
    const { lineChanged } = highlighter.update(currentTime, beatPulse);
    if (lineChanged && allowScroll && autoScroll) {
      scrollToActiveLine();
    }
  };

  const stopLoop = () => {
    if (rafId !== undefined) {
      cancelAnimationFrame(rafId);
      rafId = undefined;
    }
  };

  const tick = (nowMs: number) => {
    const dtSec = lastFrameMs > 0 ? (nowMs - lastFrameMs) / 1000 : 1 / 60;
    lastFrameMs = nowMs;

    if (isPlaying) {
      const smoothTime = clock.sample(player, nowMs);
      const beatPulse = ambient.update(smoothTime, true, dtSec);
      updateHighlight(smoothTime, true, beatPulse);

      if (nowMs - lastTransportSyncMs >= TRANSPORT_SYNC_INTERVAL_MS) {
        transport.syncTime(smoothTime);
        lastTransportSyncMs = nowMs;
      }

      rafId = requestAnimationFrame(tick);
      return;
    }

    // Gently ease ambient glow back to calm resting bias light after pausing
    if (nowMs < idleDecayUntilMs) {
      const settledTime = player?.getCurrentTime?.() ?? 0;
      const beatPulse = ambient.update(settledTime, false, dtSec);
      updateHighlight(settledTime, false, beatPulse);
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

  const transport = createTransportController(els, {
    getPlayer: () => player,
    yt,
    onScrubPreview: (seconds) => {
      clock.seek(seconds, performance.now());
      const beatPulse = ambient.update(seconds, isPlaying, 1 / 60);
      updateHighlight(seconds, false, beatPulse);
    },
    onScrubCommit: (seconds) => {
      clock.seek(seconds, performance.now());
      const beatPulse = ambient.update(seconds, isPlaying, 1 / 60);
      updateHighlight(seconds, false, beatPulse);
      if (autoScroll) scrollToActiveLine();
    },
    onLayoutChanged: () => geometry.recalculate(),
  });

  const handleManualScroll = () => {
    if (!geometry.isProgrammaticScroll() && autoScroll) {
      setAutoScroll(false);
    }
  };
  window.addEventListener('wheel', handleManualScroll, { passive: true });
  window.addEventListener('touchmove', handleManualScroll, { passive: true });

  els.syncToggle?.addEventListener('click', () => {
    setAutoScroll(!autoScroll);
    if (autoScroll) scrollToActiveLine();
  });

  player = new yt.Player(`yt-player-${els.videoId}`, {
    events: {
      onReady: () => {
        transport.setDuration(player?.getDuration?.() ?? 0);
        transport.syncVolume();
        geometry.recalculate();
      },
      onStateChange: (event) => {
        const nextPlaying = event.data === yt.PlayerState.PLAYING;
        isPlaying = nextPlaying;
        transport.setPlayingUI(nextPlaying);
        transport.setDuration(player?.getDuration?.() ?? 0);

        const nowMs = performance.now();
        if (nextPlaying) {
          const startNow = player?.getCurrentTime?.() ?? 0;
          clock.seek(startNow, nowMs);
          lastTransportSyncMs = 0;
          const beatPulse = ambient.update(startNow, true, 1 / 60);
          updateHighlight(startNow, true, beatPulse);
          if (autoScroll) scrollToActiveLine();
          ensureLoop();
        } else {
          const settled = clock.pause(player, nowMs);
          transport.syncTime(settled);
          idleDecayUntilMs = nowMs + IDLE_DECAY_DURATION_MS;
          ensureLoop();
        }
      },
    },
  });

  const seekToElement = (el: HTMLElement, lineEl: HTMLElement) => {
    if (!els.hasTimestamps || !player?.seekTo) return;
    const time = Number(el.dataset.time || 0);
    clock.seek(time, performance.now());
    player.seekTo(time, true);
    player.playVideo();
    setAutoScroll(true);
    updateHighlight(time, false, 0);
    geometry.scrollToLine(lineEl);
  };

  els.wordEls.forEach((wordEl) => {
    wordEl.addEventListener('click', (event) => {
      event.stopPropagation();
      const parentLine = els.lineEls[Number(wordEl.dataset.lineIndex)];
      if (parentLine) seekToElement(wordEl, parentLine);
    });
  });

  els.lineEls.forEach((lineEl) => {
    lineEl.addEventListener('click', () => seekToElement(lineEl, lineEl));
    lineEl.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        seekToElement(lineEl, lineEl);
      }
    });
  });

  window.addEventListener('pagehide', stopLoop, { once: true });
}

export function initSyncedLyricsPlayers(): void {
  const roots = document.querySelectorAll<HTMLElement>('[data-synced-player]');
  if (roots.length === 0) return;

  whenYouTubeApiReady((yt) => {
    roots.forEach((root) => mountPlayer(root, yt));
  });
}
