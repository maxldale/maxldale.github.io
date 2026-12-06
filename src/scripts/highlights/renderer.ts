import { isRange, type ParagraphIndex } from './domRanges';
import type { HighlightElements, ReaderPassage, SavedHighlight } from './types';

export interface HighlightsRenderer {
  placePanel: (hasPersonalHighlights: boolean) => void;
  clearPersonalJump: () => void;
  clearHeat: () => void;
  renderMine: (
    rows: SavedHighlight[],
    onRemove: (id: string, button: HTMLButtonElement) => Promise<void>,
  ) => void;
  renderHeat: (rows: ReaderPassage[]) => void;
}

function heatBinForVotes(votes: number): number {
  if (votes >= 10) return 3;
  if (votes >= 5) return 2;
  if (votes >= 2) return 1;
  return 0;
}

export function createHighlightsRenderer(
  els: HighlightElements,
  index: ParagraphIndex,
  registry: HighlightRegistry,
): HighlightsRenderer {
  const { panel, article, readingCue, intro, counts, mine, status, mineList, readerList } = els;

  const jumpToPassage = (ranges: Range[], personal = false) => {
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
  };

  const placePanel = (hasPersonalHighlights: boolean) => {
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
  };

  const clearPersonalJump = () => {
    registry.delete('resonated-my-passage');
  };

  const clearHeat = () => {
    counts.hidden = true;
    registry.delete('resonated-passage');
    for (let level = 1; level <= 4; level++) {
      registry.delete(`resonated-${level}`);
    }
  };

  const renderMine = (
    rows: SavedHighlight[],
    onRemove: (id: string, button: HTMLButtonElement) => Promise<void>,
  ) => {
    const highlights = new Highlight();
    highlights.priority = 1;
    mineList.replaceChildren();

    for (const { id, parts } of rows) {
      const ranges = parts.map(index.rangeFor);
      const validRanges = ranges.filter(isRange);
      const canJump = ranges.length > 0 && validRanges.length === ranges.length;
      if (canJump) validRanges.forEach((range) => highlights.add(range));

      const item = document.createElement('li');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.onclick = () => void onRemove(id, remove);

      const quote = parts.map((part) => part[3]).join(' ');
      if (canJump) {
        const jump = document.createElement('button');
        jump.type = 'button';
        jump.textContent = quote;
        jump.onclick = () => jumpToPassage(validRanges, true);
        item.append(jump, ' ', remove);
      } else {
        item.append(`${quote} `, remove);
      }

      mineList.append(item);
    }

    mine.hidden = rows.length === 0;
    registry.set('resonated-mine', highlights);
    placePanel(rows.length > 0);
  };

  const renderHeat = (rows: ReaderPassage[]) => {
    const bins = Array.from({ length: 4 }, (_, idx) => {
      const highlight = new Highlight();
      highlight.priority = idx - 4;
      return highlight;
    });
    readerList.replaceChildren();

    for (const { parts, votes } of rows) {
      const ranges = parts.map(index.rangeFor);
      const validRanges = ranges.filter(isRange);
      if (ranges.length === 0 || validRanges.length !== ranges.length) continue;

      const bin = bins[heatBinForVotes(votes)];
      validRanges.forEach((range) => bin.add(range));

      const quote = validRanges.map((range) => range.toString().trim()).join(' ');
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `${votes} ${votes === 1 ? 'reader' : 'readers'} · ${quote}`;
      button.onclick = () => jumpToPassage(validRanges);
      item.append(button);
      readerList.append(item);
    }

    bins.forEach((bin, idx) => registry.set(`resonated-${idx + 1}`, bin));
    counts.hidden = readerList.childElementCount === 0;
    status.textContent = readerList.childElementCount ? '' : 'No reader highlights yet.';
  };

  return { placePanel, clearPersonalJump, clearHeat, renderMine, renderHeat };
}
