import { renderInlineMarkdown, toTableCell, type ResearchTableCell, type ResearchTableColumn } from './markdownInline.ts';

export interface ResearchListItem {
  html: string;
  nested: boolean;
}

export type ResearchBlock =
  | { kind: 'heading'; level: 1 | 2 | 3 | 4; id: string; html: string }
  | { kind: 'paragraph'; html: string }
  | { kind: 'blockquote'; blocks: ResearchBlock[] }
  | { kind: 'list'; ordered: boolean; items: ResearchListItem[] }
  | { kind: 'code'; lang: string; text: string }
  | { kind: 'math'; tex: string; html: string }
  | { kind: 'hr' }
  | { kind: 'figure'; num: number; title: string; svgSrc: string; pngSrc: string; alt: string; captionHtml: string }
  | { kind: 'table'; caption: string; columns: ResearchTableColumn[]; rows: ResearchTableCell[][] }
  | { kind: 'details'; summaryHtml: string; blocks: ResearchBlock[] }
  | { kind: 'colophon'; html: string };

export const slugifyHeading = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';

export function extractDetailsParts(lines: string[]): { summaryHtml: string; bodyMd: string } {
  const sumParts: string[] = [];
  let inSum = false;
  const inner: string[] = [];
  for (const ln of lines) {
    const s = ln.trim();
    if (s.startsWith('<summary>') && s.endsWith('</summary>')) { sumParts.push(s.slice(9, -10)); continue; }
    if (s.startsWith('<summary>')) { inSum = true; sumParts.push(s.slice(9)); continue; }
    if (inSum) {
      if (s.endsWith('</summary>')) { sumParts.push(s.slice(0, -10)); inSum = false; }
      else sumParts.push(s);
      continue;
    }
    inner.push(ln);
  }
  return { summaryHtml: renderInlineMarkdown(sumParts.join(' ').trim() || 'Details'), bodyMd: inner.join('\n') };
}

const splitRow = (line: string) =>
  line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

const parseAlign = (cell: string): 'left' | 'right' | 'center' => {
  const t = cell.trim();
  if (t.startsWith(':') && t.endsWith(':')) return 'center';
  return t.endsWith(':') ? 'right' : 'left';
};

export function parseTableBlock(
  lines: string[],
  start: number,
  caption: string,
): { block: ResearchBlock; next: number } {
  const headers = splitRow(lines[start]);
  const aligns = splitRow(lines[start + 1]).map(parseAlign);
  const columns: ResearchTableColumn[] = headers.map((label, idx) => ({
    label, align: aligns[idx] ?? 'left', rowHeader: idx === 0,
  }));
  let i = start + 2;
  const rows: ResearchTableCell[][] = [];
  while (i < lines.length && lines[i].trim().startsWith('|')) {
    rows.push(splitRow(lines[i]).map(toTableCell));
    i += 1;
  }
  return { block: { kind: 'table', caption, columns, rows }, next: i };
}

export function parseFigureBlock(
  lines: string[],
  start: number,
  alt: string,
  svgSrc: string,
): { block: ResearchBlock; next: number } {
  const capLine = (lines[start + 1] ?? '').trim();
  const capMatch = capLine.match(/^\*Figure\s+(\d+)\s+—\s+([\s\S]+)\*$/);
  const pngMatch = capLine.match(/\(\[retina PNG\]\(([^)]+)\)\)/);
  const cleanCap = capLine.replace(/^\*|\*$/g, '').replace(/\s*\(\[retina PNG\]\([^)]+\)\)\.?$/, '');
  return {
    block: {
      kind: 'figure',
      num: capMatch ? Number(capMatch[1]) : 0,
      title: alt.split('—')[0].trim(),
      svgSrc,
      pngSrc: pngMatch ? pngMatch[1] : svgSrc.replace(/\.svg$/, '.png'),
      alt,
      captionHtml: renderInlineMarkdown(cleanCap),
    },
    next: start + (capLine.startsWith('*Figure') ? 2 : 1),
  };
}
