import { serializeHtmlTable, serializeMarkdown, serializeTsv } from './serialize.ts';
import type { BindTableOptions, ClipboardLike, CopyMode, ExtractedTable } from './types.ts';

export type { BindTableOptions, ClipboardLike, CopyMode } from './types.ts';

export async function copyWholeTable(mode: CopyMode, data: ExtractedTable, opts: BindTableOptions): Promise<boolean> {
  const clip = opts.clipboard !== undefined
    ? opts.clipboard
    : (typeof navigator !== 'undefined' ? (navigator.clipboard as ClipboardLike | undefined) : null);
  if (!clip) return false;
  if (mode === 'md') {
    if (typeof clip.writeText !== 'function') return false;
    await clip.writeText(serializeMarkdown(data.matrix));
    return true;
  }
  const tsv = serializeTsv(data.matrix);
  const html = serializeHtmlTable(data.html);
  const ItemCtor = opts.ClipboardItemCtor ?? (typeof ClipboardItem !== 'undefined' ? ClipboardItem : undefined);
  if (ItemCtor && typeof clip.write === 'function' && typeof Blob !== 'undefined') {
    try {
      const item = new ItemCtor({
        'text/plain': new Blob([tsv], { type: 'text/plain' }),
        'text/html': new Blob([html], { type: 'text/html' }),
      });
      await clip.write([item]);
      return true;
    } catch {
      /* Fall back to writeText below when ClipboardItem is rejected */
    }
  }
  if (typeof clip.writeText !== 'function') return false;
  await clip.writeText(tsv);
  return true;
}

export function announceCopyFeedback(
  pill: HTMLElement,
  statusEl: HTMLElement | null,
  mode: CopyMode,
  timers: Map<HTMLElement, ReturnType<typeof setTimeout>>,
  opts: BindTableOptions,
): void {
  const setFn = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearFn = opts.clearTimer ?? ((id) => clearTimeout(id));
  const prev = timers.get(pill);
  if (prev !== undefined) clearFn(prev);
  if (pill.dataset && !pill.dataset.idleLabel) {
    pill.dataset.idleLabel = (pill.textContent ?? '').trim() || (mode === 'md' ? 'Copy MD' : 'Copy TSV');
  }
  const w = pill.getBoundingClientRect?.().width ?? pill.offsetWidth ?? 0;
  if (w > 0 && pill.style && !pill.style.minWidth) pill.style.minWidth = `${Math.ceil(w)}px`;
  pill.setAttribute('data-copied', 'true');
  pill.textContent = '✓ Copied';
  if (statusEl) {
    statusEl.textContent = '';
    statusEl.textContent = mode === 'md' ? 'Copied table as Markdown' : 'Copied table as TSV';
  }
  const timer = setFn(() => {
    pill.textContent = pill.dataset?.idleLabel ?? (mode === 'md' ? 'Copy MD' : 'Copy TSV');
    pill.removeAttribute('data-copied');
    if (pill.style) pill.style.minWidth = '';
    if (statusEl) statusEl.textContent = '';
    timers.delete(pill);
  }, opts.feedbackMs ?? 1800);
  timers.set(pill, timer);
}
