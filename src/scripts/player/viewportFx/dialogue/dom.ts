import { computeActiveVideoRect } from '../canvasUtils';
import type { TheaterVideoMeta } from '../theaterTypes';
import type { LayoutRect } from '../types';
import { computeKineticMotionInto, createKineticMotionScratch } from './motion';
import type { ActiveCueNodes, DialogueFxCue } from './types';

const MOTION_SCRATCH = createKineticMotionScratch();
const ACTIVE_RECT_SCRATCH: LayoutRect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };

function buildMaskBackground(cue: DialogueFxCue): string {
  const fill = cue.maskFill;
  if (!fill) return 'transparent';
  return fill.kind === 'gradient' && fill.colorEnd
    ? `linear-gradient(180deg, ${fill.color}, ${fill.colorEnd})`
    : fill.color;
}

export function createCueNodes(container: HTMLElement, cue: DialogueFxCue): ActiveCueNodes {
  let maskEl: HTMLDivElement | null = null;
  if (cue.mode === 'maskReplace' && cue.maskFill) {
    maskEl = document.createElement('div');
    maskEl.className = 'viewport-fx-dialogue-mask';
    maskEl.style.background = buildMaskBackground(cue);
    maskEl.style.setProperty('--mask-feather', `${Math.max(0, Math.round(cue.maskFill.featherPx ?? 8))}px`);
    maskEl.style.setProperty('--mask-color', cue.maskFill.color);
    container.appendChild(maskEl);
  }

  const cardEl = document.createElement('div');
  cardEl.className = 'viewport-fx-dialogue-card';
  cardEl.dataset.dialogueStyle = cue.style ?? 'kinetic';
  cardEl.dataset.dialogueBreakout = cue.breakout ? 'true' : 'false';
  cardEl.dataset.dialogueMode = cue.mode;

  const [ar, ag, ab] = cue.accentRgb ?? [252, 211, 77];
  const d = typeof cue.shadowDepth === 'number' && Number.isFinite(cue.shadowDepth)
    ? Math.max(0.25, Math.min(3, cue.shadowDepth)) : 1;
  cardEl.style.setProperty('--dialogue-accent', `${ar} ${ag} ${ab}`);
  cardEl.style.setProperty('--shadow-y', `${Math.round(8 * d)}px`);
  cardEl.style.setProperty('--shadow-blur', `${Math.round(14 * d)}px`);
  cardEl.style.setProperty('--shadow-deep-y', `${Math.round(18 * d)}px`);
  cardEl.style.setProperty('--shadow-deep-blur', `${Math.round(28 * d)}px`);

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

export function removeCueNodes(nodes: ActiveCueNodes): void {
  nodes.maskEl?.remove();
  nodes.cardEl.remove();
}

export function positionCueNodes(
  nodes: ActiveCueNodes,
  videoRect: LayoutRect,
  currentTime: number,
  videoMeta?: TheaterVideoMeta | null,
): void {
  const { cue, maskEl, cardEl } = nodes;
  const rect = videoMeta
    ? (computeActiveVideoRect(videoRect, videoMeta, ACTIVE_RECT_SCRATCH) ?? videoRect)
    : videoRect;
  const pxLeft = rect.left + cue.x * rect.width;
  const pxTop = rect.top + cue.y * rect.height;
  const pxW = Math.max(24, cue.w * rect.width);
  const pxH = Math.max(18, cue.h * rect.height);

  const m = computeKineticMotionInto(
    MOTION_SCRATCH, cue, Math.max(0, currentTime - cue.start),
    Math.max(0, cue.end - currentTime), Math.max(0.15, cue.end - cue.start),
  );
  const fontPx = Math.max(12, Math.min(34, Math.round(rect.width * (cue.breakout ? 0.032 : 0.025))));
  const key = `${Math.round(pxLeft)},${Math.round(pxTop)},${Math.round(pxW)},${Math.round(pxH)}|${m.opacity.toFixed(2)}|${m.scale.toFixed(3)}|${m.tx.toFixed(1)},${m.ty.toFixed(1)}|${m.rx.toFixed(1)},${m.ry.toFixed(1)},${m.rz.toFixed(1)}|${fontPx}`;
  if (key === nodes.lastKey) return;
  nodes.lastKey = key;

  if (maskEl) {
    maskEl.style.left = `${pxLeft.toFixed(1)}px`;
    maskEl.style.top = `${pxTop.toFixed(1)}px`;
    maskEl.style.width = `${pxW.toFixed(1)}px`;
    maskEl.style.height = `${pxH.toFixed(1)}px`;
    maskEl.style.opacity = m.opacity.toFixed(3);
  }

  cardEl.style.left = `${(pxLeft + pxW * 0.5).toFixed(1)}px`;
  cardEl.style.top = `${(pxTop + pxH * 0.5).toFixed(1)}px`;
  cardEl.style.maxWidth = `${Math.round(cue.breakout ? Math.max(pxW * 1.45, rect.width * 0.72) : Math.max(pxW * 1.12, 160))}px`;
  cardEl.style.fontSize = `${fontPx}px`;
  cardEl.style.opacity = m.opacity.toFixed(3);

  const has3d = Math.abs(m.rx) > 0.05 || Math.abs(m.ry) > 0.05 || cue.effect === 'tilt3d';
  const tilt = has3d ? ` perspective(700px) rotateX(${m.rx.toFixed(2)}deg) rotateY(${m.ry.toFixed(2)}deg)` : '';
  const rotZ = Math.abs(m.rz) > 0.05 ? ` rotateZ(${m.rz.toFixed(2)}deg)` : '';
  cardEl.style.transform = `translate(-50%, -50%) translate3d(${m.tx.toFixed(1)}px, ${m.ty.toFixed(1)}px, 0)${tilt}${rotZ} scale(${m.scale.toFixed(3)})`;
}
