import { siteConfig } from '../../site.config.ts';

export interface FeedbackAnchor {
  route: string;
  selector: string;
  xPct: number;
  yPct: number;
  rawSnippet: string;
}

export interface ScrubResult {
  text: string;
  redactedCount: number;
  blocked: boolean;
}

export interface ContextGateInput {
  shiftKey: boolean;
  isEditable: boolean;
}

export const FEEDBACK_EMAIL = siteConfig.contact.publicEmail || 'hello@athousandcarets.com';

const PEM_GUARD = new RegExp(`-{5}BEGIN [A-Z0-9 ]*PRIVATE${' '}KEY-{5}`, 'i');

const HARD_BLOCK_PATTERNS: readonly RegExp[] = [
  PEM_GUARD,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}\b/gi,
  /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  /\b(?:sk|pk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g,
  /\bAIza[0-9A-Za-z_-]{20,}\b/g,
];

const INLINE_SCRUB_PATTERNS: readonly RegExp[] = [
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
  /file:\/\/[^\s"'<>]+/gi,
  /(?:\/Users\/|\/home\/|\/var\/|\/etc\/|\/private\/)[^\s"'<>]+/g,
  /[A-Za-z]:\\[^\s"'<>]+/g,
  /https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|(?:\d{1,3}\.){3}\d{1,3})(?::\d+)?[^\s"'<>]*/gi,
  /\b(?:\d{1,3}\.){3}\d{1,3}\b/g,
];

export function shouldInterceptContextMenu(input: ContextGateInput): boolean {
  return !input.shiftKey && !input.isEditable;
}

export function scrubTextFailClosed(raw: string, maxLen = 140): ScrubResult {
  let redactedCount = 0;
  for (const re of HARD_BLOCK_PATTERNS) {
    re.lastIndex = 0;
    if (re.test(raw)) {
      return { text: '[snippet withheld — sensitive pattern detected]', redactedCount: 1, blocked: true };
    }
  }

  let cleaned = raw;
  for (const re of INLINE_SCRUB_PATTERNS) {
    re.lastIndex = 0;
    cleaned = cleaned.replace(re, () => {
      redactedCount += 1;
      return '[redacted]';
    });
  }

  const normalized = cleaned.replace(/\s+/g, ' ').trim();
  const clipped = normalized.length > maxLen ? `${normalized.slice(0, maxLen - 1)}…` : normalized;
  return { text: clipped, redactedCount, blocked: false };
}

export function buildCleanFeedbackNote(
  anchor: FeedbackAnchor,
  userNote = '',
): { markdown: string; mailtoHref: string; previewChip: string; snippet: ScrubResult } {
  const safeRoute = scrubTextFailClosed(anchor.route || '/', 80).text || '/';
  const safeSelector = scrubTextFailClosed(anchor.selector || 'body', 80).text || 'body';
  const snippet = scrubTextFailClosed(anchor.rawSnippet || '', 120);
  const note = scrubTextFailClosed(userNote || '', 400);

  const lines = [
    `### Page Feedback (${safeRoute})`,
    `- **Anchor:** \`${safeSelector}\` at (${anchor.xPct.toFixed(1)}%, ${anchor.yPct.toFixed(1)}%)`,
    snippet.text ? `- **Context:** ${snippet.text}` : '- **Context:** (visual area)',
    note.text ? `- **Note:** ${note.text}` : '- **Note:** (add your note here)',
    '- **Privacy:** Local-Only · Zero Tracking',
  ];
  const markdown = lines.join('\n');
  const subject = encodeURIComponent(`Site feedback on ${safeRoute}`);
  const body = encodeURIComponent(markdown);
  const mailtoHref = `mailto:${FEEDBACK_EMAIL}?subject=${subject}&body=${body}`;
  const previewChip = `${safeRoute} · ${safeSelector} (${anchor.xPct.toFixed(0)}%, ${anchor.yPct.toFixed(0)}%)`;
  return { markdown, mailtoHref, previewChip, snippet };
}
