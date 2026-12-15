import { createAmbientGlowController } from './ambientGlow';
import { createSmoothClock } from './clock';
import { queryPlayerElements } from './elements';
import { createGeometryController } from './geometry';
import { bindLyricInteractions, type LyricInteractionController } from './lyricBindings';
import { createPlaybackLoop, type PlaybackLoop } from './playbackLoop';
import { bindPlayerLifecycle, createPlaybackCallbacks } from './playerWiring';
import { createSyncHighlighter } from './syncState';
import { createTransportController, type TransportController } from './transport';
import type { YTNamespace, YTPlayer } from './types';
import { whenYouTubeApiReady } from './youtubeApi';
import { createYouTubePlayerInstance } from './youtubeMount';

function mountPlayer(root: HTMLElement, yt: YTNamespace): void {
  if (!root.isConnected || root.dataset.initialized === 'true') return;
  root.dataset.initialized = 'true';

  const els = queryPlayerElements(root);
  const geometry = createGeometryController(els);
  const highlighter = createSyncHighlighter(
    els.lineEls, els.wordEls,
    {
      backdropEl: els.viewportFxBackdrop, dialogueEl: els.viewportFxDialogue,
      overlayEl: els.viewportFxOverlay, videoContainer: els.videoContainer,
      videoIrisEl: els.videoIris, theaterManifestUrl: els.theaterManifestUrl,
    },
    geometry.getLayoutSnapshot,
  );
  const initialAudioOffsetMs = Number(root.dataset.audioOffsetMs ?? 0);
  const clock = createSmoothClock(Number.isFinite(initialAudioOffsetMs) ? initialAudioOffsetMs : 0);
  const ambient = createAmbientGlowController(
    els.ambientGlow, els.videoContainer, els.syncDot, els.audioProfile,
  );

  let player: YTPlayer | undefined;
  let transport: TransportController | undefined;
  let loop: PlaybackLoop | undefined;
  let interactions: LyricInteractionController | undefined;

  const scrollToActiveLine = () => {
    if (els.lineEls.length === 0) return;
    const idx = highlighter.getPrimaryLineIndex();
    geometry.scrollToLine(els.lineEls[idx >= 0 ? idx : 0]);
  };

  const updateHighlight = (currentTime: number, allowScroll = true, beatPulse = 0) => {
    if (!els.hasTimestamps) return;
    const { lineChanged } = highlighter.update(currentTime, beatPulse);
    if (lineChanged && allowScroll && interactions?.isAutoScroll()) scrollToActiveLine();
  };

  const handlers = createPlaybackCallbacks({
    els, geometry, clock, ambient, scrollToActiveLine, updateHighlight,
    getPlayer: () => player, getTransport: () => transport,
    getLoop: () => loop, getInteractions: () => interactions,
  });

  interactions = bindLyricInteractions(els, {
    geometry, scrollToActiveLine, onSeekElement: handlers.onSeekElement,
  });
  transport = createTransportController(els, {
    getPlayer: () => player, yt,
    onScrubPreview: handlers.onScrubPreview, onScrubCommit: handlers.onScrubCommit,
    onLoopWrap: handlers.onLoopWrap, onLayoutChanged: () => geometry.recalculate(),
    fxQuality: {
      getQualityState: highlighter.getQualityState,
      cycleTierOverride: highlighter.cycleTierOverride,
      onQualityChange: highlighter.onQualityChange,
    },
    clockOffset: {
      getOffsetMs: clock.getAudioOffsetMs,
      setOffsetMs: (ms: number) => {
        clock.setAudioOffsetMs(ms);
        root.dataset.audioOffsetMs = String(clock.getAudioOffsetMs());
        highlighter.repaint();
      },
    },
  });
  loop = createPlaybackLoop({
    getPlayer: () => player, clock, ambient, transport,
    onHighlight: updateHighlight, onFrameDelta: highlighter.recordFrameDelta,
  });
  player = createYouTubePlayerInstance({
    videoId: els.videoId, yt, transport, geometry, loop, interactions, scrollToActiveLine,
  });
  bindPlayerLifecycle({ root, geometry, highlighter, loop, transport, interactions });
}

export function initSyncedLyricsPlayers(): void {
  const roots = document.querySelectorAll<HTMLElement>('[data-synced-player]');
  if (roots.length === 0) return;
  whenYouTubeApiReady((yt) => {
    roots.forEach((root) => mountPlayer(root, yt));
  });
}
