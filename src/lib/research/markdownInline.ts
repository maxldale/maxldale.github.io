import { glueEditorialText } from '../typography/glue.mjs';
import { compileLatexToMathMl } from './katexMath.ts';
import { escapeMathHtml } from './katexSymbols.ts';

export interface ResearchTableColumn {
  label: string;
  align?: 'left' | 'right' | 'center';
  numeric?: boolean;
  rowHeader?: boolean;
}

export type ResearchTableCell =
  | string
  | number
  | {
      text: string | number;
      tag?: 'code' | 'ins' | 'del' | 'strong' | 'em';
      href?: string;
      external?: boolean;
      numeric?: boolean;
      align?: 'left' | 'right' | 'center';
    };

const VIEW_JUMP_RE = /^\?level=(public|builder|formal)&pace=(1m|3m|full)(?:#([a-z0-9-]+))?$/;

function formatProseSegment(raw: string, glue: boolean, tokenSlots: readonly string[], slots: string[] = []): string {
  const stash = (html: string) => {
    slots.push(html);
    return `\u0000${slots.length - 1}\u0000`;
  };
  let out = raw.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
    const ext = /^https?:\/\//.test(href);
    const jump = href.match(VIEW_JUMP_RE);
    const attrs = ext
      ? ' target="_blank" rel="noopener noreferrer"'
      : jump
        ? ` data-jump-level="${jump[1]}" data-jump-pace="${jump[2]}"${jump[3] ? ` data-jump-target="${jump[3]}"` : ''} class="rr-jump-link"`
        : href.startsWith('#')
          ? ' class="rr-jump-link"'
          : '';
    return stash(`<a href="${escapeMathHtml(href)}"${attrs}>${formatProseSegment(label, false, tokenSlots, slots)}</a>`);
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, (_, inner) =>
    stash(`<strong>${formatProseSegment(inner, glue, tokenSlots, slots)}</strong>`),
  );
  out = out.replace(/\*([^*\n]+)\*/g, (_, inner) =>
    stash(`<em>${formatProseSegment(inner, glue, tokenSlots, slots)}</em>`),
  );
  out = out.replace(/(^|[\s(])_([^_\n]+)_(?=[\s.,;:!?)]|$)/g, (_, pre, inner) =>
    `${pre}${stash(`<em>${formatProseSegment(inner, glue, tokenSlots, slots)}</em>`)}`,
  );
  return out
    .split(/(\u0000\d+\u0000|\u0001\d+\u0001)/)
    .map((part) => {
      const m0 = part.match(/^\u0000(\d+)\u0000$/);
      if (m0) return slots[Number(m0[1])];
      const m1 = part.match(/^\u0001(\d+)\u0001$/);
      if (m1) return tokenSlots[Number(m1[1])];
      return escapeMathHtml(glue ? glueEditorialText(part) : part);
    })
    .join('');
}

export function renderInlineMarkdown(raw: string, glue = true): string {
  const tokenSlots: string[] = [];
  const tokenized = raw.replace(/(`[^`\n]+`|\$(?!\$)([^$\n]+?)\$)/g, (tok, _full, mathBody) => {
    const html = tok.startsWith('`')
      ? `<code>${escapeMathHtml(tok.slice(1, -1))}</code>`
      : compileLatexToMathMl(mathBody, false);
    tokenSlots.push(html);
    return `\u0001${tokenSlots.length - 1}\u0001`;
  });
  return formatProseSegment(tokenized, glue, tokenSlots);
}

function cleanMathSnippet(tex: string): string {
  return tex
    .replace(/\\mu\b/g, 'μ')
    .replace(/\\to\b/g, '→')
    .replace(/\\leadsto\b/g, '⇝')
    .replace(/\\circ\b/g, '∘')
    .replace(/\\times\b/g, '×')
    .replace(/\\ll\b/g, '≪')
    .replace(/\\subset\b/g, '⊂')
    .replace(/\\in\b/g, '∈')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\mathcal\{([^}]*)\}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function toTableCell(raw: string): ResearchTableCell {
  const trimmed = raw.trim().replace(/`([^`\n]+)`/g, '$1');
  const rawTrim = raw.trim();
  const codeOnly = rawTrim.match(/^`([^`]+)`$/);
  if (codeOnly) return { text: codeOnly[1], tag: 'code' };
  const strongOnly = trimmed.match(/^\*\*([^*]+)\*\*$/);
  if (strongOnly) return { text: strongOnly[1], tag: 'strong' };
  const emOnly = trimmed.match(/^\*([^*]+)\*$/);
  if (emOnly) return { text: emOnly[1], tag: 'em' };
  return trimmed
    .replace(/\$([^$\n]+?)\$/g, (_, tex) => cleanMathSnippet(tex))
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1');
}
