import { BIOMES, type Biome } from '../world/biomes';
import type { Rng } from '../world/rng';
import type { GeoRegion } from '../world/types';
import { regionName, uniqueName, type Tongue } from './names';
import type { GenCtx, RealmResult } from './realms';

type Kind = GeoRegion['kind'];

const GROUP: Partial<Record<Biome, Kind>> = {
  forest: 'forest',
  elderwood: 'forest',
  darkwood: 'forest',
  taiga: 'forest',
  mountains: 'mountains',
  peaks: 'mountains',
  hills: 'hills',
  desert: 'desert',
  badlands: 'badlands',
  marsh: 'marsh',
  tundra: 'tundra',
  glacier: 'tundra',
  ashland: 'ashland',
  grassland: 'plains',
  steppe: 'plains',
  ocean: 'sea',
  sea: 'sea',
  lake: 'lake',
};

const MIN_SIZE: Record<Kind, number> = { forest: 30, mountains: 14, hills: 60, desert: 25, badlands: 18, marsh: 45, tundra: 40, ashland: 25, plains: 500, sea: 120, lake: 6, isle: 6 };

/** Name the larger forests, ranges, deserts, seas and islands, and find a good label anchor for each. */
export function nameRegions(ctx: GenCtx, r: RealmResult, rng: Rng): { region: Int16Array; regions: GeoRegion[] } {
  const n = ctx.width * ctx.height;
  const region = new Int16Array(n).fill(-1);
  const regions: GeoRegion[] = [];
  const scale = (ctx.width * ctx.height) / (256 * 192);
  const seen = new Uint8Array(n);
  const kindOf = (i: number) => GROUP[BIOMES[ctx.biome[i]]];

  const label = (tiles: number[], kind: Kind, inComp: (i: number) => boolean) => {
    // Most interior tile: BFS inwards from the component's edge.
    const depth = new Map<number, number>();
    const queue: number[] = [];
    for (const i of tiles) {
      let edge = false;
      for (let q = 0; q < 6; q++) {
        const j = ctx.nb[i * 6 + q];
        if (j < 0 || !inComp(j)) edge = true;
      }
      if (edge) {
        depth.set(i, 0);
        queue.push(i);
      }
    }
    let anchor = tiles[0];
    let best = -1;
    for (let h = 0; h < queue.length; h++) {
      const i = queue[h];
      const d = depth.get(i)!;
      if (d > best) {
        best = d;
        anchor = i;
      }
      for (let q = 0; q < 6; q++) {
        const j = ctx.nb[i * 6 + q];
        if (j >= 0 && inComp(j) && !depth.has(j)) {
          depth.set(j, d + 1);
          queue.push(j);
        }
      }
    }
    const k = r.realm[anchor];
    const tongue: Tongue = k >= 0 ? r.realms[k].culture : 'ancient';
    const dark = tiles.filter((i) => BIOMES[ctx.biome[i]] === 'darkwood').length > tiles.length / 2;
    const id = regions.length;
    regions.push({ id, kind, size: tiles.length, anchor, name: uniqueName(rng, ctx.usedNames, () => regionName(rng, kind, tongue, dark)) });
    return id;
  };

  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    const kind = kindOf(s);
    if (!kind) continue;
    const tiles: number[] = [];
    const stack = [s];
    seen[s] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      tiles.push(i);
      for (let q = 0; q < 6; q++) {
        const j = ctx.nb[i * 6 + q];
        if (j >= 0 && !seen[j] && kindOf(j) === kind) {
          seen[j] = 1;
          stack.push(j);
        }
      }
    }
    if (tiles.length < MIN_SIZE[kind] * (kind === 'lake' ? 1 : Math.sqrt(scale))) continue;
    const set = new Set(tiles);
    const id = label(tiles, kind, (i) => set.has(i));
    for (const i of tiles) region[i] = id;
  }

  // Islands: land masses smaller than a tenth of the largest.
  const main = Math.max(...ctx.landSizes);
  ctx.landSizes.forEach((size, lm) => {
    if (size < MIN_SIZE.isle || size > main / 10) return;
    const tiles: number[] = [];
    for (let i = 0; i < n; i++) if (ctx.landmass[i] === lm) tiles.push(i);
    label(tiles, 'isle', (i) => ctx.landmass[i] === lm);
  });
  return { region, regions };
}
