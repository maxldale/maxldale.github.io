import type { CanvasVideoRect } from '../canvasUtils';
import {
  EDGE_ANIMATION_CONFIG,
  type PortalEdgeLight,
  type PortalEdgeName,
  type RgbTriplet,
} from './types';

/**
 * Subtle clean-air inverse-square bloom right outside a single bezel seam.
 * Uses a feathered elliptical falloff (1 / (1 + k * r^2)) so clean air feels physically lit.
 */
export function drawCleanAirBezelBloom(
  c: CanvasRenderingContext2D,
  edge: PortalEdgeName,
  edgeLight: PortalEdgeLight,
  rect: CanvasVideoRect,
  tyndallVisibility: number,
): void {
  if (edgeLight.intensity <= 0.008) return;
  const { vx, vy, rw, rh } = rect;
  const isHorizontal = edge === 'top' || edge === 'bottom';
  const span = isHorizontal ? rw : rh;
  const cleanAirWeight = 1 - tyndallVisibility * 0.62;
  const reachScale = edgeLight.reachScale ?? 1;
  const depth = (isHorizontal ? Math.min(rw * 0.24, rh * 0.42) : rw * 0.28) * reachScale;
  const peakAlpha = edgeLight.intensity * (edge === 'bottom' ? 0.13 : 0.21) * cleanAirWeight;
  if (peakAlpha <= 0.004 || depth <= 2) return;

  const { rot } = EDGE_ANIMATION_CONFIG[edge];
  const ax = edge === 'left' ? vx : edge === 'right' ? vx + rw : vx + rw * 0.5;
  const ay = edge === 'top' ? vy : edge === 'bottom' ? vy + rh : vy + rh * 0.5;

  c.save();
  c.translate(ax, ay);
  c.rotate(rot);

  // Clip strictly outside the video interior (allowing a 2px soft bezel kiss)
  c.beginPath();
  c.rect(-span * 0.72, -depth * 1.12, span * 1.44, depth * 1.12 + 2);
  c.clip();

  const leftRgb = edge === 'bottom' || edge === 'left' ? (edgeLight.rgbEnd ?? edgeLight.rgb) : edgeLight.rgb;
  const rightRgb = edge === 'bottom' || edge === 'left' ? edgeLight.rgb : (edgeLight.rgbEnd ?? edgeLight.rgb);
  const lobes: Array<{ offsetX: number; rgb: RgbTriplet; radiusX: number; weight: number }> =
    edgeLight.rgbEnd
      ? [
          { offsetX: -span * 0.24, rgb: leftRgb, radiusX: span * 0.48, weight: 0.88 },
          { offsetX: span * 0.24, rgb: rightRgb, radiusX: span * 0.48, weight: 0.88 },
        ]
      : [{ offsetX: 0, rgb: leftRgb, radiusX: span * 0.62, weight: 1.0 }];

  for (const lobe of lobes) {
    const [r, g, b] = lobe.rgb;
    const a0 = peakAlpha * lobe.weight;
    c.save();
    c.translate(lobe.offsetX, 0);
    c.scale(1, depth / Math.max(1, lobe.radiusX));
    const grad = c.createRadialGradient(0, 0, 0, 0, 0, lobe.radiusX);
    grad.addColorStop(0.0, `rgba(${r}, ${g}, ${b}, ${a0.toFixed(3)})`);
    grad.addColorStop(0.18, `rgba(${r}, ${g}, ${b}, ${(a0 * 0.68).toFixed(3)})`);
    grad.addColorStop(0.38, `rgba(${r}, ${g}, ${b}, ${(a0 * 0.34).toFixed(3)})`);
    grad.addColorStop(0.65, `rgba(${r}, ${g}, ${b}, ${(a0 * 0.11).toFixed(3)})`);
    grad.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0)`);
    c.fillStyle = grad;
    c.beginPath();
    c.arc(0, 0, lobe.radiusX, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  c.restore();
}
