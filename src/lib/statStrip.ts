import { MAX_ATOMIC_CHARS, glueEditorialText, glueSupText, splitCompoundFigures } from './typography/glue.mjs';

export type StatSurface = 'charcoal' | 'black-label' | 'paper' | 'linen' | 'basalt';

export interface StatItemInput {
  value: string;
  label: string;
  cite?: string;
  note?: string;
  href?: string;
  sourceLabel?: string;
  external?: boolean;
  wide?: boolean;
}

export interface StatValueSegment { text: string; atomic: boolean; }

export interface NormalizedStatItem {
  valueSegments: StatValueSegment[];
  cite?: string;
  label: string;
  note?: string;
  href?: string;
  sourceLabel?: string;
  external: boolean;
  wide: boolean;
  spanTwo: boolean;
}

export interface StatStripLayout { count: number; hasWide: boolean; captionText?: string; }

export const STAT_WIDE_TOKEN_CHARS = 18;
const SAFE_HREF_RE = /^(\/|#|https?:\/\/)/i;

export function sanitizeStatHref(rawHref?: string): string | undefined {
  const trimmed = String(rawHref ?? '').trim();
  return SAFE_HREF_RE.test(trimmed) ? trimmed : undefined;
}

export function splitStatValueSegments(rawValue: string): StatValueSegment[] {
  const input = String(rawValue ?? '').trim();
  if (!input) return [];
  const out: StatValueSegment[] = [];
  for (const part of splitCompoundFigures(input)) {
    if (part.atomic) {
      out.push({ text: part.value, atomic: true });
      continue;
    }
    for (const tok of part.value.split(/([ \t\r\n]+)/)) {
      if (!tok) continue;
      if (/^[ \t\r\n]+$/.test(tok)) out.push({ text: ' ', atomic: false });
      else out.push({ text: tok, atomic: tok.length <= MAX_ATOMIC_CHARS });
    }
  }
  return out;
}

export function isWideStatValue(rawValue: string): boolean {
  return splitStatValueSegments(rawValue).some((seg) => seg.text.trim().length >= STAT_WIDE_TOKEN_CHARS);
}

export function formatStatCite(rawCite?: string): string | undefined {
  const trimmed = String(rawCite ?? '').trim();
  return trimmed ? glueSupText(trimmed) : undefined;
}

export function normalizeStatItems(items: readonly StatItemInput[]): NormalizedStatItem[] {
  const mapped: NormalizedStatItem[] = items
    .filter((item) => String(item?.value ?? '').trim() !== '' && String(item?.label ?? '').trim() !== '')
    .map((item) => ({
      valueSegments: splitStatValueSegments(item.value),
      cite: formatStatCite(item.cite),
      label: glueEditorialText(String(item.label).trim()),
      note: item.note ? glueEditorialText(String(item.note).trim()) : undefined,
      href: sanitizeStatHref(item.href),
      sourceLabel: item.sourceLabel ? glueEditorialText(String(item.sourceLabel).trim()) : undefined,
      external: Boolean(item.external),
      wide: item.wide ?? isWideStatValue(item.value),
      spanTwo: false,
    }));

  // In 2-col layouts, stretch any solo item before a wide card or trailing row to prevent blank grid cells.
  let col = 0;
  for (let i = 0; i < mapped.length; i += 1) {
    const cur = mapped[i];
    if (cur.wide) { col = 0; continue; }
    const next = mapped[i + 1];
    if (col === 0 && (!next || next.wide)) { cur.spanTwo = true; col = 0; }
    else col = (col + 1) % 2;
  }
  return mapped;
}

export function resolveStripLayout(items: readonly NormalizedStatItem[], caption?: string): StatStripLayout {
  const trimmedCaption = String(caption ?? '').trim();
  return {
    count: items.length,
    hasWide: items.some((item) => item.wide),
    captionText: trimmedCaption ? glueEditorialText(trimmedCaption) : undefined,
  };
}
