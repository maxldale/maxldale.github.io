import type { CellAlign, TableMatrix } from './types.ts';

export type { CellAlign, HtmlCell, HtmlTableData, TableMatrix } from './types.ts';
export { serializeHtmlTable } from './serializeHtml.ts';

const ALIGN_RULE: Record<CellAlign, string> = {
  left: ':---',
  center: ':---:',
  right: '---:',
};

export function collapseCellText(raw: string): string {
  return raw.replace(/[\r\n\t\s]+/g, ' ').trim();
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function serializeTsv(matrix: Pick<TableMatrix, 'headers' | 'rows'>): string {
  const lines: string[] = [];
  if (matrix.headers.length > 0) {
    lines.push(matrix.headers.map((cell) => collapseCellText(cell)).join('\t'));
  }
  for (const row of matrix.rows) {
    lines.push(row.map((cell) => collapseCellText(cell)).join('\t'));
  }
  return lines.join('\n');
}

function formatMarkdownRow(cells: readonly string[], width: number): string {
  const padded: string[] = [];
  for (let i = 0; i < width; i += 1) {
    padded.push(collapseCellText(cells[i] ?? '').replace(/\|/g, '\\|'));
  }
  return `| ${padded.join(' | ')} |`;
}

export function serializeMarkdown(matrix: TableMatrix): string {
  const width = Math.max(matrix.headers.length, ...matrix.rows.map((r) => r.length), 0);
  if (width === 0) return '';
  const hasHeaders = matrix.headers.length > 0;
  const head = hasHeaders ? matrix.headers : (matrix.rows[0] ?? []);
  const body = hasHeaders ? matrix.rows : matrix.rows.slice(1);
  const rule = Array.from({ length: width }, (_, i) => ALIGN_RULE[matrix.aligns?.[i] ?? 'left']);
  const lines = [formatMarkdownRow(head, width), `| ${rule.join(' | ')} |`];
  for (const row of body) lines.push(formatMarkdownRow(row, width));
  return lines.join('\n');
}
