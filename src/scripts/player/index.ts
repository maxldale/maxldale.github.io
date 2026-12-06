import { createGeometryController } from './geometry';
import { createSyncHighlighter } from './syncState';
import { createTransportController } from './transport';
import { queryPlayerElements, type YTNamespace, type YTPlayer } from './types';
import { whenYouTubeApiReady } from './youtubeApi';

const POLL_INTERVAL_MS = 40;

function mountPlayer(root: HTMLElement, yt: YTNamespace): void {
  if (root.dataset.initialized === 'true') return;
  root.dataset.initialized = 'true';

  const els = queryPlayerElements(root);
  const geometry = createGeometryController(els);
  const highlighter = createSyncHighlighter(els.lineEls, els.wordEls);

  let autoScroll = true;
  let pollTimer: number | undefined;
  let player: YTPlayer | undefined;

  const setAutoScroll = (enabled: boolean) => {
    autoScroll = enabled;
    if (!els.syncToggle || !els.syncLabel || !els.syncDot) return;
    els.syncToggle.setAttribute('aria-pressed', String(enabled));
    els.syncLabel.textContent = enabled ? 'Auto-scroll: On' : 'Resume Sync';
    els.syncDot.className = enabled
      ? 'h-2 w-2 rounded-full bg-emerald-400'
      : 'h-2 w-2 rounded-full bg-amber-400';
  };

  const scrollToActiveLine = () => {
    if (els.lineEls.length === 0) return;
    const idx = highlighter.getPrimaryLineIndex();
    geometry.scrollToLine(els.lineEls[idx >= 0 ? idx : 0]);
  };

  const updateHighlight = (currentTime: number, allowScroll = true) => {
    if (!els.hasTimestamps) return;
    const { lineChanged } = highlighter.update(currentTime);
    if (lineChanged && allowScroll && autoScroll) {
      scrollToActiveLine();
    }
  };

  const transport = createTransportController(els, {
    getPlayer: () => player,
    yt,
    onScrubPreview: (seconds) => updateHighlight(seconds, false),
    onScrubCommit: (seconds) => {
      updateHighlight(seconds, false);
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
        geometry.recalculate();
      },
      onStateChange: (event) => {
        const isPlaying = event.data === yt.PlayerState.PLAYING;
        transport.setPlayingUI(isPlaying);
        transport.setDuration(player?.getDuration?.() ?? 0);

        if (isPlaying) {
          const startNow = player?.getCurrentTime?.() ?? 0;
          updateHighlight(startNow, true);
          if (autoScroll) scrollToActiveLine();

          if (pollTimer) clearInterval(pollTimer);
          pollTimer = window.setInterval(() => {
            const now = player?.getCurrentTime?.() ?? 0;
            transport.syncTime(now);
            updateHighlight(now);
          }, POLL_INTERVAL_MS);
        } else if (pollTimer) {
          clearInterval(pollTimer);
        }
      },
    },
  });

  const seekToElement = (el: HTMLElement, lineEl: HTMLElement) => {
    if (!els.hasTimestamps || !player?.seekTo) return;
    const time = Number(el.dataset.time || 0);
    player.seekTo(time, true);
    player.playVideo();
    setAutoScroll(true);
    updateHighlight(time);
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
}

export function initSyncedLyricsPlayers(): void {
  const roots = document.querySelectorAll<HTMLElement>('[data-synced-player]');
  if (roots.length === 0) return;

  whenYouTubeApiReady((yt) => {
    roots.forEach((root) => mountPlayer(root, yt));
  });
}
