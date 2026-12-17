import { captureAnchor, isEditableTarget, placeNonOccludingPopover, shouldDimOverlay } from './anchor.ts';
import { buildCleanFeedbackNote, shouldInterceptContextMenu, type FeedbackAnchor } from './redact.ts';
import { buildSubmissionPayload, submitFeedback, type FeedbackSite } from './submit.ts';

export interface MountFeedbackOptions {
  doc?: Document; win?: Window; fetchImpl?: typeof fetch; relayEnabled?: boolean; timeoutMs?: number; endpoint?: string;
}

export function mountContextFeedback(root: HTMLElement, opts: MountFeedbackOptions = {}): void {
  if (root.dataset.fbBound === '1') return;
  const doc = opts.doc ?? document, win = opts.win ?? window;
  const q = <T extends Element>(s: string) => root.querySelector<T>(s);
  const popover = q<HTMLElement>('[data-fb="popover"]'), pin = q<HTMLElement>('[data-fb="pin"]');
  const chipEl = q<HTMLElement>('[data-fb="chip"]'), snippetEl = q<HTMLElement>('[data-fb="snippet"]');
  const noteInput = q<HTMLTextAreaElement>('[data-fb="note"]'), sendBtn = q<HTMLButtonElement>('[data-fb="send"]');
  const copyBtn = q<HTMLButtonElement>('[data-fb="copy"]'), replyToggle = q<HTMLButtonElement>('[data-fb="reply-toggle"]');
  const replyPanel = q<HTMLElement>('[data-fb="reply-panel"]'), replyInput = q<HTMLInputElement>('[data-fb="reply"]');
  const hpInput = q<HTMLInputElement>('[data-fb="hp"]'), statusEl = q<HTMLElement>('[data-fb="status"]'), liveEl = q<HTMLElement>('[data-fb="live"]');
  if (!popover || !pin || !chipEl || !snippetEl || !noteInput || !sendBtn || !copyBtn) return;
  root.dataset.fbBound = '1';

  const site = (root.getAttribute('data-site') || 'maxldale') as FeedbackSite;
  let currentAnchor: FeedbackAnchor | null = null, returnFocusEl: HTMLElement | null = null, lastPt = { x: 0, y: 0 };
  let copyTimer = 0, sending = false, inFlightAbort: AbortController | null = null;
  const clearDim = (): void => { popover.style.opacity = ''; };
  const popRect = () => {
    const r = popover.getBoundingClientRect?.();
    if (r && (r.width > 0 || r.height > 0)) return r;
    const l = parseFloat(popover.style.left) || 0, t = parseFloat(popover.style.top) || 0, w = popover.offsetWidth || 336, h = popover.offsetHeight || 340;
    return { left: l, top: t, right: l + w, bottom: t + h, width: w, height: h };
  };
  const placePopover = () => { const r = popRect(), p = placeNonOccludingPopover(lastPt.x, lastPt.y, r.width || 336, r.height || 340, win.innerWidth, win.innerHeight); popover.style.left = `${p.left}px`; popover.style.top = `${p.top}px`; };
  const setStatus = (msg: string, state: '' | 'info' | 'ok' | 'error' = ''): void => { if (statusEl) { statusEl.textContent = msg; statusEl.hidden = !msg; if (state) statusEl.dataset.state = state; else delete statusEl.dataset.state; } if (liveEl) liveEl.textContent = msg; };
  const setReplyOpen = (open: boolean): void => { if (!replyToggle || !replyPanel || !replyInput) return; replyPanel.hidden = !open; replyToggle.setAttribute('aria-expanded', open ? 'true' : 'false'); if (!open) replyInput.value = ''; };
  const resetTransient = (): void => { inFlightAbort?.abort(); inFlightAbort = null; sending = false; sendBtn.disabled = false; sendBtn.textContent = 'Send Feedback'; copyBtn.textContent = 'Copy Clean Note'; if (hpInput) hpInput.value = ''; setReplyOpen(false); setStatus(''); };
  const close = (restoreFocus = false): void => { popover.hidden = true; pin.hidden = true; clearDim(); currentAnchor = null; resetTransient(); if (restoreFocus && returnFocusEl?.isConnected) returnFocusEl.focus?.({ preventScroll: true }); returnFocusEl = null; };
  const syncNote = (): void => {
    if (!currentAnchor) return;
    const replyOpen = Boolean(replyPanel && !replyPanel.hidden);
    const built = buildCleanFeedbackNote(currentAnchor, noteInput.value, replyOpen ? replyInput?.value ?? '' : '');
    chipEl.textContent = built.previewChip; snippetEl.textContent = built.snippet.text || 'Visual area selected (no text snippet)';
    copyBtn.dataset.payload = built.markdown; copyBtn.dataset.blocked = String(built.snippet.blocked || built.note.blocked || built.reply.blocked);
  };
  const openAt = (anchor: FeedbackAnchor, clientX: number, clientY: number, showPin: boolean): void => {
    currentAnchor = anchor; lastPt = { x: clientX, y: clientY }; noteInput.value = ''; resetTransient(); syncNote();
    pin.style.left = `${clientX}px`; pin.style.top = `${clientY}px`; pin.hidden = !showPin;
    clearDim(); popover.hidden = false; placePopover();
    noteInput.focus?.({ preventScroll: true });
  };
  const copyClean = (announce: string, state: 'ok' | 'info'): boolean => {
    syncNote();
    if (copyBtn.dataset.blocked === 'true') { setStatus('Sensitive token pattern detected — edit or remove it before copying or sending.', 'error'); return false; }
    win.navigator?.clipboard?.writeText?.(copyBtn.dataset.payload ?? '')?.catch?.(() => {});
    setStatus(announce, state); return true;
  };

  replyToggle?.addEventListener('click', () => {
    const next = Boolean(replyPanel?.hidden); setReplyOpen(next);
    if (next) replyInput?.focus?.({ preventScroll: true }); syncNote(); placePopover();
  });
  noteInput.addEventListener('input', () => { clearDim(); syncNote(); });
  replyInput?.addEventListener('input', () => { clearDim(); syncNote(); });
  popover.addEventListener('pointerenter', clearDim); popover.addEventListener('focusin', clearDim);
  doc.addEventListener('pointermove', (ev) => { if (!popover.hidden) popover.style.opacity = shouldDimOverlay(ev.clientX, ev.clientY, popRect(), lastPt.x, lastPt.y) ? '0.25' : ''; });
  copyBtn.addEventListener('click', () => {
    if (!copyClean('Clean feedback note copied to clipboard.', 'ok')) return;
    copyBtn.textContent = 'Copied!'; win.clearTimeout?.(copyTimer);
    copyTimer = win.setTimeout?.(() => { copyBtn.textContent = 'Copy Clean Note'; }, 1600) || 0;
  });
  sendBtn.addEventListener('click', async () => {
    if (sending || !currentAnchor) return;
    const replyOpen = Boolean(replyPanel && !replyPanel.hidden);
    const prep = buildSubmissionPayload({ site, anchor: currentAnchor, chipText: chipEl.textContent ?? '', rawNote: noteInput.value, replyTo: replyInput?.value ?? '', replyOpen, hpField: hpInput?.value ?? '' });
    if (!prep.ok || !prep.body) { setStatus(prep.message ?? 'Could not send note.', 'error'); if (prep.reason === 'empty_note') noteInput.focus?.({ preventScroll: true }); return; }
    const relayOn = opts.relayEnabled ?? (root.getAttribute('data-relay-enabled') === 'true' || root.dataset.relayEnabled === 'true');
    if (!relayOn) { copyClean("Direct send isn't active yet — clean note copied to your clipboard instead.", 'info'); return; }
    sending = true; sendBtn.disabled = true; sendBtn.textContent = 'Sending...'; setStatus('Sending feedback...', 'info');
    inFlightAbort = typeof AbortController === 'function' ? new AbortController() : null;
    const fetchFn = opts.fetchImpl ?? (typeof win.fetch === 'function' ? win.fetch.bind(win) : undefined);
    const outcome = await submitFeedback(prep.body, { fetchImpl: fetchFn, timeoutMs: opts.timeoutMs, endpoint: opts.endpoint, signal: inFlightAbort?.signal });
    sending = false; inFlightAbort = null; sendBtn.disabled = false; sendBtn.textContent = 'Send Feedback';
    if (outcome.ok) { noteInput.value = ''; if (hpInput) hpInput.value = ''; setReplyOpen(false); syncNote(); setStatus(outcome.message, 'ok'); }
    else setStatus(outcome.message, 'error');
  });
  doc.addEventListener('contextmenu', (ev) => {
    if (popover.contains(ev.target as Node) || !shouldInterceptContextMenu({ shiftKey: ev.shiftKey, isEditable: isEditableTarget(ev.target) })) return;
    ev.preventDefault(); returnFocusEl = null; openAt(captureAnchor(ev.target, ev.clientX, ev.clientY, win), ev.clientX, ev.clientY, true);
  });
  doc.addEventListener('click', (ev) => {
    const trigger = (ev.target as Element | null)?.closest<HTMLElement>('[data-fb="open-trigger"]');
    if (!trigger) return;
    ev.preventDefault(); returnFocusEl = trigger;
    const targetEl = doc.getElementById('main-content') ?? doc.body;
    const cx = Math.round(win.innerWidth / 2), cy = Math.round(Math.min(win.innerHeight * 0.65, win.innerHeight - 290));
    openAt(captureAnchor(targetEl, cx, Math.max(24, cy), win), Math.max(12, cx - 160), Math.max(24, cy), false);
  });
  root.addEventListener('click', (ev) => { if ((ev.target as Element | null)?.closest('[data-fb="close"]')) close(true); });
  doc.addEventListener('pointerdown', (ev) => { if (!popover.hidden && !popover.contains(ev.target as Node) && !(ev.target as Element | null)?.closest?.('[data-fb="open-trigger"]')) close(false); });
  win.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !popover.hidden) close(true); });
  doc.addEventListener('astro:before-swap', () => { win.clearTimeout?.(copyTimer); if (!popover.hidden) close(false); else resetTransient(); });
}
