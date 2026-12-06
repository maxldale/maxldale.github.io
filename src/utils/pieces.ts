import type { LyricLine, LyricWord, PieceFormat } from '../types';

export const PIECE_FORMAT_LABELS: Record<PieceFormat, string> = {
  essay: 'Opinion',
  'side-by-side': 'Transformations',
  video: 'Video Presentation',
};

export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function formatPieceDate(date: Date, month?: string): string {
  return (
    month ??
    date.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    })
  );
}

export function resolveLineWords(line: LyricLine): LyricWord[] {
  if (line.words && line.words.length > 0) return line.words;
  return (line.text || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((text) => ({ time: line.time, text }));
}

export function hasLyricsTimestamps(lyrics: LyricLine[]): boolean {
  return lyrics.some(
    (line) =>
      line.time > 0 ||
      Boolean(line.words?.some((word) => (word.time ?? 0) > 0)),
  );
}
