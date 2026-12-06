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
