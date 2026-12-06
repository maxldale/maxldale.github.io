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
  stickyWrapper: HTMLElement | null;
  ambientGlow: HTMLElement | null;
  videoContainer: HTMLElement | null;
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

function parseAudioProfile(root: HTMLElement): LyricsAudioProfile | undefined {
  const scriptEl = root.querySelector<HTMLScriptElement>('script[data-audio-profile]');
  if (!scriptEl?.textContent) return undefined;
  try {
    return JSON.parse(scriptEl.textContent) as LyricsAudioProfile;
  } catch {
    return undefined;
  }
}

export function queryPlayerElements(root: HTMLElement): PlayerElements {
  return {
    root,
    videoId: root.dataset.youtubeId ?? '',
    hasTimestamps: root.dataset.hasTimestamps === 'true',
    stickyWrapper: root.querySelector<HTMLElement>('[data-sticky-wrapper]'),
    ambientGlow: root.querySelector<HTMLElement>('[data-ambient-glow]'),
    videoContainer: root.querySelector<HTMLElement>('[data-video-container]'),
    lyricsContainer: root.querySelector<HTMLElement>('[data-lyrics-container]'),
    audioProfile: parseAudioProfile(root),
    lineEls: Array.from(root.querySelectorAll<HTMLElement>('[data-lyric-line]')),
    wordEls: Array.from(root.querySelectorAll<HTMLElement>('[data-lyric-word]')),
    syncToggle: root.querySelector<HTMLButtonElement>('[data-sync-toggle]'),
    syncLabel: root.querySelector<HTMLElement>('[data-sync-label]'),
    syncDot: root.querySelector<HTMLElement>('[data-sync-dot]'),
    videoOverlay: root.querySelector<HTMLButtonElement>('[data-video-overlay]'),
    playBtn: root.querySelector<HTMLButtonElement>('[data-play-btn]'),
    iconPlay: root.querySelector<SVGElement>('[data-icon-play]'),
    iconPause: root.querySelector<SVGElement>('[data-icon-pause]'),
    currentTimeEl: root.querySelector<HTMLElement>('[data-current-time]'),
    durationEl: root.querySelector<HTMLElement>('[data-duration]'),
    seekSlider: root.querySelector<HTMLInputElement>('[data-seek-slider]'),
    muteBtn: root.querySelector<HTMLButtonElement>('[data-mute-btn]'),
    iconVolOn: root.querySelector<SVGElement>('[data-icon-vol-on]'),
    iconVolMuted: root.querySelector<SVGElement>('[data-icon-vol-muted]'),
    volumeSlider: root.querySelector<HTMLInputElement>('[data-volume-slider]'),
    timecodeHud: root.querySelector<HTMLElement>('[data-timecode-hud]'),
    exactTimeEl: root.querySelector<HTMLElement>('[data-exact-time]'),
    copyTimeBtn: root.querySelector<HTMLButtonElement>('[data-copy-time]'),
    rateBtns: Array.from(root.querySelectorAll<HTMLButtonElement>('[data-rate-btn]')),
  };
}
