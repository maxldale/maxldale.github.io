import {
  capturePageState, parseReleaseNotice, readAckIds, rememberAckId, restorePageState, savePageState,
  type ReleaseNotice, type StorageLike,
} from './releaseState.ts';

export const RELEASE_ENDPOINT = '/verified-release.json';
export const POLL_INTERVAL_MS = 60_000;
export const VERIFIED_COPY = "A fresh update is ready — reload when you're ready.";
export const ROLLBACK_COPY = "We noticed a hiccup with the latest update and already restored the stable version. Your work is saved — reload when you're ready.";

export type BannerSpec = { kind: 'verified' | 'rollback'; releaseId: string; message: string; primaryLabel: string; secondaryLabel: string };
export type FetchLike = (url: string, init?: { cache?: RequestCache }) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;
export type ReleaseNoticeOptions = {
  doc?: Document; win?: Window; storage?: StorageLike | null; fetchFn?: FetchLike | null;
  intervalMs?: number; deferInitialCheck?: boolean;
};

export function selectBannerSpec(notice: ReleaseNotice | null, baselineId: string | null, dismissedIds?: Set<string>): BannerSpec | null {
  if (!notice || dismissedIds?.has(notice.release_id)) return null;
  if (notice.state === 'rolled_back_to_safe') {
    return notice.preserve_client_state
      ? { kind: 'rollback', releaseId: notice.release_id, message: ROLLBACK_COPY, primaryLabel: 'Save & Reload', secondaryLabel: 'Dismiss' }
      : null;
  }
  if (notice.state === 'verified' && baselineId !== null && notice.release_id !== baselineId) {
    return { kind: 'verified', releaseId: notice.release_id, message: VERIFIED_COPY, primaryLabel: 'Reload', secondaryLabel: 'Later' };
  }
  return null;
}

export async function fetchReleaseNotice(fetchFn: FetchLike | null | undefined): Promise<ReleaseNotice | null> {
  if (typeof fetchFn !== 'function') return null;
  try {
    const res = await fetchFn(RELEASE_ENDPOINT, { cache: 'no-store' });
    return res?.ok ? parseReleaseNotice(await res.json()) : null;
  } catch { return null; }
}

function makeBtn(doc: Document, mod: string, label: string, onClick: () => void): HTMLButtonElement {
  const btn = doc.createElement('button');
  btn.type = 'button';
  btn.className = `release-notice__btn release-notice__btn--${mod}`;
  btn.textContent = label;
  btn.addEventListener('click', onClick);
  return btn;
}

export function renderReleaseBanner(doc: Document, spec: BannerSpec, onReload: () => void, onDismiss: () => void): HTMLElement {
  const aside = doc.createElement('aside');
  aside.className = `release-notice release-notice--${spec.kind}`;
  aside.setAttribute('role', 'status');
  aside.setAttribute('aria-live', 'polite');
  aside.setAttribute('aria-atomic', 'true');
  aside.setAttribute('data-release-notice', spec.releaseId);
  const text = doc.createElement('p');
  text.className = 'release-notice__text';
  text.textContent = spec.message;
  const actions = doc.createElement('div');
  actions.className = 'release-notice__actions';
  actions.append(makeBtn(doc, 'primary', spec.primaryLabel, onReload), makeBtn(doc, 'secondary', spec.secondaryLabel, onDismiss));
  aside.append(text, actions);
  return aside;
}

function safeSession(win: Window): StorageLike | null { try { return win.sessionStorage; } catch { return null; } }

export function initReleaseNotice(opts: ReleaseNoticeOptions = {}): { checkNow: () => Promise<BannerSpec | null>; destroy: () => void } | null {
  const doc = opts.doc ?? (typeof document !== 'undefined' ? document : undefined);
  const win = opts.win ?? (typeof window !== 'undefined' ? window : undefined);
  if (!doc || !win) return null;
  const storage = 'storage' in opts ? opts.storage : safeSession(win);
  const fetchFn: FetchLike | null = 'fetchFn' in opts ? (opts.fetchFn ?? null) : (typeof win.fetch === 'function' ? win.fetch.bind(win) : null);
  const intervalMs = typeof opts.intervalMs === 'number' ? opts.intervalMs : POLL_INTERVAL_MS;
  restorePageState(doc, win, storage);
  let baselineId: string | null = null, activeBanner: HTMLElement | null = null, activeReleaseId: string | null = null, inFlight = false;
  const dismissed = new Set<string>(readAckIds(storage));
  const removeBanner = (): void => { activeBanner?.remove(); activeBanner = null; activeReleaseId = null; };
  const checkNow = async (): Promise<BannerSpec | null> => {
    if (inFlight) return null;
    inFlight = true;
    try {
      const notice = await fetchReleaseNotice(fetchFn);
      if (!notice) return null;
      if (baselineId === null) baselineId = notice.release_id;
      const spec = selectBannerSpec(notice, baselineId, dismissed);
      if (!spec || activeReleaseId === spec.releaseId) return spec;
      removeBanner();
      const onReload = () => {
        rememberAckId(storage, spec.releaseId);
        savePageState(storage, win.location?.pathname || '/', capturePageState(doc, win));
        win.location?.reload();
      };
      const onDismiss = () => { dismissed.add(spec.releaseId); if (spec.kind === 'rollback') rememberAckId(storage, spec.releaseId); removeBanner(); };
      const banner = renderReleaseBanner(doc, spec, onReload, onDismiss);
      doc.body?.append(banner);
      activeBanner = banner; activeReleaseId = spec.releaseId;
      return spec;
    } finally { inFlight = false; }
  };
  const onVisibility = (): void => { if (doc.visibilityState === 'visible') void checkNow(); };
  doc.addEventListener('visibilitychange', onVisibility);
  const timer = intervalMs > 0 ? win.setInterval(() => { if (doc.visibilityState !== 'hidden') void checkNow(); }, intervalMs) : null;
  if (!opts.deferInitialCheck) void checkNow();
  return { checkNow, destroy: () => { doc.removeEventListener('visibilitychange', onVisibility); if (timer !== null) win.clearInterval(timer); removeBanner(); } };
}
