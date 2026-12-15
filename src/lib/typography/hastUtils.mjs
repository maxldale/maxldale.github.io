export function getClassList(props = {}) {
  const raw = props.className ?? props.class;
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string') return raw.split(/\s+/).filter(Boolean);
  return [];
}

export function addClass(el, token) {
  el.properties = el.properties ?? {};
  const list = getClassList(el.properties);
  if (list.includes(token)) return false;
  el.properties.className = [...list, token];
  delete el.properties.class;
  return true;
}

export function isAtomicElement(el) {
  const props = el.properties ?? {};
  if ('dataAtomic' in props || 'data-atomic' in props) return true;
  const classes = getClassList(props);
  return classes.includes('no-split') || classes.includes('atomic');
}

export function toPlainHast(node) {
  if (!node || typeof node !== 'object') return node;
  if (node.type === 'text' || node.type === 'raw' || node.type === 'comment') {
    return { type: node.type, value: String(node.value ?? '') };
  }
  if (node.type === 'element') {
    const props = {};
    for (const [k, v] of Object.entries(node.properties ?? {})) {
      props[k] = Array.isArray(v) ? [...v] : v;
    }
    return {
      type: 'element',
      tagName: node.tagName,
      properties: props,
      children: (node.children ?? []).map(toPlainHast),
    };
  }
  if (node.type === 'root') {
    return { type: 'root', children: (node.children ?? []).map(toPlainHast) };
  }
  return { ...node };
}
