import { DEFAULT_TIER, injectFault, resetSim, setMode, setTier, stepSim, type Mode, type Sim } from './bumperTracksSim.ts';

const STEP_MS = 120;
const $ = (root: ParentNode, sel: string) => Array.from(root.querySelectorAll<HTMLElement>(sel));

export function initBumperTracks(doc: Document = document, win: Window | undefined = typeof window === 'undefined' ? undefined : window): void {
  const root = doc.querySelector<HTMLElement>('[data-bt-root]');
  if (!root || root.dataset.btReady === '1') return;
  root.dataset.btReady = '1';
  const ac = new AbortController(), on = { signal: ac.signal };
  const reduced = Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  const cars = $(root, '[data-bt-car]'), sparks = $(root, '[data-bt-spark]'), out = (k: string) => root.querySelector<HTMLElement>(`[data-bt-out="${k}"]`);
  const status = root.querySelector<HTMLElement>('[data-bt-status]'), playBtn = root.querySelector<HTMLElement>('[data-bt-play]');
  let sim: Sim = resetSim('tracks', DEFAULT_TIER), playing = false, raf = 0, last = 0, resumeOnShow = false;
  const say = (t: string) => { if (status) status.textContent = t; };
  const draw = () => {
    root.setAttribute('data-mode', sim.mode);
    cars.forEach((g, i) => {
      const c = sim.cars[i];
      g.setAttribute('visibility', c ? 'visible' : 'hidden');
      if (c) g.setAttribute('transform', `translate(${c.x.toFixed(1)} ${c.y.toFixed(1)}) rotate(${((Math.atan2(c.vy, c.vx) * 180) / Math.PI).toFixed(0)})`);
    });
    sparks.forEach((el, i) => { const p = sim.sparks[i]; el.setAttribute('cx', p.x.toFixed(1)); el.setAttribute('cy', p.y.toFixed(1)); el.setAttribute('opacity', (p.t / 300).toFixed(2)); });
    for (const [k, v] of [['steps', sim.steps], ['collisions', sim.collisions], ['invalid', sim.invalidStates]] as const) { const n = out(k); if (n) n.textContent = String(v); }
    $(root, '[data-bt-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.btMode === sim.mode)));
    $(root, '[data-bt-tier]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.btTier) === sim.tier)));
    if (playBtn) { playBtn.setAttribute('aria-pressed', String(playing)); playBtn.textContent = playing ? 'Pause' : 'Play'; }
  };
  const frame = (ts: number) => {
    if (!playing) return;
    sim = stepSim(sim, last ? ts - last : 16.7); last = ts; draw();
    raf = win?.requestAnimationFrame(frame) ?? 0;
  };
  const setPlay = (v: boolean) => {
    playing = v && !reduced && Boolean(win?.requestAnimationFrame); last = 0;
    win?.cancelAnimationFrame?.(raf); if (playing) raf = win!.requestAnimationFrame(frame);
    draw();
  };
  const act = (sel: string, fn: () => void) => root.querySelector(sel)?.addEventListener('click', fn, on);
  $(root, '[data-bt-mode]').forEach((b) => b.addEventListener('click', () => { sim = setMode(sim, b.dataset.btMode as Mode); say(sim.note); draw(); }, on));
  $(root, '[data-bt-tier]').forEach((b) => b.addEventListener('click', () => { sim = setTier(sim, Number(b.dataset.btTier)); say(`${sim.tier} cars on the floor.`); draw(); }, on));
  act('[data-bt-step]', () => { sim = stepSim(sim, STEP_MS); draw(); });
  act('[data-bt-fault]', () => { sim = injectFault(sim); say(sim.note); draw(); });
  act('[data-bt-play]', () => { setPlay(!playing); say(playing ? 'Playing.' : 'Paused.'); });
  act('[data-bt-reset]', () => { sim = resetSim(sim.mode, sim.tier); say('Reset.'); draw(); });
  doc.addEventListener('visibilitychange', () => { if (doc.hidden && playing) { playing = false; win?.cancelAnimationFrame?.(raf); resumeOnShow = true; } else if (!doc.hidden && resumeOnShow) { resumeOnShow = false; setPlay(true); } }, on);
  doc.addEventListener('astro:before-swap', () => { playing = false; win?.cancelAnimationFrame?.(raf); ac.abort(); delete root.dataset.btReady; }, { once: true });
  if (reduced && playBtn) { playBtn.setAttribute('disabled', ''); say('Motion is reduced: use Step to move the cars.'); }
  draw(); setPlay(true);
}
