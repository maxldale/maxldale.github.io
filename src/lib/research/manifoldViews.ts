export type ReaderLevel = 'public' | 'builder' | 'formal';
export type ReaderPace = '1m' | '3m' | 'full';

export interface LevelOption {
  readonly id: ReaderLevel;
  readonly label: string;
  readonly sublabel: string;
}

export interface PaceOption {
  readonly id: ReaderPace;
  readonly label: string;
}

export interface ReaderState {
  readonly level: ReaderLevel;
  readonly pace: ReaderPace;
}

export interface ReaderViewMeta {
  readonly panelId: string;
  readonly level: ReaderLevel;
  readonly pace: ReaderPace;
  readonly idPrefix: string;
  readonly durationLabel: string;
  readonly statusText: string;
}

export const DEFAULT_LEVEL: ReaderLevel = 'formal';
export const DEFAULT_PACE: ReaderPace = 'full';

export const FULL_READ_ESTIMATES: Record<ReaderLevel, string> = {
  public: '~6 min',
  builder: '~8 min',
  formal: '~15 min',
};

export const LEVEL_OPTIONS: readonly LevelOption[] = [
  { id: 'public', label: 'Public', sublabel: 'Plain English' },
  { id: 'builder', label: 'Builder', sublabel: 'Engineering' },
  { id: 'formal', label: 'Formal', sublabel: 'White Paper v0.5' },
];

export const PACE_OPTIONS: readonly PaceOption[] = [
  { id: '1m', label: '~1 min' },
  { id: '3m', label: '~3 min' },
  { id: 'full', label: 'Full' },
];

const ID_PREFIXES: Record<ReaderLevel, Record<ReaderPace, string>> = {
  public: { '1m': 'pub1m-', '3m': 'pub3m-', full: 'pub-' },
  builder: { '1m': 'bld1m-', '3m': 'bld3m-', full: 'bld-' },
  formal: { '1m': 'frm1m-', '3m': 'frm3m-', full: '' },
};

export function normalizeLevel(value: string | null | undefined): ReaderLevel | null {
  const v = value?.trim().toLowerCase();
  return v === 'public' || v === 'builder' || v === 'formal' ? v : null;
}

export function normalizePace(value: string | null | undefined): ReaderPace | null {
  const v = value?.trim().toLowerCase();
  return v === '1m' || v === '3m' || v === 'full' ? v : null;
}

export function resolveReaderState(searchOrParams: string | URLSearchParams): ReaderState {
  const params = typeof searchOrParams === 'string'
    ? new URLSearchParams((searchOrParams.split('#')[0] ?? '').replace(/^\?/, ''))
    : searchOrParams;
  return {
    level: normalizeLevel(params.get('level')) ?? DEFAULT_LEVEL,
    pace: normalizePace(params.get('pace')) ?? DEFAULT_PACE,
  };
}

export function getViewMeta(level: ReaderLevel, pace: ReaderPace): ReaderViewMeta {
  const opt = LEVEL_OPTIONS.find((o) => o.id === level) ?? LEVEL_OPTIONS[2];
  const durationLabel = pace === 'full' ? FULL_READ_ESTIMATES[level] : pace === '1m' ? '~1 min' : '~3 min';
  const paceLabel = pace === 'full' ? `Full (${durationLabel})` : durationLabel;
  return {
    panelId: `panel-${level}-${pace}`,
    level,
    pace,
    idPrefix: ID_PREFIXES[level][pace],
    durationLabel,
    statusText: `${opt.label} (${opt.sublabel}) · ${paceLabel}`,
  };
}

function buildUrl(currentHref: string, level: ReaderLevel, pace: ReaderPace, hash: string | undefined, omitDefault: boolean): URL {
  const url = new URL(currentHref, 'https://maxldale.com');
  if (omitDefault && level === DEFAULT_LEVEL && pace === DEFAULT_PACE) {
    url.searchParams.delete('level');
    url.searchParams.delete('pace');
  } else {
    url.searchParams.set('level', level);
    url.searchParams.set('pace', pace);
  }
  url.hash = hash ? (hash.startsWith('#') ? hash : `#${hash}`) : '';
  return url;
}

export function buildShareUrl(currentHref: string, level: ReaderLevel, pace: ReaderPace, hash?: string): string {
  return buildUrl(currentHref, level, pace, hash, false).toString();
}

export function buildAddressBarUrl(currentHref: string, level: ReaderLevel, pace: ReaderPace, hash?: string): string {
  const url = buildUrl(currentHref, level, pace, hash, true);
  return `${url.pathname}${url.search}${url.hash}`;
}
