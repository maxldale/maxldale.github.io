import {
  normalizeRoute, scrubReplyToFailClosed, scrubTextFailClosed, stripForbiddenChars, type FeedbackAnchor,
} from './redact.ts';

export type FeedbackSite = 'maxldale' | '008' | '000' | '003' | '111';
export interface FeedbackPayload {
  site: FeedbackSite; route: string; context_chip: string; snippet: string; note: string; reply_to: string; hp_field: string;
}
export interface PayloadBuildResult {
  ok: boolean; reason?: 'empty_note' | 'blocked' | 'too_large'; message?: string; payload?: FeedbackPayload; body?: string;
}
export interface SubmitOutcome {
  ok: boolean; kind: 'sent' | 'rate_limited' | 'too_large' | 'bad_request' | 'unavailable' | 'timeout'; message: string;
}

export const FEEDBACK_ENDPOINT = 'https://feedback.athousandcarets.com/v1/submit';
export const PUBLIC_FEEDBACK_RELAY_ENABLED = false;
export const FEEDBACK_TIMEOUT_MS = 6000;
export const MAX_PAYLOAD_BYTES = 2048;
export const PRIVACY_NOTICE =
  "No email required · No tracking cookies · Private 30-day retention · Please don't include sensitive personal info.";

export function utf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text).length;
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) { bytes += 4; i += 1; }
    else bytes += 3;
  }
  return bytes;
}

/** Validates flat 7-key submission and enforces the 2KB UTF-8 byte ceiling. */
export function buildSubmissionPayload(input: {
  site: FeedbackSite; anchor: FeedbackAnchor; chipText?: string; rawNote: string; replyTo?: string; replyOpen?: boolean; hpField?: string;
}): PayloadBuildResult {
  const route = normalizeRoute(input.anchor.route || '/');
  const chipSrc = input.chipText || `${route} · ${input.anchor.selector || 'body'} (${input.anchor.xPct.toFixed(0)}%, ${input.anchor.yPct.toFixed(0)}%)`;
  const chip = scrubTextFailClosed(chipSrc, 64, false);
  const snippet = scrubTextFailClosed(input.anchor.rawSnippet || '', 280, false);
  const note = scrubTextFailClosed(stripForbiddenChars(input.rawNote), 1000, false);
  const reply = scrubReplyToFailClosed(input.replyOpen ? (input.replyTo ?? '') : '', 120);
  if (chip.blocked || snippet.blocked || note.blocked || reply.blocked) {
    return { ok: false, reason: 'blocked', message: 'Sensitive token pattern detected — edit or remove it before copying or sending.' };
  }
  if (note.text.trim().length < 1) {
    return { ok: false, reason: 'empty_note', message: 'Please add a brief note before sending, or use Copy Clean Note.' };
  }
  const payload: FeedbackPayload = {
    site: input.site, route, context_chip: chip.text, snippet: snippet.text, note: note.text,
    reply_to: reply.text, hp_field: stripForbiddenChars(input.hpField ?? ''),
  };
  const body = JSON.stringify(payload);
  if (utf8ByteLength(body) > MAX_PAYLOAD_BYTES) {
    return { ok: false, reason: 'too_large', message: 'Your note exceeds the 2KB direct-send limit — please shorten it or click Copy Clean Note.' };
  }
  return { ok: true, payload, body };
}

export async function submitFeedback(
  body: string,
  opts: { fetchImpl?: typeof fetch; timeoutMs?: number; endpoint?: string; signal?: AbortSignal } = {},
): Promise<SubmitOutcome> {
  const fetchFn = opts.fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined);
  if (!fetchFn) return { ok: false, kind: 'unavailable', message: 'Feedback relay unavailable right now — your draft is safe. Retry or click Copy Clean Note.' };
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  if (ctrl && opts.signal) opts.signal.addEventListener('abort', () => ctrl.abort(), { once: true });
  const timer = ctrl ? globalThis.setTimeout(() => ctrl.abort(), opts.timeoutMs ?? FEEDBACK_TIMEOUT_MS) : 0;
  try {
    const res = await fetchFn(opts.endpoint ?? FEEDBACK_ENDPOINT, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body, ...(ctrl ? { signal: ctrl.signal } : {}),
    });
    if (res.status === 202 || res.ok) return { ok: true, kind: 'sent', message: 'Feedback sent — thank you!' };
    if (res.status === 429) return { ok: false, kind: 'rate_limited', message: 'Too many quick sends — please wait a moment or click Copy Clean Note.' };
    if (res.status === 413) return { ok: false, kind: 'too_large', message: 'Feedback exceeds the size limit — shorten your note or click Copy Clean Note.' };
    if (res.status === 400 || res.status === 415) return { ok: false, kind: 'bad_request', message: 'Could not verify message format — please edit your note or click Copy Clean Note.' };
    return { ok: false, kind: 'unavailable', message: 'Feedback relay unavailable right now — your draft is safe. Retry or click Copy Clean Note.' };
  } catch (err) {
    const isAbort = Boolean(err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError');
    return isAbort
      ? { ok: false, kind: 'timeout', message: 'Sending timed out — your draft is safe. Retry or click Copy Clean Note.' }
      : { ok: false, kind: 'unavailable', message: 'Feedback relay unavailable right now — your draft is safe. Retry or click Copy Clean Note.' };
  } finally {
    if (timer) globalThis.clearTimeout(timer);
  }
}
