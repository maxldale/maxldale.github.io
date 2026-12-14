export type ReleaseStateKind = 'verified' | 'rolled_back_to_safe';
export type ReleaseNotice = { schema_version: 1; release_id: string; state: ReleaseStateKind; preserve_client_state: boolean };
export type SavedField = { by: 'id' | 'name'; key: string; kind: 'value' | 'checked' | 'radio'; value: string; checked?: boolean };
export type PageStateSnapshot = { v: 1; scrollY: number; fields: SavedField[] };
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

type FieldLike = {
  tagName?: string; id?: string; name?: string; type?: string; value?: string; checked?: boolean;
  autocomplete?: string; dataset?: Record<string, string | undefined>;
  getAttribute?: (k: string) => string | null; hasAttribute?: (k: string) => boolean;
};

export const RELEASE_STATE_PREFIX = 'site_release_state_v1:';
export const RELEASE_ACK_KEY = 'site_release_ack_v1';
const SKIP_TYPES = new Set(['password', 'hidden', 'file', 'submit', 'button', 'reset', 'image']);
const fieldType = (el: FieldLike): string => String(el.type || el.getAttribute?.('type') || '').toLowerCase();

export function parseReleaseNotice(raw: unknown): ReleaseNotice | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (obj.schema_version !== 1 || typeof obj.release_id !== 'string') return null;
  const id = obj.release_id.trim();
  if (!id || (obj.state !== 'verified' && obj.state !== 'rolled_back_to_safe')) return null;
  return { schema_version: 1, release_id: id, state: obj.state, preserve_client_state: obj.preserve_client_state === true };
}

export const stateStorageKey = (pathname: string): string => `${RELEASE_STATE_PREFIX}${pathname || '/'}`;

export function shouldSkipField(el: unknown): boolean {
  if (!el || typeof el !== 'object') return true;
  const f = el as FieldLike;
  const tag = String(f.tagName || '').toUpperCase();
  if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return true;
  if (SKIP_TYPES.has(fieldType(f))) return true;
  const ac = String(f.getAttribute?.('autocomplete') || f.autocomplete || '').toLowerCase();
  if (ac.includes('cc-') || ac.includes('password') || f.hasAttribute?.('data-no-persist')) return true;
  return Boolean(f.dataset && Object.prototype.hasOwnProperty.call(f.dataset, 'noPersist'));
}

export function capturePageState(doc: Pick<Document, 'querySelectorAll'>, win: { scrollY?: number }): PageStateSnapshot {
  const rawY = typeof win.scrollY === 'number' ? win.scrollY : 0;
  const scrollY = Number.isFinite(rawY) && rawY >= 0 ? rawY : 0;
  const fields: SavedField[] = [];
  for (const node of Array.from(doc.querySelectorAll('input, textarea, select'))) {
    const el = node as unknown as FieldLike;
    if (shouldSkipField(el)) continue;
    const by: 'id' | 'name' | '' = el.id ? 'id' : (el.name ? 'name' : '');
    if (!by) continue;
    const key = String(by === 'id' ? el.id : el.name);
    const type = fieldType(el);
    if (type === 'checkbox') fields.push({ by, key, kind: 'checked', value: '', checked: Boolean(el.checked) });
    else if (type === 'radio') { if (el.checked) fields.push({ by, key, kind: 'radio', value: String(el.value ?? ''), checked: true }); }
    else fields.push({ by, key, kind: 'value', value: String(el.value ?? '') });
  }
  return { v: 1, scrollY, fields };
}

export function savePageState(storage: StorageLike | null | undefined, pathname: string, snapshot: PageStateSnapshot): boolean {
  try { storage?.setItem(stateStorageKey(pathname), JSON.stringify(snapshot)); return Boolean(storage); } catch { return false; }
}

export function restorePageState(
  doc: Pick<Document, 'querySelectorAll'>,
  win: { location?: { pathname?: string }; scrollTo?: (o: ScrollToOptions) => void; matchMedia?: (q: string) => { matches: boolean } },
  storage: StorageLike | null | undefined,
): boolean {
  const key = stateStorageKey(win.location?.pathname || '/');
  let raw: string | null = null;
  try { raw = storage?.getItem(key) ?? null; } catch { return false; }
  if (!raw) return false;
  try { storage?.removeItem(key); } catch { /* ignore */ }
  let snap: Partial<PageStateSnapshot> | null = null;
  try { snap = JSON.parse(raw) as Partial<PageStateSnapshot>; } catch { return false; }
  if (!snap || snap.v !== 1 || !Array.isArray(snap.fields)) return false;
  const nodes = Array.from(doc.querySelectorAll('input, textarea, select')) as unknown as FieldLike[];
  for (const entry of snap.fields) {
    if (!entry || (entry.by !== 'id' && entry.by !== 'name') || typeof entry.key !== 'string') continue;
    for (const el of nodes) {
      if (shouldSkipField(el) || (entry.by === 'id' ? el.id : el.name) !== entry.key) continue;
      if (entry.kind === 'checked') el.checked = Boolean(entry.checked);
      else if (entry.kind === 'radio') el.checked = String(el.value ?? '') === String(entry.value ?? '');
      else el.value = String(entry.value ?? '');
    }
  }
  if (typeof snap.scrollY === 'number' && Number.isFinite(snap.scrollY) && snap.scrollY > 0 && win.scrollTo) {
    const reduced = Boolean(win.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    win.scrollTo({ top: snap.scrollY, left: 0, behavior: reduced ? 'auto' : 'smooth' });
  }
  return true;
}

export function readAckIds(storage: StorageLike | null | undefined): string[] {
  try {
    const raw = storage?.getItem(RELEASE_ACK_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string' && v.length > 0) : [];
  } catch { return []; }
}

export function rememberAckId(storage: StorageLike | null | undefined, releaseId: string): void {
  try {
    if (!storage || !releaseId) return;
    const next = readAckIds(storage).filter((id) => id !== releaseId);
    next.push(releaseId);
    storage.setItem(RELEASE_ACK_KEY, JSON.stringify(next.slice(-8)));
  } catch { /* ignore */ }
}
