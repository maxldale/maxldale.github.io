import { createHighlightsApi } from './api';
import { createHighlightsAuth } from './auth';
import { buildParagraphIndex } from './domRanges';
import { errorMessage, queryHighlightElements, readConfiguration } from './elements';
import { createHighlightsRenderer } from './renderer';
import { bindSelectionCapture } from './selection';
import type { HighlightsWindow } from './types';

export async function initEssayHighlights(): Promise<void> {
  const { supabase } = window as HighlightsWindow;
  const panel = document.querySelector('#essay-highlights');
  const article = document.querySelector('.essay-body');

  if (!(panel instanceof HTMLElement) || !(article instanceof HTMLElement) || panel.dataset.hlBound === '1' || !supabase || !window.CSS?.highlights || !window.Highlight) {
    return;
  }
  panel.dataset.hlBound = '1';
  const ctrl = new AbortController();
  const config = readConfiguration(panel);
  const els = queryHighlightElements(panel, article);
  const db = supabase.createClient(config.url, config.publishableKey);
  const api = createHighlightsApi(config);
  const auth = createHighlightsAuth(db, config.siteKey, els.challenge);
  let stopSelection: (() => void) | undefined;
  const cleanup = () => {
    ctrl.abort(); stopSelection?.(); auth.cleanupWidget(); els.show.onchange = null; delete panel.dataset.hlBound;
    for (const k of ['resonated-mine', 'resonated-my-passage', 'resonated-passage', 'resonated-1', 'resonated-2', 'resonated-3', 'resonated-4']) window.CSS?.highlights?.delete(k);
  };
  document.addEventListener('astro:before-swap', cleanup, { once: true, signal: ctrl.signal });
  const index = await buildParagraphIndex(article);
  if (ctrl.signal.aborted || !panel.isConnected) return;
  const renderer = createHighlightsRenderer(els, index, window.CSS.highlights);

  let heatRequest = 0;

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

  stopSelection = bindSelectionCapture({
    els,
    article,
    index,
    onSaveSelection: async (selection) => {
      const token = await auth.getOrCreateToken();
      await api.saveHighlight(selection, token);
      els.status.textContent = 'Highlight saved.';
      await Promise.allSettled([
        loadMine(token),
        ...(els.show.checked ? [loadHeat()] : []),
      ]);
    },
    onAfterSaveAttempt: () => auth.cleanupWidget(),
  });

  els.show.onchange = () => void loadHeat();

  try {
    const token = await auth.getExistingToken();
    if (ctrl.signal.aborted || !panel.isConnected) return;
    if (token) await loadMine(token);
    else renderer.placePanel(false);
  } catch (error) {
    if (ctrl.signal.aborted) return;
    renderer.placePanel(false);
    els.status.textContent = errorMessage(error);
  } finally {
    if (!ctrl.signal.aborted) panel.hidden = false;
  }
}
