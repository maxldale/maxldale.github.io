function openModal(modal: HTMLElement): void {
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeModal(modal: HTMLElement): void {
  modal.classList.remove('flex');
  modal.classList.add('hidden');
}

export function initProjectModals(): () => void {
  const triggers = document.querySelectorAll<HTMLElement>('[data-modal-trigger]');
  if (triggers.length === 0) return () => {};

  const ctrl = new AbortController();
  const { signal } = ctrl;

  triggers.forEach((trigger) => {
    const id = trigger.getAttribute('data-modal-trigger');
    const modal = id ? document.getElementById(`modal-${id}`) : null;
    if (!modal) return;

    const handleOpen = () => openModal(modal);
    trigger.addEventListener('click', handleOpen, { signal });
    trigger.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        handleOpen();
      }
    }, { signal });
  });

  document.querySelectorAll<HTMLElement>('[data-modal-close]').forEach((button) => {
    button.addEventListener('click', () => {
      const modal = button.closest<HTMLElement>('.modal');
      if (modal) closeModal(modal);
    }, { signal });
  });

  const modals = Array.from(document.querySelectorAll<HTMLElement>('.modal'));
  modals.forEach((modal) => {
    modal.addEventListener('click', (event) => {
      if (event.target === modal) closeModal(modal);
    }, { signal });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    modals.forEach((modal) => {
      if (!modal.classList.contains('hidden')) closeModal(modal);
    });
  }, { signal });

  return () => {
    ctrl.abort();
    modals.forEach((modal) => closeModal(modal));
  };
}
