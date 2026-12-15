import { collapseCellText, escapeHtml } from './serialize.ts';
import type { HtmlCell, HtmlTableData, TableMatrix } from './types.ts';

export type { HtmlCell, HtmlTableData } from './types.ts';

const VALID_SCOPES = new Set(['col', 'row', 'colgroup', 'rowgroup']);

function renderHtmlCell(cell: HtmlCell, fallbackTag: 'th' | 'td'): string {
  const tag = cell.tag === 'th' || cell.tag === 'td' ? cell.tag : fallbackTag;
  const attrs: string[] = [];
  if (cell.scope && VALID_SCOPES.has(cell.scope)) attrs.push(`scope="${cell.scope}"`);
  if (typeof cell.colspan === 'number' && Number.isInteger(cell.colspan) && cell.colspan > 1) {
    attrs.push(`colspan="${cell.colspan}"`);
  }
  if (typeof cell.rowspan === 'number' && Number.isInteger(cell.rowspan) && cell.rowspan > 1) {
    attrs.push(`rowspan="${cell.rowspan}"`);
  }
  const open = attrs.length > 0 ? `<${tag} ${attrs.join(' ')}>` : `<${tag}>`;
  return `${open}${cell.html}</${tag}>`;
}

function toHtmlData(data: HtmlTableData | TableMatrix): HtmlTableData {
  if ('bodyRows' in data) return data;
  const headRows = data.headers.length > 0
    ? [data.headers.map((h): HtmlCell => ({ html: escapeHtml(collapseCellText(h)), tag: 'th', scope: 'col' }))]
    : [];
  const bodyRows = data.rows.map((row) =>
    row.map((cell): HtmlCell => ({ html: escapeHtml(collapseCellText(cell)), tag: 'td' })),
  );
  return { headRows, bodyRows };
}

export function serializeHtmlTable(data: HtmlTableData | TableMatrix): string {
  const normalized = toHtmlData(data);
  const headRows = normalized.headRows ?? [];
  const parts: string[] = ['<table>'];
  if (headRows.length > 0) {
    parts.push('<thead>');
    for (const row of headRows) {
      parts.push(`<tr>${row.map((cell) => renderHtmlCell(cell, 'th')).join('')}</tr>`);
    }
    parts.push('</thead>');
  }
  if (normalized.bodyRows.length > 0) {
    parts.push('<tbody>');
    for (const row of normalized.bodyRows) {
      parts.push(`<tr>${row.map((cell) => renderHtmlCell(cell, 'td')).join('')}</tr>`);
    }
    parts.push('</tbody>');
  }
  parts.push('</table>');
  return parts.join('');
}
