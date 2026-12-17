import type { FeedbackAnchor } from './redact.ts';

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as HTMLElement;
  if (typeof el.closest === 'function' && el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) {
    return true;
  }
  return el.isContentEditable === true;
}

export function buildCleanSelector(target: Element | null): string {
  if (!target) return 'body';
  const parts: string[] = [];
  let cur: Element | null = target;

  while (cur && parts.length < 3 && cur.tagName !== 'HTML' && cur.tagName !== 'BODY') {
    const tag = cur.tagName.toLowerCase();
    const id = cur.getAttribute('id');
    if (id && /^[a-zA-Z][\w-]{0,32}$/.test(id)) {
      parts.unshift(`${tag}#${id}`);
      break;
    }
    const role = cur.getAttribute('data-hv-card') ?? cur.getAttribute('data-caret-id') ?? cur.getAttribute('aria-label');
    if (role && parts.length === 0) {
      const clean = role.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 24);
      parts.unshift(clean ? `${tag}[${clean}]` : tag);
    } else {
      parts.unshift(tag);
    }
    cur = cur.parentElement;
  }
  return parts.length > 0 ? parts.join(' > ') : 'body';
}

export function captureAnchor(target: EventTarget | null, clientX: number, clientY: number, win: Window = window): FeedbackAnchor {
  const el = target && typeof target === 'object' && 'tagName' in target ? (target as Element) : null;
  const vw = Math.max(1, win.innerWidth);
  const vh = Math.max(1, win.innerHeight);
  const xPct = Math.max(0, Math.min(100, (clientX / vw) * 100));
  const yPct = Math.max(0, Math.min(100, (clientY / vh) * 100));
  const rawSnippet = el?.textContent ?? '';

  return {
    route: win.location?.pathname || '/',
    selector: buildCleanSelector(el),
    xPct,
    yPct,
    rawSnippet,
  };
}
