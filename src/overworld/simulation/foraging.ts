import { ITEMS } from '../../data/items';
import { weaponFV } from '../../engine/character';
import { baseChance, rollSkill, type SkillRoll } from '../../engine/skill';
import type { CharacterSheet } from '../../engine/types';
import { BIOMES, type Biome } from '../world/biomes';
import type { PartyMember } from '../world/types';
import type { MemberSkillUse, OverworldGame } from './game';
import { isNight } from './visibility';

/**
 * Living off the land: hunting, snaring, foraging and fishing for rations.
 *
 * Rules used (Drakar och Demoner, I = Rollpersonen):
 * - Finding game is a Spåra roll (I 2562). Spåra is a primary skill, so everyone has at least its base chance
 *   from INT (BC, I 1586–1603) – that is why a fighter who merely carries a bow seldom finds anything, while a
 *   ranger with a high Spåra usually does. CL modifiers from the Spåra tables: ground (soft +5, hard −5, swamp +5,
 *   snow +5, wet after rain +2) and vegetation (forest +2, tall grass +2, bushes +1, none – e.g. mountains – −10);
 *   rain −2, snowfall −5. A fumble follows a false trail for 1T6 extra hours. House rule: −5 at night (the
 *   tables have no light modifier).
 * - Bringing the game down is a roll with the hunter's best ranged weapon (bow, crossbow, sling, thrown weapon).
 *   Without one, snares: Hantera fällor (I 3177) or Överlevnad (I 4447 – "finna ätbara växter och djur").
 * - Anyone with Överlevnad also gathers edible plants.
 * - Fishing (house rule – the rules have no fishing skill): Överlevnad, or BC(INT) without it, with a bonus for
 *   good water. Possible by rivers, lakes and coasts, or from the ship.
 */

/** CL modifier for tracking on this ground (Spåra: underlag + vegetation). */
const TRACK_MOD: Record<Biome, number> = {
  ocean: 0,
  sea: 0,
  lake: 0,
  beach: -5, // soft sand +5, no vegetation −10
  grassland: 2, // tall grass
  steppe: -3, // hard ground −5, grass +2
  forest: 2,
  elderwood: 2,
  darkwood: 2,
  taiga: 2,
  marsh: 6, // swampy +5, reeds and bushes +1
  hills: 1, // bushes
  mountains: -15, // hard −5, no vegetation −10
  peaks: -15,
  tundra: -5, // hard ground, little vegetation (snow patches help a little)
  glacier: -5, // snow +5, no vegetation −10
  desert: -5, // soft +5, no vegetation −10
  badlands: -15,
  ashland: -5,
};

/** How much game and edible growth the land holds (multiplies the catch; house rule). */
const GAME: Record<Biome, number> = {
  ocean: 0,
  sea: 0,
  lake: 0,
  beach: 0.5,
  grassland: 0.9,
  steppe: 0.8,
  forest: 1,
  elderwood: 1,
  darkwood: 0.7,
  taiga: 1,
  marsh: 0.8,
  hills: 0.8,
  mountains: 0.5,
  peaks: 0.2,
  tundra: 0.5,
  glacier: 0.2,
  desert: 0.3,
  badlands: 0.4,
  ashland: 0.15,
};
const PLANTS: Record<Biome, number> = { ...GAME, grassland: 1, steppe: 0.6, marsh: 0.9, hills: 0.7, mountains: 0.3, tundra: 0.3, darkwood: 0.6, elderwood: 1.1 };

export const HUNT_HOURS = 4;
export const FISH_HOURS = 3;
/** On the march: travel is a quarter slower, and the hunters roll once every this many hours. */
export const MARCH_FORAGE_HOURS = 8;
export const MARCH_SLOWDOWN = 1.25;

export interface Weapon {
  /** Item id (the skill key). */
  id: string;
  name: string;
  fv: number;
}

/** What a member can bring to a hunt. */
export interface HuntRole {
  member: PartyMember;
  sheet: CharacterSheet;
  /** Spåra FV (learned, or BC from INT). */
  track: number;
  trackLearned: boolean;
  /** Best ranged weapon, if any (with ammunition). */
  ranged: Weapon | null;
  traps: number;
  survival: number;
  /** Can take part in a hunt at all. */
  canHunt: boolean;
}

/** The best ranged weapon a sheet carries (bows and crossbows need ammunition). */
export function bestRanged(sheet: CharacterSheet): Weapon | null {
  let best: Weapon | null = null;
  for (const it of Object.values(sheet.equipment.items)) {
    const d = ITEMS[it.def];
    if (!d || (d.kind !== 'projectile' && d.kind !== 'thrown')) continue;
    if (d.ammo && !(sheet.equipment.ammo?.[d.ammo] ?? 0)) continue;
    const fv = weaponFV(sheet, d.id);
    if (fv > 0 && (!best || fv > best.fv)) best = { id: d.id, name: d.name.toLowerCase(), fv };
  }
  return best;
}

export function huntRole(member: PartyMember, sheet: CharacterSheet): HuntRole {
  const learned = sheet.skills.track;
  const ranged = bestRanged(sheet);
  const traps = sheet.skills.traps ?? 0;
  const survival = sheet.skills.survival ?? 0;
  return {
    member,
    sheet,
    track: learned ?? baseChance(sheet.attributes.INT),
    trackLearned: learned !== undefined,
    ranged,
    traps,
    survival,
    canHunt: member.health >= 0.1 && (!!ranged || traps > 0 || survival > 0),
  };
}

export function huntRoles(g: OverworldGame): HuntRole[] {
  return g.state.party.members.flatMap((m) => {
    const s = g.sheetOf(m);
    return s ? [huntRole(m, s)] : [];
  });
}

/** Weather and night modifiers for tracking. */
function conditionsMod(g: OverworldGame): { mod: number; notes: string[] } {
  const w = g.weather().kind;
  const notes: string[] = [];
  let mod = 0;
  if (w === 'rain' || w === 'storm') {
    mod -= 2;
    notes.push('rain −2');
  } else if (w === 'snow') {
    mod -= 5;
    notes.push('snowfall −5');
  }
  if (isNight(g.state.time)) {
    mod -= 5;
    notes.push('night −5');
  }
  return { mod, notes };
}

/** Where (and whether) the party can fish here, with the CL bonus for the water. */
export function fishingWater(g: OverworldGame): { label: string; mod: number } | null {
  const w = g.world;
  const p = g.state.party;
  if (p.aboard) return { label: 'from the ship', mod: 2 };
  const i = p.tile;
  if (w.riverFlow[i] >= w.riverMajor) return { label: 'in the great river', mod: 3 };
  let best: { label: string; mod: number } | null = w.riverFlow[i] > 0 ? { label: 'in the river', mod: 0 } : null;
  for (let q = 0; q < 6; q++) {
    const j = w.neighbours[i * 6 + q];
    if (j < 0) continue;
    const b = BIOMES[w.biome[j]];
    const cand = b === 'lake' ? { label: 'in the lake', mod: 3 } : b === 'sea' || b === 'ocean' ? { label: 'off the shore', mod: 2 } : w.riverFlow[j] >= w.riverMajor ? { label: 'in the great river', mod: 3 } : null;
    if (cand && (!best || cand.mod > best.mod)) best = cand;
  }
  return best;
}

/** Why hunting isn't possible here, or null if it is. */
export function huntBlocked(g: OverworldGame): string | null {
  const st = g.state;
  if (st.encounter || st.gameOver) return 'Not now.';
  if (st.party.aboard) return 'There is nothing to hunt at sea – try fishing.';
  const site = g.currentSite();
  if (site && !site.hostile && site.kind !== 'ruin' && site.kind !== 'barrow') return 'You are in a settlement – buy food at the market.';
  if (!huntRoles(g).some((r) => r.canHunt)) return 'Nobody in the company has a ranged weapon or knows snares (Hantera fällor, Överlevnad).';
  return null;
}

export function fishBlocked(g: OverworldGame): string | null {
  const st = g.state;
  if (st.encounter || st.gameOver) return 'Not now.';
  const site = g.currentSite();
  if (site && !site.hostile && site.kind !== 'ruin' && site.kind !== 'barrow') return 'You are in a settlement – buy food at the market.';
  if (!fishingWater(g)) return 'No river, lake or shore here.';
  return null;
}

export interface ForageResult {
  rations: number;
  hours: number;
  lines: string[];
  /** Skill rolls made, for experience. */
  uses: MemberSkillUse[];
}

const fmt = (r: SkillRoll) => `${r.roll} vs ${r.cl}${r.outcome === 'perfect' ? ', perfect' : r.outcome === 'fumble' ? ', fumble' : ''}`;
const ok = (r: SkillRoll) => r.outcome === 'success' || r.outcome === 'perfect';

/** Roll the hunt for everyone able to take part. Changes nothing but the RNG – the caller adds the rations. */
export function rollHunt(g: OverworldGame): ForageResult {
  const dice = { d: (n: number) => g.rng.int(1, n) };
  const biome = BIOMES[g.world.biome[g.state.party.tile]];
  const terrain = TRACK_MOD[biome];
  const cond = conditionsMod(g);
  const game = GAME[biome];
  const plants = PLANTS[biome];
  const lines: string[] = [];
  const uses: MemberSkillUse[] = [];
  let rations = 0;
  let extraHours = 0;
  const scale = (n: number, k: number) => (n > 0 ? Math.max(1, Math.round(n * k)) : 0);
  for (const r of huntRoles(g)) {
    if (!r.canHunt) continue;
    const name = r.member.name;
    const snare = Math.max(r.traps, r.survival);
    const snareSkill = r.traps >= r.survival ? 'Hantera fällor' : 'Överlevnad';
    // Find the trail.
    const track = rollSkill(dice, r.track, r.track + terrain + cond.mod);
    uses.push({ memberId: r.member.id, skill: 'track', outcome: track.outcome });
    const trackText = `Spåra ${r.trackLearned ? r.track : `BC ${r.track}`}: ${fmt(track)}`;
    let caught = 0;
    if (track.outcome === 'fumble') {
      const lost = dice.d(6);
      extraHours = Math.max(extraHours, lost);
      lines.push(`${name} follows a false trail for ${lost} hours (${trackText}).`);
    } else if (!ok(track)) {
      lines.push(`${name} finds no fresh tracks (${trackText}).`);
    } else if (r.ranged && r.ranged.fv >= snare) {
      const shot = rollSkill(dice, r.ranged.fv, r.ranged.fv);
      uses.push({ memberId: r.member.id, skill: r.ranged.id, outcome: shot.outcome });
      if (ok(shot)) {
        caught = scale((dice.d(4) + 2) * (shot.outcome === 'perfect' || track.outcome === 'perfect' ? 1.5 : 1), game);
        lines.push(`${name} tracks game and brings it down with the ${r.ranged.name} – ${caught} rations (${trackText}; ${r.ranged.name} ${fmt(shot)}).`);
      } else lines.push(`${name} finds game, but the shot ${shot.outcome === 'fumble' ? 'goes wild and scatters the herd' : 'misses'} (${trackText}; ${r.ranged.name} ${fmt(shot)}).`);
    } else {
      const set = rollSkill(dice, snare, snare);
      uses.push({ memberId: r.member.id, skill: r.traps >= r.survival ? 'traps' : 'survival', outcome: set.outcome });
      if (ok(set)) {
        caught = scale(dice.d(3) * (set.outcome === 'perfect' ? 2 : 1), game);
        lines.push(`${name} sets snares on a game trail – ${caught} rations (${trackText}; ${snareSkill} ${fmt(set)}).`);
      } else lines.push(`${name}'s snares stay empty (${trackText}; ${snareSkill} ${fmt(set)}).`);
    }
    rations += caught;
    // Gather edible plants.
    if (r.survival > 0 && plants > 0.2) {
      const fo = rollSkill(dice, r.survival, r.survival);
      uses.push({ memberId: r.member.id, skill: 'survival', outcome: fo.outcome });
      if (ok(fo)) {
        const n = scale(dice.d(3) * (fo.outcome === 'perfect' ? 2 : 1), plants);
        rations += n;
        lines.push(`${name} gathers roots, berries and mushrooms – ${n} rations (Överlevnad ${fmt(fo)}).`);
      }
    }
  }
  if (terrain || cond.notes.length) lines.unshift(`Tracking here: ${terrain >= 0 ? '+' : ''}${terrain} for the ground${cond.notes.length ? `, ${cond.notes.join(', ')}` : ''}.`);
  return { rations, hours: HUNT_HOURS + extraHours, lines, uses };
}

export function rollFishing(g: OverworldGame): ForageResult {
  const dice = { d: (n: number) => g.rng.int(1, n) };
  const water = fishingWater(g);
  const lines: string[] = [];
  const uses: MemberSkillUse[] = [];
  let rations = 0;
  if (!water) return { rations, hours: 0, lines, uses };
  for (const m of g.state.party.members) {
    const s = g.sheetOf(m);
    if (!s || m.health < 0.1) continue;
    const learned = s.skills.survival;
    const fv = learned ?? baseChance(s.attributes.INT);
    const r = rollSkill(dice, fv, fv + water.mod);
    // Only a learned skill earns experience (the base-chance roll is a house rule, not a skill).
    if (learned !== undefined) uses.push({ memberId: m.id, skill: 'survival', outcome: r.outcome });
    const label = learned !== undefined ? `Överlevnad ${fv}` : `BC ${fv}`;
    if (ok(r)) {
      const n = dice.d(3) * (r.outcome === 'perfect' ? 2 : 1);
      rations += n;
      lines.push(`${m.name} catches fish – ${n} rations (${label}: ${fmt(r)}).`);
    } else lines.push(`${m.name} catches nothing (${label}: ${fmt(r)}).`);
  }
  return { rations, hours: FISH_HOURS, lines, uses };
}

