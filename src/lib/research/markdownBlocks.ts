import { compileLatexToMathMl } from './katexMath.ts';
import {
  extractDetailsParts, parseFigureBlock, parseTableBlock, slugifyHeading,
  type ResearchBlock, type ResearchListItem,
} from './markdownHelpers.ts';
import { renderInlineMarkdown } from './markdownInline.ts';

export type { ResearchBlock, ResearchListItem } from './markdownHelpers.ts';

function readFence(lines: string[], start: number, closeToken: string): { lines: string[]; next: number } {
  const buf: string[] = [];
  let i = start + 1;
  while (i < lines.length && lines[i].trim() !== closeToken) {
    buf.push(lines[i]);
    i += 1;
  }
  return { lines: buf, next: i < lines.length ? i + 1 : i };
}

export function parseResearchMarkdown(md: string): ResearchBlock[] {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: ResearchBlock[] = [];
  let lastHeading = 'Benchmark Matrix';
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed) { i += 1; continue; }
    if (trimmed === '---') { out.push({ kind: 'hr' }); i += 1; continue; }

    const h = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (h) {
      const level = h[1].length as 1 | 2 | 3 | 4;
      lastHeading = h[2].replace(/\*\*/g, '');
      out.push({ kind: 'heading', level, id: slugifyHeading(lastHeading), html: renderInlineMarkdown(h[2]) });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const fence = readFence(lines, i, '```');
      out.push({ kind: 'code', lang: trimmed.slice(3).trim(), text: fence.lines.join('\n') });
      i = fence.next;
      continue;
    }

    if (trimmed === '$$') {
      const fence = readFence(lines, i, '$$');
      const tex = fence.lines.join('\n');
      out.push({ kind: 'math', tex, html: compileLatexToMathMl(tex, true) });
      i = fence.next;
      continue;
    }

    if (trimmed === '<details>' || trimmed === '<details open>') {
      const fence = readFence(lines, i, '</details>');
      const { summaryHtml, bodyMd } = extractDetailsParts(fence.lines);
      out.push({ kind: 'details', summaryHtml, blocks: parseResearchMarkdown(bodyMd) });
      i = fence.next;
      continue;
    }
    if (trimmed.startsWith('>')) {
      const q: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) { q.push(lines[i].trim().replace(/^>\s?/, '')); i += 1; }
      out.push({ kind: 'blockquote', blocks: parseResearchMarkdown(q.join('\n')) });
      continue;
    }

    const fig = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (fig) {
      const res = parseFigureBlock(lines, i, fig[1], fig[2]);
      out.push(res.block);
      i = res.next;
      continue;
    }

    if (trimmed.startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|/.test(lines[i + 1].trim())) {
      const res = parseTableBlock(lines, i, lastHeading);
      out.push(res.block);
      i = res.next;
      continue;
    }

    if (/^(-\s+|\d+\.\s+)/.test(trimmed)) {
      const ordered = /^\d+\.\s+/.test(trimmed);
      const items: ResearchListItem[] = [];
      while (i < lines.length && (ordered ? /^\d+\.\s+/ : /^-\s+/).test(lines[i].trim())) {
        const nested = /^\s{2,}-/.test(lines[i]);
        items.push({ html: renderInlineMarkdown(lines[i].trim().replace(/^(?:-\s+|\d+\.\s+)/, '')), nested });
        i += 1;
      }
      out.push({ kind: 'list', ordered, items });
      continue;
    }

    const pBuf: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|---|```|\$\$|<details>|!\[|\||>\s?|-\s|\d+\.\s)/.test(lines[i].trim())) {
      pBuf.push(lines[i].trim());
      i += 1;
    }
    const text = pBuf.join(' ');
    if (text.includes('© 2026 aThousandCarets, LLC')) out.push({ kind: 'colophon', html: renderInlineMarkdown(text) });
    else out.push({ kind: 'paragraph', html: renderInlineMarkdown(text) });
  }
  return out;
}
