import type { IndexedLine } from '../syncTypes';
import type { TheaterTierName, TheaterTierOverride } from './theaterTypes';

export interface LayoutRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface ViewportFxTargets {
  backdropEl: HTMLElement | null;
  overlayEl: HTMLElement | null;
  dialogueEl: HTMLElement | null;
  videoContainer: HTMLElement | null;
  videoIrisEl: HTMLElement | null;
  theaterManifestUrl?: string;
}

/** Shared per-frame physical light & medium state emitted by the video portal and room cues. */
export interface ViewportLightState {
  policeLevel: number;
  policeRed: number;
  policeBlue: number;
  muzzleFlash: number;
  tunnelLevel: number;
  /** Instantaneous escaping smoke density (0..1) for Tyndall volumetric ray scattering. */
  smokeDensity: number;
  /** Instantaneous lower-bezel exhaust plume density (0..1) for warm soot-amber relighting. */
  exhaustDensity: number;
}

export interface ViewportFxFrame {
  lines: IndexedLine[];
  activeIndices: Set<number>;
  currentTime: number;
  light: ViewportLightState;
  videoRect: LayoutRect | null;
  activeVideoRect: LayoutRect | null;
  lyricsRect: LayoutRect | null;
  viewportWidth: number;
  viewportHeight: number;
  dpr: number;
  qualityTier: TheaterTierName;
  reducedMotion: boolean;
}

export interface ViewportFxLayer {
  update: (frame: ViewportFxFrame) => void;
  reset: () => void;
  destroy?: () => void;
}

export interface ViewportFxQualityState {
  tier: TheaterTierName;
  effectiveQuality: TheaterTierName;
  override: TheaterTierOverride;
}

export interface ViewportFxController {
  update: (lines: IndexedLine[], activeIndices: Set<number>, currentTime: number) => void;
  repaint: () => void;
  reset: () => void;
  recordFrameDelta: (deltaMs: number) => void;
  getQualityState: () => ViewportFxQualityState;
  setTierOverride: (override: TheaterTierOverride) => void;
  cycleTierOverride: () => TheaterTierOverride;
  onQualityChange: (listener: () => void) => () => void;
  destroy: () => void;
}
