import { clamp01 } from '../audioMath';
import type { IndexedLine } from '../syncTypes';

export interface TunnelRun {
  start: number;
  end: number;
  lineCount: number;
}

const MERGE_GAP_SEC = 1.25;
const ATTACK_SEC = 0.45;
const RELEASE_SEC = 0.75;

export function indexTunnelRuns(lines: IndexedLine[]): TunnelRun[] {
  const runs: TunnelRun[] = [];
  for (const line of lines) {
    if (!line.viewportFx.includes('tunnelVision')) continue;
    const end = line.end ?? line.start + 3;
    const prev = runs[runs.length - 1];
    if (prev && line.start - prev.end <= MERGE_GAP_SEC) {
      prev.end = Math.max(prev.end, end);
      prev.lineCount += 1;
    } else {
      runs.push({ start: line.start, end, lineCount: 1 });
    }
  }
  return runs;
}

export function evaluateTunnelEnvelope(
  runs: readonly TunnelRun[],
  currentTime: number,
): { level: number; tightness: number } {
  let level = 0;
  let tightness = 0;

  for (const run of runs) {
    if (currentTime < run.start || currentTime > run.end + RELEASE_SEC) continue;
    const span = Math.max(0.5, run.end - run.start);
    let env: number;
    if (currentTime <= run.end) {
      env = clamp01((currentTime - run.start) / Math.min(ATTACK_SEC, span * 0.5));
    } else {
      const tailU = clamp01((currentTime - run.end) / RELEASE_SEC);
      env = 0.5 * (1 + Math.cos(Math.PI * tailU));
    }

    // Multi-line tunnel runs progressively tighten toward the climax
    const progress = clamp01((currentTime - run.start) / span);
    const runTight = run.lineCount > 1 ? 0.35 + 0.65 * Math.pow(progress, 0.85) : 0.65;
    if (env > level) {
      level = env;
      tightness = runTight;
    }
  }

  return { level, tightness };
}
