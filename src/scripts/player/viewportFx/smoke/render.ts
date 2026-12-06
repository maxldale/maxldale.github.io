import type { CanvasVideoRect } from '../canvasUtils';
import { clamp01, smoothstep01 } from '../math';
import type { ViewportLightState } from '../types';
import { protectUiLegibility } from './legibility';
import { drawPlume } from './plumeDraw';
import { applyDynamicLightToSmoke, featherInVideoBuffer } from './relight';
import type { SmokeSheetMap } from './sheets';
import type { SmokeCueTrack } from './types';

function drawReducedMotionHaze(
  ctx: CanvasRenderingContext2D,
  cw: number,
  ch: number,
  rect: CanvasVideoRect,
  smokeDensity: number,
): void {
  const { vx, vy, rw, rh } = rect;
  const grad = ctx.createRadialGradient(
    vx + rw * 0.5, vy + rh * 0.12, rw * 0.08,
    vx + rw * 0.5, vy + rh * 0.12, rw * 0.78,
  );
  grad.addColorStop(0, `rgba(220, 222, 226, ${(smokeDensity * 0.14).toFixed(3)})`);
  grad.addColorStop(1, 'rgba(220, 222, 226, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cw, ch);
}

export interface SmokeCompositeParams {
  ctx: CanvasRenderingContext2D;
  inVideoBuffer: HTMLCanvasElement;
  inVideoCtx: CanvasRenderingContext2D | null;
  sheets: SmokeSheetMap;
  tracks: SmokeCueTrack[];
  lyricsEl: HTMLElement | null;
  rect: CanvasVideoRect;
  vw: number;
  vh: number;
  cw: number;
  ch: number;
  currentTime: number;
  light: ViewportLightState;
  reduced: boolean;
}

export function renderSmokeFrame(p: SmokeCompositeParams): number {
  const { ctx, inVideoBuffer, inVideoCtx, sheets, tracks, rect, vw, vh, cw, ch, currentTime, light, reduced } = p;
  ctx.clearRect(0, 0, cw, ch);
  ctx.globalCompositeOperation = 'source-over';
  if (inVideoCtx) {
    inVideoCtx.clearRect(0, 0, cw, ch);
    inVideoCtx.globalCompositeOperation = 'source-over';
  }

  let densityAccum = 0;
  let drewInVideo = false;
  for (const track of tracks) {
    if (currentTime < track.start || currentTime > track.until) continue;
    const isGun = track.kind === 'gunSmoke';
    for (const em of track.emitters) {
      const age = currentTime - em.birth;
      if (age <= 0 || age >= em.life) continue;
      const u = age / em.life;
      const fadeIn = smoothstep01(age / (isGun ? 1.15 : 0.9));
      const uDecay = clamp01((u - (isGun ? 0.12 : 0.18)) / (isGun ? 0.88 : 0.82));
      const alpha = em.peakAlpha * fadeIn * Math.pow(1 - uDecay, isGun ? 1.5 : 1.4);
      if (alpha <= 0.004) continue;
      densityAccum += alpha * (em.layer === 'volume' ? 1.15 : em.layer === 'gun' ? 0.55 : 0.72);
      if (reduced) continue;
      if (em.space === 'inVideo' && inVideoCtx) {
        drawPlume(inVideoCtx, sheets, em, age, rect, alpha);
        drewInVideo = true;
      } else {
        drawPlume(ctx, sheets, em, age, rect, alpha);
      }
    }
  }

  const smokeDensity = clamp01(densityAccum * 0.42);
  if (reduced && smokeDensity > 0.01) {
    drawReducedMotionHaze(ctx, cw, ch, rect, smokeDensity);
  } else {
    if (drewInVideo && inVideoCtx) {
      featherInVideoBuffer(inVideoCtx, cw, ch, rect);
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(inVideoBuffer, 0, 0);
      ctx.restore();
    }
    if (smokeDensity > 0.004) {
      applyDynamicLightToSmoke(ctx, cw, ch, rect, light);
      protectUiLegibility(ctx, p.lyricsEl, vw, vh, cw, ch, rect.vy, rect.rh);
    }
  }
  return smokeDensity;
}
