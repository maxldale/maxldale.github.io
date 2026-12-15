export interface IconProps {
  icon: string;
  iconCustomClasses: string;
}

export interface BadgeProps {
  label: string;
  iconProps: IconProps | undefined;
  customClasses: string;
}

export interface RawProjectInfoBase {
  title: string;
  synopsis: string;
  badgeProps: BadgeProps[];
  description: string;
  actionText: string | undefined;
  actionUrl: string | undefined;
}
export type RawProjectInfo = RawProjectInfoBase;
export interface ProjectInfo extends RawProjectInfoBase { id: number; }
export interface ProjectProps { projects: ProjectInfo[]; }

export interface HeroProps {
  imageSource: string;
  imageAltText: string;
  primaryIntroduction: string;
  secondaryIntroduction: string;
  hook: string;
}

export type AboutSegment = string | { text: string; href: string };

export interface AboutBeat {
  label: string;
  paragraphs: AboutSegment[][];
}

export interface AboutProps {
  beats: AboutBeat[];
}

export interface ContactProps {
  location: string;
  studioUrl: string;
  publicEmail: string;
  linkedInLink: string;
  gitHubLink: string;
  instagramLink: string;
}

export type PieceFormat = 'essay' | 'side-by-side' | 'video';

export interface PieceMeta {
  slug?: string;
  title: string;
  date: Date;
  description: string;
  tags?: string[];
  category?: string;
  month?: string;
  backHref?: string;
  backLabel?: string;
  canonicalUrl?: string;
  companion?: { url: string; label: string };
}

export interface StanzaPair {
  original: string[];
  variant: string[];
}

export type LyricEmphasis = 'strong' | 'muted';
export type LyricCueFx = 'recoil' | 'swell';
export const VIEWPORT_FX_NAMES = ['itsThePolice', 'smoke', 'gunSmoke', 'carSmoke', 'tunnelVision'] as const;
export type ViewportFx = (typeof VIEWPORT_FX_NAMES)[number];

export interface LyricWord {
  time?: number;
  endTime?: number;
  text: string;
  type?: 'word' | 'punctuation' | 'non-verbal';
  spaceBefore?: boolean;
  energy?: number;
  emphasis?: LyricEmphasis;
  group?: string;
  linger?: number;
  fx?: LyricCueFx;
  hits?: number[];
}

export interface LyricLine {
  section?: string;
  speaker?: string;
  overlap?: boolean;
  note?: string;
  viewportFx?: ViewportFx | ViewportFx[];
  time: number;
  endTime?: number;
  text?: string;
  words?: LyricWord[];
}

export interface LyricsAudioProfile {
  bpm?: number;
  beats?: number[];
  fps?: number;
  /** Compact [bass, mid, high] amplitude envelope (0..100) sampled at `fps`. */
  spectrum?: [number, number, number][];
}