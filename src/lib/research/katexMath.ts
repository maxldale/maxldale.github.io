import {
  CALIGRAPHIC_MAP,
  COMMAND_SYMBOLS,
  escapeMathHtml,
  readBracedGroup,
  readLatexCommand,
  skipMathWs,
  type MathCursor,
} from './katexSymbols.ts';

function parseAtom(st: MathCursor): string {
  skipMathWs(st);
  const ch = st.src[st.pos];
  if (!ch) return '';
  if (ch === '{') return `<mrow>${parseSequence(readBracedGroup(st))}</mrow>`;
  if (ch === '\\') {
    const cmd = readLatexCommand(st);
    if (cmd === '\\text') return `<mtext>${escapeMathHtml(readBracedGroup(st))}</mtext>`;
    if (cmd === '\\mathcal') {
      const sym = readBracedGroup(st).trim();
      return `<mi>${CALIGRAPHIC_MAP[sym] ?? escapeMathHtml(sym)}</mi>`;
    }
    if (cmd === '\\xrightarrow') {
      return `<mover><mo stretchy="true">→</mo><mrow>${parseSequence(readBracedGroup(st))}</mrow></mover>`;
    }
    if (cmd === '\\left' || cmd === '\\right') {
      skipMathWs(st);
      const delim = st.src[st.pos] ?? '';
      if (delim) st.pos += 1;
      return delim === '.' ? '' : `<mo>${escapeMathHtml(delim)}</mo>`;
    }
    if (cmd in COMMAND_SYMBOLS) {
      const sym = COMMAND_SYMBOLS[cmd];
      return /\s/.test(sym) ? `<mspace width="0.22em"/>` : `<mo>${escapeMathHtml(sym)}</mo>`;
    }
    return `<mi>${escapeMathHtml(cmd.slice(1))}</mi>`;
  }
  if (/[0-9]/.test(ch)) {
    const start = st.pos;
    while (st.pos < st.src.length && /[0-9.]/.test(st.src[st.pos])) st.pos += 1;
    return `<mn>${st.src.slice(start, st.pos)}</mn>`;
  }
  if (/[A-Za-z]/.test(ch)) {
    st.pos += 1;
    return `<mi>${ch}</mi>`;
  }
  st.pos += 1;
  return `<mo>${escapeMathHtml(ch)}</mo>`;
}

function parseTerm(st: MathCursor): string {
  const base = parseAtom(st);
  if (!base) return '';
  let sub: string | null = null;
  let sup: string | null = null;
  for (;;) {
    skipMathWs(st);
    const next = st.src[st.pos];
    if (next === '_' && sub === null) { st.pos += 1; sub = parseAtom(st); continue; }
    if (next === '^' && sup === null) { st.pos += 1; sup = parseAtom(st); continue; }
    break;
  }
  if (sub && sup) return `<msubsup>${base}${sub}${sup}</msubsup>`;
  if (sub) return `<msub>${base}${sub}</msub>`;
  if (sup) return `<msup>${base}${sup}</msup>`;
  return base;
}

function parseSequence(tex: string): string {
  const st: MathCursor = { src: tex.trim(), pos: 0 };
  const out: string[] = [];
  while (st.pos < st.src.length) {
    skipMathWs(st);
    if (st.pos >= st.src.length) break;
    if (st.src[st.pos] === '}') { st.pos += 1; break; }
    const term = parseTerm(st);
    if (term) out.push(term);
  }
  return out.join('');
}

export function compileLatexToMathMl(tex: string, displayMode = false): string {
  const clean = tex.trim();
  const aligned = clean.match(/^\\begin\{aligned\}([\s\S]*?)\\end\{aligned\}$/);
  const body = aligned
    ? `<mtable class="katex-aligned">${aligned[1].split(/\\\\/).map((row) => row.trim()).filter(Boolean).map((row) =>
        `<mtr>${row.split(/&+/).map((cell) => `<mtd>${parseSequence(cell)}</mtd>`).join('')}</mtr>`).join('')}</mtable>`
    : `<mrow>${parseSequence(clean)}</mrow>`;
  const attr = displayMode ? ' display="block"' : '';
  const math = `<span class="katex"><math xmlns="http://www.w3.org/1998/Math/MathML"${attr}><semantics>${body}<annotation encoding="application/x-tex">${escapeMathHtml(clean)}</annotation></semantics></math></span>`;
  return displayMode ? `<div class="katex-display">${math}</div>` : math;
}
