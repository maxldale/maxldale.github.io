const INTERACTIVE_TAGS = new Set(['INPUT', 'TEXTAREA', 'BUTTON']);

export interface TransportKeyHandlers {
  repeatable: boolean;
  togglePlayPause: () => void;
  toggleMute: () => void;
  toggleLoop: () => void;
  toggleDevHud: () => void;
}

export function bindTransportKeys(handlers: TransportKeyHandlers): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    const tag = (event.target as HTMLElement | null)?.tagName ?? '';
    const isInteractive = INTERACTIVE_TAGS.has(tag);

    if (event.code === 'Space' && !isInteractive) {
      event.preventDefault();
      handlers.togglePlayPause();
      return;
    }

    const key = event.key.toLowerCase();
    const noModifiers = !event.ctrlKey && !event.metaKey && !event.altKey;

    if (noModifiers && key === 'm' && !isInteractive) {
      event.preventDefault();
      handlers.toggleMute();
      return;
    }

    if (noModifiers && key === 'r' && !isInteractive && handlers.repeatable) {
      event.preventDefault();
      handlers.toggleLoop();
      return;
    }

    if (import.meta.env.DEV && event.ctrlKey && !event.metaKey && !event.altKey && key === 'm') {
      event.preventDefault();
      handlers.toggleDevHud();
    }
  };

  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}
