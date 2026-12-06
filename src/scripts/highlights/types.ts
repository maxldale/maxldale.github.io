export type HighlightPart = [key: string, start: number, end: number, quote: string];

export interface SavedHighlight {
  id: string;
  parts: HighlightPart[];
}

export interface ReaderPassage {
  parts: HighlightPart[];
  votes: number;
}

export interface AuthSession {
  access_token: string;
}

export interface AuthResult {
  data: { session: AuthSession | null };
  error: Error | null;
}

export interface SupabaseClient {
  auth: {
    getSession: () => Promise<AuthResult>;
    signInAnonymously: (credentials: { options: { captchaToken: string } }) => Promise<AuthResult>;
  };
}

export interface SupabaseBrowser {
  createClient: (url: string, key: string) => SupabaseClient;
}

export interface TurnstileOptions {
  sitekey: string;
  retry: 'auto';
  callback: (token: string) => void;
  'error-callback': (code: string) => boolean;
  'expired-callback': () => void;
  'timeout-callback': () => void;
}

export interface TurnstileBrowser {
  render: (container: HTMLElement, options: TurnstileOptions) => string;
  remove: (widgetId: string) => void;
}

export interface HighlightsWindow extends Window {
  supabase?: SupabaseBrowser;
  turnstile?: TurnstileBrowser;
}

export interface HighlightsConfig {
  url: string;
  publishableKey: string;
  siteKey: string;
}

export interface HighlightElements {
  panel: HTMLElement;
  article: HTMLElement;
  show: HTMLInputElement;
  readingCue: HTMLElement;
  intro: HTMLElement;
  counts: HTMLElement;
  mine: HTMLElement;
  status: HTMLElement;
  action: HTMLElement;
  save: HTMLButtonElement;
  saveError: HTMLElement;
  challenge: HTMLElement;
  mineList: HTMLUListElement;
  readerList: HTMLUListElement;
}

function requiredElement<T extends HTMLElement>(
  root: ParentNode,
  selector: string,
  elementType: { new (): T },
): T {
  const element = root.querySelector(selector);
  if (!(element instanceof elementType)) {
    throw new Error(`Essay highlights are missing a required element: ${selector}.`);
  }
  return element;
}

export function readConfiguration(panel: HTMLElement): HighlightsConfig {
  const { url, publishableKey, siteKey } = panel.dataset;
  if (!url || !publishableKey || !siteKey) {
    throw new Error('Essay highlights are missing required configuration.');
  }
  return { url, publishableKey, siteKey };
}

export function queryHighlightElements(
  panel: HTMLElement,
  article: HTMLElement,
): HighlightElements {
  const counts = requiredElement(panel, '#highlight-counts', HTMLElement);
  const mine = requiredElement(panel, '#my-highlights', HTMLElement);
  const action = requiredElement(panel, '#highlight-action', HTMLElement);

  return {
    panel,
    article,
    show: requiredElement(panel, '#show-reader-highlights', HTMLInputElement),
    readingCue: requiredElement(document, '#highlight-reading-cue', HTMLElement),
    intro: requiredElement(panel, '#highlight-intro', HTMLElement),
    counts,
    mine,
    status: requiredElement(panel, '#highlight-status', HTMLElement),
    action,
    save: requiredElement(action, 'button', HTMLButtonElement),
    saveError: requiredElement(action, '#highlight-save-error', HTMLElement),
    challenge: requiredElement(action, '#highlight-challenge', HTMLElement),
    mineList: requiredElement(mine, 'ul', HTMLUListElement),
    readerList: requiredElement(counts, 'ul', HTMLUListElement),
  };
}

export function errorMessage(error: unknown): string {
  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }
  return typeof error === 'string' ? error : 'Highlights are temporarily unavailable.';
}
