import type { LyricsAudioProfile } from '../../types';

export interface YTPlayer {
  getDuration?: () => number;
  getCurrentTime?: () => number;
  getPlayerState?: () => number;
  getPlaybackRate?: () => number;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo?: (seconds: number, allowSeekAhead: boolean) => void;
  setPlaybackRate?: (rate: number) => void;
  isMuted?: () => boolean;
  mute?: () => void;
  unMute?: () => void;
  getVolume?: () => number;
  setVolume?: (volume: number) => void;
}

export interface YTStateChangeEvent {
  data: number;
}

export interface YTNamespace {
  Player: new (
    elementId: string,
    config: {
      events: {
        onReady?: () => void;
        onStateChange?: (event: YTStateChangeEvent) => void;
      };
    },
  ) => YTPlayer;
  PlayerState: {
    PLAYING: number;
  };
}

export interface PlayerElements {
  root: HTMLElement;
  videoId: string;
  hasTimestamps: boolean;
  theaterManifestUrl: string | undefined;
  stickyWrapper: HTMLElement | null;
  ambientGlow: HTMLElement | null;
  viewportFxBackdrop: HTMLElement | null;
  viewportFxOverlay: HTMLElement | null;
  videoContainer: HTMLElement | null;
  videoIris: HTMLElement | null;
  lyricsContainer: HTMLElement | null;
  audioProfile: LyricsAudioProfile | undefined;
  lineEls: HTMLElement[];
  wordEls: HTMLElement[];
  syncToggle: HTMLButtonElement | null;
  syncLabel: HTMLElement | null;
  syncDot: HTMLElement | null;
  videoOverlay: HTMLButtonElement | null;
  playBtn: HTMLButtonElement | null;
  iconPlay: SVGElement | null;
  iconPause: SVGElement | null;
  currentTimeEl: HTMLElement | null;
  durationEl: HTMLElement | null;
  seekSlider: HTMLInputElement | null;
  muteBtn: HTMLButtonElement | null;
  iconVolOn: SVGElement | null;
  iconVolMuted: SVGElement | null;
  volumeSlider: HTMLInputElement | null;
  timecodeHud: HTMLElement | null;
  exactTimeEl: HTMLElement | null;
  copyTimeBtn: HTMLButtonElement | null;
  rateBtns: HTMLButtonElement[];
}
