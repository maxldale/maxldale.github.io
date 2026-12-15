import type { ParagraphIndex } from './domRanges';
import { errorMessage } from './elements';
import type { HighlightElements, SavedHighlight } from './types';

export interface SelectionSaveDeps {
  els: HighlightElements;
  article: HTMLElement;
  index: ParagraphIndex;
  onSaveSelection: (selection: SavedHighlight) => Promise<void>;
  onAfterSaveAttempt: () => void;
}

export function bindSelectionCapture(deps: SelectionSaveDeps): () => void {
  const { els, article, index } = deps;
  const ctrl = new AbortController(), { signal } = ctrl;
  let pending: SavedHighlight | undefined;
  let busy = false;

  const clearPending = () => {
    pending = undefined;
    els.action.hidden = true;
  };

  document.addEventListener('selectionchange', () => {
    if (busy) return;
    const selection = window.getSelection();
    if (!selection?.rangeCount || selection.isCollapsed) return;

    const range = selection.getRangeAt(0);
    pending = undefined;

    if (article.contains(range.startContainer) && article.contains(range.endContainer)) {
      const parts = index.selectionParts(range);
      if (parts.length > 0) {
        pending = { id: crypto.randomUUID(), parts };
        els.save.textContent = 'This resonated';
      }
    }

    els.action.hidden = !pending;
  }, { signal });

  document.addEventListener('pointerdown', (event) => {
    if (!busy && event.target instanceof Node && !els.action.contains(event.target)) {
      clearPending();
    }
  }, { signal });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !busy) clearPending();
  }, { signal });

  els.save.onpointerdown = (event) => {
    if (event.pointerType === 'mouse') event.preventDefault();
  };

  els.save.onclick = async () => {
    if (!pending || busy) return;
    const selection = pending;
    busy = els.save.disabled = true;
    els.save.textContent = 'Saving…';
    els.status.textContent = '';
    els.saveError.textContent = '';

    try {
      await deps.onSaveSelection(selection);
      clearPending();
      window.getSelection()?.removeAllRanges();
    } catch (error) {
      const message = errorMessage(error);
      els.saveError.textContent = message;
      console.warn('[Essay highlights] Save failed:', message);
      els.save.textContent = 'Try again';
    } finally {
      deps.onAfterSaveAttempt();
      busy = els.save.disabled = false;
      if (!pending) els.save.textContent = 'This resonated';
    }
  };

  return () => { ctrl.abort(); clearPending(); els.save.onpointerdown = null; els.save.onclick = null; };
}
