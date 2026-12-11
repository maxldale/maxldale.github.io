import type { GeometryController } from './geometry';
import type { LyricInteractionController } from './lyricBindings';
import type { PlaybackLoop } from './playbackLoop';
import type { TransportController } from './transport';
import type { YTNamespace, YTPlayer } from './types';

export interface YouTubeMountDeps {
  videoId: string;
  yt: YTNamespace;
  transport: TransportController;
  geometry: GeometryController;
  loop: PlaybackLoop;
  interactions: LyricInteractionController;
  scrollToActiveLine: () => void;
}

export function createYouTubePlayerInstance(deps: YouTubeMountDeps): YTPlayer {
  const { videoId, yt, transport, geometry, loop, interactions, scrollToActiveLine } = deps;
  let player: YTPlayer | undefined;
  let unloadedCaptionsOnPlay = false;

  const disableCaptions = () => {
    player?.unloadModule?.('captions');
    player?.unloadModule?.('cc');
  };

  const iframe = document.getElementById(`yt-player-${videoId}`);
  if (iframe instanceof HTMLIFrameElement && window.location.origin.startsWith('http')) {
    const src = iframe.getAttribute('src') ?? '';
    if (src && !src.includes('origin=')) {
      iframe.setAttribute('src', `${src}&origin=${encodeURIComponent(window.location.origin)}`);
    }
  }

  player = new yt.Player(`yt-player-${videoId}`, {
    host: 'https://www.youtube-nocookie.com',
    events: {
      onReady: () => {
        disableCaptions();
        transport.setDuration(player?.getDuration?.() ?? 0);
        transport.syncVolume();
        geometry.recalculate();
      },
      onApiChange: () => {
        disableCaptions();
      },
      onError: () => {
        transport.setPlayingUI(false);
        transport.setCurtainState('ready');
        const errEl = iframe?.closest('[data-video-container]')?.querySelector<HTMLElement>('[data-curtain-error]');
        if (errEl) errEl.hidden = false;
      },
      onStateChange: (event) => {
        const endedCode = yt.PlayerState.ENDED ?? 0;
        const pausedCode = 2;
        if (event.data === endedCode) {
          if (transport.handleEnded()) return;
          transport.setPlayingUI(false);
          transport.setCurtainState('ended');
          loop.pause(performance.now());
          return;
        }
        const nextPlaying = event.data === yt.PlayerState.PLAYING;
        transport.setPlayingUI(nextPlaying);
        transport.setDuration(player?.getDuration?.() ?? 0);
        const nowMs = performance.now();
        if (nextPlaying) {
          if (!unloadedCaptionsOnPlay) {
            unloadedCaptionsOnPlay = true;
            disableCaptions();
          }
          loop.start(nowMs);
          if (interactions.isAutoScroll()) scrollToActiveLine();
        } else {
          if (event.data === pausedCode) transport.setCurtainState('paused');
          transport.updateLoop(player?.getCurrentTime?.() ?? 0, false);
          loop.pause(nowMs);
        }
      },
    },
  });

  return player;
}
