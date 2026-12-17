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

  while (cur && parts.length < 3) {
    const tag = typeof cur.tagName === 'string' ? cur.tagName.toLowerCase() : '';
    if (!tag || tag === 'html' || tag === 'body') break;
    const el = cur;
    const getAttr = typeof el.getAttribute === 'function' ? (k: string) => el.getAttribute(k) : () => null;
    const id = getAttr('id');
    if (id && /^[a-zA-Z][\w-]{0,32}$/.test(id)) {
      parts.unshift(`${tag}#${id}`);
      break;
    }
    const role = getAttr('data-hv-card') ?? getAttr('data-caret-id') ?? getAttr('aria-label');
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

const SKIP_SNIPPET_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT']);

interface SnippetNodeLike {
  tagName?: unknown;
  nodeType?: unknown;
  nodeValue?: string | null;
  textContent?: string | null;
  cloneNode?: (deep?: boolean) => {
    textContent?: string | null;
    querySelectorAll?: (sel: string) => Iterable<{ remove?: () => void; parentNode?: { removeChild?: (n: unknown) => void } }>;
  };
  childNodes?: ArrayLike<unknown>;
  children?: ArrayLike<unknown>;
}

export function extractCleanSnippet(target: unknown): string {
  if (!target || typeof target !== 'object') return '';
  const node = target as SnippetNodeLike;
  const tag = typeof node.tagName === 'string' ? node.tagName.toUpperCase() : '';
  if (SKIP_SNIPPET_TAGS.has(tag)) return '';
  if (node.nodeType === 3) return node.nodeValue ?? node.textContent ?? '';
  if (typeof node.cloneNode === 'function') {
    const clone = node.cloneNode(true);
    for (const bad of clone?.querySelectorAll?.('script, style, noscript') ?? []) {
      if (typeof bad.remove === 'function') bad.remove();
      else bad.parentNode?.removeChild?.(bad);
    }
    return clone?.textContent ?? '';
  }
  const kids = node.childNodes?.length ? node.childNodes : node.children;
  if (kids?.length) {
    let out = '';
    for (let i = 0; i < kids.length; i += 1) {
      const part = extractCleanSnippet(kids[i]);
      if (part) out += (out && !/\s$/.test(out) && !/^\s/.test(part) ? ' ' : '') + part;
    }
    return out;
  }
  return node.textContent ?? '';
}

export function captureAnchor(target: EventTarget | null, clientX: number, clientY: number, win: Window = window): FeedbackAnchor {
  const el = target && typeof target === 'object' && 'tagName' in target ? (target as Element) : null;
  const vw = Math.max(1, win.innerWidth);
  const vh = Math.max(1, win.innerHeight);
  const xPct = Math.max(0, Math.min(100, (clientX / vw) * 100));
  const yPct = Math.max(0, Math.min(100, (clientY / vh) * 100));
  const rawSnippet = extractCleanSnippet(target);

  return { route: win.location?.pathname || '/', selector: buildCleanSelector(el), xPct, yPct, rawSnippet };
}
const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(lo, v), Math.max(lo, hi));
export function placeNonOccludingPopover(cx: number, cy: number, w: number, h: number, vw: number, vh: number, gap = 14, margin = 12): { left: number; top: number } {
  const rightFits = cx + gap + w <= vw - margin, leftFits = cx - gap - w >= margin;
  const belowFits = cy + gap + h <= vh - margin, aboveFits = cy - gap - h >= margin;
  const maxL = Math.max(margin, vw - w - margin), maxT = Math.max(margin, vh - h - margin);
  const left = rightFits ? cx + gap : leftFits ? cx - gap - w : (cx >= vw / 2 ? margin : maxL);
  const top = belowFits ? cy + gap : aboveFits ? cy - gap - h : (cy >= vh / 2 ? margin : maxT);
  return { left: Math.round(clamp(left, margin, maxL)), top: Math.round(clamp(top, margin, maxT)) };
}

export function shouldDimOverlay(px: number, py: number, rect: { left: number; top: number; right: number; bottom: number }, originX: number, originY: number, pad = 28): boolean {
  const out = px < rect.left - pad || px > rect.right + pad || py < rect.top - pad || py > rect.bottom + pad;
  return out && Math.hypot(px - originX, py - originY) > pad;
}
