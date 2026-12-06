import type { LyricsAudioProfile } from '../../types';
import type { PlayerElements } from './types';

function parseAudioProfile(root: HTMLElement): LyricsAudioProfile | undefined {
  const scriptEl = root.querySelector<HTMLScriptElement>('script[data-audio-profile]');
  if (!scriptEl?.textContent) return undefined;
  try {
    return JSON.parse(scriptEl.textContent) as LyricsAudioProfile;
  } catch {
    return undefined;
  }
}

function parseOptionalNumber(raw: string | undefined): number | undefined {
  if (raw === undefined || raw === '') return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

export function queryPlayerElements(root: HTMLElement): PlayerElements {
  return {
    root,
    videoId: root.dataset.youtubeId ?? '',
    hasTimestamps: root.dataset.hasTimestamps === 'true',
    theaterManifestUrl: root.dataset.theaterManifest || undefined,
    repeatable: root.dataset.repeatable === 'true',
    loopStart: parseOptionalNumber(root.dataset.loopStart),
    loopEnd: parseOptionalNumber(root.dataset.loopEnd),
    loopFadeSec: parseOptionalNumber(root.dataset.loopFadeSec),
    stickyWrapper: root.querySelector<HTMLElement>('[data-sticky-wrapper]'),
    ambientGlow: root.querySelector<HTMLElement>('[data-ambient-glow]'),
    viewportFxBackdrop: root.querySelector<HTMLElement>('[data-viewport-fx-backdrop]'),
    viewportFxDialogue: root.querySelector<HTMLElement>('[data-viewport-fx-dialogue]'),
    viewportFxOverlay: root.querySelector<HTMLElement>('[data-viewport-fx-overlay]'),
    videoContainer: root.querySelector<HTMLElement>('[data-video-container]'),
    videoIris: root.querySelector<HTMLElement>('[data-video-iris]'),
    videoLoopVeil: root.querySelector<HTMLElement>('[data-video-loop-veil]'),
    videoCurtain: root.querySelector<HTMLElement>('[data-video-curtain]'),
    curtainLabel: root.querySelector<HTMLElement>('[data-curtain-label]'),
    curtainIconPlay: root.querySelector<SVGElement>('[data-curtain-icon-play]'),
    curtainIconReplay: root.querySelector<SVGElement>('[data-curtain-icon-replay]'),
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
    repeatBtn: root.querySelector<HTMLButtonElement>('[data-repeat-btn]'),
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
