import { clamp01 } from './audioMath';
import type { IndexedGroupEl, IndexedLine, IndexedWord, WordVisualState } from './syncTypes';

function syncCssVar(el: HTMLElement, prop: string, prev: string, next: string): string {
  if (prev === next) return prev;
  if (next) el.style.setProperty(prop, next);
  else el.style.removeProperty(prop);
  return next;
}

export function clearGroupVisuals(group: IndexedGroupEl): void {
  if (group.lastState !== '') {
    group.el.removeAttribute('data-group-state');
    group.lastState = '';
  }
  group.lastGlow = syncCssVar(group.el, '--group-glow', group.lastGlow, '');
  group.lastProgress = syncCssVar(group.el, '--group-progress', group.lastProgress, '');
}

export function applyGroupVisuals(
  group: IndexedGroupEl,
  state: string,
  glow: number,
  progress: number,
): void {
  if (!state) {
    clearGroupVisuals(group);
    return;
  }
  if (group.lastState !== state) {
    group.el.dataset.groupState = state;
    group.lastState = state;
  }
  const glowStr = glow > 0.005 ? glow.toFixed(2) : '';
  group.lastGlow = syncCssVar(group.el, '--group-glow', group.lastGlow, glowStr);
  const progStr = `${Math.round(clamp01(progress) * 100)}%`;
  group.lastProgress = syncCssVar(group.el, '--group-progress', group.lastProgress, progStr);
}

export function clearWordVisuals(word: IndexedWord): void {
  if (word.lastState !== '') {
    word.el.removeAttribute('data-state');
    word.lastState = '';
  }
  if (word.lastMotion !== '') {
    word.el.removeAttribute('data-motion');
    word.lastMotion = '';
  }
  word.lastGlow = syncCssVar(word.el, '--word-glow', word.lastGlow, '');
  word.lastProgress = syncCssVar(word.el, '--word-progress', word.lastProgress, '');
  word.lastPunch = syncCssVar(word.el, '--word-punch', word.lastPunch, '');
}

export function applyWordVisuals(
  word: IndexedWord,
  state: WordVisualState,
  glow: number,
  progress: number,
  punch = 0,
): void {
  if (state === 'upcoming') {
    clearWordVisuals(word);
    return;
  }
  if (word.lastState !== state) {
    word.el.dataset.state = state;
    word.lastState = state;
  }
  if (word.lastMotion !== word.motion) {
    word.el.dataset.motion = word.motion;
    word.lastMotion = word.motion;
  }
  const glowStr = glow > 0.005 ? glow.toFixed(2) : '';
  word.lastGlow = syncCssVar(word.el, '--word-glow', word.lastGlow, glowStr);

  const progressStr =
    state === 'active' || state === 'lingering'
      ? `${Math.round(16 + clamp01(progress) * 100)}%`
      : '';
  word.lastProgress = syncCssVar(word.el, '--word-progress', word.lastProgress, progressStr);

  const punchStr = punch > 0.01 ? punch.toFixed(2) : '';
  word.lastPunch = syncCssVar(word.el, '--word-punch', word.lastPunch, punchStr);
}

export function deactivateLine(line: IndexedLine): void {
  line.el.removeAttribute('data-active');
  if (line.lastLingering) {
    line.el.removeAttribute('data-lingering');
    line.lastLingering = false;
  }
  line.el.removeAttribute('aria-current');
  line.lastBeatPulse = syncCssVar(line.el, '--beat-pulse', line.lastBeatPulse, '');
  for (const word of line.words) clearWordVisuals(word);
  for (const grp of line.groupEls) clearGroupVisuals(grp);
}

export function syncLineBeatPulse(line: IndexedLine, pulseStr: string): void {
  line.lastBeatPulse = syncCssVar(line.el, '--beat-pulse', line.lastBeatPulse, pulseStr);
}
