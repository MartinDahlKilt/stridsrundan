import { biomeDef } from '../world/biomes';
import { hexDistance, lineBetween, tilesInRadius } from '../world/hex';
import { hourOfDay, type WorldData, type WorldState } from '../world/types';

/**
 * Fog of war.
 *
 * - Unexplored tiles are never drawn (terrain, sites and threats alike).
 * - Explored tiles stay on the map as remembered ground (the `explored` bitmap is saved).
 * - Visible tiles are those in the party's sight right now; only these show roaming bands.
 *
 * Sight reaches `radius` hexes and is blocked by terrain taller than where the party stands: forests (unless an Elf
 * is along), hills and mountains. Standing on hills or mountains sees further and over the woods.
 */
export interface SightTraits {
  scouts: number;
  elves: number;
  darkSight: boolean;
}

export const isNight = (time: number) => {
  const h = hourOfDay(time);
  return h < 5 || h >= 21;
};
export const isDusk = (time: number) => {
  const h = hourOfDay(time);
  return (h >= 5 && h < 7) || (h >= 18 && h < 21);
};

/** Sight radius in hexes and the observer's height class for the party where it stands now. */
export function partySight(w: WorldData, state: WorldState, t: SightTraits, weatherPenalty = 0): { radius: number; height: number } {
  const def = biomeDef(w.biome[state.party.tile]);
  let r = 3;
  if (t.scouts) r += 1;
  if (t.elves) r += 1;
  if (state.party.aboard) r += 1;
  const height = state.party.aboard ? 0 : def.height >= 2 ? def.height : 0;
  if (height === 2) r += 1;
  if (height >= 3) r += 2;
  if (def.height === 1 && !t.elves) r -= 1;
  if (isNight(state.time) && !t.darkSight) r -= 2;
  else if (isDusk(state.time) && !t.darkSight) r -= 1;
  r -= weatherPenalty;
  return { radius: Math.max(1, r), height };
}

/** How tall a tile stands for line of sight, from the point of view of the observer. */
const obstacle = (w: WorldData, i: number, elves: boolean) => {
  const h = biomeDef(w.biome[i]).height;
  return h === 1 && elves ? 0 : h;
};

/** Can an observer of height `h0` at `from` see `to`? Lenient: the clearer of two traced lines counts. */
export function lineOfSight(w: WorldData, from: number, to: number, h0: number, elves: boolean): boolean {
  if (hexDistance(w, from, to) <= 1) return true;
  const [a, b] = lineBetween(w, from, to);
  const clear = (l: number[]) => l.every((i) => obstacle(w, i, elves) <= h0);
  return clear(a) || clear(b);
}

/** Tiles in sight of the party: returns the list and fills `mask` (cleared first). */
export function computeVisible(w: WorldData, state: WorldState, t: SightTraits, mask: Uint8Array, weatherPenalty = 0): number[] {
  mask.fill(0);
  const { radius, height } = partySight(w, state, t, weatherPenalty);
  const from = state.party.tile;
  const out: number[] = [];
  for (const i of tilesInRadius(w, from, radius)) {
    if (lineOfSight(w, from, i, height, t.elves > 0)) {
      mask[i] = 1;
      out.push(i);
    }
  }
  return out;
}

/** Mark visible tiles explored; returns the tiles explored for the first time. */
export function explore(state: WorldState, visible: number[]): number[] {
  const fresh: number[] = [];
  for (const i of visible) {
    if (!state.explored[i]) {
      state.explored[i] = 1;
      fresh.push(i);
    }
  }
  return fresh;
}

/** Reveal a whole disc (rumours, a wizard's counsel, the homeland at the start). */
export function revealDisc(w: WorldData, state: WorldState, centre: number, r: number): number[] {
  return explore(state, tilesInRadius(w, centre, r));
}
