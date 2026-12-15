export interface DiffLine {
  kind: 'context' | 'del' | 'ins';
  text: string;
  oldLine?: number;
  newLine?: number;
}

export interface DiffHunk {
  id: string;
  section: string;
  oldStart: number;
  newStart: number;
  lines: DiffLine[];
}

export interface LinearDraftDiff {
  fromLabel: string;
  toLabel: string;
  addedCount: number;
  removedCount: number;
  hunks: DiffHunk[];
}

function lcsOps(a: readonly string[], b: readonly string[]): DiffLine[] {
  const n = a.length;
  const m = b.length;
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      ops.push({ kind: 'context', text: a[i], oldLine: i + 1, newLine: j + 1 });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ kind: 'del', text: a[i], oldLine: i + 1 });
      i += 1;
    } else {
      ops.push({ kind: 'ins', text: b[j], newLine: j + 1 });
      j += 1;
    }
  }
  while (i < n) { ops.push({ kind: 'del', text: a[i], oldLine: i + 1 }); i += 1; }
  while (j < m) { ops.push({ kind: 'ins', text: b[j], newLine: j + 1 }); j += 1; }
  return ops;
}

export function buildLinearDiff(
  fromLabel: string,
  toLabel: string,
  fromMd: string,
  toMd: string,
  contextLines = 1,
): LinearDraftDiff {
  const a = fromMd.replace(/\r\n/g, '\n').split('\n');
  const b = toMd.replace(/\r\n/g, '\n').split('\n');
  const ops = lcsOps(a, b);
  const headings = new Map<number, string>();
  let curHeading = 'Document Header';
  ops.forEach((op, idx) => {
    const h = op.text.match(/^#{1,3}\s+(.+)$/);
    if (h && op.kind !== 'del') curHeading = h[1];
    headings.set(idx, curHeading);
  });

  const keep = new Uint8Array(ops.length);
  let addedCount = 0;
  let removedCount = 0;
  ops.forEach((op, idx) => {
    if (op.kind === 'context') return;
    if (op.kind === 'ins') addedCount += 1;
    else removedCount += 1;
    for (let k = Math.max(0, idx - contextLines); k <= Math.min(ops.length - 1, idx + contextLines); k += 1) {
      keep[k] = 1;
    }
  });

  const hunks: DiffHunk[] = [];
  let idx = 0;
  while (idx < ops.length) {
    if (!keep[idx]) { idx += 1; continue; }
    const startIdx = idx;
    const chunk: DiffLine[] = [];
    while (idx < ops.length && keep[idx]) { chunk.push(ops[idx]); idx += 1; }
    const firstOld = chunk.find((l) => l.oldLine !== undefined)?.oldLine ?? 1;
    const firstNew = chunk.find((l) => l.newLine !== undefined)?.newLine ?? 1;
    hunks.push({
      id: `${fromLabel}-${toLabel}-hunk-${hunks.length + 1}`,
      section: headings.get(startIdx) ?? 'Document Header',
      oldStart: firstOld,
      newStart: firstNew,
      lines: chunk,
    });
  }
  return { fromLabel, toLabel, addedCount, removedCount, hunks };
}
