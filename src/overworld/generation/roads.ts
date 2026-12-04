import { BIOMES, BIOME_DEFS } from '../world/biomes';
import { directionTo, hexDistance } from '../world/hex';
import type { Rng } from '../world/rng';
import type { Site } from '../world/types';
import { MinHeap } from './heap';
import type { GenCtx, RealmResult } from './realms';

/** Sites that sit on the road network. */
const ROAD_KINDS = new Set(['city', 'town', 'village', 'elvenHaven', 'dwarfHold', 'mine', 'outpost', 'port', 'ferry']);

export interface RoadResult {
  roads: Uint8Array;
  crossing: Uint8Array;
}

export function buildRoads(ctx: GenCtx, r: RealmResult, sites: Site[], rng: Rng, riverTo: Int32Array, riverFlow: Float32Array, riverMajor: number): RoadResult {
  const n = ctx.width * ctx.height;
  const roads = new Uint8Array(n);
  const crossing = new Uint8Array(n);
  const scale = ctx.width / 256;

  const stepCost = (j: number): number => {
    const def = BIOME_DEFS[BIOMES[ctx.biome[j]]];
    if (def.cost === null) return Infinity;
    let c = def.cost;
    if (riverFlow[j] >= riverMajor) c += 5;
    else if (riverFlow[j] > 0) c += 0.8;
    const k = r.realm[j];
    if (k >= 0 && r.realms[k].hostile) c += 4;
    if (roads[j]) c *= 0.35;
    return c;
  };

  /** A* from a to b over land; null if unreachable within the node budget. */
  const route = (a: number, b: number, maxNodes = 60000): number[] | null => {
    const g = new Map<number, number>([[a, 0]]);
    const from = new Map<number, number>();
    const heap = new MinHeap();
    heap.push(a, 0);
    let expanded = 0;
    while (heap.size) {
      const i = heap.pop();
      if (i === b) break;
      if (++expanded > maxNodes) return null;
      const gi = g.get(i)!;
      for (let q = 0; q < 6; q++) {
        const j = ctx.nb[i * 6 + q];
        if (j < 0) continue;
        const c = stepCost(j);
        if (c === Infinity) continue;
        const ng = gi + c;
        if (ng < (g.get(j) ?? Infinity)) {
          g.set(j, ng);
          from.set(j, i);
          heap.push(j, ng + hexDistance(ctx, j, b) * 0.7);
        }
      }
    }
    if (!g.has(b)) return null;
    const path = [b];
    while (path[path.length - 1] !== a) path.push(from.get(path[path.length - 1])!);
    return path.reverse();
  };

  const lay = (path: number[]) => {
    for (let k = 0; k + 1 < path.length; k++) {
      const a = path[k];
      const b = path[k + 1];
      const dir = directionTo(ctx, a, b);
      if (dir < 0) continue;
      roads[a] |= 1 << dir;
      roads[b] |= 1 << ((dir + 3) % 6);
    }
    for (const i of path) if (riverFlow[i] >= riverMajor) crossing[i] = 2;
  };

  const connect = (a: Site, b: Site, limit: number) => {
    if (ctx.landmass[a.tile] !== ctx.landmass[b.tile]) return;
    if (hexDistance(ctx, a.tile, b.tile) > limit) return;
    const p = route(a.tile, b.tile);
    if (p) lay(p);
  };

  const friendly = sites.filter((s) => ROAD_KINDS.has(s.kind) && !s.hostile);

  // Inside each realm: a minimum spanning tree over its settlements (Prim, by hex distance).
  for (const realm of r.realms) {
    if (realm.hostile) continue;
    const nodes = friendly.filter((s) => s.realm === realm.id);
    if (nodes.length < 2) continue;
    const inTree = [nodes[0]];
    const rest = nodes.slice(1);
    while (rest.length) {
      let bi = -1;
      let bj = -1;
      let bd = Infinity;
      rest.forEach((s, i) =>
        inTree.forEach((t, j) => {
          const dd = hexDistance(ctx, s.tile, t.tile) + (ctx.landmass[s.tile] === ctx.landmass[t.tile] ? 0 : 1000);
          if (dd < bd) {
            bd = dd;
            bi = i;
            bj = j;
          }
        }),
      );
      const s = rest.splice(bi, 1)[0];
      connect(s, inTree[bj], 60 * scale);
      inTree.push(s);
    }
  }

  // Trade roads between the capitals of friendly realms, each to its two nearest neighbours.
  const capitals = r.realms.filter((x) => !x.hostile).map((x) => sites.find((s) => s.id === x.capital)!);
  const pairs = new Set<string>();
  for (const a of capitals) {
    const near = capitals
      .filter((b) => b !== a)
      .sort((p, q) => hexDistance(ctx, a.tile, p.tile) - hexDistance(ctx, a.tile, q.tile))
      .slice(0, 2);
    for (const b of near) {
      const key = [a.id, b.id].sort().join('|');
      if (pairs.has(key)) continue;
      pairs.add(key);
      connect(a, b, 90 * scale);
    }
  }

  // Wild settlements and ferry landings join the nearest road-side settlement on their land.
  for (const s of friendly) {
    if (s.realm >= 0 && s.kind !== 'ferry') continue;
    const target = friendly
      .filter((t) => t !== s && ctx.landmass[t.tile] === ctx.landmass[s.tile] && (roads[t.tile] || t.realm >= 0))
      .sort((p, q) => hexDistance(ctx, s.tile, p.tile) - hexDistance(ctx, s.tile, q.tile))[0];
    if (target) connect(s, target, 30 * scale);
  }

  // Fords on great rivers, spaced out and away from bridges.
  const major: number[] = [];
  for (let i = 0; i < n; i++) if (riverFlow[i] >= riverMajor && riverTo[i] >= 0) major.push(i);
  rng.shuffle(major);
  const crossings: number[] = [];
  for (let i = 0; i < n; i++) if (crossing[i]) crossings.push(i);
  for (const i of major) {
    if (crossings.some((c) => hexDistance(ctx, c, i) < 9)) continue;
    if (rng.chance(0.55)) {
      crossing[i] = 1;
      crossings.push(i);
    }
  }
  return { roads, crossing };
}
