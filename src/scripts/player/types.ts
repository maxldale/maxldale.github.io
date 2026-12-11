import type { LyricsAudioProfile } from '../../types';

export interface YTPlayer {
  getDuration?: () => number;
  getCurrentTime?: () => number;
  getVideoLoadedFraction?: () => number;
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
  unloadModule?: (module: string) => void;
}

export interface YTStateChangeEvent {
  data: number;
}

export interface YTNamespace {
  Player: new (
    elementId: string,
    config: {
      host?: string;
      events: {
        onReady?: () => void;
        onStateChange?: (event: YTStateChangeEvent) => void;
        onApiChange?: () => void;
        onError?: (event: YTStateChangeEvent) => void;
      };
    },
  ) => YTPlayer;
  PlayerState: {
    ENDED?: number;
    PLAYING: number;
    PAUSED?: number;
    BUFFERING?: number;
  };
}

export interface PlayerElements {
  root: HTMLElement;
  videoId: string;
  hasTimestamps: boolean;
  theaterManifestUrl: string | undefined;
  repeatable: boolean;
  loopStart: number | undefined;
  loopEnd: number | undefined;
  loopFadeSec: number | undefined;
  stickyWrapper: HTMLElement | null;
  ambientGlow: HTMLElement | null;
  viewportFxBackdrop: HTMLElement | null;
  viewportFxDialogue: HTMLElement | null;
  viewportFxOverlay: HTMLElement | null;
  videoContainer: HTMLElement | null;
  videoIris: HTMLElement | null;
  videoLoopVeil: HTMLElement | null;
  videoCurtain: HTMLElement | null;
  curtainLabel: HTMLElement | null;
  curtainIconPlay: SVGElement | null;
  curtainIconReplay: SVGElement | null;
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
  repeatBtn: HTMLButtonElement | null;
  muteBtn: HTMLButtonElement | null;
  iconVolOn: SVGElement | null;
  iconVolMuted: SVGElement | null;
  volumeSlider: HTMLInputElement | null;
  timecodeHud: HTMLElement | null;
  exactTimeEl: HTMLElement | null;
  copyTimeBtn: HTMLButtonElement | null;
  rateBtns: HTMLButtonElement[];
}
