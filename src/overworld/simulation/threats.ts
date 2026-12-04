import { bandMembers, THREAT_NAMES } from '../adapters/enemies';
import { biomeDef } from '../world/biomes';
import { hexDistance } from '../world/hex';
import type { Rng } from '../world/rng';
import type { Site, Threat, ThreatKind, WorldData, WorldState } from '../world/types';
import { lineOfSight } from './visibility';

/**
 * Roaming bands – the live threats of the world. Hostile sites muster bands now and then; bands patrol around
 * their home, and once they spot the party they hunt it. They move in game time, so a long rest gives them time
 * to close in. They are only ever drawn while inside the party's sight.
 */

const BAND_SIGHT = 4;
const HUNT_GIVE_UP = 8;
/** Hours per hex for a band (they travel light and fast). */
const bandHours = (w: WorldData, i: number) => {
  const c = biomeDef(w.biome[i]).cost;
  return c === null ? null : Math.max(1.5, c * 0.9);
};

const homeKind = (s: Site): ThreatKind => (s.kind === 'banditCamp' ? 'bandits' : s.kind === 'ruin' ? 'cultists' : s.level >= 3 ? 'orcWarband' : 'goblinRaiders');

/** Bands may not walk into friendly towns or right up to their walls. */
function forbidden(w: WorldData, i: number): boolean {
  const k = w.siteAt.get(i);
  if (k !== undefined && !w.sites[k].hostile && w.sites[k].kind !== 'ruin' && w.sites[k].kind !== 'barrow') return true;
  return bandHours(w, i) === null;
}

export function newThreat(state: WorldState, kind: ThreatKind, tile: number, level: number, home: string | null, rng: Rng): Threat {
  return {
    id: `t${state.nextId++}`,
    kind,
    name: THREAT_NAMES[kind],
    tile,
    home,
    members: bandMembers(kind, level, rng),
    budget: 0,
    hunting: false,
  };
}

/** Bands that roam from the start: one near most hostile sites, plus a few trolls in the high country. */
export function spawnInitialThreats(w: WorldData, state: WorldState, rng: Rng): void {
  for (const s of w.sites) {
    if (!s.hostile || !rng.chance(s.kind === 'stronghold' ? 1 : 0.55)) continue;
    const tile = freeNear(w, state, s.tile, rng);
    if (tile >= 0) state.threats.push(newThreat(state, homeKind(s), tile, s.level, s.id, rng));
  }
  const highland: number[] = [];
  for (let i = 0; i < w.biome.length; i += 3) {
    const b = biomeDef(w.biome[i]).id;
    if ((b === 'hills' || b === 'mountains') && w.realm[i] < 0) highland.push(i);
  }
  const trolls = Math.round((w.width * w.height) / 16000);
  for (let k = 0; k < trolls && highland.length; k++) {
    const tile = rng.pick(highland);
    if (!state.threats.some((t) => hexDistance(w, t.tile, tile) < 10)) state.threats.push(newThreat(state, 'troll', tile, rng.int(2, 4), null, rng));
  }
}

function freeNear(w: WorldData, state: WorldState, centre: number, rng: Rng): number {
  const opts: number[] = [];
  for (let q = 0; q < 6; q++) {
    const j = w.neighbours[centre * 6 + q];
    if (j >= 0 && !forbidden(w, j) && !state.threats.some((t) => t.tile === j) && j !== state.party.tile) opts.push(j);
  }
  return opts.length ? rng.pick(opts) : -1;
}

/** Each new day, uncleared hostile sites may send out another band (up to a cap). */
export function muster(w: WorldData, state: WorldState, day: number, rng: Rng): void {
  for (const s of w.sites) {
    if (!s.hostile || state.sites[s.id]?.cleared) continue;
    const cap = s.kind === 'stronghold' ? 3 : 1;
    const active = state.threats.filter((t) => t.home === s.id).length;
    if (active >= cap) continue;
    const st = (state.sites[s.id] ??= {});
    if (st.lastMuster !== undefined && day - st.lastMuster < 2) continue;
    if (!rng.chance(s.kind === 'stronghold' ? 0.6 : 0.3)) continue;
    const tile = freeNear(w, state, s.tile, rng);
    if (tile < 0) continue;
    st.lastMuster = day;
    state.threats.push(newThreat(state, homeKind(s), tile, s.level, s.id, rng));
  }
}

/**
 * Move every band by `hours` of game time. Hunting bands close in on the party; the others patrol around home.
 * Returns the bands that end up next to the party (the caller turns that into an encounter).
 */
export function advanceThreats(w: WorldData, state: WorldState, hours: number, rng: Rng, partyStealth: number): Threat[] {
  const party = state.party.tile;
  const contact: Threat[] = [];
  for (const t of state.threats) {
    const dist = hexDistance(w, t.tile, party);
    // Spotting: a band notices the party within its sight unless the party slips by (sneaky parties are noticed less).
    if (!t.hunting && dist <= BAND_SIGHT && !state.party.aboard && lineOfSight(w, t.tile, party, 0, false) && rng.chance(0.75 - partyStealth * 0.02)) t.hunting = true;
    if (t.hunting && (dist > HUNT_GIVE_UP || state.party.aboard)) t.hunting = false;

    t.budget += hours;
    for (let guard = 0; guard < 12; guard++) {
      const next = chooseStep(w, state, t, rng);
      if (next < 0) {
        t.budget = Math.min(t.budget, 4);
        break;
      }
      const cost = bandHours(w, next)!;
      if (t.budget < cost) break;
      t.budget -= cost;
      t.tile = next;
      if (hexDistance(w, t.tile, party) <= 1 && !state.party.aboard) break;
    }
    if (hexDistance(w, t.tile, state.party.tile) <= 1 && !state.party.aboard && t.hunting) contact.push(t);
  }
  return contact;
}

function chooseStep(w: WorldData, state: WorldState, t: Threat, rng: Rng): number {
  const party = state.party.tile;
  const home = t.home ? w.sites.find((s) => s.id === t.home) : undefined;
  const opts: number[] = [];
  for (let q = 0; q < 6; q++) {
    const j = w.neighbours[t.tile * 6 + q];
    if (j >= 0 && !forbidden(w, j) && !state.threats.some((o) => o !== t && o.tile === j)) opts.push(j);
  }
  if (!opts.length) return -1;
  if (t.hunting) {
    const here = hexDistance(w, t.tile, party);
    if (here <= 1) return -1;
    const best = opts.filter((j) => hexDistance(w, j, party) < here);
    return best.length ? rng.pick(best) : -1;
  }
  // Patrol: wander, drifting back home when too far away.
  if (home && hexDistance(w, t.tile, home.tile) > 7) {
    const back = opts.filter((j) => hexDistance(w, j, home.tile) < hexDistance(w, t.tile, home.tile));
    if (back.length) return rng.pick(back);
  }
  // Wander slowly: patrolling bands rest about half the time.
  return rng.chance(0.5) ? rng.pick(opts) : -1;
}
