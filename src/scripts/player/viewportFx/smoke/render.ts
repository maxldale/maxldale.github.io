import type { CanvasVideoRect } from '../canvasUtils';
import { clamp01, smoothstep01 } from '../math';
import type { TheaterTierName } from '../theaterTypes';
import type { LayoutRect, ViewportLightState } from '../types';
import { protectUiLegibility } from './legibility';
import { drawPlume } from './plumeDraw';
import { applyDynamicLightToSmoke, featherInVideoBuffer } from './relight';
import type { SmokeSheetMap } from './sheets';
import { SMOKE_TIER_TUNING, type SmokeCueTrack } from './types';

function drawSoftRadialHaze(
  ctx: CanvasRenderingContext2D,
  cw: number,
  ch: number,
  rect: CanvasVideoRect,
  smokeDensity: number,
  exhaustDensity: number,
): void {
  const { vx, vy, rw, rh } = rect;
  if (smokeDensity > 0.01) {
    const grad = ctx.createRadialGradient(
      vx + rw * 0.5, vy + rh * 0.12, rw * 0.08,
      vx + rw * 0.5, vy + rh * 0.12, rw * 0.78,
    );
    grad.addColorStop(0, `rgba(220, 222, 226, ${(smokeDensity * 0.14).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(220, 222, 226, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);
  }
  if (exhaustDensity > 0.01) {
    const exGrad = ctx.createRadialGradient(
      vx + rw * 0.5, vy + rh * 0.92, rw * 0.06,
      vx + rw * 0.5, vy + rh * 0.92, rw * 0.72,
    );
    exGrad.addColorStop(0, `rgba(218, 174, 126, ${(exhaustDensity * 0.14).toFixed(3)})`);
    exGrad.addColorStop(1, 'rgba(218, 174, 126, 0)');
    ctx.fillStyle = exGrad;
    ctx.fillRect(0, 0, cw, ch);
  }
}

export interface SmokeCompositeParams {
  ctx: CanvasRenderingContext2D;
  inVideoBuffer: HTMLCanvasElement;
  inVideoCtx: CanvasRenderingContext2D | null;
  sheets: SmokeSheetMap;
  tracks: readonly SmokeCueTrack[];
  lyricsRect: LayoutRect | null;
  rect: CanvasVideoRect;
  vw: number;
  vh: number;
  cw: number;
  ch: number;
  currentTime: number;
  light: ViewportLightState;
  qualityTier: TheaterTierName;
  reduced: boolean;
}

export function renderSmokeFrame(p: SmokeCompositeParams): { smokeDensity: number; exhaustDensity: number } {
  const {
    ctx, inVideoBuffer, inVideoCtx, sheets, tracks, rect,
    vw, vh, cw, ch, currentTime, light, qualityTier, reduced,
  } = p;
  ctx.clearRect(0, 0, cw, ch);
  ctx.globalCompositeOperation = 'source-over';
  if (inVideoCtx) {
    inVideoCtx.clearRect(0, 0, cw, ch);
    inVideoCtx.globalCompositeOperation = 'source-over';
  }

  const tuning = SMOKE_TIER_TUNING[qualityTier];
  const hazeOnly = reduced || qualityTier === 'lite';

  let densityAccum = 0;
  let exhaustAccum = 0;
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
      const rawAlpha = em.peakAlpha * fadeIn * Math.pow(1 - uDecay, isGun ? 1.5 : 1.4);
      const alpha = Math.min(0.86, rawAlpha * tuning.opacityScale);
      if (alpha <= 0.004) continue;

      const weight =
        em.layer === 'volume' ? 1.15 : em.layer === 'exhaust' ? 1.1 : em.layer === 'gun' ? 0.55 : 0.72;
      densityAccum += alpha * weight;
      if (em.layer === 'exhaust') exhaustAccum += alpha;

      if (hazeOnly) continue;
      if (em.space === 'inVideo' && inVideoCtx) {
        drawPlume(inVideoCtx, sheets, em, age, rect, alpha, tuning.sizeScale, tuning.echoPuff);
        drewInVideo = true;
      } else {
        drawPlume(ctx, sheets, em, age, rect, alpha, tuning.sizeScale, tuning.echoPuff);
      }
    }
  }

  const smokeDensity = clamp01(densityAccum * tuning.densityMult);
  const exhaustDensity = clamp01(exhaustAccum * tuning.densityMult);
  light.exhaustDensity = Math.max(light.exhaustDensity, exhaustDensity);

  if (hazeOnly && (smokeDensity > 0.01 || exhaustDensity > 0.01)) {
    drawSoftRadialHaze(ctx, cw, ch, rect, smokeDensity, exhaustDensity);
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
      protectUiLegibility(ctx, p.lyricsRect, vw, vh, cw, ch, rect.vy, rect.rh);
    }
  }
  return { smokeDensity, exhaustDensity };
}
