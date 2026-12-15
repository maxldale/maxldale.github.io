export const NBSP = '\u00A0';
export const MAX_ATOMIC_CHARS = 22;
export const MAX_WIDOW_WORD_CHARS = 16;
export const PUNCH_MAX_WORDS = 10;
export const PUNCH_MAX_CHARS = 68;

const COMPOUND_UNIT_RE =
  /\(\s*\$?\d[\d,]*(?:\.\d+)?[ \t\r\n]+(?:thousand|million|billion|trillion|quadrillion|percent|bps)\s*\)|\$?\d[\d,]*(?:\.\d+)?[ \t\r\n]+(?:thousand|million|billion|trillion|quadrillion|percent|bps)\b/gi;

export function normalizeWords(text) {
  return String(text ?? '')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function glueSupText(text) {
  return String(text ?? '').replace(/[ \t\r\n]+/g, NBSP);
}

export function splitCompoundFigures(text) {
  const input = String(text ?? '');
  COMPOUND_UNIT_RE.lastIndex = 0;
  const parts = [];
  let cursor = 0;
  let match;
  while ((match = COMPOUND_UNIT_RE.exec(input)) !== null) {
    const raw = match[0];
    const glued = raw.replace(/[ \t\r\n]+/g, NBSP);
    if (glued.length > MAX_ATOMIC_CHARS) continue;
    if (match.index > cursor) {
      parts.push({ value: input.slice(cursor, match.index), atomic: false });
    }
    parts.push({ value: glued, atomic: true });
    cursor = match.index + raw.length;
  }
  if (cursor < input.length) {
    parts.push({ value: input.slice(cursor), atomic: false });
  }
  return parts.length > 0 ? parts : [{ value: input, atomic: false }];
}

export function glueNonBreakingSpaces(text) {
  return splitCompoundFigures(text)
    .map((part) => part.value)
    .join('');
}

export function glueTrailingWidow(text) {
  const gluedUnits = glueNonBreakingSpaces(text);
  const tailMatch = gluedUnits.match(/([ \t\r\n]*)([^ \t\r\n]+)([ \t\r\n]+)([^ \t\r\n]+)([ \t\r\n]*)$/);
  if (!tailMatch) return gluedUnits;
  const [, , word1, , word2, trailing] = tailMatch;
  if (word2.includes(NBSP)) return gluedUnits;
  if (word1.length > MAX_WIDOW_WORD_CHARS || word2.length > MAX_WIDOW_WORD_CHARS) {
    return gluedUnits;
  }
  if (word1.includes(NBSP) && word1.length + 1 + word2.length > MAX_ATOMIC_CHARS) {
    return gluedUnits;
  }
  const splitIdx = tailMatch.index + tailMatch[1].length + word1.length;
  const head = gluedUnits.slice(0, splitIdx);
  return `${head}${NBSP}${word2}${trailing}`;
}

export function glueEditorialText(text) {
  return glueTrailingWidow(text);
}

export function isShortPunchText(text) {
  const norm = normalizeWords(text);
  if (!norm || norm.length > PUNCH_MAX_CHARS) return false;
  const words = norm.split(' ');
  return words.length >= 1 && words.length <= PUNCH_MAX_WORDS;
}
