/* Interactive DOM controller wiring Collatz Visual Explorer controls (zero HTML sinks). */
import { buildStoppingHistogram, computeCollatzChain, formatCompactBigInt, parsePositiveBigInt } from './collatz.ts';
import { buildReverseTree } from './collatz-tree.ts';
import { clearElement, renderHistogramSvg, renderReverseTreeSvg, renderTrajectorySvg } from './collatz-svg.ts';

export function initCollatzExplorer(
  root: HTMLElement | null,
  doc: Document = document,
): { inspect: (raw: string) => boolean } | null {
  if (!root || root.dataset.collatzBound === '1') return null;
  root.dataset.collatzBound = '1';
  const q = <T extends Element>(sel: string) => root.querySelector<T>(sel);
  const form = q<HTMLFormElement>('#collatz-form');
  const input = q<HTMLInputElement>('#collatz-n');
  const statusEl = q<HTMLElement>('#collatz-status');
  const chipsEl = q<HTMLElement>('#collatz-chips');
  const trajSvg = q<SVGSVGElement>('#collatz-traj-svg');
  const histSvg = q<SVGSVGElement>('#collatz-hist-svg');
  const treeSvg = q<SVGSVGElement>('#collatz-tree-svg');
  const histRange = q<HTMLInputElement>('#collatz-hist-limit');
  const histMeta = q<HTMLElement>('#collatz-hist-meta');
  const treeRange = q<HTMLInputElement>('#collatz-tree-depth');
  const treeMeta = q<HTMLElement>('#collatz-tree-meta');
  const surfaceBtn = q<HTMLButtonElement>('#collatz-surface-btn');
  let activeVal = 27n;

  const paintTree = () => {
    const tree = buildReverseTree(Number(treeRange?.value || 6));
    if (treeMeta) treeMeta.textContent = `Depth ${tree.maxDepth} · ${tree.nodes.length} nodes (click any node to inspect)`;
    renderReverseTreeSvg(
      treeSvg, tree, activeVal,
      val => { if (input) input.value = val.toString(); inspect(val.toString()); },
      doc,
    );
  };

  const paintHist = () => {
    const hist = buildStoppingHistogram(Number(histRange?.value || 250));
    if (histMeta) histMeta.textContent = `1–${hist.limit} · Champion n = ${hist.championN} (${hist.maxSteps} steps)`;
    renderHistogramSvg(histSvg, hist, doc);
  };

  const inspect = (raw: string): boolean => {
    const parsed = parsePositiveBigInt(raw);
    if (!parsed) {
      if (statusEl) { statusEl.textContent = 'Enter a positive whole integer (1 to 60 digits).'; statusEl.dataset.kind = 'error'; }
      return false;
    }
    activeVal = parsed;
    const chain = computeCollatzChain(parsed);
    const set = (sel: string, val: string) => { const el = q<HTMLElement>(sel); if (el) el.textContent = val; };
    set('#cz-stat-steps', chain.truncated ? `${chain.steps}+` : String(chain.steps));
    set('#cz-stat-peak', formatCompactBigInt(chain.peak));
    set('#cz-stat-parity', `${chain.oddSteps} odd / ${chain.evenSteps} even`);
    set('#cz-stat-glide', chain.glide > 0 ? `${chain.glide} steps` : '0');
    if (statusEl) {
      statusEl.textContent = chain.truncated
        ? `Reached ${chain.steps}-step preview cap for ${formatCompactBigInt(parsed)}.`
        : `Exact BigInt orbit for ${formatCompactBigInt(parsed)} reached 1 in ${chain.steps} steps.`;
      statusEl.dataset.kind = 'ok';
    }
    renderTrajectorySvg(trajSvg, chain.values, doc);
    clearElement(chipsEl);
    for (const v of chain.values.slice(0, 80)) {
      const chip = doc.createElement('span');
      chip.className = `cz-chip ${v % 2n === 0n ? 'is-even' : 'is-odd'}`;
      chip.textContent = formatCompactBigInt(v);
      chipsEl?.append(chip);
    }
    if (chain.values.length > 80 && chipsEl) {
      const more = doc.createElement('span');
      more.className = 'cz-chip';
      more.textContent = `… +${chain.values.length - 80} more`;
      chipsEl.append(more);
    }
    paintTree();
    return true;
  };

  form?.addEventListener('submit', e => { e.preventDefault(); inspect(input?.value || ''); });
  for (const btn of root.querySelectorAll<HTMLButtonElement>('[data-preset]')) {
    btn.addEventListener('click', () => { const v = btn.dataset.preset || '27'; if (input) input.value = v; inspect(v); });
  }
  histRange?.addEventListener('input', paintHist);
  treeRange?.addEventListener('input', paintTree);
  surfaceBtn?.addEventListener('click', () => {
    const next = root.dataset.collatzSurface === 'light' ? 'dark' : 'light';
    root.dataset.collatzSurface = next;
    surfaceBtn.textContent = next === 'light' ? 'Surface: Light AAA' : 'Surface: Dark AAA';
    surfaceBtn.setAttribute('aria-pressed', String(next === 'light'));
  });

  paintHist();
  inspect(input?.value || '27');
  return { inspect };
}
