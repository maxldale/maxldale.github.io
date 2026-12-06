import { clamp01, smoothstep01 } from './math';
import type { DialogueFxCue } from './theaterTypes';
import type { LayoutRect, ViewportFxFrame, ViewportFxLayer, ViewportFxTargets } from './types';

export interface DialogueOverlayFxLayer extends ViewportFxLayer {
  setCues: (cues: readonly DialogueFxCue[]) => void;
}

interface ActiveCueNodes {
  cue: DialogueFxCue;
  maskEl: HTMLDivElement | null;
  cardEl: HTMLDivElement;
  lastKey: string;
}

function clampShadowDepth(depth: number | undefined): number {
  if (typeof depth !== 'number' || !Number.isFinite(depth)) return 1;
  return Math.max(0.25, Math.min(3, depth));
}

function buildMaskBackground(cue: DialogueFxCue): string {
  const fill = cue.maskFill;
  if (!fill) return 'transparent';
  if (fill.kind === 'gradient' && fill.colorEnd) {
    return `linear-gradient(180deg, ${fill.color}, ${fill.colorEnd})`;
  }
  return fill.color;
}

function computeKineticMotion(
  cue: DialogueFxCue,
  age: number,
  remaining: number,
  duration: number,
): { opacity: number; scale: number; tx: number; ty: number; rx: number; ry: number; rz: number } {
  const fadeOutWin = Math.min(0.22, duration * 0.25);
  const fadeOut = fadeOutWin > 0.01 ? smoothstep01(remaining / fadeOutWin) : 1;
  const baseRx = cue.tiltDeg?.x ?? 0;
  const baseRy = cue.tiltDeg?.y ?? 0;
  const baseRz = cue.tiltDeg?.z ?? 0;
  const breakoutBoost = cue.breakout ? 1.1 : 1.0;

  let opacity = fadeOut;
  let scale = breakoutBoost;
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
      const tIn = smoothstep01(age / 0.1);
      const decay = Math.exp(-age * 4.2);
      const wave = Math.sin(age * 46);
      opacity *= tIn;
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

  return { opacity: clamp01(opacity), scale, tx, ty, rx, ry, rz };
}

function createCueNodes(container: HTMLElement, cue: DialogueFxCue): ActiveCueNodes {
  let maskEl: HTMLDivElement | null = null;
  if (cue.mode === 'maskReplace' && cue.maskFill) {
    maskEl = document.createElement('div');
    maskEl.className = 'viewport-fx-dialogue-mask';
    const feather = Math.max(0, Math.round(cue.maskFill.featherPx ?? 8));
    maskEl.style.background = buildMaskBackground(cue);
    maskEl.style.setProperty('--mask-feather', `${feather}px`);
    maskEl.style.setProperty('--mask-color', cue.maskFill.color);
    container.appendChild(maskEl);
  }

  const cardEl = document.createElement('div');
  cardEl.className = 'viewport-fx-dialogue-card';
  cardEl.dataset.dialogueStyle = cue.style ?? 'kinetic';
  cardEl.dataset.dialogueBreakout = cue.breakout ? 'true' : 'false';
  cardEl.dataset.dialogueMode = cue.mode;

  const [ar, ag, ab] = cue.accentRgb ?? [252, 211, 77];
  cardEl.style.setProperty('--dialogue-accent', `${ar} ${ag} ${ab}`);

  const depth = clampShadowDepth(cue.shadowDepth);
  cardEl.style.setProperty('--shadow-y', `${Math.round(8 * depth)}px`);
  cardEl.style.setProperty('--shadow-blur', `${Math.round(14 * depth)}px`);
  cardEl.style.setProperty('--shadow-deep-y', `${Math.round(18 * depth)}px`);
  cardEl.style.setProperty('--shadow-deep-blur', `${Math.round(28 * depth)}px`);

  if (cue.speaker) {
    const speakerEl = document.createElement('span');
    speakerEl.className = 'viewport-fx-dialogue-speaker';
    speakerEl.textContent = cue.speaker;
    cardEl.appendChild(speakerEl);
  }

  const textEl = document.createElement('span');
  textEl.className = 'viewport-fx-dialogue-text';
  textEl.textContent = cue.text;
  cardEl.appendChild(textEl);

  container.appendChild(cardEl);
  return { cue, maskEl, cardEl, lastKey: '' };
}

function removeCueNodes(nodes: ActiveCueNodes): void {
  nodes.maskEl?.remove();
  nodes.cardEl.remove();
}

function positionCueNodes(
  nodes: ActiveCueNodes,
  videoRect: LayoutRect,
  currentTime: number,
): void {
  const { cue, maskEl, cardEl } = nodes;
  const pxLeft = videoRect.left + cue.x * videoRect.width;
  const pxTop = videoRect.top + cue.y * videoRect.height;
  const pxW = Math.max(24, cue.w * videoRect.width);
  const pxH = Math.max(18, cue.h * videoRect.height);

  const duration = Math.max(0.15, cue.end - cue.start);
  const age = Math.max(0, currentTime - cue.start);
  const remaining = Math.max(0, cue.end - currentTime);
  const motion = computeKineticMotion(cue, age, remaining, duration);
  const fontPx = Math.max(12, Math.min(34, Math.round(videoRect.width * (cue.breakout ? 0.032 : 0.025))));

  const key =
    `${Math.round(pxLeft)},${Math.round(pxTop)},${Math.round(pxW)},${Math.round(pxH)}|` +
    `${motion.opacity.toFixed(2)}|${motion.scale.toFixed(3)}|` +
    `${motion.tx.toFixed(1)},${motion.ty.toFixed(1)}|` +
    `${motion.rx.toFixed(1)},${motion.ry.toFixed(1)},${motion.rz.toFixed(1)}|${fontPx}`;
  if (key === nodes.lastKey) return;
  nodes.lastKey = key;

  if (maskEl) {
    maskEl.style.left = `${pxLeft.toFixed(1)}px`;
    maskEl.style.top = `${pxTop.toFixed(1)}px`;
    maskEl.style.width = `${pxW.toFixed(1)}px`;
    maskEl.style.height = `${pxH.toFixed(1)}px`;
    maskEl.style.opacity = motion.opacity.toFixed(3);
  }

  const cx = pxLeft + pxW * 0.5;
  const cy = pxTop + pxH * 0.5;
  cardEl.style.left = `${cx.toFixed(1)}px`;
  cardEl.style.top = `${cy.toFixed(1)}px`;
  cardEl.style.maxWidth = cue.breakout
    ? `${Math.round(Math.max(pxW * 1.45, videoRect.width * 0.72))}px`
    : `${Math.round(Math.max(pxW * 1.12, 160))}px`;
  cardEl.style.fontSize = `${fontPx}px`;
  cardEl.style.opacity = motion.opacity.toFixed(3);

  const has3d =
    Math.abs(motion.rx) > 0.05 || Math.abs(motion.ry) > 0.05 || cue.effect === 'tilt3d';
  const tiltTransform = has3d
    ? ` perspective(700px) rotateX(${motion.rx.toFixed(2)}deg) rotateY(${motion.ry.toFixed(2)}deg)`
    : '';
  const rotZ = Math.abs(motion.rz) > 0.05 ? ` rotateZ(${motion.rz.toFixed(2)}deg)` : '';

  cardEl.style.transform =
    `translate(-50%, -50%) translate3d(${motion.tx.toFixed(1)}px, ${motion.ty.toFixed(1)}px, 0)` +
    `${tiltTransform}${rotZ} scale(${motion.scale.toFixed(3)})`;
}

export function createDialogueOverlayFxLayer(
  targets: ViewportFxTargets,
): DialogueOverlayFxLayer {
  const container = targets.dialogueEl;
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let cues: readonly DialogueFxCue[] = [];
  const activeNodes = new Map<string, ActiveCueNodes>();
  const activeIdsScratch = new Set<string>();

  const clearAll = () => {
    if (activeNodes.size === 0) return;
    for (const nodes of activeNodes.values()) removeCueNodes(nodes);
    activeNodes.clear();
  };

  const update = (frame: ViewportFxFrame) => {
    // Zero DOM work when no dialogue cues exist
    if (cues.length === 0 || !container) return;

    const { currentTime, videoRect, qualityTier } = frame;
    if (
      qualityTier === 'lite' ||
      reducedMotionQuery.matches ||
      !videoRect ||
      videoRect.width <= 10 ||
      videoRect.height <= 10
    ) {
      clearAll();
      return;
    }

    activeIdsScratch.clear();
    for (let i = 0; i < cues.length; i++) {
      const cue = cues[i];
      if (currentTime < cue.start || currentTime > cue.end) continue;
      activeIdsScratch.add(cue.id);
      let nodes = activeNodes.get(cue.id);
      if (!nodes) {
        nodes = createCueNodes(container, cue);
        activeNodes.set(cue.id, nodes);
      }
      positionCueNodes(nodes, videoRect, currentTime);
    }

    if (activeNodes.size > activeIdsScratch.size) {
      for (const [id, nodes] of activeNodes) {
        if (!activeIdsScratch.has(id)) {
          removeCueNodes(nodes);
          activeNodes.delete(id);
        }
      }
    }
  };

  return {
    update,
    reset: clearAll,
    destroy: () => {
      clearAll();
      cues = [];
    },
    setCues: (nextCues: readonly DialogueFxCue[]) => {
      clearAll();
      cues = nextCues;
    },
  };
}
