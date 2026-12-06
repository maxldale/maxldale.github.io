import type {
  HighlightPart,
  HighlightsConfig,
  ReaderPassage,
  SavedHighlight,
} from './types';

export type HighlightOp = 'mine' | 'passages' | 'remove' | 'save';

export interface HighlightsApi {
  fetchMine: (token: string) => Promise<SavedHighlight[]>;
  fetchPassages: () => Promise<ReaderPassage[]>;
  saveHighlight: (selection: SavedHighlight, token: string) => Promise<void>;
  removeHighlight: (id: string, token: string) => Promise<void>;
}

export function createHighlightsApi(config: HighlightsConfig): HighlightsApi {
  const endpoint = `${config.url}/functions/v1/essay-highlights`;

  async function request<T>(
    op: HighlightOp,
    body: { id?: string; parts?: HighlightPart[] } = {},
    token?: string,
  ): Promise<T> {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apikey: config.publishableKey,
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ op, ...body }),
    });

    const result: unknown = await response.json();
    if (!response.ok) {
      const message =
        result !== null &&
        typeof result === 'object' &&
        'error' in result &&
        typeof result.error === 'string'
          ? result.error
          : '';
      throw new Error(message || 'Highlights are temporarily unavailable.');
    }

    return result as T;
  }

  return {
    fetchMine: (token) => request<SavedHighlight[]>('mine', {}, token),
    fetchPassages: () => request<ReaderPassage[]>('passages'),
    saveHighlight: async (selection, token) => {
      await request('save', selection, token);
    },
    removeHighlight: async (id, token) => {
      await request('remove', { id }, token);
    },
  };
}
