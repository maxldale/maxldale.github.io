import { computeMaxWrapperWidth } from './geometryMath';

export function measurePageChrome(): { headerBottom: number; footerHeight: number } {
  const header = document.querySelector<HTMLElement>('header');
  const footer = document.querySelector<HTMLElement>('footer');
  return {
    headerBottom: header ? Math.max(0, header.getBoundingClientRect().bottom) : 60,
    footerHeight: footer ? Math.max(0, footer.getBoundingClientRect().height) : 0,
  };
}

export function syncWrapperWidthCap(
  stickyWrapper: HTMLElement,
  videoContainer: HTMLElement,
  headerBottom: number,
  footerHeight: number,
  spaceBelowRoot: number,
): void {
  const preVideo = videoContainer.getBoundingClientRect();
  const preWrapper = stickyWrapper.getBoundingClientRect();
  const maxW = computeMaxWrapperWidth({
    innerHeight: window.innerHeight, headerBottom, footerHeight, spaceBelowRoot,
    topChrome: preVideo.top - preWrapper.top, bottomChrome: preWrapper.bottom - preVideo.bottom,
  });
  const colWidth = stickyWrapper.parentElement?.getBoundingClientRect().width ?? preWrapper.width;
  const desired = maxW < colWidth - 1 ? `${maxW}px` : '';
  if (stickyWrapper.style.maxWidth !== desired) {
    stickyWrapper.style.maxWidth = desired;
    stickyWrapper.style.marginInline = desired ? 'auto' : '';
  }
}
