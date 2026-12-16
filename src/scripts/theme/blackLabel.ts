import { siteConfig } from '../../site.config.ts';

export type SiteTheme = 'default' | 'black-label';

export const MAXLDALE_THEME_STORAGE_KEY = siteConfig.theme.storageKey;

const THEME_META: Record<SiteTheme, { label: string; themeColor: string }> = {
  default: { label: siteConfig.theme.defaultLabel, themeColor: siteConfig.theme.defaultColor },
  'black-label': { label: siteConfig.theme.blackLabelLabel, themeColor: siteConfig.theme.blackLabelColor },
};

export function normalizeSiteTheme(raw: string | null | undefined): SiteTheme | null {
  const val = (raw ?? '').trim().toLowerCase();
  if (val === 'black-label') return 'black-label';
  if (val === 'default' || val === 'dark') return 'default';
  return null;
}

export function loadSavedSiteTheme(storage?: Pick<Storage, 'getItem'>): SiteTheme | null {
  try {
    const store = storage ?? window.localStorage;
    return normalizeSiteTheme(store.getItem(MAXLDALE_THEME_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function saveSiteTheme(theme: SiteTheme, storage?: Pick<Storage, 'setItem'>): void {
  try {
    const store = storage ?? window.localStorage;
    store.setItem(MAXLDALE_THEME_STORAGE_KEY, theme);
  } catch {
    /* Private browsing quota fallback */
  }
}

export function applySiteTheme(theme: SiteTheme, doc: Document = document): SiteTheme {
  const normalized: SiteTheme = theme === 'black-label' ? 'black-label' : 'default';
  if (normalized === 'black-label') doc.documentElement.setAttribute('data-theme', 'black-label');
  else doc.documentElement.removeAttribute('data-theme');
  const meta = doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_META[normalized].themeColor);
  return normalized;
}

export function shouldIgnoreThemeHotkey(ev: KeyboardEvent, doc?: Document): boolean {
  if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey) return true;
  const root = doc ?? (typeof document !== 'undefined' ? document : null);
  if (root?.querySelector('[role="dialog"]:not([hidden]):not(.hidden), dialog[open]')) return true;
  const target = ev.target as HTMLElement | null;
  if (!target) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return Boolean(target.isContentEditable || target.closest?.('[contenteditable="true"], [contenteditable=""]'));
}

const BOUND_KEYDOWN_DOCS = new WeakSet<object>();
const BOUND_STORAGE_WINS = new WeakSet<object>();
const DOC_TOGGLE_HANDLERS = new WeakMap<object, () => void>();
const WIN_SYNC_HANDLERS = new WeakMap<object, () => void>();

export function initBlackLabelToggle(doc: Document = document, storage?: Pick<Storage, 'getItem' | 'setItem'>): void {
  const btn = doc.querySelector<HTMLButtonElement>('[data-theme-toggle]');
  if (!btn || btn.dataset.bound === '1') return;
  btn.dataset.bound = '1';
  const labelEl = btn.querySelector<HTMLElement>('[data-theme-label]');
  const statusEl = doc.querySelector<HTMLElement>('[data-theme-status]');

  let current: SiteTheme = loadSavedSiteTheme(storage)
    ?? normalizeSiteTheme(doc.documentElement.getAttribute('data-theme')) ?? 'default';

  const sync = (next: SiteTheme, persist: boolean, announce: boolean) => {
    current = applySiteTheme(next, doc);
    if (persist) saveSiteTheme(current, storage);
    const isBlack = current === 'black-label';
    btn.setAttribute('aria-pressed', String(isBlack));
    btn.setAttribute('aria-label', isBlack ? 'Switch to default dark theme (shortcut: T)' : 'Switch to Black Label OLED theme (shortcut: T)');
    if (labelEl) labelEl.textContent = isBlack ? THEME_META['black-label'].label : 'OLED';
    if (announce && statusEl) {
      statusEl.textContent = isBlack ? 'Theme set to Black Label OLED high contrast.' : 'Theme set to default dark palette.';
    }
  };

  sync(current, false, false);
  const toggle = () => sync(current === 'black-label' ? 'default' : 'black-label', true, true);
  btn.addEventListener('click', toggle);
  DOC_TOGGLE_HANDLERS.set(doc, toggle);
  const win = doc.defaultView ?? (typeof window !== 'undefined' ? window : null);
  if (win) {
    WIN_SYNC_HANDLERS.set(win, () => sync(loadSavedSiteTheme(storage) ?? 'default', false, false));
    if (!BOUND_STORAGE_WINS.has(win)) {
      BOUND_STORAGE_WINS.add(win);
      win.addEventListener('storage', (ev) => {
        if (ev.key === MAXLDALE_THEME_STORAGE_KEY || ev.key === null) WIN_SYNC_HANDLERS.get(win)?.();
      });
    }
  }
  if (BOUND_KEYDOWN_DOCS.has(doc)) return;
  BOUND_KEYDOWN_DOCS.add(doc);
  doc.addEventListener('keydown', (ev) => {
    if ((ev.key === 't' || ev.key === 'T') && !shouldIgnoreThemeHotkey(ev, doc)) {
      ev.preventDefault();
      DOC_TOGGLE_HANDLERS.get(doc)?.();
    }
  });
}
