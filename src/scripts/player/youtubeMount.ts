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

  player = new yt.Player(`yt-player-${videoId}`, {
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

  return player;
}
