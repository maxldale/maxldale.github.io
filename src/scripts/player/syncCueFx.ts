import { clamp01 } from './audioMath';
import { applyWordVisuals, clearWordVisuals } from './syncDom';
import type { IndexedLine, IndexedWord } from './syncTypes';

const RECOIL_KICK_SEC = 0.42;
const RECOIL_CRIMSON_SEC = 0.95;

function setVar(el: HTMLElement, prop: string, val: string): void {
  if (val) el.style.setProperty(prop, val);
  else el.style.removeProperty(prop);
}

export function clearLineCueFx(line: IndexedLine): void {
  line.el.style.removeProperty('--line-recoil');
  line.el.style.removeProperty('--line-crimson');
  line.el.style.removeProperty('--line-swell');
  for (const w of line.words) {
    if (w.lastFxVal !== '') {
      w.el.style.removeProperty('--word-recoil');
      w.el.style.removeProperty('--word-swell');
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
      setVar(line.el, '--line-recoil', '');
      setVar(line.el, '--line-crimson', '');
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
    if (word.lastFxVal !== kickStr) {
      setVar(word.el, '--word-recoil', kickStr);
      word.lastFxVal = kickStr;
    }
    setVar(line.el, '--line-recoil', kickStr);
    setVar(line.el, '--line-crimson', crimsonStr);
    return true;
  }

  // fx === 'swell': delayed slow ease-in ramp up across the cue's full span
  if (currentTime < word.start) {
    clearWordVisuals(word);
    setVar(line.el, '--line-swell', '');
    return true;
  }
  const dur = Math.max(0.5, word.end - word.start);
  const u = clamp01((currentTime - word.start) / dur);
  const swell = Math.pow(u, 1.85);
  const swellStr = swell > 0.005 ? swell.toFixed(2) : '0';

  applyWordVisuals(word, currentTime <= word.end ? 'active' : 'spoken', swell, u, 0);
  if (word.lastFxVal !== swellStr) {
    setVar(word.el, '--word-swell', swellStr);
    word.lastFxVal = swellStr;
  }
  setVar(line.el, '--line-swell', swellStr);
  return true;
}
