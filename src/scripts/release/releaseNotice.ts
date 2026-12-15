import { getNavSignal, islandSignal } from '../thinWeb.ts';
import { capturePageState, parseReleaseNotice, readAckIds, rememberAckId, restorePageState, savePageState, type ReleaseNotice, type StorageLike } from './releaseState.ts';

export const RELEASE_ENDPOINT = '/verified-release.json';
export const POLL_INTERVAL_MS = 60_000;
export const VERIFIED_COPY = "A fresh update is ready — reload when you're ready.";
export const ROLLBACK_COPY = "We noticed a hiccup with the latest update and already restored the stable version. Your work is saved — reload when you're ready.";

export type BannerSpec = { kind: 'verified' | 'rollback'; releaseId: string; message: string; primaryLabel: string; secondaryLabel: string };
export type FetchLike = (url: string, init?: { cache?: RequestCache; signal?: AbortSignal }) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;
export type ReleaseNoticeOptions = { doc?: Document; win?: Window; storage?: StorageLike | null; fetchFn?: FetchLike | null; intervalMs?: number; deferInitialCheck?: boolean; signal?: AbortSignal; timeoutMs?: number };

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

export async function fetchReleaseNotice(fetchFn: FetchLike | null | undefined, navSignal?: AbortSignal, timeoutMs?: number): Promise<ReleaseNotice | null> {
  if (typeof fetchFn !== 'function' || navSignal?.aborted) return null;
  const signal = islandSignal(timeoutMs, navSignal);
  try {
    const res = await fetchFn(RELEASE_ENDPOINT, { cache: 'no-store', signal });
    return !signal.aborted && res?.ok ? parseReleaseNotice(await res.json()) : null;
  } catch { return null; }
}

function makeBtn(doc: Document, mod: string, label: string, onClick: () => void): HTMLButtonElement {
  const btn = Object.assign(doc.createElement('button'), { type: 'button', className: `release-notice__btn release-notice__btn--${mod}`, textContent: label });
  btn.addEventListener('click', onClick);
  return btn;
}

export function renderReleaseBanner(doc: Document, spec: BannerSpec, onReload: () => void, onDismiss: () => void): HTMLElement {
  const aside = Object.assign(doc.createElement('aside'), { className: `release-notice release-notice--${spec.kind}` });
  for (const [k, v] of [['role', 'status'], ['aria-live', 'polite'], ['aria-atomic', 'true'], ['data-release-notice', spec.releaseId]]) aside.setAttribute(k, v);
  const text = Object.assign(doc.createElement('p'), { className: 'release-notice__text', textContent: spec.message });
  const actions = Object.assign(doc.createElement('div'), { className: 'release-notice__actions' });
  actions.append(makeBtn(doc, 'primary', spec.primaryLabel, onReload), makeBtn(doc, 'secondary', spec.secondaryLabel, onDismiss));
  aside.append(text, actions);
  return aside;
}

function safeSession(win: Window): StorageLike | null { try { return win.sessionStorage; } catch { return null; } }

function restoreFocus(doc: Document, prior: HTMLElement | null): void {
  const attached = prior && prior !== doc.body && (typeof prior.isConnected === 'boolean' ? prior.isConnected : Boolean(prior.parentNode));
  const target = attached ? prior : (doc.querySelector?.('main, [role="main"], h1') as HTMLElement | null);
  if (!target) return;
  if (!attached && !target.hasAttribute?.('tabindex')) target.tabIndex = -1;
  target.focus?.({ preventScroll: true });
}

export function initReleaseNotice(opts: ReleaseNoticeOptions = {}): { checkNow: () => Promise<BannerSpec | null>; destroy: () => void } | null {
  const doc = opts.doc ?? (typeof document !== 'undefined' ? document : undefined);
  const win = opts.win ?? (typeof window !== 'undefined' ? window : undefined);
  if (!doc || !win) return null;
  const storage = 'storage' in opts ? opts.storage : safeSession(win);
  const fetchFn: FetchLike | null = 'fetchFn' in opts ? (opts.fetchFn ?? null) : (typeof win.fetch === 'function' ? win.fetch.bind(win) : null);
  const intervalMs = typeof opts.intervalMs === 'number' ? opts.intervalMs : POLL_INTERVAL_MS;
  const navSignal = opts.signal ?? getNavSignal();
  restorePageState(doc, win, storage);
  let baselineId: string | null = null, activeBanner: HTMLElement | null = null, activeReleaseId: string | null = null, inFlight = false, lastFocus: HTMLElement | null = null;
  const dismissed = new Set<string>(readAckIds(storage));
  const recordFocus = (el: unknown): void => { if (el && el !== doc.body && el !== doc.documentElement && !activeBanner?.contains?.(el as Node)) lastFocus = el as HTMLElement; };
  recordFocus(doc.activeElement);
  const removeBanner = (): void => {
    const banner = activeBanner, hadFocus = Boolean(banner && doc.activeElement && banner.contains?.(doc.activeElement));
    banner?.remove();
    activeBanner = null; activeReleaseId = null;
    if (hadFocus) restoreFocus(doc, lastFocus);
  };
  const checkNow = async (): Promise<BannerSpec | null> => {
    if (inFlight || navSignal.aborted) return null;
    inFlight = true;
    try {
      const notice = await fetchReleaseNotice(fetchFn, navSignal, opts.timeoutMs);
      if (!notice || navSignal.aborted) return null;
      if (baselineId === null) baselineId = notice.release_id;
      const spec = selectBannerSpec(notice, baselineId, dismissed);
      if (!spec || activeReleaseId === spec.releaseId) return spec;
      recordFocus(doc.activeElement);
      removeBanner();
      const onReload = () => { rememberAckId(storage, spec.releaseId); savePageState(storage, win.location?.pathname || '/', capturePageState(doc, win)); win.location?.reload(); };
      const onDismiss = () => { dismissed.add(spec.releaseId); if (spec.kind === 'rollback') rememberAckId(storage, spec.releaseId); removeBanner(); };
      const banner = renderReleaseBanner(doc, spec, onReload, onDismiss);
      doc.body?.append(banner);
      activeBanner = banner; activeReleaseId = spec.releaseId;
      return spec;
    } finally { inFlight = false; }
  };
  const onVisibility = (): void => { if (doc.visibilityState === 'visible') void checkNow(); };
  const onFocusIn = (e: Event): void => recordFocus(e?.target);
  doc.addEventListener('visibilitychange', onVisibility);
  doc.addEventListener('focusin', onFocusIn);
  const timer = intervalMs > 0 ? win.setInterval(() => { if (doc.visibilityState !== 'hidden' && !navSignal.aborted) void checkNow(); }, intervalMs) : null;
  const stopPoll = (): void => { if (timer !== null) win.clearInterval(timer); };
  navSignal.addEventListener('abort', stopPoll, { once: true });
  if (!opts.deferInitialCheck && !navSignal.aborted) void checkNow();
  return { checkNow, destroy: () => { navSignal.removeEventListener('abort', stopPoll); doc.removeEventListener('visibilitychange', onVisibility); doc.removeEventListener('focusin', onFocusIn); stopPoll(); removeBanner(); } };
}
