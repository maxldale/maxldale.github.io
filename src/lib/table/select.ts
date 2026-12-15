import { childNodesOf } from './cellDom.ts';
import { buildExtractedTable, collectTableRows, rowCells } from './domExtract.ts';
import type { ExtractedTable, NodeLike, RangeLike, SelectionLike } from './types.ts';

export type { RangeLike, SelectionLike } from './types.ts';

function isInside(root: NodeLike, node: NodeLike | undefined): boolean {
  let cur: NodeLike | null | undefined = node;
  while (cur) {
    if (cur === root) return true;
    cur = cur.parentNode;
  }
  return false;
}

function edgeLeaf(node: NodeLike, last: boolean): NodeLike {
  let cur = node;
  for (let kids = childNodesOf(cur); kids.length > 0; kids = childNodesOf(cur)) {
    cur = kids[last ? kids.length - 1 : 0];
  }
  return cur;
}

function nodeLength(node: NodeLike): number {
  if (node.nodeType === 3 || !node.tagName) return (node.nodeValue ?? node.textContent ?? '').length;
  return childNodesOf(node).length;
}

function rangeTouchesCell(range: RangeLike, cell: NodeLike): boolean {
  if (range.collapsed) return false;
  if (typeof range.intersectsNode === 'function') {
    if (!range.intersectsNode(cell as unknown as Node)) return false;
    const { startContainer: sc, endContainer: ec } = range;
    if (sc && ec && sc !== ec) {
      if (!isInside(cell, sc) && range.endOffset === 0 && (ec === cell || ec === edgeLeaf(cell, false))) {
        return false;
      }
      if (!isInside(cell, ec) && (sc === cell || sc === edgeLeaf(cell, true)) && (range.startOffset ?? 0) >= nodeLength(sc)) {
        return false;
      }
    }
    return true;
  }
  return isInside(cell, range.startContainer) || isInside(cell, range.endContainer);
}

function rangeInsideTable(range: RangeLike, table: NodeLike): boolean {
  const { startContainer: sc, endContainer: ec } = range;
  if (sc && !isInside(table, sc)) return false;
  if (ec && !isInside(table, ec)) return false;
  return true;
}

export function extractSelectedTable(
  table: NodeLike,
  selection: SelectionLike | null | undefined,
): ExtractedTable | null {
  if (!selection || selection.isCollapsed || !selection.rangeCount) return null;
  if (typeof selection.toString === 'function' && selection.toString().length === 0) return null;
  const ranges: RangeLike[] = [];
  for (let i = 0; i < selection.rangeCount; i += 1) {
    const r = selection.getRangeAt?.(i);
    if (r && !r.collapsed) {
      if (!rangeInsideTable(r, table)) return null;
      ranges.push(r);
    }
  }
  if (ranges.length === 0) return null;
  const { headTrs, bodyTrs } = collectTableRows(table);
  const picked = new Set<NodeLike>();
  for (const tr of [...headTrs, ...bodyTrs]) {
    for (const cell of rowCells(tr)) {
      if (ranges.some((r) => rangeTouchesCell(r, cell))) picked.add(cell);
    }
  }
  if (picked.size <= 1) return null;
  return buildExtractedTable(headTrs, bodyTrs, picked);
}

export const extractSelectedMatrix = extractSelectedTable;
