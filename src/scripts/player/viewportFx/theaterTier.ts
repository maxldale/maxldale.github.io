/** Adaptive viewport theater quality tier selector. */
import type { TheaterManifest, TheaterTierName, TheaterTierOverride } from './theaterTypes';

interface NetworkConnectionHint {
  saveData?: boolean;
  effectiveType?: string;
  downlink?: number;
}

export const TIER_ORDER: readonly TheaterTierName[] = ['lite', 'standard', 'high', 'ultra'];

export function stepDownTheaterTier(tier: TheaterTierName, steps = 1): TheaterTierName {
  const idx = TIER_ORDER.indexOf(tier);
  if (idx <= 0) return 'lite';
  return TIER_ORDER[Math.max(0, idx - steps)];
}

export function detectDeviceQualityTier(override?: TheaterTierOverride): TheaterTierName {
  if (override && override !== 'auto') return override;

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const nav = navigator as Navigator & {
    connection?: NetworkConnectionHint;
    deviceMemory?: number;
  };
  const conn = nav.connection;
  const effectiveType = conn?.effectiveType;
  const constrainedNet =
    Boolean(conn?.saveData) ||
    effectiveType === '2g' ||
    effectiveType === 'slow-2g' ||
    effectiveType === '3g' ||
    (typeof conn?.downlink === 'number' && Number.isFinite(conn.downlink) && conn.downlink < 1.5);
  const cores = nav.hardwareConcurrency;
  const memory = nav.deviceMemory;
  const width = window.innerWidth;

  const isPotato =
    reducedMotion ||
    constrainedNet ||
    width < 768 ||
    (typeof cores === 'number' && cores <= 2) ||
    (typeof memory === 'number' && memory <= 2);

  if (isPotato) return 'lite';
  if (width >= 1440 && (cores ?? 4) >= 8 && (memory ?? 8) >= 8 && !constrainedNet) {
    return 'ultra';
  }
  if (width >= 1280 && (cores ?? 4) >= 4 && !constrainedNet) {
    return 'high';
  }
  return 'standard';
}

export function selectTheaterTier(
  manifest: TheaterManifest,
  override?: TheaterTierOverride,
): TheaterTierName {
  const tiers = manifest.portalLighting?.tiers ?? {};
  if (override && override !== 'auto') return override;

  const desired = detectDeviceQualityTier();
  if (desired === 'lite') return 'lite';
  if (desired === 'ultra') {
    if (tiers.ultra) return 'ultra';
    if (tiers.high) return 'high';
  }
  if (desired === 'high' && tiers.high) return 'high';
  if (tiers[manifest.portalLighting.defaultTier]) return manifest.portalLighting.defaultTier;
  return tiers.standard ? 'standard' : 'lite';
}

export function buildFallbackChain(startTier: TheaterTierName): TheaterTierName[] {
  const startIdx = TIER_ORDER.indexOf(startTier);
  const chain: TheaterTierName[] = [];
  for (let i = startIdx; i >= 0; i--) chain.push(TIER_ORDER[i]);
  return chain;
}

export const DEFAULT_LEGIBILITY_GUARD = {
  rightEdgeSpillCap: 0.42,
  lyricsColumnSide: 'right' as const,
  cutSnapWindowMs: 80,
};

export function resolveRelativeManifestUrl(manifestUrl: string, assetPath: string): string {
  const slashIdx = manifestUrl.lastIndexOf('/');
  return `${slashIdx >= 0 ? manifestUrl.slice(0, slashIdx + 1) : '/'}${assetPath}`;
}
