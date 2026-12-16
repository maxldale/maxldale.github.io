export type EpochId = 'foundations' | 'systems' | 'studio';

export interface ConstellationEpoch { id: EpochId; label: string; years: string; x: number; }
export interface ConstellationNode {
  id: string; title: string; discipline: string; epoch: EpochId; x: number; y: number;
  summary: string; actionKind: 'modal' | 'route'; modalId?: number; href?: string;
}
export interface ConstellationEdge { id: string; from: string; to: string; threadStory: string; }

export const VIEWBOX = { width: 820, height: 340 } as const;

export const CONSTELLATION_EPOCHS: readonly ConstellationEpoch[] = [
  { id: 'foundations', label: 'Foundations', years: '2017–2020', x: 135 },
  { id: 'systems', label: 'Concurrency & Systems', years: '2020–2025', x: 410 },
  { id: 'studio', label: 'Founding Studio', years: '2026+', x: 675 },
];

export const CONSTELLATION_NODES: readonly ConstellationNode[] = [
  { id: 'dottap', title: 'DotTap', discipline: 'Mobile Play', epoch: 'foundations', x: 122, y: 84, actionKind: 'modal', modalId: 1, summary: 'Early Android timing game exploring touch precision and responsive feedback.' },
  { id: 'newsvis', title: 'NewsVis', discipline: 'TF-IDF Ranking', epoch: 'foundations', x: 166, y: 170, actionKind: 'modal', modalId: 2, summary: 'Java hackathon pipeline cleaning and ranking live article streams.' },
  { id: 'hindsight', title: 'Hindsight is 2020', discipline: 'Path Puzzle', epoch: 'foundations', x: 126, y: 256, actionKind: 'modal', modalId: 4, summary: 'TypeScript puzzle tracing hidden routes from sparse directional clues.' },
  { id: 'core', title: 'CORe', discipline: 'Scala Actor Engine', epoch: 'systems', x: 390, y: 84, actionKind: 'modal', modalId: 3, summary: 'Akka actor concurrency prototype keeping frame updates predictable.' },
  { id: 'collatz', title: 'Collatz Explorer', discipline: 'BigInt Dynamics', epoch: 'systems', x: 428, y: 170, actionKind: 'route', href: '/demos/collatz', summary: 'Exact-BigInt Collatz chain calculator and reverse-tree visualizer.' },
  { id: 'manifolds', title: 'State Manifolds', discipline: 'Deterministic Research', epoch: 'systems', x: 396, y: 256, actionKind: 'route', href: '/research/deterministic-valid-state-manifolds/', summary: 'Deterministic valid-state machines and zero-drift control research.' },
  { id: 'athousandcarets', title: 'aThousandCarets', discipline: 'Craft Software Studio', epoch: 'studio', x: 675, y: 170, actionKind: 'modal', modalId: 0, href: 'https://athousandcarets.com', summary: 'Software studio carrying deterministic systems craft into durable tools.' },
];

export const CONSTELLATION_EDGES: readonly ConstellationEdge[] = [
  { id: 'dottap-hindsight', from: 'dottap', to: 'hindsight', threadStory: 'DotTap → Hindsight is 2020 · Interactive timing & visual restraint' },
  { id: 'newsvis-manifolds', from: 'newsvis', to: 'manifolds', threadStory: 'NewsVis → State Manifolds · Deterministic filtering & structured state' },
  { id: 'core-manifolds', from: 'core', to: 'manifolds', threadStory: 'CORe → State Manifolds · Actor concurrency → branchless determinism' },
  { id: 'collatz-studio', from: 'collatz', to: 'athousandcarets', threadStory: 'Collatz Explorer → aThousandCarets · Deterministic math visualization' },
  { id: 'manifolds-studio', from: 'manifolds', to: 'athousandcarets', threadStory: 'State Manifolds → aThousandCarets · Zero-drift engineering discipline' },
  { id: 'hindsight-studio', from: 'hindsight', to: 'athousandcarets', threadStory: 'Hindsight is 2020 → aThousandCarets · Human-scale craft' },
];

export function nodeById(id: string): ConstellationNode | undefined {
  return CONSTELLATION_NODES.find((node) => node.id === id);
}

export function edgePath(a: { x: number; y: number }, b: { x: number; y: number }): string {
  const mx = Math.round(((a.x + b.x) / 2) * 10) / 10;
  return `M ${a.x} ${a.y} C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x} ${b.y}`;
}

export function lineageForNode(rootId: string): { nodes: Set<string>; edges: Set<string>; story: string } {
  const nodes = new Set<string>([rootId]), edges = new Set<string>();
  const walk = (start: string, dir: 'up' | 'down') => {
    const queue = [start];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const edge of CONSTELLATION_EDGES) {
        if (dir === 'up' && edge.to === cur) { edges.add(edge.id); if (!nodes.has(edge.from)) { nodes.add(edge.from); queue.push(edge.from); } }
        if (dir === 'down' && edge.from === cur) { edges.add(edge.id); if (!nodes.has(edge.to)) { nodes.add(edge.to); queue.push(edge.to); } }
      }
    }
  };
  walk(rootId, 'up'); walk(rootId, 'down');
  const firstEdge = CONSTELLATION_EDGES.find((e) => e.from === rootId || e.to === rootId);
  return { nodes, edges, story: firstEdge?.threadStory ?? nodeById(rootId)?.summary ?? '' };
}
