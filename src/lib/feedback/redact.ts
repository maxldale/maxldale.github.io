export interface FeedbackAnchor { route: string; selector: string; xPct: number; yPct: number; rawSnippet: string; }
export interface ScrubResult { text: string; redactedCount: number; blocked: boolean; }
export interface ContextGateInput { shiftKey: boolean; isEditable: boolean; }

const PEM_GUARD = new RegExp(`-{5}BEGIN [A-Z0-9 ]*PRIVATE${' '}KEY-{5}`, 'i');
const HOST_PATH_RE = new RegExp(`(?:/${'Us'}ers/|/home/|/var/|/etc/|/private/)[^\\s"'<>]+`, 'g');
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const FORBIDDEN_CHAR_RE = /[\x00-\x08\x0B-\x1F\x7F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

const HARD_BLOCK_PATTERNS: readonly RegExp[] = [
  PEM_GUARD,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}\b/gi,
  /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  /\b(?:sk|pk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g,
  /\bAIza[0-9A-Za-z_-]{20,}\b/g,
];

const NON_EMAIL_SCRUB_PATTERNS: readonly RegExp[] = [
  /file:\/\/[^\s"'<>]+/gi,
  HOST_PATH_RE,
  /[A-Za-z]:\\[^\s"'<>]+/g,
  /https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|(?:\d{1,3}\.){3}\d{1,3})(?::\d+)?[^\s"'<>]*/gi,
  /\b(?:\d{1,3}\.){3}\d{1,3}\b/g,
];

export const shouldInterceptContextMenu = (input: ContextGateInput): boolean => !input.shiftKey && !input.isEditable;

export function stripForbiddenChars(raw: string): string {
  return String(raw ?? '').replace(/\r\n?/g, '\n').replace(FORBIDDEN_CHAR_RE, '');
}

export function sliceCodePoints(raw: string, maxLen: number): string {
  const cps = [...raw];
  return cps.length > maxLen ? cps.slice(0, maxLen).join('') : raw;
}

export function normalizeRoute(raw: string): string {
  const base = stripForbiddenChars(raw).replace(/^https?:\/\/[^/?#]+/i, '').split(/[?#]/, 1)[0] ?? '';
  let cleaned = base.replace(/[^a-zA-Z0-9/_.-]/g, '');
  while (cleaned.includes('..')) cleaned = cleaned.replace(/\.\.+/g, '');
  cleaned = cleaned.replace(/\/{2,}/g, '/');
  if (!cleaned.startsWith('/')) cleaned = `/${cleaned}`;
  cleaned = cleaned.slice(0, 120);
  return /^\/[a-zA-Z0-9/_.-]{0,119}$/.test(cleaned) ? cleaned : '/';
}

function scrubWith(raw: string, maxLen: number, redactEmail: boolean, ellipsis: boolean, blockedText: string): ScrubResult {
  const input = stripForbiddenChars(raw), rawStr = String(raw ?? '');
  for (const re of HARD_BLOCK_PATTERNS) {
    re.lastIndex = 0;
    if (re.test(rawStr) || (re.lastIndex = 0, re.test(input))) {
      return { text: blockedText, redactedCount: 1, blocked: true };
    }
  }
  const patterns = redactEmail ? [EMAIL_RE, ...NON_EMAIL_SCRUB_PATTERNS] : NON_EMAIL_SCRUB_PATTERNS;
  let redactedCount = 0, cleaned = input;
  for (const re of patterns) {
    re.lastIndex = 0;
    cleaned = cleaned.replace(re, () => { redactedCount += 1; return '[redacted]'; });
  }
  const normalized = cleaned.replace(/\s+/g, ' ').trim();
  const cps = [...normalized];
  const text = cps.length > maxLen
    ? (ellipsis && maxLen > 1 ? `${cps.slice(0, maxLen - 1).join('')}…` : cps.slice(0, maxLen).join(''))
    : normalized;
  return { text, redactedCount, blocked: false };
}

export function scrubTextFailClosed(raw: string, maxLen = 140, ellipsis = true): ScrubResult {
  return scrubWith(raw, maxLen, true, ellipsis, '[snippet withheld — sensitive pattern detected]');
}

export function scrubReplyToFailClosed(raw: string, maxLen = 120): ScrubResult {
  return scrubWith(raw, maxLen, false, false, '[reply withheld — sensitive pattern detected]');
}

export function buildCleanFeedbackNote(
  anchor: FeedbackAnchor,
  userNote = '',
  replyTo = '',
): { markdown: string; previewChip: string; snippet: ScrubResult; note: ScrubResult; reply: ScrubResult } {
  const safeRoute = normalizeRoute(anchor.route || '/');
  const safeSelector = scrubTextFailClosed(anchor.selector || 'body', 80).text || 'body';
  const snippet = scrubTextFailClosed(anchor.rawSnippet || '', 120);
  const note = scrubTextFailClosed(userNote || '', 400);
  const reply = scrubReplyToFailClosed(replyTo || '', 120);
  const lines = [
    `### Page Feedback (${safeRoute})`,
    `- **Anchor:** \`${safeSelector}\` at (${anchor.xPct.toFixed(1)}%, ${anchor.yPct.toFixed(1)}%)`,
    snippet.text ? `- **Context:** ${snippet.text}` : '- **Context:** (visual area)',
    note.text ? `- **Note:** ${note.text}` : '- **Note:** (add your note here)',
    ...(reply.text && !reply.blocked ? [`- **Reply-To:** ${reply.text}`] : []),
    '- **Privacy:** Local-Only · Zero Tracking',
  ];
  return {
    markdown: lines.join('\n'),
    previewChip: `${safeRoute} · ${safeSelector} (${anchor.xPct.toFixed(0)}%, ${anchor.yPct.toFixed(0)}%)`,
    snippet,
    note,
    reply,
  };
}
