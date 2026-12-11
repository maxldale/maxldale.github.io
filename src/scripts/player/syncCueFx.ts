import { clamp01 } from './audioMath';
import { applyWordVisuals, clearWordVisuals } from './syncDom';
import type { IndexedLine, IndexedWord } from './syncTypes';

const RECOIL_KICK_SEC = 0.42;
const RECOIL_CRIMSON_SEC = 0.95;

function syncVar(el: HTMLElement, prop: string, prev: string, next: string): string {
  if (prev === next) return prev;
  if (next) el.style.setProperty(prop, next);
  else el.style.removeProperty(prop);
  return next;
}

export function clearLineCueFx(line: IndexedLine): void {
  line.lastRecoil = syncVar(line.el, '--line-recoil', line.lastRecoil, '');
  line.lastCrimson = syncVar(line.el, '--line-crimson', line.lastCrimson, '');
  line.lastSwell = syncVar(line.el, '--line-swell', line.lastSwell, '');
  for (const w of line.words) {
    if (w.lastFxVal !== '') {
      if (w.fx === 'recoil') w.el.style.removeProperty('--word-recoil');
      else if (w.fx === 'swell') w.el.style.removeProperty('--word-swell');
      else {
        w.el.style.removeProperty('--word-recoil');
        w.el.style.removeProperty('--word-swell');
      }
      w.lastFxVal = '';
    }
  }
}

export function updateCueFxWord(
  line: IndexedLine,
  word: IndexedWord,
  currentTime: number,
): boolean {
  if (!word.fx) return false;

  if (word.fx === 'recoil') {
    let latestHit = -1;
    for (const h of word.hits) {
      if (currentTime >= h) latestHit = h;
    }
    if (latestHit < 0) {
      clearWordVisuals(word);
      line.lastRecoil = syncVar(line.el, '--line-recoil', line.lastRecoil, '');
      line.lastCrimson = syncVar(line.el, '--line-crimson', line.lastCrimson, '');
      return true;
    }
    const elapsed = currentTime - latestHit;
    const kick =
      elapsed < 0.035
        ? elapsed / 0.035
        : Math.pow(1 - clamp01((elapsed - 0.035) / (RECOIL_KICK_SEC - 0.035)), 2.5);
    const crimson = Math.pow(1 - clamp01(elapsed / RECOIL_CRIMSON_SEC), 1.6);
    const kickStr = kick > 0.008 ? kick.toFixed(2) : '';
    const crimsonStr = crimson > 0.008 ? crimson.toFixed(2) : '';

    applyWordVisuals(word, currentTime <= word.end ? 'active' : 'lingering', crimson, 1, kick);
    word.lastFxVal = syncVar(word.el, '--word-recoil', word.lastFxVal, kickStr);
    line.lastRecoil = syncVar(line.el, '--line-recoil', line.lastRecoil, kickStr);
    line.lastCrimson = syncVar(line.el, '--line-crimson', line.lastCrimson, crimsonStr);
    return true;
  }

  // fx === 'swell': delayed slow ease-in ramp up across the cue's full span
  if (currentTime < word.start) {
    clearWordVisuals(word);
    line.lastSwell = syncVar(line.el, '--line-swell', line.lastSwell, '');
    return true;
  }
  const dur = Math.max(0.5, word.end - word.start);
  const u = clamp01((currentTime - word.start) / dur);
  const swell = Math.pow(u, 1.85);
  const swellStr = swell > 0.005 ? swell.toFixed(2) : '0';

  applyWordVisuals(word, currentTime <= word.end ? 'active' : 'spoken', swell, u, 0);
  word.lastFxVal = syncVar(word.el, '--word-swell', word.lastFxVal, swellStr);
  line.lastSwell = syncVar(line.el, '--line-swell', line.lastSwell, swellStr);
  return true;
}
