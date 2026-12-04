import { BIOMES, BIOME_DEFS, FOREST_BIOMES, type Biome } from '../world/biomes';
import { hexDistance } from '../world/hex';
import type { Rng } from '../world/rng';
import type { Culture, Site, SiteKind } from '../world/types';
import { siteName, uniqueName, word, type Tongue } from './names';
import type { GenCtx, RealmResult } from './realms';

const DESCRIPTIONS: Record<SiteKind, string[]> = {
  city: ['A walled city of towers and banners, seat of the realm’s lord.', 'A great city of stone, its markets loud with a dozen tongues.'],
  town: ['A market town with a stout palisade and a busy inn.', 'A river town of timber halls, mills and quarrelsome guilds.', 'A walled town on the old road, smelling of tannery and bread.'],
  village: ['A handful of thatched houses, a well and a wary reeve.', 'A farming hamlet behind a hedge and a ditch.', 'A fishing village of nets and smoke-houses.'],
  elvenHaven: ['Lamplit halls woven among the boughs of ancient trees.', 'A hidden refuge of the Elves beside singing water.'],
  dwarfHold: ['Great carved gates in the mountainside, and the ring of hammers within.', 'A dwarven hold of a thousand halls, lit by forge and lantern.'],
  mine: ['Dwarven delvings where ore carts rumble in the dark.', 'A mine of silver and iron guarded by grim dwarves.'],
  outpost: ['A border watch-tower with a beacon ready to be lit.', 'A small fort keeping the marches, its garrison bored and nervous.'],
  port: ['A harbour town of quays, warehouses and creaking ships.'],
  ruin: ['Broken towers of an older age, swallowed by ivy and rumour.', 'The shattered halls of a forgotten kingdom. Something still stirs below.', 'Toppled pillars and a stair going down into darkness.'],
  barrow: ['Grass-grown burial mounds ringed with standing stones.', 'Ancient tombs of forgotten kings. The locals will not go near at night.'],
  wizardTower: ['A lonely tower where a wizard watches the stars and the roads.', 'A tall spire of pale stone; lights burn in its high windows at all hours.'],
  orcCamp: ['A stinking camp of hide tents, cookfires and crude palisades.', 'An orc warren dug into the hillside, bristling with spears.'],
  stronghold: ['A black fortress of jagged walls, its forges belching smoke.', 'The warlord’s citadel, ringed by spiked ditches and gibbets.'],
  banditCamp: ['An outlaw hideout in a hollow, with lookouts in the trees.', 'A camp of cut-throats and deserters preying on the roads.'],
  ferry: ['A ferry landing with a rope-hauled barge and a toll-hut.'],
  academy: ['A weapon academy in a lonely high place. Few know the way, and the master accepts only worthy students.'],
};

const passableLand = (b: Biome) => BIOME_DEFS[b].cost !== null && !BIOME_DEFS[b].water;

export interface SiteResult {
  sites: Site[];
}

export function placeSites(ctx: GenCtx, r: RealmResult, rng: Rng): SiteResult {
  const n = ctx.width * ctx.height;
  const scale = (ctx.width * ctx.height) / (256 * 192);
  const sites: Site[] = [];
  const taken = new Map<number, Site>();
  const counts: Partial<Record<SiteKind, number>> = {};
  const biomeAt = (i: number) => BIOMES[ctx.biome[i]];
  const nearWater = (i: number, kinds: Biome[] = ['sea', 'ocean']) => {
    for (let q = 0; q < 6; q++) {
      const j = ctx.nb[i * 6 + q];
      if (j >= 0 && kinds.includes(biomeAt(j))) return true;
    }
    return false;
  };
  const free = (i: number, minDist: number) => {
    for (const s of sites) if (hexDistance(ctx, s.tile, i) < minDist) return false;
    return true;
  };

  const add = (kind: SiteKind, tile: number, o: Partial<Site> & { culture: Site['culture']; name: string }): Site => {
    counts[kind] = (counts[kind] ?? 0) + 1;
    const hostile = kind === 'orcCamp' || kind === 'stronghold' || kind === 'banditCamp';
    const s: Site = {
      id: `${kind}-${counts[kind]}`,
      kind,
      tile,
      realm: r.realm[tile],
      level: 1,
      port: false,
      hostile,
      description: rng.pick(DESCRIPTIONS[kind]),
      ...o,
    };
    sites.push(s);
    taken.set(tile, s);
    return s;
  };

  /**
   * Best free tile among `pool` by `score` (plus noise), at least `minDist` from other sites. `spread` rewards
   * distance from existing sites so settlements fill the land instead of lining one coast.
   */
  const best = (pool: number[], score: (i: number) => number, minDist: number, spread = 0): number => {
    let top = -1;
    let topS = -Infinity;
    for (const i of pool) {
      if (taken.has(i) || !passableLand(biomeAt(i))) continue;
      const s = score(i);
      if (s === -Infinity) continue;
      let sn = s + rng.next() * 1.2;
      if (spread) {
        let near = 14;
        for (const o of sites) near = Math.min(near, hexDistance(ctx, o.tile, i));
        sn += spread * near;
      }
      if (sn > topS && free(i, minDist)) {
        topS = sn;
        top = i;
      }
    }
    return top;
  };

  const tongueOf = (c: Culture): Tongue => c;
  const settlementScore = (i: number) => {
    const b = biomeAt(i);
    let s = 0;
    if (b === 'grassland' || b === 'steppe' || b === 'beach') s += 1;
    else if (b === 'hills' || FOREST_BIOMES.has(b)) s += 0.4;
    else if (b === 'mountains' || b === 'marsh' || b === 'glacier' || b === 'desert') s -= 1;
    if (ctx.riverFlow[i] > 0) s += 1;
    if (nearWater(i)) s += 0.4;
    return s;
  };

  // --- Realms --------------------------------------------------------------------------------------------
  const realmTiles: number[][] = r.realms.map(() => []);
  for (let i = 0; i < n; i++) if (r.realm[i] >= 0) realmTiles[r.realm[i]].push(i);

  r.realms.forEach((realm, k) => {
    const cap = r.capitals[k];
    const c = realm.culture;
    const t = tongueOf(c);
    const nm = (form: Parameters<typeof siteName>[1]) => uniqueName(rng, ctx.usedNames, () => siteName(rng, form, t));
    const capital =
      c === 'men'
        ? add('city', cap, { culture: c, level: 3, name: uniqueName(rng, ctx.usedNames, () => word(rng, 'men')), port: nearWater(cap) })
        : c === 'elves'
          ? add('elvenHaven', cap, { culture: c, level: 3, name: nm('elvenHaven') })
          : c === 'dwarves'
            ? add('dwarfHold', cap, { culture: c, level: 3, name: nm('dwarfHold') })
            : add('stronghold', cap, { culture: c, level: 5, name: nm('stronghold') });
    realm.capital = capital.id;

    const tiles = realmTiles[k];
    const area = tiles.length;
    const marches = tiles.filter((i) => r.cost[i] > 0.6 * Math.max(...tiles.map((x) => r.cost[x])));
    if (c === 'men') {
      for (let m = 0; m < Math.min(4, Math.max(1, Math.round(area / 500))); m++) {
        const i = best(tiles, settlementScore, 7, 0.25);
        if (i >= 0) add('town', i, { culture: c, level: 2, name: uniqueName(rng, ctx.usedNames, () => word(rng, 'men')), port: nearWater(i) });
      }
      for (let m = 0; m < Math.min(7, Math.max(2, Math.round(area / 230))); m++) {
        const i = best(tiles, settlementScore, 5, 0.25);
        if (i >= 0) add('village', i, { culture: c, level: 1, name: uniqueName(rng, ctx.usedNames, () => word(rng, 'men')) });
      }
      for (let m = 0; m < rng.int(1, 2); m++) {
        const i = best(marches, (x) => (biomeAt(x) === 'hills' ? 1 : 0) + (ctx.riverFlow[x] ? 0.3 : 0), 6);
        if (i >= 0) add('outpost', i, { culture: c, level: 1, name: nm('outpost') });
      }
    } else if (c === 'elves') {
      for (let m = 0; m < rng.int(1, 2); m++) {
        const i = best(tiles, (x) => (FOREST_BIOMES.has(biomeAt(x)) ? 1 : -2) + (ctx.riverFlow[x] ? 0.5 : 0), 6);
        if (i >= 0) add('village', i, { culture: c, level: 1, name: nm('elvenHaven') });
      }
    } else if (c === 'dwarves') {
      for (let m = 0; m < rng.int(2, 3); m++) {
        const i = best(tiles, (x) => (biomeAt(x) === 'mountains' ? 1.2 : biomeAt(x) === 'hills' ? 0.8 : -2), 5);
        if (i >= 0) add('mine', i, { culture: c, level: 1, name: nm('mine') });
      }
      const i = best(tiles, (x) => (biomeAt(x) === 'hills' ? 1 : biomeAt(x) === 'grassland' ? 0.6 : -1) + (ctx.riverFlow[x] ? 0.5 : 0), 6);
      if (i >= 0) add('town', i, { culture: c, level: 2, name: uniqueName(rng, ctx.usedNames, () => word(rng, 'dwarves')) });
    } else {
      for (let m = 0; m < Math.min(6, Math.max(3, Math.round(area / 280))); m++) {
        const i = best(tiles, () => 0, 5, 0.3);
        if (i >= 0) add('orcCamp', i, { culture: c, level: rng.int(2, 4), name: nm('orcCamp') });
      }
    }
  });

  // --- The wilds ----------------------------------------------------------------------------------------
  const land: number[] = [];
  const wild: number[] = [];
  for (let i = 0; i < n; i++) {
    if (!passableLand(biomeAt(i))) continue;
    land.push(i);
    if (r.realm[i] < 0) wild.push(i);
  }
  const orcCaps = r.capitals.filter((_, k) => r.realms[k].hostile);
  const menCaps = r.capitals.filter((_, k) => r.realms[k].culture === 'men');
  const distTo = (i: number, list: number[]) => Math.min(Infinity, ...list.map((c) => hexDistance(ctx, i, c)));

  // Orc camps spill over the borders of the Orc lands.
  for (let m = 0; m < Math.round(4 * scale) + 1; m++) {
    const i = best(wild, (x) => -distTo(x, orcCaps) / 10, 6);
    if (i >= 0) add('orcCamp', i, { culture: 'orcs', level: rng.int(1, 3), name: uniqueName(rng, ctx.usedNames, () => siteName(rng, 'orcCamp', 'orcs')) });
  }
  // Bandits haunt the wild borderlands of the realms of Men.
  for (let m = 0; m < Math.round(3 * scale) + 1; m++) {
    const i = best(wild, (x) => -Math.abs(distTo(x, menCaps) - 22 * Math.sqrt(scale)) / 8, 6);
    if (i >= 0) add('banditCamp', i, { culture: 'wild', level: rng.int(1, 2), name: uniqueName(rng, ctx.usedNames, () => siteName(rng, 'banditCamp', 'men')) });
  }
  // Ruins of older ages everywhere, more in rough country.
  for (let m = 0; m < Math.round(14 * scale); m++) {
    const pool = rng.chance(0.75) ? wild : land;
    const i = best(pool, (x) => (['hills', 'forest', 'darkwood', 'marsh', 'badlands', 'desert', 'elderwood'].includes(biomeAt(x)) ? 1 : 0), 6, 0.2);
    if (i < 0) continue;
    const b = biomeAt(i);
    add('ruin', i, {
      culture: 'ancient',
      level: Math.min(5, rng.int(1, 3) + (b === 'darkwood' || b === 'ashland' ? 1 : 0) + (distTo(i, orcCaps) < 30 ? 1 : 0)),
      hostile: false,
      name: uniqueName(rng, ctx.usedNames, () => siteName(rng, 'ruin', 'ancient')),
    });
  }
  for (let m = 0; m < Math.round(5 * scale); m++) {
    const i = best(land, (x) => (biomeAt(x) === 'hills' ? 1.5 : biomeAt(x) === 'grassland' || biomeAt(x) === 'steppe' ? 0.6 : -1), 6);
    if (i >= 0) add('barrow', i, { culture: 'ancient', level: rng.int(2, 3), name: uniqueName(rng, ctx.usedNames, () => siteName(rng, 'barrow', 'ancient')) });
  }
  for (let m = 0; m < Math.max(2, Math.round(3 * Math.sqrt(scale))); m++) {
    const tiles = sites.map((s) => s.tile);
    const i = best(land.filter((_, k) => k % 5 === 0), (x) => Math.min(20, distTo(x, tiles)) / 4 + (biomeAt(x) === 'hills' ? 0.5 : 0), 10);
    if (i >= 0) add('wizardTower', i, { culture: 'wild', level: 2, name: uniqueName(rng, ctx.usedNames, () => siteName(rng, 'wizardTower', 'ancient')) });
  }

  // Islands: a fishing village or a lonely ruin on every island of some size.
  const mainSize = Math.max(...ctx.landSizes);
  const islandTiles = new Map<number, number[]>();
  for (const i of land) {
    const lm = ctx.landmass[i];
    if (ctx.landSizes[lm] >= 6 && ctx.landSizes[lm] < mainSize) {
      if (!islandTiles.has(lm)) islandTiles.set(lm, []);
      islandTiles.get(lm)!.push(i);
    }
  }
  for (const [, tiles] of islandTiles) {
    if (tiles.some((i) => taken.has(i))) continue;
    if (tiles.length >= 14 && rng.chance(0.7)) {
      const i = best(tiles, (x) => (nearWater(x) ? 1 : 0) + settlementScore(x), 3);
      if (i >= 0) add('village', i, { culture: 'men', level: 1, port: nearWater(i), name: uniqueName(rng, ctx.usedNames, () => word(rng, 'men')) });
    } else if (rng.chance(0.6)) {
      const i = best(tiles, () => 0, 3);
      if (i >= 0) add('ruin', i, { culture: 'ancient', level: rng.int(1, 3), name: uniqueName(rng, ctx.usedNames, () => siteName(rng, 'ruin', 'ancient')) });
    }
  }

  // Ports: friendly coastal settlements; every coastal land mass with settlements gets at least one.
  for (const s of sites) {
    if (s.hostile || !['city', 'town', 'elvenHaven', 'village'].includes(s.kind)) continue;
    if (nearWater(s.tile) && (s.level >= 2 || ctx.landSizes[ctx.landmass[s.tile]] < mainSize)) s.port = true;
  }
  const byMass = new Map<number, Site[]>();
  for (const s of sites) {
    const lm = ctx.landmass[s.tile];
    if (!byMass.has(lm)) byMass.set(lm, []);
    byMass.get(lm)!.push(s);
  }
  for (const [, list] of byMass) {
    if (list.some((s) => s.port)) continue;
    const coastal = list.filter((s) => !s.hostile && ['town', 'village', 'city', 'elvenHaven'].includes(s.kind) && nearWater(s.tile));
    if (coastal.length) coastal.sort((a, b) => b.level - a.level)[0].port = true;
  }
  // The main land mass needs harbours spread around its coast so the sea is worth sailing.
  for (const realm of r.realms) {
    if (realm.hostile) continue;
    const own = sites.filter((s) => s.realm === realm.id);
    if (own.some((s) => s.port)) continue;
    const coast = realmTiles[realm.id].filter((i) => nearWater(i) && !taken.has(i));
    const i = best(coast, settlementScore, 5);
    if (i >= 0) add('port', i, { culture: realm.culture === 'dwarves' ? 'men' : realm.culture, level: 2, port: true, name: uniqueName(rng, ctx.usedNames, () => word(rng, 'men')) });
  }

  placeFerries(ctx, rng, sites, add, nearWater, mainSize);
  return { sites };
}

/** Ferries across narrow straits between a sizeable island and a larger land mass. */
function placeFerries(
  ctx: GenCtx,
  rng: Rng,
  sites: Site[],
  add: (kind: SiteKind, tile: number, o: Partial<Site> & { culture: Site['culture']; name: string }) => Site,
  nearWater: (i: number, kinds?: Biome[]) => boolean,
  mainSize: number,
): void {
  const n = ctx.width * ctx.height;
  const coastByMass = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const lm = ctx.landmass[i];
    if (lm < 0 || !passableLand(BIOMES[ctx.biome[i]]) || !nearWater(i)) continue;
    if (!coastByMass.has(lm)) coastByMass.set(lm, []);
    coastByMass.get(lm)!.push(i);
  }
  const masses = [...coastByMass.keys()].filter((lm) => ctx.landSizes[lm] >= 12).sort((a, b) => ctx.landSizes[a] - ctx.landSizes[b]);
  let made = 0;
  const maxFerries = Math.round(6 * Math.sqrt((ctx.width * ctx.height) / (256 * 192)));
  for (const lm of masses) {
    if (made >= maxFerries || ctx.landSizes[lm] >= mainSize) break;
    const mine = coastByMass.get(lm)!;
    let bestPair: [number, number] | null = null;
    let bestD = 7;
    for (const other of masses) {
      if (ctx.landSizes[other] <= ctx.landSizes[lm]) continue;
      for (const a of mine) {
        for (const b of coastByMass.get(other)!) {
          const dd = hexDistance(ctx, a, b);
          if (dd < bestD && dd >= 2) {
            bestD = dd;
            bestPair = [a, b];
          }
        }
      }
    }
    if (!bestPair) continue;
    const [a, b] = bestPair;
    if (sites.some((s) => s.tile === a || s.tile === b)) continue;
    if (sites.some((s) => s.kind === 'ferry' && (hexDistance(ctx, s.tile, a) < 6 || hexDistance(ctx, s.tile, b) < 6))) continue;
    const name = word(rng, 'men');
    const sa = add('ferry', a, { culture: 'men', level: 1, name: `${name} Ferry`, hostile: false });
    const sb = add('ferry', b, { culture: 'men', level: 1, name: `${name} Landing`, hostile: false });
    sa.ferryTo = sb.id;
    sb.ferryTo = sa.id;
    made++;
  }
}
