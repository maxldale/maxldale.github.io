/** Desktop sticky video and lyrics geometry calculations. */
export const DESKTOP_BREAKPOINT = 1024;
export const MIN_STICKY_TOP = 72;
const HEADER_GAP = 16;
const FOOTER_GAP = 24;
const VIEWPORT_BOTTOM_GAP = 16;
const VIDEO_ASPECT_RATIO = 16 / 9;
const MIN_VIDEO_HALF_HEIGHT = 90;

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
  headerBottom: number;
  footerHeight: number;
  spaceBelowRoot: number;
}

export interface DesktopLayoutResult {
  stickyTop: number;
  videoCenterViewportY: number;
  paddingTop: number;
  paddingBottom: number;
}

export function computeUsableMidlineY(headerBottom: number, innerHeight: number): number {
  const safeHeader = Math.max(0, headerBottom);
  return safeHeader + (innerHeight - safeHeader) / 2;
}

export function computeMaxWrapperWidth(params: {
  innerHeight: number;
  headerBottom: number;
  footerHeight: number;
  spaceBelowRoot: number;
  topChrome: number;
  bottomChrome: number;
}): number {
  const { innerHeight, headerBottom, footerHeight, spaceBelowRoot, topChrome, bottomChrome } = params;
  const safeHeader = Math.max(0, headerBottom);
  const midlineY = computeUsableMidlineY(safeHeader, innerHeight);
  const bottomReserve = Math.max(spaceBelowRoot, footerHeight + FOOTER_GAP, VIEWPORT_BOTTOM_GAP);
  const bottomLimitY = innerHeight - bottomReserve;
  const maxTopHalf = midlineY - (safeHeader + HEADER_GAP) - topChrome;
  const maxBottomHalf = bottomLimitY - midlineY - bottomChrome;
  const maxVideoHalf = Math.max(MIN_VIDEO_HALF_HEIGHT, Math.min(maxTopHalf, maxBottomHalf));
  return Math.floor(maxVideoHalf * 2 * VIDEO_ASPECT_RATIO);
}

export function computeDesktopLayout(input: DesktopLayoutInput): DesktopLayoutResult {
  const {
    rootRect, iframeRect, wrapperRect, lyricsRect, firstRect, lastRect,
    curPadTop, curPadBottom, scrollY, innerHeight, headerBottom, footerHeight, spaceBelowRoot,
  } = input;

  const safeHeader = Math.max(0, headerBottom);
  const usableMidlineY = computeUsableMidlineY(safeHeader, innerHeight);
  const gridTopDoc = scrollY + rootRect.top;
  const iframeOffsetInWrapper = iframeRect.top - wrapperRect.top;
  const firstCenterDocUnpadded = scrollY + firstRect.top - curPadTop + firstRect.height / 2;

  const bottomReserve = Math.max(spaceBelowRoot, footerHeight + FOOTER_GAP, VIEWPORT_BOTTOM_GAP);
  const minSafeTop = Math.max(MIN_STICKY_TOP, Math.ceil(safeHeader + HEADER_GAP));
  const maxSafeTop = Math.max(minSafeTop, Math.floor(innerHeight - bottomReserve - wrapperRect.height));
  const idealStickyTop = usableMidlineY - (iframeOffsetInWrapper + iframeRect.height / 2);
  const stickyTop = Math.round(Math.min(Math.max(idealStickyTop, minSafeTop), maxSafeTop));

  const wrapperTopAtZero = Math.max(gridTopDoc, stickyTop);
  const videoCenterViewportY = stickyTop + iframeOffsetInWrapper + iframeRect.height / 2;
  const iframeCenterDocAtZero = wrapperTopAtZero + iframeOffsetInWrapper + iframeRect.height / 2;
  const paddingTop = Math.max(0, Math.round(iframeCenterDocAtZero - firstCenterDocUnpadded));

  const lastCenterToBottomUnpadded =
    lyricsRect.bottom - curPadBottom - (lastRect.top + lastRect.height / 2);
  const neededBelowLastCenter = Math.max(
    wrapperRect.bottom - (iframeRect.top + iframeRect.height / 2) + 8,
    innerHeight - usableMidlineY - spaceBelowRoot,
  );
  const paddingBottom = Math.max(0, Math.round(neededBelowLastCenter - lastCenterToBottomUnpadded));

  return { stickyTop, videoCenterViewportY, paddingTop, paddingBottom };
}
