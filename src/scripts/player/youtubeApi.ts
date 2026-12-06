import type { YTNamespace } from './types';

declare global {
  interface Window {
    onYouTubeIframeAPIReady?: () => void;
    YT?: YTNamespace;
  }
}

const YOUTUBE_API_URL = 'https://www.youtube.com/iframe_api';

export function whenYouTubeApiReady(callback: (yt: YTNamespace) => void): void {
  if (window.YT?.Player) {
    callback(window.YT);
    return;
  }

  if (!document.querySelector(`script[src="${YOUTUBE_API_URL}"]`)) {
    const tag = document.createElement('script');
    tag.src = YOUTUBE_API_URL;
    document.head.appendChild(tag);
  }

  const prevReady = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = () => {
    prevReady?.();
    if (window.YT?.Player) callback(window.YT);
  };
}
