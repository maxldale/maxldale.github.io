import type { LayoutRect } from './viewportFx/types';

export interface LayoutSnapshot {
  videoRect: LayoutRect | null;
  lyricsRect: LayoutRect | null;
  viewportWidth: number;
  viewportHeight: number;
  dpr: number;
}

export interface LayoutSnapshotTracker {
  getLayoutSnapshot: () => LayoutSnapshot;
  onViewportShift: (listener: () => void) => () => void;
  markDirty: () => void;
  observeLayout: (targets: Array<Element | null | undefined>, onRecalculate: (force: boolean) => void) => void;
  destroy: () => void;
}

export function copyRect(el: HTMLElement | null, target: LayoutRect): LayoutRect | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  target.left = r.left; target.top = r.top; target.right = r.right;
  target.bottom = r.bottom; target.width = r.width; target.height = r.height;
  return target;
}

const makeZeroRect = (): LayoutRect => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 });

export function createLayoutSnapshotTracker(
  videoContainer: HTMLElement | null,
  lyricsContainer: HTMLElement | null,
): LayoutSnapshotTracker {
  let shiftRafId: number | undefined;
  let rectsDirty = true;
  let destroyed = false;
  const cleanups: Array<() => void> = [];
  const videoRectScratch = makeZeroRect();
  const lyricsRectScratch = makeZeroRect();
  const snapshot: LayoutSnapshot = {
    videoRect: null, lyricsRect: null,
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
      if (!destroyed) for (const listener of shiftListeners) listener();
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

  const observeLayout = (targets: Array<Element | null | undefined>, onRecalculate: (force: boolean) => void) => {
    const onLoad = () => { onRecalculate(true); scheduleShiftNotify(); };
    const onResize = () => { onRecalculate(false); scheduleShiftNotify(); };
    document.fonts?.ready?.then(() => { if (!destroyed) onLoad(); });
    window.addEventListener('load', onLoad, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('scroll', scheduleShiftNotify, { passive: true });
    const resizeObserver = new ResizeObserver(onResize);
    targets.forEach((el) => { if (el) resizeObserver.observe(el); });
    cleanups.push(() => {
      resizeObserver.disconnect();
      window.removeEventListener('load', onLoad);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', scheduleShiftNotify);
    });
  };

  return {
    getLayoutSnapshot, observeLayout,
    markDirty: () => { rectsDirty = true; },
    onViewportShift: (listener) => { shiftListeners.add(listener); return () => shiftListeners.delete(listener); },
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      while (cleanups.length > 0) cleanups.pop()?.();
      if (shiftRafId !== undefined) { cancelAnimationFrame(shiftRafId); shiftRafId = undefined; }
      shiftListeners.clear();
    },
  };
}
