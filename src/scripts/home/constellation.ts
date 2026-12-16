export interface ConstellationEnv { doc?: Document; win?: Window; }

const DEFAULT_STORY = 'Select or focus any project to trace its lineage across epochs.';

export function initConstellation(env: ConstellationEnv = {}): () => void {
  const doc = env.doc ?? (typeof document !== 'undefined' ? document : null);
  const win = env.win ?? (typeof window !== 'undefined' ? window : null);
  if (!doc) return () => {};

  const ctrl = new AbortController(), { signal } = ctrl;
  const viewBtns = Array.from(doc.querySelectorAll<HTMLElement>('[data-projects-view-btn]'));
  const viewPanels = Array.from(doc.querySelectorAll<HTMLElement>('[data-projects-view-panel]'));
  viewBtns.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-projects-view-btn') || 'map';
      viewBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-projects-view-btn') === target)));
      viewPanels.forEach((p) => { p.hidden = p.getAttribute('data-projects-view-panel') !== target; });
    }, { signal });
    btn.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      viewBtns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + viewBtns.length) % viewBtns.length]?.focus();
    }, { signal });
  });

  const root = doc.querySelector<HTMLElement>('[data-constellation-root]');
  if (!root) return () => ctrl.abort();
  const nodeItems = Array.from(root.querySelectorAll<HTMLElement>('[data-node-id]'));
  const triggers = Array.from(root.querySelectorAll<HTMLElement>('[data-constellation-node]'));
  const edges = Array.from(root.querySelectorAll<Element>('[data-edge-from][data-edge-to]'));
  const storyEl = root.querySelector<HTMLElement>('[data-constellation-story]');
  const openBtn = root.querySelector<HTMLElement>('[data-constellation-open]');
  const restStory = storyEl?.textContent?.trim() || DEFAULT_STORY;
  let inspectedId: string | null = null, bypassInspect = false, lastPointer = '';

  const connected = (startId: string) => {
    const activeNodes = new Set<string>([startId]);
    for (const up of [true, false]) {
      for (const q = [startId]; q.length;) {
        const cur = q.shift()!;
        for (const e of edges) {
          const from = e.getAttribute('data-edge-from') || '', to = e.getAttribute('data-edge-to') || '';
          const next = up ? (to === cur ? from : '') : (from === cur ? to : '');
          if (next && !activeNodes.has(next)) { activeNodes.add(next); q.push(next); }
        }
      }
    }
    const edge = edges.find((e) => e.getAttribute('data-edge-from') === startId || e.getAttribute('data-edge-to') === startId);
    const trig = triggers.find((t) => t.getAttribute('data-constellation-node') === startId);
    return { activeNodes, story: edge?.getAttribute('data-edge-story') || trig?.getAttribute('data-node-story') || restStory };
  };

  const applyHighlight = (nodeId: string | null) => {
    if (!nodeId) {
      root.removeAttribute('data-active-node');
      nodeItems.forEach((n) => n.classList.remove('is-lineage', 'is-dimmed'));
      edges.forEach((e) => e.classList.remove('is-lineage', 'is-dimmed'));
      if (storyEl && storyEl.textContent !== restStory) storyEl.textContent = restStory;
      if (openBtn) openBtn.hidden = true;
      return;
    }
    const { activeNodes, story } = connected(nodeId);
    root.setAttribute('data-active-node', nodeId);
    nodeItems.forEach((n) => { const h = activeNodes.has(n.getAttribute('data-node-id') || ''); n.classList.toggle('is-lineage', h); n.classList.toggle('is-dimmed', !h); });
    edges.forEach((e) => { const h = activeNodes.has(e.getAttribute('data-edge-from') || '') && activeNodes.has(e.getAttribute('data-edge-to') || ''); e.classList.toggle('is-lineage', h); e.classList.toggle('is-dimmed', !h); });
    if (storyEl && storyEl.textContent !== story) storyEl.textContent = story;
  };

  const isTouch = () => lastPointer === 'touch' || Boolean(win?.matchMedia?.('(pointer: coarse)')?.matches);
  triggers.forEach((trig, idx) => {
    const id = trig.getAttribute('data-constellation-node') || '';
    trig.addEventListener('pointerdown', (e: PointerEvent) => { lastPointer = e.pointerType || ''; }, { signal });
    trig.addEventListener('pointerenter', (e: PointerEvent) => { if (e.pointerType !== 'touch') applyHighlight(id); }, { signal });
    trig.addEventListener('focusin', () => applyHighlight(id), { signal });
    trig.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Escape') { inspectedId = null; applyHighlight(null); return; }
      const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (step) { e.preventDefault(); triggers[(idx + step + triggers.length) % triggers.length]?.focus(); }
    }, { signal });
    trig.addEventListener('click', (e: Event) => {
      if (bypassInspect || !isTouch()) { inspectedId = null; if (openBtn) openBtn.hidden = true; return; }
      if (inspectedId !== id) { e.preventDefault(); e.stopImmediatePropagation?.(); e.stopPropagation(); inspectedId = id; applyHighlight(id); if (openBtn) { openBtn.hidden = false; openBtn.setAttribute('data-target-node', id); openBtn.textContent = `Open ${trig.getAttribute('data-node-title') || 'details'} ↗`; } }
      else { inspectedId = null; if (openBtn) openBtn.hidden = true; }
    }, { capture: true, signal });
  });
  openBtn?.addEventListener('click', () => { const t = triggers.find((x) => x.getAttribute('data-constellation-node') === openBtn.getAttribute('data-target-node')); if (t) { bypassInspect = true; inspectedId = null; t.focus?.(); t.click(); openBtn.hidden = true; bypassInspect = false; } }, { signal });
  root.addEventListener('pointerleave', () => { if (!inspectedId) applyHighlight(null); }, { signal });
  root.addEventListener('focusout', (e: FocusEvent) => { if (!inspectedId && !root.contains(e.relatedTarget as Node | null)) applyHighlight(null); }, { signal });
  return () => { ctrl.abort(); inspectedId = null; applyHighlight(null); };
}
