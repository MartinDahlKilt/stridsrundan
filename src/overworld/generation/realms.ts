import { BIOME_INDEX as BI, BIOMES, FOREST_BIOMES, type Biome } from '../world/biomes';
import { centreOf, hexDistance, tilesInRadius, type Dims } from '../world/hex';
import type { Rng } from '../world/rng';
import type { Culture, Realm, WorldSizeId } from '../world/types';
import { MinHeap } from './heap';
import { realmName, uniqueName, word } from './names';

export interface GenCtx extends Dims {
  seed: number;
  size: WorldSizeId;
  nb: Int32Array;
  biome: Uint8Array;
  elevation: Float32Array;
  temperature: Float32Array;
  moisture: Float32Array;
  riverFlow: Float32Array;
  landmass: Int32Array;
  landSizes: number[];
  usedNames: Set<string>;
}

const PLAN: Record<WorldSizeId, Culture[]> = {
  small: ['orcs', 'dwarves', 'elves', 'men', 'men', 'men'],
  medium: ['orcs', 'orcs', 'dwarves', 'elves', 'elves', 'men', 'men', 'men', 'men'],
  large: ['orcs', 'orcs', 'dwarves', 'dwarves', 'elves', 'elves', 'men', 'men', 'men', 'men', 'men'],
};

const COLORS: Record<Culture, string[]> = {
  men: ['#3d5a9e', '#2f7a5a', '#a07a22', '#6b4c9a', '#2f7f8f', '#8a3b5a', '#5a6e2a'],
  elves: ['#4f9a78', '#7fa860', '#5f8fa0'],
  dwarves: ['#9a6a32', '#6f7884'],
  orcs: ['#8a1f1a', '#5a1a3a'],
};

const LORE: Record<Culture, string[]> = {
  men: [
    'A realm of Men: walled towns, barley fields and a proud, quarrelsome nobility.',
    'Horse-lords and herders who keep the old roads and the beacon hills.',
    'A merchant kingdom grown rich on river trade and salt.',
    'Stubborn freeholders under a weary king, watching the eastern marches.',
  ],
  elves: ['An Elven realm hidden among ancient trees, slow to trust and slower to forget.', 'Fair folk of the deep woods who sing to the stars and guard their borders with bow and riddle.'],
  dwarves: ['Dwarven holds delved deep beneath the mountains, famed for steel, gold and grudges.', 'A dwarf-kingdom of forges and long halls, trading iron for grain with the lands of Men.'],
  orcs: ['A blighted land where war-bands muster under a cruel warlord. Smoke hangs over it day and night.', 'Orc-holds and slave-pits in a scorched country; its raiders harry every border.'],
};

/** Effort for a realm of the given culture to spread across a biome (Infinity = never). */
function spreadCost(culture: Culture, b: Biome): number {
  if (b === 'ocean' || b === 'sea' || b === 'lake') return Infinity;
  const t: Partial<Record<Biome, number>> =
    culture === 'men'
      ? { grassland: 1, steppe: 1.1, beach: 1, forest: 1.6, taiga: 1.8, hills: 1.4, marsh: 2.2, mountains: 4, peaks: 9, tundra: 2, glacier: 6, desert: 2.4, badlands: 2.6 }
      : culture === 'elves'
        ? { forest: 1, elderwood: 1, taiga: 1.4, grassland: 2.2, hills: 2.6, marsh: 2.4, mountains: 5, peaks: 9 }
        : culture === 'dwarves'
          ? { mountains: 1, hills: 1, peaks: 1.6, glacier: 2.2, tundra: 2.2, taiga: 2.2, grassland: 2.6, forest: 3 }
          : { badlands: 1, ashland: 1, steppe: 1, desert: 1.2, hills: 1, mountains: 1.4, grassland: 1.4, marsh: 1.6, forest: 1.9, taiga: 2, peaks: 5 };
  return t[b] ?? 3;
}

const BUDGET: Record<Culture, number> = { men: 30, elves: 17, dwarves: 15, orcs: 32 };

/** How good a tile is as the seat of a realm of this culture. */
function capitalScore(ctx: GenCtx, i: number, culture: Culture, around: (i: number, r: number) => number[]): number {
  const b = BIOMES[ctx.biome[i]];
  const c = centreOf(ctx, i);
  const u = c.x / ctx.width;
  const v = c.y / (ctx.height * 0.866);
  const t = ctx.temperature[i];
  const near = around(i, 3).map((j) => BIOMES[ctx.biome[j]]);
  const count = (pred: (b: Biome) => boolean) => near.filter(pred).length;
  const water = count((x) => x === 'sea' || x === 'ocean' || x === 'lake');
  switch (culture) {
    case 'men':
      if (!['grassland', 'steppe', 'beach', 'hills', 'forest'].includes(b)) return -1;
      return 1 + (ctx.riverFlow[i] > 0 ? 1.2 : 0) + (water > 0 && water < 12 ? 0.8 : 0) - Math.abs(t - 0.5) * 2 + count((x) => x === 'grassland') * 0.03;
    case 'elves':
      if (!FOREST_BIOMES.has(b)) return -1;
      return count((x) => FOREST_BIOMES.has(x)) * 0.08 - Math.abs(t - 0.45) * 2 + (ctx.riverFlow[i] > 0 ? 0.5 : 0);
    case 'dwarves':
      if (b !== 'hills' && b !== 'mountains') return -1;
      return count((x) => x === 'mountains' || x === 'peaks') * 0.12 + count((x) => x === 'hills') * 0.04 - (t < 0.12 ? 1 : 0);
    case 'orcs':
      if (['ocean', 'sea', 'lake', 'peaks', 'glacier', 'beach'].includes(b)) return -1;
      return u * 3 + Math.abs(v - 0.5) * -0.5 + count((x) => x === 'mountains' || x === 'badlands' || x === 'hills' || x === 'steppe') * 0.05 - water * 0.08;
  }
}

export interface RealmResult {
  realm: Int16Array;
  realms: Realm[];
  capitals: number[];
  /** Spreading cost from the realm's capital (for "core" vs "march" decisions). */
  cost: Float32Array;
}

export function placeRealms(ctx: GenCtx, rng: Rng): RealmResult {
  const n = ctx.width * ctx.height;
  const scale = ctx.width / 256;
  const plan = PLAN[ctx.size];
  const mainLand = Math.max(200, Math.max(...ctx.landSizes) * 0.04);
  const around = (i: number, r: number) => tilesInRadius(ctx, i, r);
  const spacing = Math.max(14, Math.round(ctx.width * 0.1));

  // Candidate tiles: every 2nd tile on decent-sized land.
  const candidates: number[] = [];
  for (let i = 0; i < n; i += 2) {
    const lm = ctx.landmass[i];
    if (lm >= 0 && ctx.landSizes[lm] >= mainLand) candidates.push(i);
  }
  const capitals: number[] = [];
  const cultures: Culture[] = [];
  for (const culture of plan) {
    const scored = candidates
      .map((i) => ({ i, s: capitalScore(ctx, i, culture, around) + rng.next() * 0.6 }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s);
    let chosen = -1;
    for (let relax = 1; relax >= 0.4 && chosen < 0; relax -= 0.2) {
      const min = spacing * relax;
      // Orcs stay well away from everyone (they are the far threat); others need ordinary spacing.
      const hit = scored.find(({ i }) => capitals.every((c, k) => hexDistance(ctx, i, c) >= min * (culture === 'orcs' || cultures[k] === 'orcs' ? 1.4 : 1)));
      if (hit) chosen = hit.i;
    }
    if (chosen < 0) continue;
    capitals.push(chosen);
    cultures.push(culture);
  }

  // Grow realms with a multi-source Dijkstra over culture-specific spreading costs.
  const realm = new Int16Array(n).fill(-1);
  const cost = new Float32Array(n).fill(Infinity);
  const heap = new MinHeap();
  capitals.forEach((c, k) => {
    realm[c] = k;
    cost[c] = 0;
    heap.push(c, 0);
  });
  while (heap.size) {
    const key = heap.peekKey();
    const i = heap.pop();
    if (key > cost[i]) continue;
    const k = realm[i];
    const culture = cultures[k];
    for (let q = 0; q < 6; q++) {
      const j = ctx.nb[i * 6 + q];
      if (j < 0) continue;
      const c = cost[i] + spreadCost(culture, BIOMES[ctx.biome[j]]);
      if (c > BUDGET[culture] * scale || c >= cost[j]) continue;
      cost[j] = c;
      realm[j] = k;
      heap.push(j, c);
    }
  }

  const realms: Realm[] = capitals.map((_, k) => {
    const culture = cultures[k];
    const tongue = culture;
    const base = uniqueName(rng, ctx.usedNames, () => word(rng, tongue));
    const sameBefore = cultures.slice(0, k).filter((c) => c === culture).length;
    return {
      id: k,
      name: realmName(rng, culture, base),
      culture,
      color: COLORS[culture][sameBefore % COLORS[culture].length],
      hostile: culture === 'orcs',
      capital: '',
      lore: rng.pick(LORE[culture]),
    };
  });
  return { realm, realms, capitals, cost };
}

/**
 * Regional identity painted onto the land: Elven forests become elder woods, forests near the Orc lands rot into dark
 * woods, and the heart of an Orc realm is a blighted ash waste.
 */
export function applyCultureToBiomes(ctx: GenCtx, r: RealmResult): void {
  const n = ctx.width * ctx.height;
  const scale = ctx.width / 256;
  // Forest components.
  const comp = new Int32Array(n).fill(-1);
  const comps: number[][] = [];
  for (let s = 0; s < n; s++) {
    if (comp[s] >= 0 || !FOREST_BIOMES.has(BIOMES[ctx.biome[s]])) continue;
    const list: number[] = [];
    const stack = [s];
    comp[s] = comps.length;
    while (stack.length) {
      const i = stack.pop()!;
      list.push(i);
      for (let q = 0; q < 6; q++) {
        const j = ctx.nb[i * 6 + q];
        if (j >= 0 && comp[j] < 0 && FOREST_BIOMES.has(BIOMES[ctx.biome[j]])) {
          comp[j] = comps.length;
          stack.push(j);
        }
      }
    }
    comps.push(list);
  }
  const orcCaps = r.capitals.filter((_, k) => r.realms[k].culture === 'orcs');
  const elfCaps = r.capitals.filter((_, k) => r.realms[k].culture === 'elves');
  for (const list of comps) {
    const hasElf = list.some((i) => elfCaps.includes(i)) || list.some((i) => r.realm[i] >= 0 && r.realms[r.realm[i]].culture === 'elves');
    if (hasElf) {
      // The whole wood belongs to the Elves' old song, but taiga stays pine.
      for (const i of list) if (ctx.biome[i] === BI.forest || r.realms[r.realm[i]]?.culture === 'elves') ctx.biome[i] = BI.elderwood;
      continue;
    }
    const nearOrcs = list.some((i) => (r.realm[i] >= 0 && r.realms[r.realm[i]].hostile) || orcCaps.some((c) => hexDistance(ctx, i, c) < 30 * scale));
    if (nearOrcs && list.length > 6) for (const i of list) ctx.biome[i] = BI.darkwood;
  }
  // The blighted heart of each Orc realm.
  for (let i = 0; i < n; i++) {
    const k = r.realm[i];
    if (k < 0 || !r.realms[k].hostile) continue;
    const b = BIOMES[ctx.biome[i]];
    const core = r.cost[i] < BUDGET.orcs * scale * 0.6;
    if (core && (b === 'grassland' || b === 'steppe' || b === 'tundra' || b === 'beach' || b === 'desert' || b === 'marsh')) ctx.biome[i] = BI.ashland;
    else if (b === 'grassland' && (i * 2654435761) % 3 === 0) ctx.biome[i] = BI.steppe;
  }
}
