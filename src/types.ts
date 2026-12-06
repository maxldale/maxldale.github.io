export interface IconProps {
  icon: string;
  iconCustomClasses: string;
}

export interface BadgeProps {
  label: string;
  iconProps: IconProps | undefined;
  customClasses: string;
}

export interface ProjectInfo {
  id: number;
  title: string;
  synopsis: string;
  badgeProps: BadgeProps[];
  description: string;
  actionText: string | undefined;
  actionUrl: string | undefined;
}

export type RawProjectInfo = Omit<ProjectInfo, 'id'>;

export interface ProjectProps {
  projects: ProjectInfo[];
}

export interface HeroProps {
  imageSource: string;
  imageAltText: string;
  primaryIntroduction: string;
  secondaryIntroduction: string;
  hook: string;
}

export interface AboutProps {
  paragraphs: string[];
}

export interface ContactProps {
  location: string;
  publicEmail: string;
  linkedInLink: string;
  gitHubLink: string;
  instagramLink: string;
}

export type PieceFormat = 'essay' | 'side-by-side' | 'video';

export interface PieceMeta {
  title: string;
  date: Date;
  description: string;
  tags?: string[];
  category?: string;
  month?: string;
  backHref?: string;
  backLabel?: string;
}

export interface StanzaPair {
  original: string[];
  variant: string[];
}

export type LyricEmphasis = 'strong' | 'muted';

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
}

export interface LyricLine {
  section?: string;
  speaker?: string;
  overlap?: boolean;
  note?: string;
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