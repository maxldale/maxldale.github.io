// Pure textContent-only offline/online status indicator for Astro ClientRouter lifecycle.

export type PwaStatusOptions = { doc?: Document; win?: Window; signal?: AbortSignal };

let swRegistered = false;
function registerSw(win: Window): void {
  const nav = win.navigator as { serviceWorker?: { register?: (url: string) => Promise<unknown> } } | undefined;
  if (swRegistered || win.isSecureContext === false || typeof nav?.serviceWorker?.register !== 'function') return;
  swRegistered = true;
  const go = () => { void nav.serviceWorker?.register?.('/sw.js')?.catch?.(() => { swRegistered = false; }); };
  if (win.document?.readyState === 'complete') go(); else win.addEventListener?.('load', go, { once: true });
}

export function initPwaStatus(opts: PwaStatusOptions = {}): () => void {
  const doc = opts.doc ?? (typeof document !== 'undefined' ? document : undefined);
  const win = opts.win ?? (typeof window !== 'undefined' ? window : undefined);
  if (!doc || !win || !doc.body) return () => {};
  registerSw(win);

  const ctrl = new AbortController();
  const sig = opts.signal && typeof AbortSignal.any === 'function' ? AbortSignal.any([opts.signal, ctrl.signal]) : ctrl.signal;
  if (opts.signal && sig === ctrl.signal) {
    if (opts.signal.aborted) ctrl.abort();
    else opts.signal.addEventListener('abort', () => ctrl.abort(), { once: true });
  }

  let el = doc.querySelector<HTMLElement>('[data-maxldale-pwa-status]');
  if (!el) {
    el = doc.createElement('div');
    el.setAttribute('data-maxldale-pwa-status', '');
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.className = 'maxldale-pwa-status';
    el.hidden = true;
    doc.body.appendChild(el);
  }

  let hideTimer: ReturnType<typeof setTimeout> | undefined;
  let wasOffline = win.navigator?.onLine === false;

  const render = (online: boolean) => {
    if (hideTimer !== undefined) { clearTimeout(hideTimer); hideTimer = undefined; }
    if (!online) {
      wasOffline = true;
      el.textContent = 'Offline — cached pages remain available.';
      el.dataset.state = 'offline';
      el.hidden = false;
      return;
    }
    if (wasOffline) {
      wasOffline = false;
      el.textContent = 'Back online.';
      el.dataset.state = 'online';
      el.hidden = false;
      hideTimer = setTimeout(() => { el.hidden = true; el.textContent = ''; }, 2600);
      return;
    }
    el.hidden = true;
    el.textContent = '';
  };

  render(win.navigator?.onLine !== false);
  win.addEventListener('offline', () => render(false), { signal: sig });
  win.addEventListener('online', () => render(true), { signal: sig });

  return () => {
    if (hideTimer !== undefined) { clearTimeout(hideTimer); hideTimer = undefined; }
    ctrl.abort();
  };
}
