import type { PortalEdgeName } from './portalLightingFx';
import type {
  TheaterBundleRuntime,
  TheaterEdgeStopMap,
  TheaterManifest,
  TheaterTierName,
  TheaterTierOverride,
  ThltBinaryTrack,
} from './theaterTypes';
import { parseThltBinary, sampleThltEdgeLights } from './thltBinary';
import { createThltSampleScratch } from './thltSample';

interface NetworkConnectionHint {
  saveData?: boolean;
  effectiveType?: string;
  downlink?: number;
}

const TIER_ORDER: readonly TheaterTierName[] = ['lite', 'standard', 'high', 'ultra'];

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

function buildFallbackChain(startTier: TheaterTierName): TheaterTierName[] {
  const startIdx = TIER_ORDER.indexOf(startTier);
  const chain: TheaterTierName[] = [];
  for (let i = startIdx; i >= 0; i--) {
    chain.push(TIER_ORDER[i]);
  }
  return chain;
}

function resolveRelativeUrl(manifestUrl: string, assetPath: string): string {
  const slashIdx = manifestUrl.lastIndexOf('/');
  const base = slashIdx >= 0 ? manifestUrl.slice(0, slashIdx + 1) : '/';
  return `${base}${assetPath}`;
}

export interface FetchTheaterBundleOptions {
  signal?: AbortSignal;
  override?: TheaterTierOverride;
}

export async function fetchTheaterBundle(
  manifestUrl: string,
  options: FetchTheaterBundleOptions = {},
): Promise<TheaterBundleRuntime | null> {
  const { signal, override } = options;
  try {
    const manifestRes = await fetch(manifestUrl, { credentials: 'same-origin', signal });
    if (!manifestRes.ok || signal?.aborted) return null;
    const manifest = (await manifestRes.json()) as TheaterManifest;
    if (!manifest?.portalLighting?.tiers || signal?.aborted) return null;

    const selectedTier = selectTheaterTier(manifest, override);
    const tiers = manifest.portalLighting.tiers;
    const edgeStopMapping = manifest.portalLighting.edgeStopMapping;
    const fallbackChain = buildFallbackChain(selectedTier);

    let track: ThltBinaryTrack | null = null;
    let activeEdgeMapping: Record<PortalEdgeName, TheaterEdgeStopMap> | null = null;
    let loadedTier: TheaterTierName | null = null;

    for (const candidate of fallbackChain) {
      if (signal?.aborted) return null;
      const tierDesc = tiers[candidate];
      const edgeMapping = edgeStopMapping?.[candidate];
      if (!tierDesc?.url || !edgeMapping) continue;
      try {
        const binRes = await fetch(resolveRelativeUrl(manifestUrl, tierDesc.url), {
          credentials: 'same-origin',
          signal,
        });
        if (!binRes.ok) continue;
        const parsed = parseThltBinary(await binRes.arrayBuffer());
        if (parsed) {
          track = parsed;
          activeEdgeMapping = edgeMapping;
          loadedTier = candidate;
          break;
        }
      } catch (err) {
        if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return null;
        }
      }
    }

    if (signal?.aborted) return null;

    const shotCuts = manifest.portalLighting.shotCuts ?? [];
    const guard = manifest.portalLighting.legibilityGuard ?? {
      rightEdgeSpillCap: 0.42,
      lyricsColumnSide: 'right' as const,
      cutSnapWindowMs: 80,
    };
    const smokeTracks = manifest.smokeFx?.tracks ?? [];
    const rayBursts = manifest.portalLighting.rayBursts ?? [];
    const dialogueFx = manifest.dialogueFx;
    const scratch = createThltSampleScratch();

    return {
      tier: override && override !== 'auto' ? override : (loadedTier ?? selectedTier),
      manifest,
      smokeTracks,
      rayBursts,
      dialogueFx,
      sampleEdgeLights: (currentTime, isStackedMobile = false) =>
        track && activeEdgeMapping
          ? sampleThltEdgeLights(
              track,
              activeEdgeMapping,
              shotCuts,
              guard,
              currentTime,
              isStackedMobile,
              scratch,
            )
          : null,
    };
  } catch {
    return null;
  }
}

export function loadTheaterBundle(
  manifestUrl: string | undefined,
  onReady: (bundle: TheaterBundleRuntime) => void,
  options: FetchTheaterBundleOptions = {},
): () => void {
  if (!manifestUrl) return () => {};
  const controller = new AbortController();
  const externalSignal = options.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
      return () => {};
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  void fetchTheaterBundle(manifestUrl, { signal: controller.signal, override: options.override }).then(
    (bundle) => {
      if (bundle && !controller.signal.aborted) onReady(bundle);
    },
  );

  return () => {
    externalSignal?.removeEventListener('abort', onExternalAbort);
    controller.abort();
  };
}
