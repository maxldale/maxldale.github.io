import type { CanvasVideoRect } from '../canvasUtils';
import { clamp01, smoothstep01 } from '../math';
import type { ViewportFxFrame } from '../types';
import { drawSoftRadialHaze, featherInVideoBuffer } from './feather';
import { protectUiLegibility } from './legibility';
import { drawPlume } from './plumeDraw';
import { applyDynamicLightToSmoke } from './relight';
import type { SmokeSheetMap } from './sheets';
import { SMOKE_TIER_TUNING, type SmokeCueTrack } from './types';

export interface SmokeRenderBuffers {
  ctx: CanvasRenderingContext2D;
  inVideoBuffer: HTMLCanvasElement;
  inVideoCtx: CanvasRenderingContext2D | null;
  sheets: SmokeSheetMap;
  rect: CanvasVideoRect;
}

export interface SmokeDensityScratch {
  smokeDensity: number;
  exhaustDensity: number;
}

export function renderSmokeFrame(
  buffers: SmokeRenderBuffers, tracks: readonly SmokeCueTrack[], frame: ViewportFxFrame,
  vw: number, vh: number, cw: number, ch: number, out: SmokeDensityScratch,
): SmokeDensityScratch {
  const { ctx, inVideoBuffer, inVideoCtx, sheets, rect } = buffers;
  const { currentTime, light, lyricsRect, qualityTier, reducedMotion } = frame;

  ctx.clearRect(0, 0, cw, ch);
  ctx.globalCompositeOperation = 'source-over';
  if (inVideoCtx) {
    inVideoCtx.clearRect(0, 0, cw, ch);
    inVideoCtx.globalCompositeOperation = 'source-over';
  }

  const tuning = SMOKE_TIER_TUNING[qualityTier];
  const hazeOnly = reducedMotion || qualityTier === 'lite';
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
      const alpha = Math.min(0.86, em.peakAlpha * fadeIn * Math.pow(1 - uDecay, isGun ? 1.5 : 1.4) * tuning.opacityScale);
      if (alpha <= 0.004) continue;

      const weight = em.layer === 'volume' ? 1.15 : em.layer === 'exhaust' ? 1.1 : em.layer === 'gun' ? 0.55 : 0.72;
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
      protectUiLegibility(ctx, lyricsRect, vw, vh, cw, ch, rect.vy, rect.rh);
    }
  }

  out.smokeDensity = smokeDensity;
  out.exhaustDensity = exhaustDensity;
  return out;
}
