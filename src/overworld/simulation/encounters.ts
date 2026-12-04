import { bandMembers, groupPower } from '../adapters/enemies';
import { biomeDef } from '../world/biomes';
import { hexDistance } from '../world/hex';
import type { Rng } from '../world/rng';
import type { PendingEncounter, Site, Threat, ThreatKind, WorldData, WorldState } from '../world/types';
import { isNight } from './visibility';

/**
 * Encounters: bands that reach the party, chance meetings on the road, and the defenders of hostile sites. All
 * dice come from the saved play RNG, so reloading never re-rolls a meeting.
 */

/** Distance to the nearest hostile capital (the Orc lands) – danger grows as you approach them. */
export function shadowDistance(w: WorldData, tile: number): number {
  let best = Infinity;
  for (const r of w.realms) {
    if (!r.hostile) continue;
    const cap = w.sites.find((s) => s.id === r.capital);
    if (cap) best = Math.min(best, hexDistance(w, tile, cap.tile));
  }
  return best;
}

/** Danger level 1–5 for a tile. */
export function dangerLevel(w: WorldData, tile: number): number {
  const d = shadowDistance(w, tile) / (w.width / 256);
  const k = w.realm[tile];
  if (k >= 0 && w.realms[k].hostile) return 5;
  return d < 20 ? 4 : d < 40 ? 3 : d < 70 ? 2 : 1;
}

export function evadeChance(w: WorldData, state: WorldState, stealth: number, ambush: boolean): number {
  const b = biomeDef(w.biome[state.party.tile]);
  let p = 0.35 + 0.03 * (stealth - 10);
  if (b.height === 1 || b.id === 'marsh') p += 0.1;
  if (isNight(state.time)) p += 0.1;
  if (ambush) p -= 0.25;
  p -= 0.04 * Math.max(0, state.party.members.length - 3);
  return Math.max(0.05, Math.min(0.85, p));
}

const BAND_TEXT: Record<ThreatKind, string[]> = {
  orcWarband: ['Harsh horns bray close by – an orc war-band has your scent and comes on at a run.', 'Iron-shod feet and guttural chanting: orcs, many of them, closing fast.'],
  goblinRaiders: ['Shrill laughter in the dusk. Goblins swarm out of the rocks around you.', 'A pack of goblin raiders scurries towards you, slings whirling.'],
  bandits: ['“Your purses or your throats!” Outlaws step out onto the path ahead and behind.', 'Arrows thud into the ground at your feet. Bandits demand a toll in blood or gold.'],
  troll: ['The ground shakes. A hill troll lumbers out, sniffing the air and grinning.', 'What you took for a boulder stands up. It is a troll, and it is hungry.'],
  cultists: ['Hooded figures chant in the gloom, then turn as one towards you.', 'Black-robed cultists bar the way, daggers bared.'],
};

export function bandEncounter(w: WorldData, state: WorldState, t: Threat, ambush: boolean, stealth: number, rng: Rng): PendingEncounter {
  return {
    id: `e${state.nextId++}`,
    kind: ambush ? 'ambush' : 'band',
    title: ambush ? `Ambush! ${t.name}` : t.name,
    text: rng.pick(BAND_TEXT[t.kind]),
    enemies: t.members,
    threatId: t.id,
    tile: state.party.tile,
    ambush,
    evadeChance: evadeChance(w, state, stealth, ambush),
    seed: rng.int(1, 1e9),
  };
}

/** Chance per hex of a wandering encounter. */
function wanderingChance(w: WorldData, state: WorldState, onRoad: boolean): number {
  const tile = state.party.tile;
  const b = biomeDef(w.biome[tile]);
  if (b.water || state.party.aboard) return 0;
  let p = 0.022 * b.danger * (0.6 + dangerLevel(w, tile) * 0.3);
  if (isNight(state.time)) p *= 1.8;
  if (onRoad) p *= 0.5;
  const k = w.realm[tile];
  if (k >= 0 && !w.realms[k].hostile) p *= 0.4;
  if (w.siteAt.has(tile)) p = 0;
  return p;
}

/** Roll for a wandering band on this hex. */
export function rollWandering(w: WorldData, state: WorldState, onRoad: boolean, stealth: number, rng: Rng): PendingEncounter | null {
  if (!rng.chance(wanderingChance(w, state, onRoad))) return null;
  const tile = state.party.tile;
  const b = biomeDef(w.biome[tile]).id;
  const lv = dangerLevel(w, tile);
  const kinds: [ThreatKind, number][] = [
    ['orcWarband', lv >= 3 ? 4 : 1],
    ['goblinRaiders', lv >= 2 ? 3 : 1],
    ['bandits', lv <= 3 ? 4 : 1],
    ['troll', b === 'hills' || b === 'mountains' ? 2 : 0],
    ['cultists', b === 'darkwood' || b === 'ashland' || b === 'marsh' ? 2 : 0.3],
  ];
  const kind = rng.weighted(kinds, ([, x]) => x)[0];
  const ambush = (biomeDef(w.biome[tile]).height === 1 || b === 'marsh') && rng.chance(0.45);
  const t: Threat = { id: '', kind, name: '', tile, home: null, members: bandMembers(kind, lv, rng), budget: 0, hunting: true };
  const e = bandEncounter(w, state, t, ambush, stealth, rng);
  e.kind = ambush ? 'ambush' : 'wandering';
  e.threatId = undefined;
  e.title = ambush ? 'Ambush!' : rng.pick(['Trouble on the road', 'Unwelcome company', 'Steel in the wild']);
  return e;
}

const SITE_TEXT: Partial<Record<Site['kind'], string>> = {
  orcCamp: 'Sentries shriek the alarm as you approach the camp. The orcs grab their weapons.',
  stronghold: 'Drums thunder on the black walls. The warlord’s guard pours out of the gate to meet you.',
  banditCamp: 'The outlaws’ lookouts whistle; the camp springs to arms.',
  ruin: 'Among the broken stones, something has made its lair – and it has noticed you.',
  barrow: 'The stones of the barrow groan apart. Cold hands reach out of the dark.',
};

export function siteEncounter(state: WorldState, site: Site, enemies: string[], rng: Rng): PendingEncounter {
  return {
    id: `e${state.nextId++}`,
    kind: 'site',
    title: site.name,
    text: SITE_TEXT[site.kind] ?? 'Enemies bar the way.',
    enemies,
    siteId: site.id,
    tile: site.tile,
    ambush: false,
    evadeChance: 0.8,
    seed: rng.int(1, 1e9),
  };
}

/** A rough "how bad is this" for the player: compares enemy power with the party's fighting strength. */
export function threatAssessment(enemies: string[], partyFighters: number, partyHealth: number): { label: string; tone: 'good' | 'info' | 'danger' } {
  const ratio = groupPower(enemies) / Math.max(0.5, partyFighters * (0.4 + 0.6 * partyHealth));
  if (ratio < 0.6) return { label: 'They look outmatched', tone: 'good' };
  if (ratio < 1.1) return { label: 'An even fight', tone: 'info' };
  if (ratio < 1.6) return { label: 'Dangerous', tone: 'danger' };
  return { label: 'Deadly – consider fleeing', tone: 'danger' };
}

/** Small things that happen on the road. Returns a log line (and changes the state) or null. */
export function roadEvent(w: WorldData, state: WorldState, rng: Rng): { text: string; tone: 'good' | 'info' | 'discovery' } | null {
  if (state.party.aboard || !rng.chance(0.035)) return null;
  const b = biomeDef(w.biome[state.party.tile]).id;
  const p = state.party;
  const roll = rng.next();
  if ((b === 'forest' || b === 'elderwood' || b === 'marsh' || b === 'taiga') && roll < 0.4) {
    p.herbs += 1;
    return { text: 'Your scout gathers woundwort and feverfew by the trail. (+1 herbs)', tone: 'good' };
  }
  if (roll < 0.6) {
    const r = rng.int(2, 5);
    p.rations += r;
    return { text: `You bring down game and smoke the meat. (+${r} rations)`, tone: 'good' };
  }
  if (roll < 0.8) {
    const g = rng.int(30, 150);
    p.gold += g;
    return { text: `Beside the trail lies a fallen traveller’s pack. You find ${g} sm.`, tone: 'good' };
  }
  return { text: rng.pick(['A lone pedlar shares news of the road and a pipe of leaf.', 'Ravens circle high overhead. Some of you take it as an omen.', 'At night, far-off fires burn on the hills.', 'An old milestone, its letters worn away, marks a road long forgotten.']), tone: 'info' };
}
