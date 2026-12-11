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

const BUFFER_STALL_NUDGE_MS = 4000;

export function createYouTubePlayerInstance(deps: YouTubeMountDeps): YTPlayer {
  const { videoId, yt, transport, geometry, loop, interactions, scrollToActiveLine } = deps;
  let player: YTPlayer | undefined;
  let unloadedCaptionsOnPlay = false;
  let stallTimer: number | undefined;
  let nudgedOnce = false;

  const clearStallTimer = () => {
    if (stallTimer !== undefined) {
      window.clearTimeout(stallTimer);
      stallTimer = undefined;
    }
  };

  const disableCaptions = () => {
    player?.unloadModule?.('captions');
    player?.unloadModule?.('cc');
  };

  const iframe = document.getElementById(`yt-player-${videoId}`);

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
        clearStallTimer();
        transport.setPlayingUI(false);
        transport.setCurtainState('ready');
        const errEl = iframe?.closest('[data-video-container]')?.querySelector<HTMLElement>('[data-curtain-error]');
        if (errEl) errEl.hidden = false;
      },
      onStateChange: (event) => {
        const endedCode = yt.PlayerState.ENDED ?? 0;
        const pausedCode = yt.PlayerState.PAUSED ?? 2;
        const bufferingCode = yt.PlayerState.BUFFERING ?? 3;
        clearStallTimer();

        if (event.data === endedCode) {
          if (transport.handleEnded()) return;
          transport.setPlayingUI(false);
          transport.setCurtainState('ended');
          loop.pause(performance.now());
          return;
        }
        if (event.data === bufferingCode) {
          loop.pause(performance.now());
          if (!nudgedOnce) {
            stallTimer = window.setTimeout(() => {
              if (player?.getPlayerState?.() === bufferingCode) {
                nudgedOnce = true;
                player.playVideo();
              }
            }, BUFFER_STALL_NUDGE_MS);
          }
          return;
        }
        const nextPlaying = event.data === yt.PlayerState.PLAYING;
        transport.setPlayingUI(nextPlaying);
        transport.setDuration(player?.getDuration?.() ?? 0);
        const nowMs = performance.now();
        if (nextPlaying) {
          nudgedOnce = false;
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
