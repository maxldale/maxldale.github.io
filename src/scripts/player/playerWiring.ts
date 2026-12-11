import type { AmbientGlowController } from './ambientGlow';
import type { SmoothClock } from './clock';
import type { GeometryController } from './geometry';
import type { LyricInteractionController } from './lyricBindings';
import type { PlaybackLoop } from './playbackLoop';
import type { SyncHighlighter } from './syncTypes';
import type { TransportController } from './transport';
import type { PlayerElements, YTPlayer } from './types';

export interface PlayerWiringDeps {
  els: PlayerElements;
  geometry: GeometryController;
  clock: SmoothClock;
  ambient: AmbientGlowController;
  getPlayer: () => YTPlayer | undefined;
  getTransport: () => TransportController | undefined;
  getLoop: () => PlaybackLoop | undefined;
  getInteractions: () => LyricInteractionController | undefined;
  scrollToActiveLine: () => void;
  updateHighlight: (currentTime: number, allowScroll?: boolean, beatPulse?: number) => void;
}

export function createPlaybackCallbacks(deps: PlayerWiringDeps) {
  const handleScrub = (seconds: number, commit: boolean) => {
    const isPlaying = deps.getLoop()?.isPlaying() ?? false;
    deps.clock.seek(seconds, performance.now(), true);
    deps.updateHighlight(seconds, false, deps.ambient.update(seconds, isPlaying, 1 / 60));
    if (commit && deps.getInteractions()?.isAutoScroll()) deps.scrollToActiveLine();
  };

  const onLoopWrap = (startSec: number) => {
    deps.clock.seek(startSec, performance.now(), true);
    deps.updateHighlight(startSec, false, 0);
    if (deps.getInteractions()?.isAutoScroll() && deps.els.lineEls.length > 0) {
      deps.geometry.scrollToLine(deps.els.lineEls[0]);
    }
  };

  const onSeekElement = (el: HTMLElement, lineEl: HTMLElement) => {
    const player = deps.getPlayer();
    if (!deps.els.hasTimestamps || !player?.seekTo) return;
    const time = Number(el.dataset.time || 0);
    deps.getTransport()?.cancelLoopTransition();
    deps.getTransport()?.setCurtainState('playing');
    deps.clock.seek(time, performance.now(), true);
    player.seekTo(time, true);
    player.playVideo();
    deps.getInteractions()?.setAutoScroll(true);
    deps.updateHighlight(time, false, 0);
    deps.geometry.scrollToLine(lineEl);
  };

  return {
    onScrubPreview: (s: number) => handleScrub(s, false),
    onScrubCommit: (s: number) => handleScrub(s, true),
    onLoopWrap, onSeekElement,
  };
}

export interface PlayerLifecycleDeps {
  root: HTMLElement;
  geometry: GeometryController;
  highlighter: SyncHighlighter;
  loop: PlaybackLoop;
  transport: TransportController;
  interactions: LyricInteractionController;
}

export function bindPlayerLifecycle(deps: PlayerLifecycleDeps): () => void {
  const { root, geometry, highlighter, loop, transport, interactions } = deps;
  const unbindViewportShift = geometry.onViewportShift(() => {
    if (!loop.isPlaying()) highlighter.repaint();
  });
  let cleanedUp = false;
  const destroy = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    unbindViewportShift();
    loop.stop(); transport.destroy(); interactions.destroy(); highlighter.destroy(); geometry.destroy();
    delete root.dataset.initialized;
    window.removeEventListener('pagehide', destroy);
    document.removeEventListener('astro:before-swap', destroy);
  };
  window.addEventListener('pagehide', destroy, { once: true });
  document.addEventListener('astro:before-swap', destroy, { once: true });
  return destroy;
}
