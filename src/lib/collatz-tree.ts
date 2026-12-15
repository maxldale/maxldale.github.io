/* Exact BigInt Collatz reverse predecessor tree builder and deterministic SVG layout. */

export interface ReverseTreeNode {
  id: string;
  value: bigint;
  label: string;
  depth: number;
  x: number;
  y: number;
  parentId: string | null;
  branch: 'root' | 'even' | 'odd';
}

export interface ReverseTreeEdge {
  fromId: string;
  toId: string;
  branch: 'even' | 'odd';
}

export interface ReverseTree {
  maxDepth: number;
  width: number;
  height: number;
  nodes: ReverseTreeNode[];
  edges: ReverseTreeEdge[];
}

export function buildReverseTree(rawDepth = 6, maxNodes = 160): ReverseTree {
  const maxDepth = Math.max(2, Math.min(9, Math.trunc(rawDepth || 6)));
  const width = 760, rowGap = 62, padX = 36, padY = 36;
  const height = padY * 2 + maxDepth * rowGap;
  const rawNodes: Array<{ id: string; value: bigint; depth: number; parentId: string | null; branch: 'root' | 'even' | 'odd' }> = [
    { id: '1', value: 1n, depth: 0, parentId: null, branch: 'root' },
  ];
  const edges: ReverseTreeEdge[] = [];
  const seen = new Set<string>(['1']);
  const byDepth: number[][] = Array.from({ length: maxDepth + 1 }, () => []);
  byDepth[0].push(0);

  for (let i = 0; i < rawNodes.length && rawNodes.length < maxNodes; i += 1) {
    const parent = rawNodes[i];
    if (parent.depth >= maxDepth) continue;
    const candidates: Array<{ value: bigint; branch: 'even' | 'odd' }> = [{ value: parent.value * 2n, branch: 'even' }];
    if (parent.value > 4n && (parent.value - 1n) % 3n === 0n) {
      const odd = (parent.value - 1n) / 3n;
      if (odd > 1n && odd % 2n === 1n) candidates.push({ value: odd, branch: 'odd' });
    }
    for (const cand of candidates) {
      const id = cand.value.toString();
      if (seen.has(id) || rawNodes.length >= maxNodes) continue;
      seen.add(id);
      const idx = rawNodes.length;
      rawNodes.push({ id, value: cand.value, depth: parent.depth + 1, parentId: parent.id, branch: cand.branch });
      byDepth[parent.depth + 1].push(idx);
      edges.push({ fromId: parent.id, toId: id, branch: cand.branch });
    }
  }

  const nodes: ReverseTreeNode[] = rawNodes.map((n, rawIdx) => {
    const layer = byDepth[n.depth];
    const pos = layer.indexOf(rawIdx);
    const stepX = (width - padX * 2) / (layer.length + 1);
    return { ...n, label: n.id, x: Math.round(padX + stepX * (pos + 1)), y: height - padY - n.depth * rowGap };
  });
  return { maxDepth, width, height, nodes, edges };
}
