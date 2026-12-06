import type { TheaterBundleRuntime, TheaterManifest, TheaterTierName } from './theaterTypes';
import { parseThltBinary, sampleThltEdgeLights } from './thltBinary';

interface NetworkConnectionHint {
  saveData?: boolean;
  effectiveType?: string;
}

export function selectTheaterTier(manifest: TheaterManifest): TheaterTierName {
  const tiers = manifest.portalLighting.tiers;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const conn = (navigator as Navigator & { connection?: NetworkConnectionHint }).connection;
  const constrainedNet =
    Boolean(conn?.saveData) || conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g';

  if ((reducedMotion || constrainedNet || window.innerWidth < 768) && tiers.lite) {
    return 'lite';
  }
  const cores = navigator.hardwareConcurrency ?? 4;
  if (window.innerWidth >= 1280 && cores >= 4 && !constrainedNet && tiers.high) {
    return 'high';
  }
  if (tiers[manifest.portalLighting.defaultTier]) {
    return manifest.portalLighting.defaultTier;
  }
  return tiers.standard ? 'standard' : 'lite';
}

function resolveRelativeUrl(manifestUrl: string, assetPath: string): string {
  const slashIdx = manifestUrl.lastIndexOf('/');
  const base = slashIdx >= 0 ? manifestUrl.slice(0, slashIdx + 1) : '/';
  return `${base}${assetPath}`;
}

export async function fetchTheaterBundle(manifestUrl: string): Promise<TheaterBundleRuntime | null> {
  try {
    const manifestRes = await fetch(manifestUrl, { credentials: 'same-origin' });
    if (!manifestRes.ok) return null;
    const manifest = (await manifestRes.json()) as TheaterManifest;
    if (!manifest?.portalLighting?.tiers) return null;

    const tier = selectTheaterTier(manifest);
    const tierDesc = manifest.portalLighting.tiers[tier];
    const edgeMapping = manifest.portalLighting.edgeStopMapping?.[tier];
    if (!tierDesc?.url || !edgeMapping) return null;

    const binRes = await fetch(resolveRelativeUrl(manifestUrl, tierDesc.url), {
      credentials: 'same-origin',
    });
    if (!binRes.ok) return null;
    const track = parseThltBinary(await binRes.arrayBuffer());
    if (!track) return null;

    const shotCuts = manifest.portalLighting.shotCuts ?? [];
    const guard = manifest.portalLighting.legibilityGuard ?? {
      rightEdgeSpillCap: 0.42,
      lyricsColumnSide: 'right' as const,
      cutSnapWindowMs: 80,
    };
    const smokeTracks = manifest.smokeFx?.tracks ?? [];

    return {
      tier,
      manifest,
      smokeTracks,
      sampleEdgeLights: (currentTime) =>
        sampleThltEdgeLights(track, edgeMapping, shotCuts, guard, currentTime),
    };
  } catch {
    return null;
  }
}

export function loadTheaterBundle(
  manifestUrl: string | undefined,
  onReady: (bundle: TheaterBundleRuntime) => void,
): void {
  if (!manifestUrl) return;
  void fetchTheaterBundle(manifestUrl).then((bundle) => {
    if (bundle) onReady(bundle);
  });
}
