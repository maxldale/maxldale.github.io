import type { TheaterVideoMeta } from './theaterTypes';
import type { LayoutRect } from './types';

function clampCropFrac(v: number | undefined): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(0.45, v)) : 0;
}

/**
 * Computes the exact visible video sub-rect inside a letterboxed/pillarboxed container,
 * accounting for both native aspect-ratio fitting (e.g. 2.22:1 cinemascope in 16:9) and `cropBox`.
 */
export function computeActiveVideoRect(
  containerRect: LayoutRect | null,
  videoMeta?: TheaterVideoMeta | null,
  out?: LayoutRect,
): LayoutRect | null {
  if (!containerRect || containerRect.width <= 0 || containerRect.height <= 0) return containerRect;
  let { left, top, width, height } = containerRect;
  if (videoMeta?.width && videoMeta?.height && videoMeta.width > 0 && videoMeta.height > 0) {
    const videoAspect = videoMeta.width / videoMeta.height;
    const containerAspect = width / height;
    if (Math.abs(videoAspect - containerAspect) > 0.01) {
      if (videoAspect > containerAspect) {
        const fittedH = width / videoAspect;
        top += (height - fittedH) * 0.5;
        height = fittedH;
      } else {
        const fittedW = height * videoAspect;
        left += (width - fittedW) * 0.5;
        width = fittedW;
      }
    }
  }
  const crop = videoMeta?.cropBox;
  if (crop) {
    const ct = clampCropFrac(crop.top);
    const cb = clampCropFrac(crop.bottom);
    const cl = clampCropFrac(crop.left);
    const cr = clampCropFrac(crop.right);
    if (cl + cr < 0.9 && ct + cb < 0.9) {
      left += width * cl;
      top += height * ct;
      width *= 1 - cl - cr;
      height *= 1 - ct - cb;
    }
  }
  const target = out ?? { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  target.left = left;
  target.top = top;
  target.width = width;
  target.height = height;
  target.right = left + width;
  target.bottom = top + height;
  return target;
}
