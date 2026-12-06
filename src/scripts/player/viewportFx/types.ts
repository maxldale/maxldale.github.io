import type { IndexedLine } from '../syncTypes';

export interface ViewportFxTargets {
  backdropEl: HTMLElement | null;
  overlayEl: HTMLElement | null;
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
}

export interface ViewportFxFrame {
  lines: IndexedLine[];
  activeIndices: Set<number>;
  currentTime: number;
  light: ViewportLightState;
}

export interface ViewportFxLayer {
  update: (frame: ViewportFxFrame) => void;
  reset: () => void;
}
