import { MinHeap } from '../generation/heap';
import { BIOMES, BIOME_DEFS, biomeDef } from '../world/biomes';
import { directionTo, hexDistance } from '../world/hex';
import type { WorldData, WorldState } from '../world/types';

/**
 * Travel costs and route finding. Costs are in hours. On foot the party crosses land (roads halve the cost, great
 * rivers are slow to wade except at fords and bridges); with a chartered ship it sails over water, and can step
 * ashore or back aboard as the last step of a route.
 */
export interface TravelOpts {
  aboard: boolean;
  /** Where the ship lies (−1 = no ship). */
  shipTile: number;
  /** Elves in the party move through elder forests like it was open ground. */
  elves: boolean;
}

export const travelOpts = (state: WorldState, elves: boolean): TravelOpts => ({
  aboard: state.party.aboard,
  shipTile: state.party.vessel?.tile ?? -1,
  elves,
});

export const isWater = (w: WorldData, i: number) => biomeDef(w.biome[i]).water;
export const isPassableLand = (w: WorldData, i: number) => !biomeDef(w.biome[i]).water && biomeDef(w.biome[i]).cost !== null;

/** Hours to go from `a` to its neighbour `b`; null if the step is impossible. `final`: last step of a route (may land/embark). */
export function stepHours(w: WorldData, a: number, b: number, o: TravelOpts, final = true): number | null {
  const def = BIOME_DEFS[BIOMES[w.biome[b]]];
  if (o.aboard) {
    if (def.water) return def.sailCost ?? 1;
    // Stepping ashore.
    return final && def.cost !== null ? 1 : null;
  }
  if (def.water) return final && b === o.shipTile ? 0.5 : null;
  if (def.cost === null) return null;
  let h = def.cost;
  if (o.elves && def.id === 'elderwood') h = 2;
  const dir = directionTo(w, a, b);
  const onRoad = dir >= 0 && (w.roads[a] & (1 << dir)) !== 0;
  if (onRoad) h = Math.max(1, h * 0.5);
  else if (w.riverFlow[b] >= w.riverMajor && !w.crossing[b]) h += 4;
  else if (w.riverFlow[b] > 0 && !w.crossing[b]) h += 1;
  return h;
}

export interface Route {
  tiles: number[];
  hours: number;
}

/**
 * A* over explored tiles (the destination itself may be an unexplored tile next to explored ground). Hostile
 * camps can be a destination but are never walked through. `avoid(i)`: tiles that may only be the destination.
 */
export function findRoute(w: WorldData, state: WorldState, from: number, to: number, o: TravelOpts, avoid: (i: number) => boolean = () => false): Route | null {
  if (from === to) return null;
  const explored = state.explored;
  if (!explored[to]) {
    let frontier = false;
    for (let q = 0; q < 6; q++) {
      const j = w.neighbours[to * 6 + q];
      if (j >= 0 && explored[j]) frontier = true;
    }
    if (!frontier) return null;
  }
  const g = new Map<number, number>([[from, 0]]);
  const prev = new Map<number, number>();
  const heap = new MinHeap();
  heap.push(from, 0);
  let expanded = 0;
  while (heap.size) {
    const i = heap.pop();
    if (i === to) break;
    if (++expanded > 40000) return null;
    if (i !== from && avoid(i)) continue;
    const gi = g.get(i)!;
    for (let q = 0; q < 6; q++) {
      const j = w.neighbours[i * 6 + q];
      if (j < 0 || (!explored[j] && j !== to)) continue;
      const h = stepHours(w, i, j, o, j === to);
      if (h === null) continue;
      const ng = gi + h;
      if (ng < (g.get(j) ?? Infinity)) {
        g.set(j, ng);
        prev.set(j, i);
        heap.push(j, ng + hexDistance(w, j, to));
      }
    }
  }
  if (!g.has(to)) return null;
  const tiles = [to];
  while (prev.get(tiles[tiles.length - 1]) !== from) tiles.push(prev.get(tiles[tiles.length - 1])!);
  tiles.reverse();
  return { tiles, hours: g.get(to)! };
}
