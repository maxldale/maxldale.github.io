import type { PortalEdgeName } from './portal/types';
import {
  buildFallbackChain, DEFAULT_LEGIBILITY_GUARD, detectDeviceQualityTier,
  resolveRelativeManifestUrl, selectTheaterTier, stepDownTheaterTier,
} from './theaterTier';
import type {
  TheaterBundleRuntime, TheaterEdgeStopMap, TheaterManifest,
  TheaterTierName, TheaterTierOverride, ThltBinaryTrack,
} from './theaterTypes';
import { parseThltBinary, sampleThltEdgeLights } from './thltBinary';
import { createThltSampleScratch } from './thltLamp';

export { detectDeviceQualityTier, selectTheaterTier, stepDownTheaterTier };

export interface FetchTheaterBundleOptions {
  signal?: AbortSignal;
  override?: TheaterTierOverride;
}

function selectCorroboratedSmokeTracks(manifest: TheaterManifest) {
  const tracks = manifest.smokeFx?.tracks ?? [];
  const cues = manifest.smokeFx?.cues;
  if (!cues || cues.length === 0) return tracks;
  const uncorroboratedIds = new Set(
    cues
      .filter((c) => c.kind !== 'gunSmoke' && c.provenance?.source === 'lyric')
      .map((c) => c.id),
  );
  return tracks.filter((t) => !t.id || !uncorroboratedIds.has(t.id));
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
    const { tiers, edgeStopMapping } = manifest.portalLighting;
    let track: ThltBinaryTrack | null = null;
    let activeEdgeMapping: Record<PortalEdgeName, TheaterEdgeStopMap> | null = null;
    let loadedTier: TheaterTierName | null = null;

    for (const candidate of buildFallbackChain(selectedTier)) {
      if (signal?.aborted) return null;
      const tierDesc = tiers[candidate];
      const edgeMapping = edgeStopMapping?.[candidate];
      if (!tierDesc?.url || !edgeMapping) continue;
      try {
        const binRes = await fetch(resolveRelativeManifestUrl(manifestUrl, tierDesc.url), {
          credentials: 'same-origin', signal,
        });
        if (!binRes.ok) continue;
        const parsed = parseThltBinary(await binRes.arrayBuffer());
        if (parsed) { track = parsed; activeEdgeMapping = edgeMapping; loadedTier = candidate; break; }
      } catch (err) {
        if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) return null;
      }
    }
    if (signal?.aborted) return null;

    const shotCuts = manifest.portalLighting.shotCuts ?? [];
    const guard = manifest.portalLighting.legibilityGuard ?? DEFAULT_LEGIBILITY_GUARD;
    const scratch = createThltSampleScratch();
    return {
      tier: override && override !== 'auto' ? override : (loadedTier ?? selectedTier),
      manifest,
      videoMeta: manifest.video,
      smokeTracks: selectCorroboratedSmokeTracks(manifest),
      rayBursts: manifest.portalLighting.rayBursts ?? [],
      dialogueFx: manifest.dialogueFx,
      sampleEdgeLights: (currentTime, isStackedMobile = false) =>
        track && activeEdgeMapping
          ? sampleThltEdgeLights(track, activeEdgeMapping, shotCuts, guard, currentTime, isStackedMobile, scratch)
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
  const ext = options.signal;
  const onAbort = () => controller.abort();
  if (ext?.aborted) { controller.abort(); return () => {}; }
  ext?.addEventListener('abort', onAbort, { once: true });
  void fetchTheaterBundle(manifestUrl, { signal: controller.signal, override: options.override }).then((bundle) => {
    if (bundle && !controller.signal.aborted) onReady(bundle);
  });
  return () => { ext?.removeEventListener('abort', onAbort); controller.abort(); };
}
