import { announceCopyFeedback, copyWholeTable } from './clipboard.ts';
import { extractTableData } from './domExtract.ts';
import { extractSelectedTable } from './select.ts';
import { serializeHtmlTable, serializeTsv } from './serialize.ts';
import type { BindTableOptions, CopyMode, NodeLike } from './types.ts';

export type { BindTableOptions, ClipboardLike, CopyMode } from './types.ts';

export function bindDataTable(wrap: HTMLElement, opts: BindTableOptions = {}): (() => void) | null {
  const table = wrap.querySelector?.('table') as (HTMLElement & NodeLike) | null;
  if (!table || wrap.dataset?.tableBound === '1') return null;
  if (wrap.dataset) wrap.dataset.tableBound = '1';
  wrap.querySelector?.('.dt-table-actions')?.removeAttribute?.('hidden');

  const statusEl = wrap.querySelector?.('[data-copy-status]') as HTMLElement | null;
  const mdBtn = wrap.querySelector?.('[data-copy="md"]') as HTMLElement | null;
  const tsvBtn = wrap.querySelector?.('[data-copy="tsv"]') as HTMLElement | null;
  const clearFn = opts.clearTimer ?? ((id: ReturnType<typeof setTimeout>) => clearTimeout(id));
  const timers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

  const onCopy = (ev: Event): void => {
    const e = ev as ClipboardEvent;
    const sel = opts.getSelection?.() ?? (typeof window !== 'undefined' ? window.getSelection?.() : null);
    const picked = extractSelectedTable(table, sel);
    if (!picked || !e.clipboardData) return;
    e.preventDefault();
    e.clipboardData.setData('text/plain', serializeTsv(picked.matrix));
    e.clipboardData.setData('text/html', serializeHtmlTable(picked.html));
  };

  const makeClick = (btn: HTMLElement, mode: CopyMode) => () => {
    void copyWholeTable(mode, extractTableData(table), opts)
      .then((ok) => { if (ok) announceCopyFeedback(btn, statusEl, mode, timers, opts); })
      .catch(() => {});
  };

  const onMdClick = mdBtn ? makeClick(mdBtn, 'md') : null;
  const onTsvClick = tsvBtn ? makeClick(tsvBtn, 'tsv') : null;
  wrap.addEventListener('copy', onCopy);
  if (mdBtn && onMdClick) mdBtn.addEventListener('click', onMdClick);
  if (tsvBtn && onTsvClick) tsvBtn.addEventListener('click', onTsvClick);

  return () => {
    wrap.removeEventListener('copy', onCopy);
    if (mdBtn && onMdClick) mdBtn.removeEventListener('click', onMdClick);
    if (tsvBtn && onTsvClick) tsvBtn.removeEventListener('click', onTsvClick);
    for (const t of timers.values()) clearFn(t);
    timers.clear();
    if (wrap.dataset) delete wrap.dataset.tableBound;
  };
}

export function initDataTables(doc?: Document, opts: BindTableOptions = {}): () => void {
  const root = doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!root) return () => {};
  const cleanups: Array<() => void> = [];
  for (const el of root.querySelectorAll<HTMLElement>('[data-dt-table]')) {
    const fn = bindDataTable(el, opts);
    if (fn) cleanups.push(fn);
  }
  return () => { for (const fn of cleanups) fn(); };
}
