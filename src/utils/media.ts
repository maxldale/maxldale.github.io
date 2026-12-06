const YOUTUBE_ID_RE =
  /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/))([\w-]{11})/;

const YOUTUBE_EMBED_BASE = 'https://www.youtube-nocookie.com/embed';

const YOUTUBE_EMBED_PARAMS =
  'enablejsapi=1&controls=0&disablekb=1&fs=0&iv_load_policy=3&rel=0&modestbranding=1&cc_load_policy=0&playsinline=1';

export function extractYouTubeId(url?: string): string | undefined {
  if (!url) return undefined;
  return url.match(YOUTUBE_ID_RE)?.[1];
}

export function buildYouTubeEmbedUrl(youtubeId: string): string {
  return `${YOUTUBE_EMBED_BASE}/${youtubeId}?${YOUTUBE_EMBED_PARAMS}`;
}

export function formatTimestamp(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const minutes = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${minutes}:${secs < 10 ? '0' : ''}${secs}`;
}
