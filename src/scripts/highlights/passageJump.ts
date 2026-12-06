import type { HighlightElements } from './types';

export function heatBinForVotes(votes: number): number {
  if (votes >= 10) return 3;
  if (votes >= 5) return 2;
  if (votes >= 2) return 1;
  return 0;
}

export function jumpToPassage(
  registry: HighlightRegistry,
  ranges: Range[],
  personal = false,
): void {
  const rects = ranges.flatMap((range) => Array.from(range.getClientRects()));
  if (!rects.length) return;

  const passage = new Highlight(...ranges);
  registry.delete('resonated-passage');
  registry.delete('resonated-my-passage');

  passage.priority = personal ? 2 : 0;
  registry.set(personal ? 'resonated-my-passage' : 'resonated-passage', passage);

  const top = Math.min(...rects.map((rect) => rect.top));
  const bottom = Math.max(...rects.map((rect) => rect.bottom));
  window.scrollTo({
    top: window.scrollY + (top + bottom - window.innerHeight) / 2,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'instant'
      : 'smooth',
  });
}

export function placeHighlightPanel(
  els: HighlightElements,
  hasPersonalHighlights: boolean,
): void {
  const { panel, article, readingCue, intro } = els;
  const before = article.getBoundingClientRect();
  readingCue.hidden = hasPersonalHighlights;
  intro.hidden = hasPersonalHighlights;

  if (hasPersonalHighlights) {
    if (article.previousElementSibling !== panel) article.before(panel);
  } else if (article.nextElementSibling !== panel) {
    article.after(panel);
  }

  if (before.top < 0 && before.bottom > 0) {
    const offset = article.getBoundingClientRect().top - before.top;
    if (offset) window.scrollBy({ top: offset, behavior: 'instant' });
  }
}
