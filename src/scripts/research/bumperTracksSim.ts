// Bumper Cars & Tracks: pure, deterministic simulation (no DOM, no randomness).
export const TIERS = [3, 4, 6, 8, 12] as const;
export const DEFAULT_TIER = 8;
export type Mode = 'bumper' | 'tracks';
export interface Car { x: number; y: number; vx: number; vy: number }
export interface Spark { x: number; y: number; t: number }
export interface Sim {
  mode: Mode; tier: number; steps: number; collisions: number; invalidStates: number;
  faults: number; deflected: number; base: number; si: number; cars: Car[]; sparks: Spark[]; note: string;
}
export const ARENA = { w: 400, h: 240, r: 10, cx: 200, cy: 120, rx: 150, ry: 80 };
const SPEED = 0.07, LAP_PER_MS = 0.00006, SPARK_MS = 300, SPARKS = 12;
const loopAt = (u: number) => ({ x: ARENA.cx + ARENA.rx * Math.cos(2 * Math.PI * u), y: ARENA.cy + ARENA.ry * Math.sin(2 * Math.PI * u) });
const goodTier = (t: number) => ((TIERS as readonly number[]).includes(t) ? t : DEFAULT_TIER);
// On the rail a car's velocity is just its heading (tangent); position comes from the slot.
const rail = (u: number): Car => ({ ...loopAt(u), vx: -ARENA.rx * Math.sin(2 * Math.PI * u), vy: ARENA.ry * Math.cos(2 * Math.PI * u) });
const copy = (s: Sim): Sim => ({ ...s, cars: s.cars.map((c) => ({ ...c })), sparks: s.sparks.map((p) => ({ ...p })) });

export function resetSim(mode: Mode = 'tracks', tier: number = DEFAULT_TIER): Sim {
  const n = goodTier(tier);
  const cars = Array.from({ length: n }, (_, i) => {
    const a = i * 2.39996;
    if (mode === 'tracks') return rail(i / n);
    return { x: 40 + ((i * 97) % 320), y: 40 + ((i * 53) % 160), vx: SPEED * Math.cos(a), vy: SPEED * Math.sin(a) };
  });
  const note = mode === 'tracks' ? 'Tracks: every car has its own slot on the rail.' : 'Bumper cars: open floor, anything can happen.';
  return { mode, tier: n, steps: 0, collisions: 0, invalidStates: 0, faults: 0, deflected: 0, base: 0, si: 0, cars, sparks: Array.from({ length: SPARKS }, () => ({ x: 0, y: 0, t: 0 })), note };
}
export const createSim = (mode: Mode = 'tracks', tier: number = DEFAULT_TIER): Sim => resetSim(mode, tier);
export const setMode = (s: Sim, mode: Mode): Sim => resetSim(mode, s.tier);
export const setTier = (s: Sim, tier: number): Sim => resetSim(s.mode, tier);

function spark(s: Sim, x: number, y: number): void { s.sparks[s.si % SPARKS] = { x, y, t: SPARK_MS }; s.si += 1; }
function hitWalls(s: Sim, c: Car): void {
  const { w, h, r } = ARENA;
  if (c.x < r) { c.x = r; c.vx = Math.abs(c.vx); } else if (c.x > w - r) { c.x = w - r; c.vx = -Math.abs(c.vx); } else if (c.y < r) { c.y = r; c.vy = Math.abs(c.vy); } else if (c.y > h - r) { c.y = h - r; c.vy = -Math.abs(c.vy); } else return;
  s.collisions += 1; spark(s, c.x, c.y);
}
function hitCars(s: Sim): void {
  const min = 2 * ARENA.r;
  for (let i = 0; i < s.cars.length; i++) for (let j = i + 1; j < s.cars.length; j++) {
    const a = s.cars[i], b = s.cars[j];
    let dx = b.x - a.x, dy = b.y - a.y; const d = Math.hypot(dx, dy);
    if (d >= min) continue;
    if (d === 0) dx = 1; else { dx /= d; dy /= d; }
    const rel = (b.vx - a.vx) * dx + (b.vy - a.vy) * dy;
    a.vx += rel * dx; a.vy += rel * dy; b.vx -= rel * dx; b.vy -= rel * dy;
    const push = (min - d) / 2 + 0.5;
    a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push;
    s.collisions += 1; s.invalidStates += 1; spark(s, (a.x + b.x) / 2, (a.y + b.y) / 2);
  }
}
export function stepSim(state: Sim, dtMs: number = 16.7): Sim {
  const s = copy(state), d = Math.min(50, Math.max(0, dtMs));
  s.steps += 1; s.sparks.forEach((p) => { p.t = Math.max(0, p.t - d); });
  if (s.mode === 'tracks') {
    s.base = (s.base + LAP_PER_MS * d) % 1;
    s.cars.forEach((c, i) => Object.assign(c, rail((s.base + i / s.tier) % 1)));
    return s;
  }
  s.cars.forEach((c) => { c.x += c.vx * d; c.y += c.vy * d; hitWalls(s, c); });
  hitCars(s);
  return s;
}
export function injectFault(state: Sim): Sim {
  const s = copy(state); s.faults += 1;
  if (s.mode === 'tracks') { s.deflected += 1; s.note = 'Bad input deflected at the rail. No contact, no invalid state.'; return s; }
  const a = s.cars[s.faults % s.tier], b = s.cars[(s.faults + 1) % s.tier];
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  a.vx = (5 * SPEED * (b.x - a.x)) / d; a.vy = (5 * SPEED * (b.y - a.y)) / d;
  s.collisions += 1; s.invalidStates += 1; spark(s, (a.x + b.x) / 2, (a.y + b.y) / 2);
  s.note = 'Bad input in the open arena: a car is thrown into its neighbour.';
  return s;
}
