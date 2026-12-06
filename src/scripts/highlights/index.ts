import { createHighlightsApi } from './api';
import { createHighlightsAuth } from './auth';
import { buildParagraphIndex } from './domRanges';
import { createHighlightsRenderer } from './renderer';
import {
  errorMessage,
  queryHighlightElements,
  readConfiguration,
  type HighlightsWindow,
  type SavedHighlight,
} from './types';

export async function initEssayHighlights(): Promise<void> {
  const browserWindow = window as HighlightsWindow;
  const { supabase } = browserWindow;
  const panel = document.querySelector('#essay-highlights');
  const article = document.querySelector('.essay-body');

  if (
    !(panel instanceof HTMLElement) ||
    !(article instanceof HTMLElement) ||
    !supabase ||
    !window.CSS?.highlights ||
    !window.Highlight
  ) {
    return;
  }

  const config = readConfiguration(panel);
  const els = queryHighlightElements(panel, article);
  const db = supabase.createClient(config.url, config.publishableKey);
  const api = createHighlightsApi(config);
  const auth = createHighlightsAuth(db, config.siteKey, els.challenge);
  const index = await buildParagraphIndex(article);
  const renderer = createHighlightsRenderer(els, index, window.CSS.highlights);

  let pending: SavedHighlight | undefined;
  let busy = false;
  let heatRequest = 0;

  const clearPendingSelection = () => {
    pending = undefined;
    els.action.hidden = true;
  };

  const loadHeat = async () => {
    const version = ++heatRequest;
    renderer.clearHeat();
    if (!els.show.checked) return;

    try {
      const rows = await api.fetchPassages();
      if (version !== heatRequest) return;
      renderer.renderHeat(rows);
    } catch (error) {
      if (version === heatRequest) els.status.textContent = errorMessage(error);
    }
  };

  const loadMine = async (token: string) => {
    const rows = await api.fetchMine(token);
    renderer.renderMine(rows, async (id, removeBtn) => {
      removeBtn.disabled = true;
      try {
        const currentToken = await auth.getOrCreateToken();
        await api.removeHighlight(id, currentToken);
        renderer.clearPersonalJump();
        await loadMine(currentToken);
        if (els.show.checked) await loadHeat();
        els.status.textContent = 'Highlight removed.';
      } catch (error) {
        removeBtn.disabled = false;
        els.status.textContent = errorMessage(error);
      }
    });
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
  });

  document.addEventListener('pointerdown', (event) => {
    if (!busy && event.target instanceof Node && !els.action.contains(event.target)) {
      clearPendingSelection();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !busy) {
      clearPendingSelection();
    }
  });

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
      const token = await auth.getOrCreateToken();
      await api.saveHighlight(selection, token);
      clearPendingSelection();
      window.getSelection()?.removeAllRanges();
      els.status.textContent = 'Highlight saved.';
      await Promise.allSettled([
        loadMine(token),
        ...(els.show.checked ? [loadHeat()] : []),
      ]);
    } catch (error) {
      const message = errorMessage(error);
      els.saveError.textContent = message;
      console.warn('[Essay highlights] Save failed:', message);
      els.save.textContent = 'Try again';
    } finally {
      auth.cleanupWidget();
      busy = els.save.disabled = false;
      if (!pending) els.save.textContent = 'This resonated';
    }
  };

  els.show.onchange = () => void loadHeat();

  try {
    const token = await auth.getExistingToken();
    if (token) {
      await loadMine(token);
    } else {
      renderer.placePanel(false);
    }
  } catch (error) {
    renderer.placePanel(false);
    els.status.textContent = errorMessage(error);
  } finally {
    panel.hidden = false;
  }
}
