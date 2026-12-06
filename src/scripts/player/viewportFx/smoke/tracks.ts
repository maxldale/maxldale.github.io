import type { IndexedLine } from '../../syncTypes';
import { clamp01 } from '../math';
import { buildCarCloudEmitters } from './carClouds';
import { buildCarRimWispEmitters } from './carWisps';
import { buildCarExhaustEmitters } from './exhaustPreset';
import { buildGunSmokeEmitters } from './gunPreset';
import { CAR_EXHAUST_TAIL_SEC, CAR_SMOKE_TAIL_SEC, type SmokeCueTrack } from './types';

export function probeLiveSmokeTracks(
  tracks: readonly SmokeCueTrack[],
  currentTime: number,
): { anyLive: boolean; muzzleFlash: number } {
  let anyLive = false;
  let muzzleFlash = 0;

  for (const track of tracks) {
    if (currentTime < track.start || currentTime > track.until) continue;
    anyLive = true;
    if (track.kind === 'gunSmoke') {
      for (const h of track.hits) {
        const age = currentTime - h;
        if (age >= 0 && age <= 0.22) {
          muzzleFlash = Math.max(muzzleFlash, Math.pow(1 - clamp01(age / 0.22), 2.0) * 0.38);
        }
      }
    }
  }
  return { anyLive, muzzleFlash };
}

export function indexSmokeCues(lines: IndexedLine[]): SmokeCueTrack[] {
  const tracks: SmokeCueTrack[] = [];
  let prevCarSmokeEnd = -999;
  let prevExhaustEnd = -999;

  lines.forEach((line, idx) => {
    const hasSmoke = line.viewportFx.includes('smoke');
    const hasGunSmoke = line.viewportFx.includes('gunSmoke');
    const hasCarSmoke = line.viewportFx.includes('carSmoke');
    if (!hasSmoke && !hasGunSmoke && !hasCarSmoke) return;
    const end = line.end ?? line.start + 4;
    const rawHits = line.words.flatMap((w) => (w.hits.length > 0 ? w.hits : []));

    if (hasSmoke) {
      const isNonVerbalOnly =
        line.words.length > 0 && line.words.every((w) => w.el.dataset.wordType === 'non-verbal');
      const hits = isNonVerbalOnly ? (rawHits.length > 0 ? rawHits : [line.start]) : [];
      const stacked = line.start - prevCarSmokeEnd < 12;
      const seed = (idx + 1) * 101.7;
      const emitters = [
        ...buildCarCloudEmitters(line.start, end, hits, seed, stacked),
        ...buildCarRimWispEmitters(line.start, end, hits, seed, stacked),
      ];
      const until = Math.max(end + CAR_SMOKE_TAIL_SEC, ...emitters.map((p) => p.birth + p.life));
      tracks.push({ kind: 'smoke', start: line.start, end, until, hits, emitters });
      prevCarSmokeEnd = end;
    }

    if (hasCarSmoke) {
      const isNonVerbalOnly =
        line.words.length > 0 && line.words.every((w) => w.el.dataset.wordType === 'non-verbal');
      const hits = isNonVerbalOnly ? (rawHits.length > 0 ? rawHits : [line.start]) : [];
      const stacked = line.start - prevExhaustEnd < 12;
      const seed = (idx + 1) * 157.3;
      const emitters = buildCarExhaustEmitters(line.start, end, hits, seed, stacked);
      const until = Math.max(end + CAR_EXHAUST_TAIL_SEC, ...emitters.map((p) => p.birth + p.life));
      tracks.push({ kind: 'carSmoke', start: line.start, end, until, hits, emitters });
      prevExhaustEnd = end;
    }

    if (hasGunSmoke) {
      const hits = rawHits.length > 0 ? rawHits : [line.start];
      const longHold = hits.length === 1 && end - line.start >= 8;
      const emitters = buildGunSmokeEmitters(hits, longHold, (idx + 1) * 211.3);
      const until = Math.max(end + 3.0, ...emitters.map((p) => p.birth + p.life));
      tracks.push({ kind: 'gunSmoke', start: line.start, end, until, hits, emitters });
    }
  });

  return tracks;
}
