import { neighbourTable } from '../world/hex';
import { Rng, hash32 } from '../world/rng';
import { WORLD_SIZES, type WorldData, type WorldSizeId } from '../world/types';
import { applyCultureToBiomes, placeRealms, type GenCtx } from './realms';
import { placeMasters } from './masters';
import { placeSmiths } from './smiths';
import { nameRegions } from './regions';
import { buildRoads } from './roads';
import { placeSites } from './sites';
import { generateTerrain, landmasses } from './terrain';

/**
 * Generate the whole world from a seed: terrain and climate → rivers and lakes → realms → regional identity →
 * settlements, holds, ruins and camps → roads, bridges and fords → named regions. Deterministic: the same seed and
 * size always give the same world (the save file only stores the seed).
 */
export function generateWorld(seed: number, size: WorldSizeId = 'large'): WorldData {
  const { width, height } = WORLD_SIZES[size];
  const d = { width, height };
  const nb = neighbourTable(d);
  const t = generateTerrain(d, seed, nb);
  let lm = landmasses(d, t.biome, nb);
  const ctx: GenCtx = {
    ...d,
    seed,
    size,
    nb,
    biome: t.biome,
    elevation: t.elevation,
    temperature: t.temperature,
    moisture: t.moisture,
    riverFlow: t.riverFlow,
    landmass: lm.id,
    landSizes: lm.sizes,
    usedNames: new Set(),
  };
  const realms = placeRealms(ctx, new Rng(hash32(seed, 2)));
  applyCultureToBiomes(ctx, realms);
  // Culture never turns land into water, but recompute anyway so land masses always match the biomes.
  lm = landmasses(d, t.biome, nb);
  ctx.landmass = lm.id;
  ctx.landSizes = lm.sizes;
  const { sites } = placeSites(ctx, realms, new Rng(hash32(seed, 3)));
  const { roads, crossing } = buildRoads(ctx, realms, sites, new Rng(hash32(seed, 4)), t.riverTo, t.riverFlow, t.riverMajor);
  const { region, regions } = nameRegions(ctx, realms, new Rng(hash32(seed, 5)));
  // Masters last, on their own random stream, so adding them changes nothing else in a world.
  const masters = placeMasters(ctx, realms, sites, new Rng(hash32(seed, 6)));
  const smiths = placeSmiths(ctx, realms, sites, new Rng(hash32(seed, 8)));
  const siteAt = new Map<number, number>();
  sites.forEach((s, k) => siteAt.set(s.tile, k));
  return {
    seed,
    size,
    width,
    height,
    biome: t.biome,
    elevation: t.elevation,
    moisture: t.moisture,
    temperature: t.temperature,
    riverTo: t.riverTo,
    riverFlow: t.riverFlow,
    riverMinor: t.riverMinor,
    riverMajor: t.riverMajor,
    crossing,
    roads,
    realm: realms.realm,
    region,
    landmass: lm.id,
    realms: realms.realms,
    sites,
    regions,
    masters,
    smiths,
    neighbours: nb,
    siteAt,
  };
}
