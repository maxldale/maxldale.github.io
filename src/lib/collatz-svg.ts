/* Safe DOM/SVG renderers for Collatz trajectory, histogram, and reverse tree (zero HTML sinks). */
import type { StoppingHistogram } from './collatz.ts';
import type { ReverseTree } from './collatz-tree.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl<K extends keyof SVGElementTagNameMap>(
  doc: Document, tag: K, attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const el = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

export function clearElement(el: Element | null): void {
  while (el?.firstChild) el.removeChild(el.firstChild);
}

export function renderTrajectorySvg(svg: SVGSVGElement | null, values: bigint[], doc: Document = document): void {
  if (!svg) return;
  clearElement(svg);
  const w = 680, h = 190, pad = 22;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const title = svgEl(doc, 'title');
  title.textContent = `Collatz trajectory across ${values.length - 1} steps`;
  svg.append(title);

  const logs = values.map(v => Math.log10(Number(v > 10n ** 300n ? 10n ** 300n : v) || 1));
  const maxLog = Math.max(1, ...logs);
  const pts = logs.map((lv, i) => {
    const x = pad + (values.length > 1 ? (i / (values.length - 1)) * (w - pad * 2) : (w - pad * 2) / 2);
    const y = h - pad - (lv / maxLog) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  svg.append(svgEl(doc, 'line', { x1: pad, y1: h - pad, x2: w - pad, y2: h - pad, class: 'cz-axis' }));
  svg.append(svgEl(doc, 'polyline', { points: pts.join(' '), fill: 'none', class: 'cz-curve' }));
  const peakIdx = logs.indexOf(Math.max(...logs));
  const [px, py] = pts[peakIdx].split(',');
  svg.append(svgEl(doc, 'circle', { cx: px, cy: py, r: 4.5, class: 'cz-peak-dot' }));
}

export function renderHistogramSvg(svg: SVGSVGElement | null, hist: StoppingHistogram, doc: Document = document): void {
  if (!svg) return;
  clearElement(svg);
  const w = 680, h = 180, padX = 20, padTop = 24, padBot = 30;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const title = svgEl(doc, 'title');
  title.textContent = `Stopping-time distribution for 1 to ${hist.limit}`;
  svg.append(title);

  const maxCount = Math.max(1, ...hist.bins.map(b => b.count));
  const barSlot = (w - padX * 2) / Math.max(1, hist.bins.length);
  const barW = Math.max(10, barSlot - 6);

  hist.bins.forEach((bin, i) => {
    const barH = Math.max(2, Math.round((bin.count / maxCount) * (h - padTop - padBot)));
    const x = padX + i * barSlot + (barSlot - barW) / 2;
    const y = h - padBot - barH;
    svg.append(svgEl(doc, 'rect', { x: x.toFixed(1), y, width: barW.toFixed(1), height: barH, rx: 3, class: 'cz-bar' }));
    const lbl = svgEl(doc, 'text', { x: (x + barW / 2).toFixed(1), y: h - 10, 'text-anchor': 'middle', class: 'cz-svg-lbl' });
    lbl.textContent = `${bin.minSteps}`;
    svg.append(lbl);
  });
}

export function renderReverseTreeSvg(
  svg: SVGSVGElement | null, tree: ReverseTree, activeValue: bigint,
  onSelect: (val: bigint) => void, doc: Document = document,
): void {
  if (!svg) return;
  clearElement(svg);
  svg.setAttribute('viewBox', `0 0 ${tree.width} ${tree.height}`);
  const title = svgEl(doc, 'title');
  title.textContent = `Collatz reverse tree rooted at 1 up to depth ${tree.maxDepth}`;
  svg.append(title);

  const byId = new Map(tree.nodes.map(n => [n.id, n]));
  for (const edge of tree.edges) {
    const a = byId.get(edge.fromId), b = byId.get(edge.toId);
    if (a && b) svg.append(svgEl(doc, 'line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: `cz-edge cz-edge--${edge.branch}` }));
  }

  for (const node of tree.nodes) {
    const g = svgEl(doc, 'g', {
      class: `cz-node cz-node--${node.branch}${node.value === activeValue ? ' is-active' : ''}`,
      tabindex: 0, role: 'button', 'aria-label': `Inspect ${node.label} in Collatz chain`,
    });
    g.append(svgEl(doc, 'circle', { cx: node.x, cy: node.y, r: node.label.length > 3 ? 16 : 13 }));
    const txt = svgEl(doc, 'text', { x: node.x, y: node.y + 4, 'text-anchor': 'middle', class: 'cz-node-lbl' });
    txt.textContent = node.label;
    g.append(txt);
    g.addEventListener('click', () => onSelect(node.value));
    g.addEventListener('keydown', evt => {
      if ((evt as KeyboardEvent).key === 'Enter' || (evt as KeyboardEvent).key === ' ') { evt.preventDefault(); onSelect(node.value); }
    });
    svg.append(g);
  }
}
