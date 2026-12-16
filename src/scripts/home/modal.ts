export interface ModalEnv {
  doc?: Document;
}

const returnTargets = new WeakMap<HTMLElement, HTMLElement>();

function isUsableTarget(el: HTMLElement | null | undefined, doc: Document): el is HTMLElement {
  return Boolean(el && el !== doc.body && !el.hidden && (el.isConnected ?? true));
}

function openModal(modal: HTMLElement, trigger: HTMLElement, doc: Document): void {
  const active = doc.activeElement as HTMLElement | null;
  const target = isUsableTarget(active, doc) ? active : (isUsableTarget(trigger, doc) ? trigger : null);
  if (target) returnTargets.set(modal, target);
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  const closeBtn = modal.querySelector<HTMLElement>('[data-modal-close]');
  if (closeBtn) {
    closeBtn.focus();
  } else {
    const heading = modal.querySelector<HTMLElement>('h3, h2');
    if (heading) {
      if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
      heading.focus();
    }
  }
}

function closeModal(modal: HTMLElement, doc: Document, restoreFocus = true): void {
  modal.classList.remove('flex');
  modal.classList.add('hidden');
  const target = returnTargets.get(modal);
  returnTargets.delete(modal);
  if (restoreFocus && isUsableTarget(target, doc)) target.focus();
}

export function initProjectModals(env: ModalEnv = {}): () => void {
  const doc = env.doc ?? (typeof document !== 'undefined' ? document : null);
  if (!doc) return () => {};

  const triggers = doc.querySelectorAll<HTMLElement>('[data-modal-trigger]');
  if (triggers.length === 0) return () => {};

  const ctrl = new AbortController();
  const { signal } = ctrl;

  triggers.forEach((trigger) => {
    const id = trigger.getAttribute('data-modal-trigger');
    const modal = id ? doc.getElementById(`modal-${id}`) : null;
    if (!modal) return;
    const handleOpen = () => openModal(modal, trigger, doc);
    trigger.addEventListener('click', handleOpen, { signal });
    trigger.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        handleOpen();
      }
    }, { signal });
  });

  doc.querySelectorAll<HTMLElement>('[data-modal-close]').forEach((button) => {
    button.addEventListener('click', () => {
      const modal = button.closest<HTMLElement>('.modal');
      if (modal) closeModal(modal, doc, true);
    }, { signal });
  });

  const modals = Array.from(doc.querySelectorAll<HTMLElement>('.modal'));
  modals.forEach((modal) => {
    modal.addEventListener('click', (event) => {
      if (event.target === modal) closeModal(modal, doc, true);
    }, { signal });
  });

  doc.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    modals.forEach((modal) => {
      if (!modal.classList.contains('hidden')) closeModal(modal, doc, true);
    });
  }, { signal });

  return () => {
    ctrl.abort();
    modals.forEach((modal) => closeModal(modal, doc, false));
  };
}
