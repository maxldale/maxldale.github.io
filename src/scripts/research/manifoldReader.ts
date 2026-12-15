import {
  DEFAULT_LEVEL, DEFAULT_PACE, FULL_READ_ESTIMATES, getViewMeta, LEVEL_OPTIONS,
  normalizeLevel, normalizePace, resolveReaderState, buildAddressBarUrl, buildShareUrl,
  type ReaderLevel, type ReaderPace,
} from '../../lib/research/manifoldViews.ts';

function openClosedDetails(el: HTMLElement): void {
  let cur: HTMLElement | null = el.parentElement;
  while (cur) {
    if (cur.tagName === 'DETAILS') (cur as HTMLDetailsElement).open = true;
    cur = cur.parentElement;
  }
}

function focusAndScroll(doc: Document, win: Window | undefined, targetId: string): void {
  const target = doc.getElementById(targetId);
  if (!target) return;
  openClosedDetails(target);
  const reduced = win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  target.scrollIntoView?.({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus?.({ preventScroll: true });
}

export function initManifoldReader(doc: Document = document, win?: Window, nav?: Navigator): void {
  const bar = doc.querySelector<HTMLElement>('[data-rr-bar]');
  const deck = doc.querySelector<HTMLElement>('[data-rr-panels]');
  if (!bar || !deck || bar.dataset.bound === '1') return;
  bar.dataset.bound = '1';

  const gWin = win ?? (typeof window !== 'undefined' ? window : undefined);
  const gNav = nav ?? (typeof navigator !== 'undefined' ? navigator : undefined);
  const panels = [...deck.querySelectorAll<HTMLElement>('[data-rr-panel]')];
  const levelBtns = [...bar.querySelectorAll<HTMLButtonElement>('[data-rr-level]')];
  const paceBtns = [...bar.querySelectorAll<HTMLButtonElement>('[data-rr-pace]')];
  const estEl = bar.querySelector<HTMLElement>('[data-rr-full-est]');
  const stLvlEl = bar.querySelector<HTMLElement>('[data-rr-status-level]');
  const stPaceEl = bar.querySelector<HTMLElement>('[data-rr-status-pace]');
  const liveEl = bar.querySelector<HTMLElement>('[data-rr-live]');
  const copyBtn = bar.querySelector<HTMLButtonElement>('[data-rr-copy]');

  let current = resolveReaderState(gWin?.location?.search ?? '');
  const initHash = gWin?.location?.hash?.slice(1) ?? '';
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  doc.addEventListener?.('astro:before-swap', () => { if (copyTimer) clearTimeout(copyTimer); }, { once: true });

  const setView = (level: ReaderLevel, pace: ReaderPace, opts: { syncUrl: boolean; announce: boolean; hash?: string }) => {
    current = { level, pace };
    const meta = getViewMeta(level, pace);
    const lbl = LEVEL_OPTIONS.find((o) => o.id === level)?.label ?? level;
    for (const p of panels) p.hidden = p.dataset.rrLevel !== level || p.dataset.rrPace !== pace;
    for (const b of levelBtns) b.setAttribute('aria-pressed', String(b.dataset.rrLevel === level));
    for (const b of paceBtns) b.setAttribute('aria-pressed', String(b.dataset.rrPace === pace));
    if (estEl) estEl.textContent = `(${FULL_READ_ESTIMATES[level]})`;
    if (stLvlEl) stLvlEl.textContent = lbl;
    if (stPaceEl) stPaceEl.textContent = pace === 'full' ? `Full (${FULL_READ_ESTIMATES[level]})` : meta.durationLabel;
    if (opts.syncUrl && gWin?.history?.replaceState && gWin.location?.href) {
      const nextUrl = buildAddressBarUrl(gWin.location.href, level, pace, opts.hash);
      gWin.history.replaceState(null, '', nextUrl);
    }
    if (opts.announce && liveEl) liveEl.textContent = `Switched view to ${meta.statusText}.`;
  };

  setView(current.level, current.pace, { syncUrl: false, announce: false });
  delete doc.documentElement.dataset.rrBoot;
  if (initHash) focusAndScroll(doc, gWin, initHash);

  for (const btn of levelBtns) {
    btn.addEventListener('click', () => {
      const next = normalizeLevel(btn.dataset.rrLevel) ?? DEFAULT_LEVEL;
      setView(next, current.pace, { syncUrl: true, announce: true });
    });
  }
  for (const btn of paceBtns) {
    btn.addEventListener('click', () => {
      const next = normalizePace(btn.dataset.rrPace) ?? DEFAULT_PACE;
      setView(current.level, next, { syncUrl: true, announce: true });
    });
  }
  deck.addEventListener('click', (ev) => {
    const a = (ev.target as Element | null)?.closest?.<HTMLAnchorElement>('a[data-jump-level]');
    if (!a) return;
    ev.preventDefault();
    const lvl = normalizeLevel(a.dataset.jumpLevel) ?? current.level;
    const pace = normalizePace(a.dataset.jumpPace) ?? current.pace;
    const target = a.dataset.jumpTarget ?? a.getAttribute('href')?.split('#')[1] ?? '';
    setView(lvl, pace, { syncUrl: true, announce: true, hash: target ? `#${target}` : '' });
    if (target) focusAndScroll(doc, gWin, target);
  });

  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const href = gWin?.location?.href ?? 'https://maxldale.com/research/deterministic-valid-state-manifolds/';
      const url = buildShareUrl(href, current.level, current.pace, gWin?.location?.hash);
      try {
        if (!gNav?.clipboard?.writeText) throw new Error('clipboard-unavailable');
        await gNav.clipboard.writeText(url);
        copyBtn.dataset.copied = 'true';
        copyBtn.textContent = 'View link copied';
        if (liveEl) liveEl.textContent = `Copied link for ${getViewMeta(current.level, current.pace).statusText}.`;
        if (copyTimer) clearTimeout(copyTimer);
        copyTimer = setTimeout(() => { delete copyBtn.dataset.copied; copyBtn.textContent = 'Copy view link'; }, 2000);
      } catch {
        if (liveEl) liveEl.textContent = `Copy failed. Current URL is ${url}`;
      }
    });
  }
}
