import { captureAnchor, isEditableTarget } from './anchor.ts';
import { buildCleanFeedbackNote, shouldInterceptContextMenu, type FeedbackAnchor } from './redact.ts';

export function mountContextFeedback(root: HTMLElement): void {
  if (root.dataset.fbBound === '1') return;
  const popover = root.querySelector<HTMLElement>('[data-fb="popover"]');
  const pin = root.querySelector<HTMLElement>('[data-fb="pin"]');
  const chipEl = root.querySelector<HTMLElement>('[data-fb="chip"]');
  const snippetEl = root.querySelector<HTMLElement>('[data-fb="snippet"]');
  const noteInput = root.querySelector<HTMLTextAreaElement>('[data-fb="note"]');
  const copyBtn = root.querySelector<HTMLButtonElement>('[data-fb="copy"]');
  const emailLink = root.querySelector<HTMLAnchorElement>('[data-fb="email"]');
  const liveEl = root.querySelector<HTMLElement>('[data-fb="live"]');
  if (!popover || !pin || !chipEl || !snippetEl || !noteInput || !copyBtn || !emailLink) return;
  root.dataset.fbBound = '1';

  let currentAnchor: FeedbackAnchor | null = null;
  let returnFocusEl: HTMLElement | null = null;
  let copyTimer = 0;

  const close = (restoreFocus = false): void => {
    popover.hidden = true;
    pin.hidden = true;
    currentAnchor = null;
    if (restoreFocus && returnFocusEl?.isConnected) returnFocusEl.focus?.({ preventScroll: true });
    returnFocusEl = null;
  };

  const syncNote = (): void => {
    if (!currentAnchor) return;
    const built = buildCleanFeedbackNote(currentAnchor, noteInput.value);
    chipEl.textContent = built.previewChip;
    snippetEl.textContent = built.snippet.text || 'Visual area selected (no text snippet)';
    emailLink.href = built.mailtoHref;
    copyBtn.dataset.payload = built.markdown;
  };

  const openAt = (anchor: FeedbackAnchor, clientX: number, clientY: number, showPin: boolean): void => {
    currentAnchor = anchor;
    noteInput.value = '';
    copyBtn.textContent = 'Copy Clean Note';
    if (liveEl) liveEl.textContent = '';
    syncNote();

    pin.style.left = `${clientX}px`;
    pin.style.top = `${clientY}px`;
    pin.hidden = !showPin;

    popover.hidden = false;
    const w = popover.offsetWidth || 310;
    const h = popover.offsetHeight || 240;
    const left = Math.min(Math.max(12, clientX + 12), Math.max(12, window.innerWidth - w - 12));
    const top = Math.min(Math.max(12, clientY + 12), Math.max(12, window.innerHeight - h - 12));
    popover.style.left = `${left}px`;
    popover.style.top = `${top}px`;
    noteInput.focus({ preventScroll: true });
  };

  document.addEventListener('contextmenu', (ev) => {
    if (popover.contains(ev.target as Node)) return;
    if (!shouldInterceptContextMenu({ shiftKey: ev.shiftKey, isEditable: isEditableTarget(ev.target) })) return;
    ev.preventDefault();
    returnFocusEl = null;
    openAt(captureAnchor(ev.target, ev.clientX, ev.clientY), ev.clientX, ev.clientY, true);
  });

  document.addEventListener('click', (ev) => {
    const trigger = (ev.target as Element | null)?.closest<HTMLElement>('[data-fb="open-trigger"]');
    if (!trigger) return;
    ev.preventDefault();
    returnFocusEl = trigger;
    const targetEl = document.getElementById('main-content') ?? document.body;
    const cx = Math.round(window.innerWidth / 2);
    const cy = Math.round(Math.min(window.innerHeight * 0.65, window.innerHeight - 270));
    openAt(captureAnchor(targetEl, cx, Math.max(24, cy)), Math.max(12, cx - 160), Math.max(24, cy), false);
  });

  noteInput.addEventListener('input', syncNote);

  copyBtn.addEventListener('click', () => {
    const payload = copyBtn.dataset.payload ?? '';
    navigator.clipboard?.writeText(payload).catch(() => {});
    copyBtn.textContent = 'Copied!';
    if (liveEl) liveEl.textContent = 'Clean feedback note copied to clipboard.';
    window.clearTimeout(copyTimer);
    copyTimer = window.setTimeout(() => { copyBtn.textContent = 'Copy Clean Note'; if (liveEl) liveEl.textContent = ''; }, 1600);
  });

  root.addEventListener('click', (ev) => {
    if ((ev.target as Element | null)?.closest('[data-fb="close"]')) close(true);
  });

  document.addEventListener('pointerdown', (ev) => {
    const node = ev.target as Element | null;
    if (node?.closest?.('[data-fb="open-trigger"]')) return;
    if (!popover.hidden && !popover.contains(ev.target as Node)) close(false);
  });

  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && !popover.hidden) close(true);
  });

  document.addEventListener('astro:before-swap', () => {
    window.clearTimeout(copyTimer);
    if (!popover.hidden) close(false);
  });
}
