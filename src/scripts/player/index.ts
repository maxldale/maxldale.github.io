import { createAmbientGlowController } from './ambientGlow';
import { createSmoothClock } from './clock';
import { queryPlayerElements } from './elements';
import { createGeometryController } from './geometry';
import { bindLyricInteractions } from './lyricBindings';
import { createPlaybackLoop } from './playbackLoop';
import { createSyncHighlighter } from './syncState';
import { createTransportController } from './transport';
import type { YTNamespace, YTPlayer } from './types';
import { whenYouTubeApiReady } from './youtubeApi';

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

  let player: YTPlayer | undefined;

  const scrollToActiveLine = () => {
    if (els.lineEls.length === 0) return;
    const idx = highlighter.getPrimaryLineIndex();
    geometry.scrollToLine(els.lineEls[idx >= 0 ? idx : 0]);
  };

  const interactions = bindLyricInteractions(els, {
    geometry,
    scrollToActiveLine,
    onSeekElement: (el, lineEl) => {
      if (!els.hasTimestamps || !player?.seekTo) return;
      const time = Number(el.dataset.time || 0);
      clock.seek(time, performance.now());
      player.seekTo(time, true);
      player.playVideo();
      interactions.setAutoScroll(true);
      updateHighlight(time, false, 0);
      geometry.scrollToLine(lineEl);
    },
  });

  const updateHighlight = (currentTime: number, allowScroll = true, beatPulse = 0) => {
    if (!els.hasTimestamps) return;
    const { lineChanged } = highlighter.update(currentTime, beatPulse);
    if (lineChanged && allowScroll && interactions.isAutoScroll()) scrollToActiveLine();
  };

  const transport = createTransportController(els, {
    getPlayer: () => player,
    yt,
    onScrubPreview: (seconds) => {
      clock.seek(seconds, performance.now());
      updateHighlight(seconds, false, ambient.update(seconds, loop.isPlaying(), 1 / 60));
    },
    onScrubCommit: (seconds) => {
      clock.seek(seconds, performance.now());
      updateHighlight(seconds, false, ambient.update(seconds, loop.isPlaying(), 1 / 60));
      if (interactions.isAutoScroll()) scrollToActiveLine();
    },
    onLayoutChanged: () => geometry.recalculate(),
  });

  const loop = createPlaybackLoop({
    getPlayer: () => player,
    clock,
    ambient,
    transport,
    onHighlight: updateHighlight,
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
        transport.setPlayingUI(nextPlaying);
        transport.setDuration(player?.getDuration?.() ?? 0);
        const nowMs = performance.now();
        if (nextPlaying) {
          loop.start(nowMs);
          if (interactions.isAutoScroll()) scrollToActiveLine();
        } else {
          loop.pause(nowMs);
        }
      },
    },
  });

  window.addEventListener('pagehide', loop.stop, { once: true });
}

export function initSyncedLyricsPlayers(): void {
  const roots = document.querySelectorAll<HTMLElement>('[data-synced-player]');
  if (roots.length === 0) return;
  whenYouTubeApiReady((yt) => {
    roots.forEach((root) => mountPlayer(root, yt));
  });
}
