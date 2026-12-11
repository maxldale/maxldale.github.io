export interface FlipbookGrid {
  cols: number;
  rows: number;
  totalFrames: number;
}

export interface FlipbookSheetSpec {
  standardUrl: string;
  hqUrl: string;
  standardGrid: FlipbookGrid;
  hqGrid: FlipbookGrid;
}

export interface FlipbookSheetResource {
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  cols: number;
  rows: number;
  totalFrames: number;
  ready: boolean;
  hqRequested: boolean;
  hqLoaded: boolean;
  disposed: boolean;
}

function closeIfBitmap(source: ImageBitmap | HTMLImageElement): void {
  if (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap) source.close();
}

function finalizeDecodedImage(
  res: FlipbookSheetResource, img: HTMLImageElement, grid: FlipbookGrid, hqLoaded: boolean,
): void {
  if (res.disposed || img.naturalWidth === 0 || img.naturalHeight === 0) return;
  const commit = (source: ImageBitmap | HTMLImageElement, width: number, height: number) => {
    if (res.disposed) { closeIfBitmap(source); return; }
    if (res.source !== source) closeIfBitmap(res.source);
    res.source = source; res.width = width; res.height = height;
    res.cols = grid.cols; res.rows = grid.rows; res.totalFrames = grid.totalFrames;
    res.hqLoaded = hqLoaded; res.ready = true;
  };
  if (typeof createImageBitmap === 'function') {
    void createImageBitmap(img)
      .then((bmp) => commit(bmp, bmp.width, bmp.height))
      .catch(() => commit(img, img.naturalWidth, img.naturalHeight));
  } else {
    commit(img, img.naturalWidth, img.naturalHeight);
  }
}

export function loadFlipbookSheet(spec: FlipbookSheetSpec, wantHq: boolean): FlipbookSheetResource {
  const img = new Image();
  img.decoding = 'async';
  const g = wantHq ? spec.hqGrid : spec.standardGrid;
  const res: FlipbookSheetResource = {
    source: img, width: 0, height: 0, cols: g.cols, rows: g.rows, totalFrames: g.totalFrames,
    ready: false, hqRequested: wantHq, hqLoaded: false, disposed: false,
  };
  let loadingHq = wantHq;
  let fellBack = false;
  const decodeCurrent = () => finalizeDecodedImage(res, img, loadingHq ? spec.hqGrid : spec.standardGrid, loadingHq);
  img.onload = decodeCurrent;
  img.onerror = () => {
    if (res.disposed || !loadingHq || fellBack) return;
    fellBack = true;
    loadingHq = false;
    img.src = spec.standardUrl;
  };
  img.src = wantHq ? spec.hqUrl : spec.standardUrl;
  if (img.complete && img.naturalWidth > 0) decodeCurrent();
  return res;
}

export function upgradeFlipbookSheetToHq(res: FlipbookSheetResource, spec: FlipbookSheetSpec): void {
  if (res.hqRequested || res.disposed) return;
  res.hqRequested = true;
  const hqImg = new Image();
  hqImg.decoding = 'async';
  const decodeHq = () => finalizeDecodedImage(res, hqImg, spec.hqGrid, true);
  hqImg.onload = decodeHq;
  hqImg.src = spec.hqUrl;
  if (hqImg.complete && hqImg.naturalWidth > 0) decodeHq();
}

export function disposeFlipbookSheet(res: FlipbookSheetResource | null): void {
  if (!res) return;
  res.disposed = true;
  closeIfBitmap(res.source);
}

/** Schedules background flipbook fetch + createImageBitmap decode during browser idle time. */
export function scheduleIdlePrewarm(task: () => void, timeoutMs = 1500): () => void {
  if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(() => task(), { timeout: timeoutMs });
    return () => window.cancelIdleCallback(id);
  }
  const timer = globalThis.setTimeout(task, 120);
  return () => globalThis.clearTimeout(timer);
}
