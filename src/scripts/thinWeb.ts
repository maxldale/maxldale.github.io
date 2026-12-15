type NavLike = { connection?: { saveData?: boolean; effectiveType?: string } };
export type ThinWebOptions = { doc?: Document; win?: Window; nav?: NavLike; supportsSpeculation?: boolean; controller?: AbortController };
export type ThinWebHandle = { signal: AbortSignal; abort: () => void; destroy: () => void };

const sharedCtrl = new AbortController();
const SPEC_RULES = JSON.stringify({ prefetch: [{ where: { and: [{ href_matches: '/*' }, { not: { selector_matches: '[download]' } }] }, eagerness: 'moderate' }] });
export const getNavSignal = (): AbortSignal => sharedCtrl.signal;
export const isSaveData = (nav?: NavLike): boolean => Boolean(nav?.connection?.saveData || /(?:^|-)2g$/i.test(String(nav?.connection?.effectiveType || '')));

export function islandSignal(timeoutMs = 2500, navSignal: AbortSignal = sharedCtrl.signal): AbortSignal {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.any([navSignal, AbortSignal.timeout(timeoutMs)]);
  }
  const c = new AbortController();
  if (navSignal.aborted) { c.abort(navSignal.reason); return c.signal; }
  const t = setTimeout(() => c.abort('timeout'), timeoutMs);
  navSignal.addEventListener('abort', () => { clearTimeout(t); c.abort(navSignal.reason); }, { once: true });
  return c.signal;
}

export function sameOriginRoute(a: Element | null, loc?: { href?: string; origin?: string; pathname?: string; search?: string }): URL | null {
  const href = a?.getAttribute?.('href'), target = a?.getAttribute?.('target');
  if (!href || !loc?.href || a?.hasAttribute?.('download') || (target && target !== '_self')) return null;
  try {
    const u = new URL(href, loc.href);
    return u.origin === loc.origin && /^https?:$/.test(u.protocol) && (u.pathname !== loc.pathname || u.search !== loc.search) ? u : null;
  } catch { return null; }
}

export function initThinWeb(opts: ThinWebOptions = {}): ThinWebHandle | null {
  const doc = opts.doc ?? (typeof document !== 'undefined' ? document : undefined);
  const win = opts.win ?? (typeof window !== 'undefined' ? window : undefined);
  if (!doc || !win) return null;
  const nav = opts.nav ?? (typeof navigator !== 'undefined' ? (navigator as NavLike) : undefined);
  const ctrl = opts.controller ?? (opts.doc || opts.win ? new AbortController() : sharedCtrl);
  const abort = (): void => { if (!ctrl.signal.aborted) ctrl.abort('nav'); };
  const saveData = isSaveData(nav);
  const specOk = opts.supportsSpeculation ?? (typeof HTMLScriptElement !== 'undefined' && typeof HTMLScriptElement.supports === 'function' && HTMLScriptElement.supports('speculationrules'));
  if (!saveData && specOk && doc.head && !doc.head.querySelector?.('script[type="speculationrules"]')) {
    doc.head.append(Object.assign(doc.createElement('script'), { type: 'speculationrules', textContent: SPEC_RULES }));
  }
  const seen = new Set<string>(), routeOf = (ev: Event) => sameOriginRoute((ev.target as Element | null)?.closest?.('a[href]') ?? null, win.location);
  const warm = (ev: Event): void => {
    if (saveData || specOk || ctrl.signal.aborted || !doc.head) return;
    const u = routeOf(ev);
    if (!u || seen.has(u.href)) return;
    seen.add(u.href);
    const l = doc.createElement('link');
    l.setAttribute('rel', 'prefetch'); l.setAttribute('as', 'document'); l.setAttribute('href', u.href);
    doc.head.append(l);
  };
  const onClick = (ev: Event): void => {
    const e = ev as MouseEvent;
    if (!e.defaultPrevented && (typeof e.button !== 'number' || e.button === 0) && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && routeOf(ev)) abort();
  };
  doc.addEventListener('pointerover', warm, { passive: true }); doc.addEventListener('pointerdown', warm, { passive: true });
  doc.addEventListener('click', onClick); win.addEventListener('pagehide', abort);
  return { signal: ctrl.signal, abort, destroy: () => { doc.removeEventListener('pointerover', warm); doc.removeEventListener('pointerdown', warm); doc.removeEventListener('click', onClick); win.removeEventListener('pagehide', abort); } };
}
