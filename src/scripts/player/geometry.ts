import { computeDesktopLayout, DESKTOP_BREAKPOINT, MIN_STICKY_TOP } from './geometryMath';
import type { PlayerElements } from './types';
import type { LayoutRect } from './viewportFx/types';

export interface LayoutSnapshot {
  videoRect: LayoutRect | null;
  lyricsRect: LayoutRect | null;
  viewportWidth: number;
  viewportHeight: number;
  dpr: number;
}

export interface GeometryController {
  recalculate: (force?: boolean) => void;
  scrollToLine: (targetLine?: HTMLElement) => void;
  isProgrammaticScroll: () => boolean;
  getLayoutSnapshot: () => LayoutSnapshot;
  onViewportShift: (listener: () => void) => () => void;
  destroy: () => void;
}

function copyRect(el: HTMLElement | null, target: LayoutRect): LayoutRect | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  target.left = r.left;
  target.top = r.top;
  target.right = r.right;
  target.bottom = r.bottom;
  target.width = r.width;
  target.height = r.height;
  return target;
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
  let shiftRafId: number | undefined;
  let rectsDirty = true;
  let destroyed = false;

  const videoRectScratch: LayoutRect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  const lyricsRectScratch: LayoutRect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  const snapshot: LayoutSnapshot = {
    videoRect: null,
    lyricsRect: null,
    viewportWidth: Math.max(1, window.innerWidth),
    viewportHeight: Math.max(1, window.innerHeight),
    dpr: Math.max(1, window.devicePixelRatio || 1),
  };

  const shiftListeners = new Set<() => void>();

  const scheduleShiftNotify = () => {
    rectsDirty = true;
    if (destroyed || shiftListeners.size === 0 || shiftRafId !== undefined) return;
    shiftRafId = requestAnimationFrame(() => {
      shiftRafId = undefined;
      if (destroyed) return;
      for (const listener of shiftListeners) listener();
    });
  };

  const getLayoutSnapshot = (): LayoutSnapshot => {
    if (rectsDirty) {
      snapshot.videoRect = copyRect(videoContainer, videoRectScratch);
      snapshot.lyricsRect = copyRect(lyricsContainer, lyricsRectScratch);
      snapshot.viewportWidth = Math.max(1, window.innerWidth);
      snapshot.viewportHeight = Math.max(1, window.innerHeight);
      snapshot.dpr = Math.max(1, window.devicePixelRatio || 1);
      rectsDirty = false;
    }
    return snapshot;
  };

  const recalculate = (force = false) => {
    if (destroyed) return;
    rectsDirty = true;
    if (!stickyWrapper || !videoContainer || !lyricsContainer || !firstAnchorLine) return;

    if (window.innerWidth < DESKTOP_BREAKPOINT) {
      stickyWrapper.style.top = '0px';
      lyricsContainer.style.paddingTop = '16px';
      lyricsContainer.style.paddingBottom = '32px';
      lastGeomKey = 'mobile';
      rectsDirty = true;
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
    rectsDirty = true;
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

  const onLoad = () => {
    recalculate(true);
    scheduleShiftNotify();
  };
  const onResize = () => {
    recalculate();
    scheduleShiftNotify();
  };
  const onScroll = () => {
    scheduleShiftNotify();
  };

  recalculate(true);
  document.fonts?.ready?.then(() => {
    if (!destroyed) {
      recalculate(true);
      scheduleShiftNotify();
    }
  });
  window.addEventListener('load', onLoad, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });

  const resizeObserver = new ResizeObserver(() => {
    recalculate();
    scheduleShiftNotify();
  });
  if (stickyWrapper) resizeObserver.observe(stickyWrapper);
  if (videoContainer) resizeObserver.observe(videoContainer);
  if (lyricsContainer) resizeObserver.observe(lyricsContainer);
  if (lyricsContainer?.previousElementSibling) {
    resizeObserver.observe(lyricsContainer.previousElementSibling);
  }

  const onViewportShift = (listener: () => void) => {
    shiftListeners.add(listener);
    return () => {
      shiftListeners.delete(listener);
    };
  };

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    resizeObserver.disconnect();
    window.removeEventListener('load', onLoad);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('scroll', onScroll);
    if (programmaticTimer !== undefined) {
      window.clearTimeout(programmaticTimer);
      programmaticTimer = undefined;
    }
    if (shiftRafId !== undefined) {
      cancelAnimationFrame(shiftRafId);
      shiftRafId = undefined;
    }
    shiftListeners.clear();
  };

  return {
    recalculate,
    scrollToLine,
    isProgrammaticScroll: () => programmaticScroll,
    getLayoutSnapshot,
    onViewportShift,
    destroy,
  };
}
