const ACTIVE_CLASSES = ['text-[var(--ink-primary)]', 'font-medium', 'underline'] as const;
const BOTTOM_EPSILON_PX = 24;
const PROBE_RATIO = 0.35;
const CLICK_LOCK_MS = 700;

interface NavEntry {
  id: string;
  link: HTMLAnchorElement;
  section: HTMLElement;
}

export function initNavHighlight(): () => void {
  const entries = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[data-nav-target]'))
    .map((link): NavEntry | null => {
      const id = link.getAttribute('data-nav-target');
      const section = id ? document.getElementById(id) : null;
      return id && section ? { id, link, section } : null;
    })
    .filter((entry): entry is NavEntry => entry !== null);
  if (entries.length === 0) return () => {};
  const ctrl = new AbortController(), { signal } = ctrl;
  let activeId: string | null = null, clickLockId: string | null = null, clickLockTimer: number | undefined, rafId = 0;

  const setActive = (nextId: string | null) => {
    if (nextId === activeId) return;
    activeId = nextId;
    for (const entry of entries) {
      const isCurrent = entry.id === nextId;
      entry.link.classList.toggle('text-[var(--ink-secondary)]', !isCurrent);
      entry.link.classList.toggle(ACTIVE_CLASSES[0], isCurrent);
      entry.link.classList.toggle(ACTIVE_CLASSES[1], isCurrent);
      entry.link.classList.toggle(ACTIVE_CLASSES[2], isCurrent);
      if (isCurrent) {
        entry.link.setAttribute('aria-current', 'location');
      } else {
        entry.link.removeAttribute('aria-current');
      }
    }
  };

  const computeActiveId = (): string | null => {
    const header = document.querySelector<HTMLElement>('header');
    const headerBottom = header ? Math.max(0, header.getBoundingClientRect().bottom) : 60;
    const probeY = headerBottom + (window.innerHeight - headerBottom) * PROBE_RATIO;
    const docHeight = document.documentElement.scrollHeight;
    const atBottom = window.scrollY + window.innerHeight >= docHeight - BOTTOM_EPSILON_PX;

    const firstTop = entries[0].section.getBoundingClientRect().top;
    if (window.scrollY < 40 && firstTop > probeY) return null;

    const last = entries[entries.length - 1];
    if (atBottom && last.section.getBoundingClientRect().top < window.innerHeight) {
      return last.id;
    }

    let chosen: string | null = null;
    for (const entry of entries) {
      if (entry.section.getBoundingClientRect().top <= probeY) {
        chosen = entry.id;
      }
    }
    return chosen;
  };

  const evaluate = () => {
    rafId = 0;
    const detected = computeActiveId();
    if (clickLockId !== null) {
      if (detected === clickLockId) {
        clickLockId = null;
        if (clickLockTimer !== undefined) window.clearTimeout(clickLockTimer);
      } else {
        return;
      }
    }
    setActive(detected);
  };

  const schedule = () => {
    if (rafId === 0) rafId = window.requestAnimationFrame(evaluate);
  };

  const clearClickLock = () => {
    if (clickLockId === null) return;
    clickLockId = null;
    if (clickLockTimer !== undefined) window.clearTimeout(clickLockTimer);
    schedule();
  };

  for (const entry of entries) {
    entry.link.addEventListener('click', () => {
      clickLockId = entry.id;
      setActive(entry.id);
      if (clickLockTimer !== undefined) window.clearTimeout(clickLockTimer);
      clickLockTimer = window.setTimeout(clearClickLock, CLICK_LOCK_MS);
    }, { signal });
  }
  window.addEventListener('scroll', schedule, { passive: true, signal });
  window.addEventListener('resize', schedule, { passive: true, signal });
  window.addEventListener('wheel', clearClickLock, { passive: true, signal });
  window.addEventListener('touchstart', clearClickLock, { passive: true, signal });
  evaluate();
  return () => {
    ctrl.abort();
    if (rafId) window.cancelAnimationFrame(rafId);
    if (clickLockTimer !== undefined) window.clearTimeout(clickLockTimer);
  };
}
