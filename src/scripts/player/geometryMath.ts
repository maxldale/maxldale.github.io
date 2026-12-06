export const DESKTOP_BREAKPOINT = 1024;
export const MIN_STICKY_TOP = 80;

export interface DesktopLayoutInput {
  rootRect: DOMRect;
  iframeRect: DOMRect;
  wrapperRect: DOMRect;
  lyricsRect: DOMRect;
  firstRect: DOMRect;
  lastRect: DOMRect;
  curPadTop: number;
  curPadBottom: number;
  scrollY: number;
  innerHeight: number;
}

export interface DesktopLayoutResult {
  stickyTop: number;
  paddingTop: number;
  paddingBottom: number;
}

export function computeDesktopLayout(input: DesktopLayoutInput): DesktopLayoutResult {
  const {
    rootRect,
    iframeRect,
    wrapperRect,
    lyricsRect,
    firstRect,
    lastRect,
    curPadTop,
    curPadBottom,
    scrollY,
    innerHeight,
  } = input;

  // Document-space offsets stay scroll-invariant when recalculating top/bottom padding
  const gridTopDoc = scrollY + rootRect.top;
  const iframeOffsetInWrapper = iframeRect.top - wrapperRect.top;
  const firstCenterDocUnpadded = scrollY + firstRect.top - curPadTop + firstRect.height / 2;

  const centeredStickyTop = Math.max(MIN_STICKY_TOP, Math.round((innerHeight - iframeRect.height) / 2));
  const maxBoundedStickyTop = Math.max(MIN_STICKY_TOP, Math.round(innerHeight - wrapperRect.height - 16));
  let stickyTop = Math.min(centeredStickyTop, maxBoundedStickyTop);

  const wrapperTopAtZero = Math.max(gridTopDoc, stickyTop);
  const iframeCenterDocAtZero = wrapperTopAtZero + iframeOffsetInWrapper + iframeRect.height / 2;
  let neededPadTop = Math.round(iframeCenterDocAtZero - firstCenterDocUnpadded);

  // If the primer + intro pushes the first spoken line slightly below iframe center,
  // shift sticky top downward within viewport bounds so alignment holds at scrollY = 0
  if (neededPadTop < 0 && stickyTop < maxBoundedStickyTop) {
    const shift = Math.min(-neededPadTop, maxBoundedStickyTop - stickyTop);
    stickyTop += shift;
    neededPadTop += shift;
  }

  const iframeCenterFromWrapperTop = iframeOffsetInWrapper + iframeRect.height / 2;
  const spaceBelowIframeCenter = wrapperRect.height - iframeCenterFromWrapperTop;
  const lastCenterToBottomUnpadded =
    lyricsRect.bottom - curPadBottom - (lastRect.top + lastRect.height / 2);

  return {
    stickyTop,
    paddingTop: Math.max(0, neededPadTop),
    paddingBottom: Math.max(0, Math.round(spaceBelowIframeCenter - lastCenterToBottomUnpadded)),
  };
}
