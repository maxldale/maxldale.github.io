import { childElements, extractCellHtml, extractCellText, hasClass, tagOf } from './cellDom.ts';
import type { CellAlign, ExtractedTable, HtmlCell, NodeLike } from './types.ts';

export type { ExtractedTable, NodeLike } from './types.ts';
export { extractCellHtml, extractCellText } from './cellDom.ts';
export { extractSelectedMatrix, extractSelectedTable } from './select.ts';

const VALID_SCOPES = new Set(['col', 'row', 'colgroup', 'rowgroup']);

function toHtmlCell(cell: NodeLike): HtmlCell {
  const tag = tagOf(cell) === 'th' ? 'th' : 'td';
  const scopeRaw = cell.getAttribute?.('scope') ?? '';
  const colspan = Number(cell.getAttribute?.('colspan'));
  const rowspan = Number(cell.getAttribute?.('rowspan'));
  return {
    html: extractCellHtml(cell),
    tag,
    scope: VALID_SCOPES.has(scopeRaw) ? (scopeRaw as HtmlCell['scope']) : undefined,
    colspan: Number.isInteger(colspan) && colspan > 1 ? colspan : undefined,
    rowspan: Number.isInteger(rowspan) && rowspan > 1 ? rowspan : undefined,
  };
}

export function rowCells(tr: NodeLike): NodeLike[] {
  return childElements(tr).filter((el) => {
    const t = tagOf(el);
    return t === 'th' || t === 'td';
  });
}

export function collectTableRows(table: NodeLike): { headTrs: NodeLike[]; bodyTrs: NodeLike[] } {
  const headTrs: NodeLike[] = [];
  const bodyTrs: NodeLike[] = [];
  for (const child of childElements(table)) {
    const tag = tagOf(child);
    if (tag === 'thead') headTrs.push(...childElements(child, 'tr'));
    else if (tag === 'tbody') bodyTrs.push(...childElements(child, 'tr'));
    else if (tag === 'tr') {
      const cells = rowCells(child);
      if (headTrs.length === 0 && bodyTrs.length === 0 && cells.length > 0 && cells.every((c) => tagOf(c) === 'th')) {
        headTrs.push(child);
      } else {
        bodyTrs.push(child);
      }
    }
  }
  return { headTrs, bodyTrs };
}

function alignOfCell(cell: NodeLike | undefined): CellAlign | null {
  if (!cell) return null;
  if (hasClass(cell, 'dt-num') || hasClass(cell, 'text-right')) return 'right';
  if (hasClass(cell, 'dt-center') || hasClass(cell, 'text-center')) return 'center';
  return null;
}

function detectAligns(headCellRows: NodeLike[][], bodyCellRows: NodeLike[][]): CellAlign[] {
  const width = Math.max(0, ...headCellRows.map((r) => r.length), ...bodyCellRows.map((r) => r.length));
  const aligns: CellAlign[] = [];
  for (let i = 0; i < width; i += 1) {
    let found = alignOfCell(headCellRows[0]?.[i]);
    if (!found) {
      for (const row of bodyCellRows) {
        found = alignOfCell(row[i]);
        if (found) break;
      }
    }
    aligns.push(found ?? 'left');
  }
  return aligns;
}

export function buildExtractedTable(
  headTrs: readonly NodeLike[],
  bodyTrs: readonly NodeLike[],
  pickedSet?: ReadonlySet<NodeLike>,
): ExtractedTable {
  const filterRow = (tr: NodeLike): NodeLike[] => {
    const cells = rowCells(tr);
    return pickedSet ? cells.filter((c) => pickedSet.has(c)) : cells;
  };
  const headCellRows = headTrs.map(filterRow).filter((r) => r.length > 0);
  const bodyCellRows = bodyTrs.map(filterRow).filter((r) => r.length > 0);
  const headTextRows = headCellRows.map((r) => r.map(extractCellText));
  const bodyTextRows = bodyCellRows.map((r) => r.map(extractCellText));
  const headers = headTextRows[0] ?? [];
  const rows = headTextRows.length > 1 ? [...headTextRows.slice(1), ...bodyTextRows] : bodyTextRows;
  return {
    matrix: { headers, rows, aligns: detectAligns(headCellRows, bodyCellRows) },
    html: {
      headRows: headCellRows.map((r) => r.map(toHtmlCell)),
      bodyRows: bodyCellRows.map((r) => r.map(toHtmlCell)),
    },
  };
}

export function extractTableData(table: NodeLike): ExtractedTable {
  const { headTrs, bodyTrs } = collectTableRows(table);
  return buildExtractedTable(headTrs, bodyTrs);
}
