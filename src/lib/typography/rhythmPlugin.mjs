import { glueSupText, isShortPunchText, normalizeWords, splitCompoundFigures } from './glue.mjs';
import { addClass, isAtomicElement, toPlainHast } from './hastUtils.mjs';
import { applyWidowPass, extractNodeText } from './widowPass.mjs';

const SKIP_TAGS = new Set([
  'code', 'pre', 'script', 'style', 'svg', 'math', 'kbd', 'samp', 'var', 'textarea',
]);
const BLOCK_SUB_TAGS = new Set(['li', 'blockquote', 'pre', 'aside', 'td', 'th']);
const WIDOW_BLOCK_TAGS = new Set(['p', 'li', 'blockquote', 'figcaption']);

function transformText(node, state) {
  if (state.inSkipped) return { nodes: [node], changed: false };
  if (state.inSup) {
    const nextVal = glueSupText(node.value ?? '');
    if (nextVal === node.value) return { nodes: [node], changed: false };
    return { nodes: [{ type: 'text', value: nextVal }], changed: true };
  }
  const parts = splitCompoundFigures(node.value ?? '');
  if (!parts.some((part) => part.atomic)) return { nodes: [node], changed: false };
  if (state.inAtomic) {
    return { nodes: [{ type: 'text', value: parts.map((p) => p.value).join('') }], changed: true };
  }
  const out = parts.map((part) =>
    part.atomic
      ? {
          type: 'element',
          tagName: 'span',
          properties: { className: ['no-split'] },
          children: [{ type: 'text', value: part.value }],
        }
      : { type: 'text', value: part.value },
  );
  return { nodes: out, changed: true };
}

function transformElement(el, state) {
  if (SKIP_TAGS.has(el.tagName)) return false;
  let changed = false;
  const childState = {
    inSkipped: state.inSkipped,
    inAtomic: state.inAtomic || isAtomicElement(el),
    inSup: state.inSup || el.tagName === 'sup' || el.tagName === 'sub',
    inBlockSub: state.inBlockSub || BLOCK_SUB_TAGS.has(el.tagName),
  };
  const nextChildren = [];
  for (const child of el.children ?? []) {
    if (child.type === 'text') {
      const res = transformText(child, childState);
      if (res.changed) changed = true;
      nextChildren.push(...res.nodes);
    } else if (child.type === 'element') {
      if (transformElement(child, childState)) changed = true;
      nextChildren.push(child);
    } else {
      nextChildren.push(child);
    }
  }
  el.children = nextChildren;
  if (el.tagName === 'sup' && normalizeWords(extractNodeText(el)).includes(' ')) {
    if (addClass(el, 'no-split')) changed = true;
  }
  if (WIDOW_BLOCK_TAGS.has(el.tagName) && applyWidowPass(el)) changed = true;
  if (el.tagName === 'p' && !state.inBlockSub && isShortPunchText(extractNodeText(el))) {
    if (addClass(el, 'prose-punch')) changed = true;
  }
  return changed;
}

export function transformHastTree(root) {
  const state = { inSkipped: false, inAtomic: false, inSup: false, inBlockSub: false };
  for (const child of root?.children ?? []) {
    if (child?.type === 'element') transformElement(child, state);
  }
  return root;
}

export function rehypeEditorialRhythm() {
  return (tree) => transformHastTree(tree);
}

export function satteriEditorialRhythm() {
  const base = { inSkipped: false, inAtomic: false, inSup: false, inBlockSub: false };
  return {
    name: 'editorial-rhythm',
    before(root, ctx) {
      for (const child of root.children ?? []) {
        if (child.type !== 'element') continue;
        const plain = toPlainHast(child);
        if (transformElement(plain, base)) ctx.replaceNode(child, plain);
      }
    },
  };
}
