import type { IndexedLine } from './syncTypes';
import { createPoliceFxLayer } from './viewportFx/policeFx';
import { createPortalLightingFxLayer } from './viewportFx/portalLightingFx';
import { createSmokeFxLayer } from './viewportFx/smokeFx';
import { loadTheaterBundle } from './viewportFx/theaterBundle';
import type { TheaterBundleRuntime } from './viewportFx/theaterTypes';
import { createTunnelVisionFxLayer } from './viewportFx/tunnelVisionFx';
import type { ViewportFxLayer, ViewportFxTargets, ViewportLightState } from './viewportFx/types';

export interface ViewportFxController {
  update: (lines: IndexedLine[], activeIndices: Set<number>, currentTime: number) => void;
  reset: () => void;
}

export type { ViewportFxTargets } from './viewportFx/types';

export function createViewportFxController(
  targets: ViewportFxTargets,
  lines: IndexedLine[],
): ViewportFxController {
  let runtimeBundle: TheaterBundleRuntime | null = null;
  const smokeLayer = createSmokeFxLayer(targets, lines);
  const layers: ViewportFxLayer[] = [
    createPoliceFxLayer(targets),
    createTunnelVisionFxLayer(targets, lines),
    smokeLayer,
    createPortalLightingFxLayer(targets, {
      sampleEdgeLights: (frame) => runtimeBundle?.sampleEdgeLights(frame.currentTime) ?? null,
    }),
  ];

  loadTheaterBundle(targets.theaterManifestUrl, (bundle) => {
    runtimeBundle = bundle;
    if (bundle.smokeTracks.length > 0) {
      smokeLayer.setCustomTracks(bundle.smokeTracks);
    }
  });

  return {
    update: (allLines, activeIndices, currentTime) => {
      const light: ViewportLightState = {
        policeLevel: 0,
        policeRed: 0,
        policeBlue: 0,
        muzzleFlash: 0,
        tunnelLevel: 0,
        smokeDensity: 0,
      };
      const frame = { lines: allLines, activeIndices, currentTime, light };
      for (const layer of layers) layer.update(frame);
    },
    reset: () => {
      for (const layer of layers) layer.reset();
    },
  };
}
