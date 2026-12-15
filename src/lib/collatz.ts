/* Exact BigInt Collatz chain calculator and stopping-time histogram engine. */

export interface CollatzChain {
  start: bigint;
  values: bigint[];
  steps: number;
  oddSteps: number;
  evenSteps: number;
  peak: bigint;
  glide: number;
  truncated: boolean;
}

export interface HistogramBin {
  minSteps: number;
  maxSteps: number;
  count: number;
}

export interface StoppingHistogram {
  limit: number;
  maxSteps: number;
  championN: number;
  bins: HistogramBin[];
}

export function parsePositiveBigInt(raw: string): bigint | null {
  const clean = String(raw ?? '').trim().replace(/[,\s_]+/g, '');
  if (!/^\d{1,60}$/.test(clean)) return null;
  const val = BigInt(clean);
  return val >= 1n ? val : null;
}

export function collatzStep(n: bigint): bigint {
  return n % 2n === 0n ? n / 2n : 3n * n + 1n;
}

export function formatCompactBigInt(n: bigint): string {
  const s = n.toString();
  return s.length <= 16 ? s : `${s.slice(0, 6)}…${s.slice(-4)} (${s.length} digits)`;
}

export function computeCollatzChain(start: bigint, maxSteps = 2000): CollatzChain {
  const cap = Math.max(1, Math.min(5000, Math.trunc(maxSteps)));
  const values: bigint[] = [start];
  let cur = start, peak = start, oddSteps = 0, evenSteps = 0, glide = 0;

  while (cur !== 1n && values.length - 1 < cap) {
    if (cur % 2n === 0n) { cur /= 2n; evenSteps += 1; }
    else { cur = 3n * cur + 1n; oddSteps += 1; }
    if (cur > peak) peak = cur;
    if (glide === 0 && cur < start) glide = values.length;
    values.push(cur);
  }
  return { start, values, steps: values.length - 1, oddSteps, evenSteps, peak, glide, truncated: cur !== 1n };
}

export function buildStoppingHistogram(rawLimit: number, rawBins = 12): StoppingHistogram {
  const limit = Math.max(10, Math.min(2000, Math.trunc(rawLimit || 250)));
  const binCount = Math.max(4, Math.min(20, Math.trunc(rawBins || 12)));
  const memo = new Map<number, number>([[1, 0]]);
  const times: number[] = new Array(limit);
  let maxSteps = 0, championN = 1;

  for (let n = 1; n <= limit; n += 1) {
    const trail: number[] = [];
    let cur = n;
    while (!memo.has(cur)) { trail.push(cur); cur = cur % 2 === 0 ? cur / 2 : 3 * cur + 1; }
    let dist = memo.get(cur) ?? 0;
    for (let i = trail.length - 1; i >= 0; i -= 1) { dist += 1; memo.set(trail[i], dist); }
    times[n - 1] = dist;
    if (dist > maxSteps) { maxSteps = dist; championN = n; }
  }

  const span = Math.max(1, Math.ceil((maxSteps + 1) / binCount));
  const bins: HistogramBin[] = Array.from({ length: binCount }, (_, idx) => ({
    minSteps: idx * span,
    maxSteps: (idx + 1) * span - 1,
    count: 0,
  }));
  for (const t of times) {
    const bucket = Math.min(binCount - 1, Math.floor(t / span));
    bins[bucket].count += 1;
  }
  return { limit, maxSteps, championN, bins: bins.filter((b, i) => i === 0 || b.minSteps <= maxSteps) };
}
