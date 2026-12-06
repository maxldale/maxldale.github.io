import { clamp01, smoothstep01 } from '../math';
import type { DialogueFxCue, KineticMotionState } from './types';

export function createKineticMotionScratch(): KineticMotionState {
  return { opacity: 0, scale: 1, tx: 0, ty: 0, rx: 0, ry: 0, rz: 0 };
}

export function computeKineticMotionInto(
  out: KineticMotionState,
  cue: DialogueFxCue,
  age: number,
  remaining: number,
  duration: number,
): KineticMotionState {
  const fadeOutWin = Math.min(0.22, duration * 0.25);
  const fadeOut = fadeOutWin > 0.01 ? smoothstep01(remaining / fadeOutWin) : 1;
  const baseRx = cue.tiltDeg?.x ?? 0;
  const baseRy = cue.tiltDeg?.y ?? 0;
  const baseRz = cue.tiltDeg?.z ?? 0;

  let opacity = fadeOut;
  let scale = cue.breakout ? 1.1 : 1.0;
  let tx = 0;
  let ty = 0;
  let rx = baseRx;
  let ry = baseRy;
  let rz = baseRz;

  switch (cue.effect ?? 'pop') {
    case 'pop': {
      const tIn = clamp01(age / 0.22);
      const overshoot = tIn < 1 ? 0.72 + Math.sin(tIn * Math.PI * 0.68) * 0.42 : 1;
      opacity *= smoothstep01(age / 0.12);
      scale *= overshoot;
      break;
    }
    case 'shake': {
      const decay = Math.exp(-age * 4.2);
      const wave = Math.sin(age * 46);
      opacity *= smoothstep01(age / 0.1);
      tx = wave * 5.5 * decay;
      ty = Math.cos(age * 38) * 2.2 * decay;
      rz += wave * 2.4 * decay;
      scale *= 0.96 + 0.08 * Math.max(0, 1 - age * 3.5);
      break;
    }
    case 'tilt3d': {
      const tIn = smoothstep01(age / 0.24);
      const sway = Math.sin(age * 2.4);
      opacity *= tIn;
      rx = (baseRx || 6) + Math.cos(age * 1.9) * 3.2;
      ry = (baseRy || -10) + sway * 5.5;
      rz += sway * 1.1;
      scale *= 0.92 + 0.08 * tIn;
      break;
    }
    case 'float': {
      const tIn = smoothstep01(age / 0.28);
      opacity *= tIn;
      ty = Math.sin(age * 3.1) * 5.2 - (1 - tIn) * 8;
      tx = Math.cos(age * 1.8) * 2.4;
      rz += Math.sin(age * 2.1) * 0.9;
      break;
    }
    case 'slam': {
      const tIn = clamp01(age / 0.16);
      opacity *= smoothstep01(age / 0.07);
      if (tIn < 1) {
        scale *= 1.44 - 0.48 * (tIn * tIn);
      } else {
        const settle = Math.exp(-(age - 0.16) * 14);
        scale *= 1 - 0.05 * Math.cos((age - 0.16) * 36) * settle;
        ty = Math.sin((age - 0.16) * 44) * 2.4 * settle;
      }
      break;
    }
  }

  out.opacity = clamp01(opacity);
  out.scale = scale;
  out.tx = tx;
  out.ty = ty;
  out.rx = rx;
  out.ry = ry;
  out.rz = rz;
  return out;
}
