import type { HighlightPart } from './types';

export interface ParagraphIndex {
  rangeFor: (part: HighlightPart) => Range | undefined;
  selectionParts: (range: Range) => HighlightPart[];
}

export function isRange(range: Range | undefined): range is Range {
  return range !== undefined;
}

export async function buildParagraphIndex(article: HTMLElement): Promise<ParagraphIndex> {
  const blocks = new Map<string, HTMLParagraphElement>();
  const occurrences = new Map<string, number>();

  for (const block of article.querySelectorAll('p')) {
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(block.textContent ?? ''),
    );
    const hash = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
    const occurrence = (occurrences.get(hash) ?? 0) + 1;
    occurrences.set(hash, occurrence);
    blocks.set(`${hash}-${occurrence}`, block);
  }

  const rangeFor = ([key, start, end]: HighlightPart): Range | undefined => {
    const block = blocks.get(key);
    if (!block || end > (block.textContent ?? '').length) return undefined;

    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let offset = 0;
    let started = false;

    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!(node instanceof Text)) continue;
      const nextOffset = offset + node.length;
      if (!started && start < nextOffset) {
        range.setStart(node, start - offset);
        started = true;
      }
      if (started && end <= nextOffset) {
        range.setEnd(node, end - offset);
        return range;
      }
      offset = nextOffset;
    }

    return undefined;
  };

  const selectionParts = (range: Range): HighlightPart[] => {
    const parts: HighlightPart[] = [];

    for (const [key, block] of blocks) {
      if (!range.intersectsNode(block)) continue;

      const from = document.createRange();
      from.selectNodeContents(block);

      if (block.contains(range.startContainer)) {
        from.setEnd(range.startContainer, range.startOffset);
      }
      const start = block.contains(range.startContainer) ? from.toString().length : 0;

      if (block.contains(range.endContainer)) {
        from.setEnd(range.endContainer, range.endOffset);
      }
      const text = block.textContent ?? '';
      const end = block.contains(range.endContainer) ? from.toString().length : text.length;
      const quote = text.slice(start, end);
      if (quote.trim()) parts.push([key, start, end, quote]);
    }

    return parts;
  };

  return { rangeFor, selectionParts };
}
