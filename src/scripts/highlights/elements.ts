import type { HighlightElements, HighlightsConfig } from './types';

function requiredElement<T extends HTMLElement>(
  root: ParentNode,
  selector: string,
  elementType: { new (): T },
): T {
  const element = root.querySelector(selector);
  if (!(element instanceof elementType)) {
    throw new Error(`Essay highlights are missing a required element: ${selector}.`);
  }
  return element;
}

export function readConfiguration(panel: HTMLElement): HighlightsConfig {
  const { url, publishableKey, siteKey } = panel.dataset;
  if (!url || !publishableKey || !siteKey) {
    throw new Error('Essay highlights are missing required configuration.');
  }
  return { url, publishableKey, siteKey };
}

export function queryHighlightElements(
  panel: HTMLElement,
  article: HTMLElement,
): HighlightElements {
  const counts = requiredElement(panel, '#highlight-counts', HTMLElement);
  const mine = requiredElement(panel, '#my-highlights', HTMLElement);
  const action = requiredElement(panel, '#highlight-action', HTMLElement);

  return {
    panel,
    article,
    show: requiredElement(panel, '#show-reader-highlights', HTMLInputElement),
    readingCue: requiredElement(document, '#highlight-reading-cue', HTMLElement),
    intro: requiredElement(panel, '#highlight-intro', HTMLElement),
    counts,
    mine,
    status: requiredElement(panel, '#highlight-status', HTMLElement),
    action,
    save: requiredElement(action, 'button', HTMLButtonElement),
    saveError: requiredElement(action, '#highlight-save-error', HTMLElement),
    challenge: requiredElement(action, '#highlight-challenge', HTMLElement),
    mineList: requiredElement(mine, 'ul', HTMLUListElement),
    readerList: requiredElement(counts, 'ul', HTMLUListElement),
  };
}

export function errorMessage(error: unknown): string {
  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }
  return typeof error === 'string' ? error : 'Highlights are temporarily unavailable.';
}
