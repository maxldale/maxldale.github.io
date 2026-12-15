import { MAX_ATOMIC_CHARS, MAX_WIDOW_WORD_CHARS, NBSP } from './glue.mjs';

const SKIP_TAGS = new Set([
  'code', 'pre', 'script', 'style', 'svg', 'math', 'kbd', 'samp', 'var', 'textarea',
]);
const OPAQUE_INLINE_TAGS = new Set(['sup', 'sub']);
const NESTED_BLOCK_TAGS = new Set([
  'p', 'ul', 'ol', 'blockquote', 'pre', 'div', 'table', 'aside', 'figure',
  'figcaption', 'section', 'article', 'header', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr',
]);

export function extractNodeText(node) {
  if (!node) return '';
  if (node.type === 'text') return node.value ?? '';
  if (!Array.isArray(node.children)) return '';
  let out = '';
  for (const child of node.children) out += extractNodeText(child);
  return out;
}

function pushOpaqueTokens(rawText, tokens) {
  const tokenRe = /([ \t\r\n]+)|([^ \t\r\n]+)/g;
  let m;
  while ((m = tokenRe.exec(rawText)) !== null) {
    if (m[1]) tokens.push({ kind: 'space', node: null, start: 0, end: 0 });
    else tokens.push({ kind: 'word', text: m[2] });
  }
}

function collectRunTokens(nodes, tokens) {
  const tokenRe = /([ \t\r\n]+)|([^ \t\r\n]+)/g;
  for (const node of nodes ?? []) {
    if (!node) continue;
    if (node.type === 'text') {
      const value = node.value ?? '';
      tokenRe.lastIndex = 0;
      let m;
      while ((m = tokenRe.exec(value)) !== null) {
        if (m[1]) {
          tokens.push({ kind: 'space', node, start: m.index, end: m.index + m[1].length });
        } else {
          tokens.push({ kind: 'word', text: m[2] });
        }
      }
      continue;
    }
    if (node.type !== 'element') continue;
    if (node.tagName === 'br' || NESTED_BLOCK_TAGS.has(node.tagName)) {
      tokens.push({ kind: 'break' });
      continue;
    }
    if (SKIP_TAGS.has(node.tagName) || OPAQUE_INLINE_TAGS.has(node.tagName)) {
      pushOpaqueTokens(extractNodeText(node), tokens);
      continue;
    }
    collectRunTokens(node.children, tokens);
  }
}

function glueSingleInlineRun(run) {
  const merged = [];
  for (const tok of run) {
    if (tok.kind === 'word' && merged.length > 0 && merged[merged.length - 1].kind === 'word') {
      merged[merged.length - 1].text += tok.text;
    } else {
      merged.push({ ...tok });
    }
  }
  while (merged.length > 0 && merged[merged.length - 1].kind === 'space') {
    merged.pop();
  }
  if (merged.length < 3) return false;
  const word1 = merged[merged.length - 3];
  const space = merged[merged.length - 2];
  const word2 = merged[merged.length - 1];
  if (word1.kind !== 'word' || space.kind !== 'space' || word2.kind !== 'word') return false;
  if (!space.node) return false;
  if (word2.text.includes(NBSP)) return false;
  if (word1.text.length > MAX_WIDOW_WORD_CHARS || word2.text.length > MAX_WIDOW_WORD_CHARS) {
    return false;
  }
  if (word1.text.includes(NBSP) && word1.text.length + 1 + word2.text.length > MAX_ATOMIC_CHARS) {
    return false;
  }
  const val = space.node.value;
  space.node.value = `${val.slice(0, space.start)}${NBSP}${val.slice(space.end)}`;
  return true;
}

export function applyWidowPass(blockNode) {
  const tokens = [];
  collectRunTokens(blockNode.children, tokens);
  let changed = false;
  let current = [];
  for (const tok of tokens) {
    if (tok.kind === 'break') {
      if (glueSingleInlineRun(current)) changed = true;
      current = [];
    } else {
      current.push(tok);
    }
  }
  if (glueSingleInlineRun(current)) changed = true;
  return changed;
}
