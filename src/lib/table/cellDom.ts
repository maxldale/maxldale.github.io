import { collapseCellText, escapeHtml } from './serialize.ts';
import type { NodeLike } from './types.ts';

export type { NodeLike } from './types.ts';

const PHRASING = new Set(['code', 'strong', 'em', 'ins', 'del']);
const BLOCKS = new Set(['div', 'p', 'li', 'blockquote', 'pre']);
const SKIP_TAGS = new Set(['svg', 'script', 'style', 'template']);

export function tagOf(node: NodeLike): string {
  return (node.tagName || node.nodeName || '').toLowerCase();
}

export function hasClass(node: NodeLike, cls: string): boolean {
  if (node.classList?.contains(cls)) return true;
  const raw = node.getAttribute?.('class') ?? '';
  return raw.split(/\s+/).includes(cls);
}

export function childNodesOf(node: NodeLike): NodeLike[] {
  if (node.childNodes && node.childNodes.length > 0) return Array.from(node.childNodes);
  if (node.children && node.children.length > 0) return Array.from(node.children);
  return [];
}

export function childElements(node: NodeLike, tagFilter?: string): NodeLike[] {
  const list = node.children && node.children.length > 0
    ? Array.from(node.children)
    : childNodesOf(node).filter((n) => n.nodeType === 1 || Boolean(n.tagName));
  return tagFilter ? list.filter((n) => tagOf(n) === tagFilter) : list;
}

function isIgnored(node: NodeLike): boolean {
  const tag = tagOf(node);
  if (SKIP_TAGS.has(tag)) return true;
  if (node.hasAttribute?.('data-table-ignore') || node.hasAttribute?.('hidden')) return true;
  return hasClass(node, 'sr-only') || hasClass(node, 'dt-table-actions');
}

function walkCell(node: NodeLike, preserveTags: boolean): string {
  if (isIgnored(node)) return '';
  if (node.nodeType === 3 || (!node.tagName && !node.nodeName)) {
    const text = (node.nodeValue ?? node.textContent ?? '').replace(/[\r\n\t\s]+/g, ' ');
    return preserveTags ? escapeHtml(text) : text;
  }
  const tag = tagOf(node);
  if (tag === 'br') return ' ';
  const kids = childNodesOf(node);
  const inner = kids.length > 0
    ? kids.map((k) => walkCell(k, preserveTags)).join('')
    : (() => {
        const text = (node.textContent ?? '').replace(/[\r\n\t\s]+/g, ' ');
        return preserveTags ? escapeHtml(text) : text;
      })();
  if (preserveTags && PHRASING.has(tag)) return inner.trim() ? `<${tag}>${inner}</${tag}>` : '';
  return BLOCKS.has(tag) && inner ? ` ${inner} ` : inner;
}

export function extractCellText(cell: NodeLike): string {
  return collapseCellText(walkCell(cell, false));
}

export function extractCellHtml(cell: NodeLike): string {
  return walkCell(cell, true).replace(/ {2,}/g, ' ').trim();
}
