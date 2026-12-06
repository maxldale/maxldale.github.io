const ACTIVE_CLASSES = ['text-white', 'font-semibold', 'underline'] as const;

export function initNavHighlight(): void {
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[data-nav-target]'));
  if (links.length === 0) return;

  const sections = links
    .map((link) => {
      const targetId = link.getAttribute('data-nav-target');
      return targetId ? document.getElementById(targetId) : null;
    })
    .filter((section): section is HTMLElement => section !== null);

  if (sections.length === 0) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const activeLink = document.querySelector<HTMLAnchorElement>(
          `a[data-nav-target="${entry.target.id}"]`,
        );
        if (!activeLink) return;

        links.forEach((link) => link.classList.remove(...ACTIVE_CLASSES));
        activeLink.classList.add(...ACTIVE_CLASSES);
      });
    },
    {
      root: null,
      rootMargin: '0px 0px -40% 0px',
      threshold: 0.25,
    },
  );

  sections.forEach((section) => observer.observe(section));
}
