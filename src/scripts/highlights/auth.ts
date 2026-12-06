import { verificationError } from './elements';
import type { HighlightsWindow, SupabaseClient } from './types';

const VERIFICATION_TIMEOUT_MS = 45_000;

export interface HighlightsAuth {
  getExistingToken: () => Promise<string | null>;
  getOrCreateToken: () => Promise<string>;
  cleanupWidget: () => void;
}

export function createHighlightsAuth(
  db: SupabaseClient,
  siteKey: string,
  challengeEl: HTMLElement,
): HighlightsAuth {
  const browserWindow = window as HighlightsWindow;
  let widgetId: string | undefined;

  const cleanupWidget = () => {
    if (widgetId !== undefined) {
      browserWindow.turnstile?.remove(widgetId);
      widgetId = undefined;
    }
  };

  const getExistingToken = async (): Promise<string | null> => {
    const { data, error } = await db.auth.getSession();
    if (error) throw error;
    return data.session?.access_token ?? null;
  };

  const getOrCreateToken = async (): Promise<string> => {
    const existing = await getExistingToken();
    if (existing) return existing;

    const { turnstile } = browserWindow;
    if (!turnstile) {
      throw verificationError('Verification could not load.');
    }

    let verificationTimeout: number | undefined;
    const verification = new Promise<string>((resolve, reject) => {
      const fail = (message: string) => reject(verificationError(message));
      verificationTimeout = window.setTimeout(() => {
        fail('Verification timed out.');
      }, VERIFICATION_TIMEOUT_MS);

      console.info(
        '[Essay Highlights] Starting Cloudflare Turnstile verification. Console messages from ' +
          'normal?lang=… or challenges.cloudflare.com come from the widget iframe.',
      );

      let retryCount = 0;
      widgetId = turnstile.render(challengeEl, {
        sitekey: siteKey,
        retry: 'auto',
        callback: resolve,
        'error-callback': (code) => {
          if (String(code) === '300030' && retryCount < 2) {
            retryCount += 1;
            return false;
          }
          fail(`Cloudflare Turnstile verification failed (code ${code}).`);
          return false;
        },
        'expired-callback': () => fail('Verification expired.'),
        'timeout-callback': () => fail('Verification timed out.'),
      });
    });

    const captchaToken = await verification.finally(() => {
      window.clearTimeout(verificationTimeout);
    });

    const result = await db.auth.signInAnonymously({
      options: { captchaToken },
    });
    if (result.error) throw result.error;
    if (!result.data.session) {
      throw new Error('Verification did not create a session. Please try again.');
    }
    return result.data.session.access_token;
  };

  return { getExistingToken, getOrCreateToken, cleanupWidget };
}
