import { computeDesktopLayout, DESKTOP_BREAKPOINT, MIN_STICKY_TOP } from './geometryMath';
import type { PlayerElements } from './types';

export interface GeometryController {
  recalculate: (force?: boolean) => void;
  scrollToLine: (targetLine?: HTMLElement) => void;
  isProgrammaticScroll: () => boolean;
}

export function createGeometryController(els: PlayerElements): GeometryController {
  const { root, stickyWrapper, videoContainer, lyricsContainer, lineEls } = els;
  const firstAnchorLine =
    lineEls.find(
      (el) => el.querySelector('[data-lyric-word]:not([data-word-type="non-verbal"])') !== null,
    ) ?? lineEls[0];

  let currentStickyTop = MIN_STICKY_TOP;
  let lastGeomKey = '';
  let programmaticScroll = false;
  let programmaticTimer: number | undefined;

  const recalculate = (force = false) => {
    if (!stickyWrapper || !videoContainer || !lyricsContainer || !firstAnchorLine) return;

    if (window.innerWidth < DESKTOP_BREAKPOINT) {
      stickyWrapper.style.top = '0px';
      lyricsContainer.style.paddingTop = '16px';
      lyricsContainer.style.paddingBottom = '32px';
      lastGeomKey = 'mobile';
      return;
    }

    const rootRect = root.getBoundingClientRect();
    const iframeRect = videoContainer.getBoundingClientRect();
    const wrapperRect = stickyWrapper.getBoundingClientRect();
    const lyricsRect = lyricsContainer.getBoundingClientRect();
    const primerOffset = Math.round(lyricsRect.top - rootRect.top);
    const geomKey = `${window.innerWidth}x${window.innerHeight}:${Math.round(iframeRect.height)}:${Math.round(wrapperRect.height)}:${primerOffset}`;
    if (!force && geomKey === lastGeomKey) return;
    lastGeomKey = geomKey;

    const computed = getComputedStyle(lyricsContainer);
    const layout = computeDesktopLayout({
      rootRect,
      iframeRect,
      wrapperRect,
      lyricsRect,
      firstRect: firstAnchorLine.getBoundingClientRect(),
      lastRect: lineEls[lineEls.length - 1].getBoundingClientRect(),
      curPadTop: parseFloat(computed.paddingTop) || 0,
      curPadBottom: parseFloat(computed.paddingBottom) || 0,
      scrollY: window.scrollY,
      innerHeight: window.innerHeight,
    });

    currentStickyTop = layout.stickyTop;
    stickyWrapper.style.top = `${layout.stickyTop}px`;
    lyricsContainer.style.paddingTop = `${layout.paddingTop}px`;
    lyricsContainer.style.paddingBottom = `${layout.paddingBottom}px`;
  };

  const scrollToLine = (targetLine?: HTMLElement) => {
    if (!targetLine || !videoContainer) return;

    const isDesktop = window.innerWidth >= DESKTOP_BREAKPOINT;
    const lineRect = targetLine.getBoundingClientRect();
    const lineCenterDocY = window.scrollY + lineRect.top + lineRect.height / 2;
    const iframeRect = videoContainer.getBoundingClientRect();
    const targetViewportY = isDesktop
      ? currentStickyTop + iframeRect.height / 2
      : iframeRect.bottom + (window.innerHeight - iframeRect.bottom) / 2;

    const targetScrollY = Math.max(0, lineCenterDocY - targetViewportY);
    if (Math.abs(targetScrollY - window.scrollY) < 4) return;

    programmaticScroll = true;
    if (programmaticTimer) window.clearTimeout(programmaticTimer);
    window.scrollTo({ top: targetScrollY, behavior: 'smooth' });
    programmaticTimer = window.setTimeout(() => {
      programmaticScroll = false;
    }, 650);
  };

  recalculate(true);
  document.fonts?.ready?.then(() => recalculate(true));
  window.addEventListener('load', () => recalculate(true), { passive: true });
  window.addEventListener('resize', () => recalculate(), { passive: true });

  const resizeObserver = new ResizeObserver(() => recalculate());
  if (stickyWrapper) resizeObserver.observe(stickyWrapper);
  if (videoContainer) resizeObserver.observe(videoContainer);
  if (lyricsContainer?.previousElementSibling) {
    resizeObserver.observe(lyricsContainer.previousElementSibling);
  }

  return { recalculate, scrollToLine, isProgrammaticScroll: () => programmaticScroll };
}
