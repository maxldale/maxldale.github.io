export const CALIGRAPHIC_MAP: Record<string, string> = {
  A: '𝒜',
  C: '𝒞',
  O: '𝒪',
  S: '𝒮',
  V: '𝒱',
  X: '𝒳',
};

export const COMMAND_SYMBOLS: Record<string, string> = {
  '\\ll': '≪',
  '\\subset': '⊂',
  '\\in': '∈',
  '\\to': '→',
  '\\leadsto': '⇝',
  '\\circ': '∘',
  '\\times': '×',
  '\\rightharpoonup': '⇀',
  '\\dots': '…',
  '\\delta': 'δ',
  '\\mu': 'μ',
  '\\|': '‖',
  '\\{': '{',
  '\\}': '}',
  '\\,': '\u2009',
  '\\quad': '\u2003',
  '\\ ': '\u00A0',
};

export function escapeMathHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface MathCursor {
  src: string;
  pos: number;
}

export function skipMathWs(st: MathCursor): void {
  while (st.pos < st.src.length && /\s/.test(st.src[st.pos])) st.pos += 1;
}

export function readBracedGroup(st: MathCursor): string {
  skipMathWs(st);
  if (st.src[st.pos] !== '{') {
    const ch = st.src[st.pos] ?? '';
    st.pos += ch ? 1 : 0;
    return ch;
  }
  st.pos += 1;
  let depth = 1;
  const start = st.pos;
  while (st.pos < st.src.length && depth > 0) {
    const ch = st.src[st.pos];
    if (ch === '\\' && st.pos + 1 < st.src.length) { st.pos += 2; continue; }
    if (ch === '{') depth += 1;
    else if (ch === '}') depth -= 1;
    if (depth > 0) st.pos += 1;
  }
  const inner = st.src.slice(start, st.pos);
  if (st.src[st.pos] === '}') st.pos += 1;
  return inner;
}

export function readLatexCommand(st: MathCursor): string {
  const start = st.pos;
  st.pos += 1;
  if (st.pos >= st.src.length) return '\\';
  if (!/[A-Za-z]/.test(st.src[st.pos])) {
    st.pos += 1;
    return st.src.slice(start, st.pos);
  }
  while (st.pos < st.src.length && /[A-Za-z]/.test(st.src[st.pos])) st.pos += 1;
  return st.src.slice(start, st.pos);
}
