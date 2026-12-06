import type { PlayerElements } from './types';

export interface GeometryController {
  recalculate: (force?: boolean) => void;
  scrollToLine: (targetLine?: HTMLElement) => void;
  isProgrammaticScroll: () => boolean;
}

const DESKTOP_BREAKPOINT = 1024;
const MIN_STICKY_TOP = 80;

export function createGeometryController(els: PlayerElements): GeometryController {
  const { stickyWrapper, videoContainer, lyricsContainer, lineEls } = els;

  let currentStickyTop = MIN_STICKY_TOP;
  let lastGeomKey = '';
  let programmaticScroll = false;
  let programmaticTimer: number | undefined;

  const recalculate = (force = false) => {
    if (!stickyWrapper || !videoContainer || !lyricsContainer || lineEls.length === 0) return;

    if (window.innerWidth < DESKTOP_BREAKPOINT) {
      stickyWrapper.style.top = '0px';
      lyricsContainer.style.paddingTop = '16px';
      lyricsContainer.style.paddingBottom = '32px';
      lastGeomKey = 'mobile';
      return;
    }

    const iframeRect = videoContainer.getBoundingClientRect();
    const wrapperRect = stickyWrapper.getBoundingClientRect();
    const geomKey = `${window.innerWidth}x${window.innerHeight}:${Math.round(iframeRect.height)}:${Math.round(wrapperRect.height)}`;
    if (!force && geomKey === lastGeomKey) return;
    lastGeomKey = geomKey;

    currentStickyTop = Math.max(
      MIN_STICKY_TOP,
      Math.round((window.innerHeight - iframeRect.height) / 2),
    );
    stickyWrapper.style.top = `${currentStickyTop}px`;

    // Scroll-invariant natural offsets prevent scroll jumps when recalculating padding
    const computed = getComputedStyle(lyricsContainer);
    const curPadTop = parseFloat(computed.paddingTop) || 0;
    const curPadBottom = parseFloat(computed.paddingBottom) || 0;
    const lyricsRect = lyricsContainer.getBoundingClientRect();
    const firstRect = lineEls[0].getBoundingClientRect();
    const lastRect = lineEls[lineEls.length - 1].getBoundingClientRect();

    const iframeCenterFromWrapperTop = iframeRect.top - wrapperRect.top + iframeRect.height / 2;
    const firstCenterUnpadded = firstRect.top - lyricsRect.top - curPadTop + firstRect.height / 2;
    const topPadding = Math.max(0, Math.round(iframeCenterFromWrapperTop - firstCenterUnpadded));

    const spaceBelowIframeCenter = wrapperRect.height - iframeCenterFromWrapperTop;
    const lastCenterToBottomUnpadded =
      lyricsRect.bottom - curPadBottom - (lastRect.top + lastRect.height / 2);
    const bottomPadding = Math.max(
      0,
      Math.round(spaceBelowIframeCenter - lastCenterToBottomUnpadded),
    );

    lyricsContainer.style.paddingTop = `${topPadding}px`;
    lyricsContainer.style.paddingBottom = `${bottomPadding}px`;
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

  return {
    recalculate,
    scrollToLine,
    isProgrammaticScroll: () => programmaticScroll,
  };
}
