import { computeDesktopLayout, DESKTOP_BREAKPOINT, MIN_STICKY_TOP } from './geometryMath';
import { measurePageChrome, syncWrapperWidthCap } from './geometryDom';
import { createLayoutSnapshotTracker, type LayoutSnapshot } from './geometrySnapshot';
import type { PlayerElements } from './types';

export type { LayoutSnapshot };

export interface GeometryController {
  recalculate: (force?: boolean) => void;
  scrollToLine: (targetLine?: HTMLElement) => void;
  isProgrammaticScroll: () => boolean;
  getLayoutSnapshot: () => LayoutSnapshot;
  onViewportShift: (listener: () => void) => () => void;
  destroy: () => void;
}

export function createGeometryController(els: PlayerElements): GeometryController {
  const { root, stickyWrapper, videoContainer, lyricsContainer, lineEls } = els;
  const firstAnchorLine = lineEls[0];
  const snapshots = createLayoutSnapshotTracker(videoContainer, lyricsContainer);
  let targetVideoCenterY = MIN_STICKY_TOP + 180;
  let lastGeomKey = '';
  let programmaticScroll = false;
  let programmaticTimer: number | undefined;
  let destroyed = false;

  const recalculate = (force = false) => {
    if (destroyed) return;
    snapshots.markDirty();
    if (!stickyWrapper || !videoContainer || !lyricsContainer || !firstAnchorLine) return;
    if (window.innerWidth < DESKTOP_BREAKPOINT) {
      stickyWrapper.style.top = '0px';
      stickyWrapper.style.maxWidth = '';
      stickyWrapper.style.marginInline = '';
      lyricsContainer.style.paddingTop = '16px';
      lyricsContainer.style.paddingBottom = '32px';
      lastGeomKey = 'mobile';
      return;
    }

    const { headerBottom, footerHeight } = measurePageChrome();
    const preRoot = root.getBoundingClientRect();
    const spaceBelowRoot = Math.max(0, document.documentElement.scrollHeight - (window.scrollY + preRoot.bottom));
    syncWrapperWidthCap(stickyWrapper, videoContainer, headerBottom, footerHeight, spaceBelowRoot);

    const [rootRect, iframeRect, wrapperRect, lyricsRect] = [
      root, videoContainer, stickyWrapper, lyricsContainer,
    ].map((el) => el.getBoundingClientRect());
    const geomKey = `${window.innerWidth}x${window.innerHeight}:${Math.round(headerBottom)}:${Math.round(iframeRect.height)}:${Math.round(wrapperRect.height)}:${Math.round(lyricsRect.top - rootRect.top)}`;
    if (!force && geomKey === lastGeomKey) return;
    lastGeomKey = geomKey;

    const computed = getComputedStyle(lyricsContainer);
    const layout = computeDesktopLayout({
      rootRect, iframeRect, wrapperRect, lyricsRect,
      firstRect: firstAnchorLine.getBoundingClientRect(),
      lastRect: lineEls[lineEls.length - 1].getBoundingClientRect(),
      curPadTop: parseFloat(computed.paddingTop) || 0, curPadBottom: parseFloat(computed.paddingBottom) || 0,
      scrollY: window.scrollY, innerHeight: window.innerHeight, headerBottom, footerHeight, spaceBelowRoot,
    });
    targetVideoCenterY = layout.videoCenterViewportY;
    stickyWrapper.style.top = `${layout.stickyTop}px`;
    lyricsContainer.style.paddingTop = `${layout.paddingTop}px`;
    lyricsContainer.style.paddingBottom = `${layout.paddingBottom}px`;
    snapshots.markDirty();
  };

  const scrollToLine = (targetLine?: HTMLElement) => {
    if (!targetLine || !videoContainer) return;
    const lineRect = targetLine.getBoundingClientRect();
    const iframeRect = videoContainer.getBoundingClientRect();
    const targetViewportY = window.innerWidth >= DESKTOP_BREAKPOINT
      ? targetVideoCenterY : iframeRect.bottom + (window.innerHeight - iframeRect.bottom) / 2;
    const targetScrollY = Math.max(0, window.scrollY + lineRect.top + lineRect.height / 2 - targetViewportY);
    if (Math.abs(targetScrollY - window.scrollY) < 4) return;
    programmaticScroll = true;
    if (programmaticTimer) window.clearTimeout(programmaticTimer);
    window.scrollTo({ top: targetScrollY, behavior: 'smooth' });
    programmaticTimer = window.setTimeout(() => { programmaticScroll = false; }, 650);
  };

  recalculate(true);
  snapshots.observeLayout([stickyWrapper, videoContainer, lyricsContainer, lyricsContainer?.previousElementSibling], recalculate);
  const onResize = () => recalculate(true);
  window.addEventListener('resize', onResize, { passive: true });
  return {
    recalculate, scrollToLine, isProgrammaticScroll: () => programmaticScroll,
    getLayoutSnapshot: snapshots.getLayoutSnapshot, onViewportShift: snapshots.onViewportShift,
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      window.removeEventListener('resize', onResize);
      if (programmaticTimer !== undefined) { window.clearTimeout(programmaticTimer); programmaticTimer = undefined; }
      snapshots.destroy();
    },
  };
}
