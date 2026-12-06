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
import { createYouTubePlayerInstance } from './youtubeMount';

function mountPlayer(root: HTMLElement, yt: YTNamespace): void {
  if (root.dataset.initialized === 'true') return;
  root.dataset.initialized = 'true';

  const els = queryPlayerElements(root);
  const geometry = createGeometryController(els);
  const highlighter = createSyncHighlighter(
    els.lineEls,
    els.wordEls,
    {
      backdropEl: els.viewportFxBackdrop,
      dialogueEl: els.viewportFxDialogue,
      overlayEl: els.viewportFxOverlay,
      videoContainer: els.videoContainer,
      videoIrisEl: els.videoIris,
      theaterManifestUrl: els.theaterManifestUrl,
    },
    geometry.getLayoutSnapshot,
  );
  const clock = createSmoothClock();
  const ambient = createAmbientGlowController(els.ambientGlow, els.videoContainer, els.syncDot, els.audioProfile);
  let player: YTPlayer | undefined;
  let cancelLoopTransition: (() => void) | undefined;
  let hideEndScreen: (() => void) | undefined;

  const scrollToActiveLine = () => {
    if (els.lineEls.length === 0) return;
    const idx = highlighter.getPrimaryLineIndex();
    geometry.scrollToLine(els.lineEls[idx >= 0 ? idx : 0]);
  };

  const updateHighlight = (currentTime: number, allowScroll = true, beatPulse = 0) => {
    if (!els.hasTimestamps) return;
    const { lineChanged } = highlighter.update(currentTime, beatPulse);
    if (lineChanged && allowScroll && interactions.isAutoScroll()) scrollToActiveLine();
  };

  const interactions = bindLyricInteractions(els, {
    geometry,
    scrollToActiveLine,
    onSeekElement: (el, lineEl) => {
      if (!els.hasTimestamps || !player?.seekTo) return;
      const time = Number(el.dataset.time || 0);
      cancelLoopTransition?.();
      hideEndScreen?.();
      clock.seek(time, performance.now());
      player.seekTo(time, true);
      player.playVideo();
      interactions.setAutoScroll(true);
      updateHighlight(time, false, 0);
      geometry.scrollToLine(lineEl);
    },
  });

  const handleScrub = (seconds: number, commit: boolean) => {
    clock.seek(seconds, performance.now());
    updateHighlight(seconds, false, ambient.update(seconds, loop.isPlaying(), 1 / 60));
    if (commit && interactions.isAutoScroll()) scrollToActiveLine();
  };

  const transport = createTransportController(els, {
    getPlayer: () => player,
    yt,
    onScrubPreview: (s) => handleScrub(s, false),
    onScrubCommit: (s) => handleScrub(s, true),
    onLoopWrap: (startSec) => {
      clock.seek(startSec, performance.now());
      updateHighlight(startSec, false, 0);
      if (interactions.isAutoScroll() && els.lineEls.length > 0) {
        geometry.scrollToLine(els.lineEls[0]);
      }
    },
    onLayoutChanged: () => geometry.recalculate(),
    fxQuality: {
      getQualityState: highlighter.getQualityState,
      cycleTierOverride: highlighter.cycleTierOverride,
      onQualityChange: highlighter.onQualityChange,
    },
  });
  cancelLoopTransition = transport.cancelLoopTransition;
  hideEndScreen = () => transport.setCurtainState('playing');

  const loop = createPlaybackLoop({
    getPlayer: () => player,
    clock,
    ambient,
    transport,
    onHighlight: updateHighlight,
    onFrameDelta: highlighter.recordFrameDelta,
  });

  // Trigger a single repaint on resize/scroll while paused so overlays never drift out of alignment
  const unbindViewportShift = geometry.onViewportShift(() => {
    if (!loop.isPlaying()) highlighter.repaint();
  });

  player = createYouTubePlayerInstance({
    videoId: els.videoId,
    yt,
    transport,
    geometry,
    loop,
    interactions,
    scrollToActiveLine,
  });

  let cleanedUp = false;
  const destroy = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    unbindViewportShift();
    loop.stop();
    transport.destroy();
    interactions.destroy();
    highlighter.destroy();
    geometry.destroy();
    delete root.dataset.initialized;
    window.removeEventListener('pagehide', destroy);
    document.removeEventListener('astro:before-swap', destroy);
  };

  window.addEventListener('pagehide', destroy, { once: true });
  document.addEventListener('astro:before-swap', destroy, { once: true });
}

export function initSyncedLyricsPlayers(): void {
  const roots = document.querySelectorAll<HTMLElement>('[data-synced-player]');
  if (roots.length === 0) return;
  whenYouTubeApiReady((yt) => {
    roots.forEach((root) => mountPlayer(root, yt));
  });
}
