import { ARMOUR, armourDef, displacedBy } from '../../data/armour';
import { ARMOUR_PRICES, WEAPON_PRICES } from '../../data/creation/prices';
import { ITEMS, itemDef } from '../../data/items';
import { parseQuality } from '../../data/quality';
import { armourWeightFactor } from '../../data/tables';
import { deriveStats } from '../../engine/character';
import { baseChance } from '../../engine/skill';
import type { CharacterSheet, Location } from '../../engine/types';
import { BIOMES, type Biome } from '../world/biomes';
import type { Rng } from '../world/rng';
import type { Animal, AnimalKind, InvItem, PartyMember, Site } from '../world/types';
import type { OverworldGame } from './game';

/**
 * Gear, loot, the shared pack, burden and animals.
 *
 * Rules used:
 * - Carrying (III 3368–3390): STY kg is carried freely; above it movement, SMI and SMI-based skills suffer −1 (up
 *   to 2×STY), −2 (3×), −4 (4×), −6 (5×), −8 (6×). Worn armour counts at half its weight. 200 coins weigh 1 kg
 *   (III 3245); the money is reckoned as gold coins (10 sm each).
 * - Armour weight follows the wearer's STO+STY+FYS (III 2845–2867, engine data/tables). Found body armour has its
 *   own size – the STO it was made for (3T6+1, TL 4723). House rule: it fits within ±2 STO.
 * - Animals (II 1995–2020): small horse STY 29, large horse 32, donkey 20, pony 22, mule 25. An animal carries
 *   2×STY without slowing (KH 1999). Prices and stabling (III 3610–3640): donkey 1 900, pony 2 500, riding horse
 *   3 000, mule 3 750, draught horse 5 000, warhorse 7 000 sm; saddle 40, saddlebags 30, tack 20; stabling 6–15 sm
 *   a day.
 * - Riding (II 370–383): walking 20 km per 12 hours, riding 25 km – so a mounted company travels a fifth faster on
 *   open ground. One Rida roll at +10 a day; a failure is a small mishap.
 * - House rules: a ration weighs 0.5 kg; a riding animal carries its rider plus 10–20 kg in saddlebags; small folk
 *   (STO 9 or less) ride ponies; loot sells for half the list price in towns (a third in villages).
 */

export const RATION_KG = 0.5;
export const COINS_PER_KG = 200;
/** The company keeps its money in gold coins (1 gm = 10 sm) where it can – house rule. */
export const coinKg = (sm: number) => Math.ceil(sm / 10) / COINS_PER_KG;

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

const BODY: Location[] = ['chest', 'abdomen'];
/** Body armour is sized; helmets, arm and leg pieces fit anyone. */
export const isSized = (armourId: string) => armourDef(armourId).covers.some((l) => BODY.includes(l));

export function itemName(it: InvItem): string {
  if (it.kind === 'weapon') return `${itemDef(it.def).sv}${it.count && it.count > 1 ? ` ×${it.count}` : ''}`;
  return `${armourDef(it.def).sv}${it.size ? ` (STO ${it.size})` : ''}`;
}

export function itemWeight(it: InvItem): number {
  if (it.kind === 'weapon') return itemDef(it.def).weight * (it.count ?? 1);
  // Armour weighs what it does for the one it was made for.
  const size = it.size ?? 13;
  return Math.round(armourDef(it.def).weight * armourWeightFactor(size * 3) * 10) / 10;
}

/** List price of an item or quality variant (base price × the quality's factor, data/quality.ts). */
export function listPrice(kind: InvItem['kind'], def: string): number {
  const { base, quality } = parseQuality(def);
  const list = kind === 'weapon' ? WEAPON_PRICES[base] : ARMOUR_PRICES[base];
  return Math.round((list ?? 50) * (quality?.price ?? 1));
}

export function itemValue(it: InvItem): number {
  return listPrice(it.kind, it.def) * (it.kind === 'weapon' ? (it.count ?? 1) : 1);
}

/** Does a piece of armour fit this character? (Body armour ±2 STO, house rule.) */
export function fits(it: InvItem, sheet: CharacterSheet): boolean {
  if (it.kind !== 'armour' || !it.size || !isSized(it.def)) return true;
  return Math.abs(it.size - sheet.attributes.STO) <= 2;
}

let uidSeq = 0;
const newUid = (g: OverworldGame) => `i${g.state.nextId++}-${uidSeq++}`;

/** Loot from a defeated enemy: its weapons and armour, more of it from the better-armed. */
export function lootFrom(g: OverworldGame, sheet: CharacterSheet, generous: boolean, rng: Rng): InvItem[] {
  const out: InvItem[] = [];
  // A leader's gear is now and then of fine make (TL 4786: god kvalitet +1, extremt god +2).
  const q = (def: string) => (generous && rng.chance(0.15) ? `${def}~${rng.chance(0.3) ? 'superb' : 'fine'}` : def);
  for (const it of Object.values(sheet.equipment.items)) {
    if (rng.chance(generous ? 0.9 : 0.5)) out.push({ uid: newUid(g), kind: 'weapon', def: it.count && it.count > 1 ? it.def : q(it.def), ...(it.count && it.count > 1 ? { count: it.count } : {}) });
  }
  for (const a of sheet.equipment.armour) {
    // Armour is often hacked to pieces in the fight.
    if (rng.chance(generous ? 0.75 : 0.3)) out.push({ uid: newUid(g), kind: 'armour', def: q(a), ...(isSized(a) ? { size: sheet.attributes.STO } : {}) });
  }
  return out;
}

/** A random piece of old gear from a hoard (ruins, camps): its size rolled 3T6+1 (TL 4723). */
export function hoardItem(g: OverworldGame, rng: Rng): InvItem {
  if (rng.chance(0.5)) {
    const pool = Object.keys(WEAPON_PRICES).filter((k) => ITEMS[k] && !ITEMS[k].eastern && ITEMS[k].kind !== 'thrown');
    return { uid: newUid(g), kind: 'weapon', def: hoardQuality(rng.pick(pool), rng) };
  }
  const pool = Object.keys(ARMOUR_PRICES).filter((k) => ARMOUR[k] && !ARMOUR[k].eastern);
  const def = hoardQuality(rng.pick(pool), rng);
  return { uid: newUid(g), kind: 'armour', def, ...(isSized(def) ? { size: rng.int(1, 6) + rng.int(1, 6) + rng.int(1, 6) + 1 } : {}) };
}

/** The "särskilt drag" of found gear (TL 4786/4837): mostly plain, now and then of fine make, rarely mithril. */
function hoardQuality(def: string, rng: Rng): string {
  const r = rng.int(1, 100);
  return r >= 99 ? `${def}~mithril` : r >= 96 ? `${def}~superb` : r >= 90 ? `${def}~fine` : def;
}

// ---------------------------------------------------------------------------
// Equipping
// ---------------------------------------------------------------------------

const clone = (e: CharacterSheet['equipment']): CharacterSheet['equipment'] => JSON.parse(JSON.stringify(e));

/** The member's current equipment (their own changes, or the sheet's). */
export function gearOf(g: OverworldGame, m: PartyMember): CharacterSheet['equipment'] | null {
  if (m.gear) return m.gear;
  const s = g.characterSheet(m.characterId);
  return s ? s.equipment : null;
}

/** Why an item can't be equipped by this member (null = it can). */
export function cannotEquip(g: OverworldGame, m: PartyMember, it: InvItem): string | null {
  const sheet = g.sheetOf(m);
  if (!sheet) return 'Unknown character.';
  if (!fits(it, sheet)) return `Made for STO ${it.size} – ${m.name} has STO ${sheet.attributes.STO} (fits within ±2).`;
  return null;
}

/** Put an item from the pack on a member; whatever it replaces goes into the pack. */
export function equip(g: OverworldGame, m: PartyMember, it: InvItem): boolean {
  const sheet = g.sheetOf(m);
  if (!sheet || cannotEquip(g, m, it)) return false;
  const inv = (g.state.inventory ??= []);
  const gear = clone(gearOf(g, m)!);
  if (it.kind === 'armour') {
    // Layers of other type codes stay on; the rest goes to the pack (KH ≈3940–3965).
    for (const id of displacedBy(gear.armour, it.def)) {
      gear.armour = gear.armour.filter((x) => x !== id);
      inv.push({ uid: newUid(g), kind: 'armour', def: id, ...(isSized(id) ? { size: sheet.attributes.STO } : {}) });
    }
    gear.armour.push(it.def);
  } else {
    const d = itemDef(it.def);
    let n = 1;
    while (gear.items[`${it.def}${n === 1 ? '' : n}`]) n++;
    const key = `${it.def}${n === 1 ? '' : n}`;
    gear.items[key] = { def: it.def, ...(it.count ? { count: it.count } : {}) };
    if (d.kind === 'shield') {
      // Strap the shield to every one-handed configuration that has a free off hand.
      let used = false;
      for (const l of gear.loadouts) {
        const main = l.main ? itemDef(gear.items[l.main].def) : null;
        if (!l.off && main && !main.twoHandedOnly && main.kind !== 'projectile') {
          l.off = key;
          l.name = `${l.name} + ${d.name.toLowerCase()}`;
          used = true;
        }
      }
      if (!used) gear.loadouts.push({ name: d.name, main: null, off: key });
    } else {
      const shield = Object.entries(gear.items).find(([, v]) => itemDef(v.def).kind === 'shield')?.[0] ?? null;
      const twoHanded = d.twoHandedOnly || d.kind === 'projectile';
      gear.loadouts.push({ name: d.name + (shield && !twoHanded ? ` + ${itemDef(gear.items[shield].def).name.toLowerCase()}` : ''), main: key, off: twoHanded ? null : shield });
      if (d.ammo && !(gear.ammo?.[d.ammo] ?? 0)) gear.ammo = { ...(gear.ammo ?? {}), [d.ammo]: 12 };
    }
  }
  g.state.inventory = inv.filter((x) => x.uid !== it.uid);
  m.gear = gear;
  return true;
}

/** What putting on an armour piece would do: the pieces it replaces (they go to the pack, as in equip) and the gear after. */
export function armourSwap(g: OverworldGame, m: PartyMember, def: string) {
  const gear = clone(gearOf(g, m)!);
  const replaces = displacedBy(gear.armour, def);
  gear.armour = [...gear.armour.filter((id) => !replaces.includes(id)), def];
  return { gear, replaces };
}

/** Absorption at a body part with layering (KH ≈3950): KP adds up, SP is the best single layer. */
export function absAt(armour: string[], loc: Location): { kp: number; sp: number } {
  const on = armour.map(armourDef).filter((d) => d.covers.includes(loc));
  return { kp: on.reduce((n, d) => n + d.absKP, 0), sp: Math.max(0, ...on.map((d) => d.absSP)) };
}

/** Type III armour layered with another on the chest or arms costs an action (KH ≈3963). */
export function layeringCostsAction(armour: string[]): boolean {
  return (['chest', 'leftArm', 'rightArm'] as Location[]).some((l) => {
    const on = armour.map(armourDef).filter((d) => d.covers.includes(l));
    return on.length > 1 && on.some((d) => d.type === 3);
  });
}

/** Take a weapon (by item key) or an armour piece (by id) off a member and put it in the pack. */
export type InvItemRef = { itemKey?: string; armour?: string };

export function unequip(g: OverworldGame, m: PartyMember, what: InvItemRef): void {
  const sheet = g.sheetOf(m);
  if (!sheet) return;
  const inv = (g.state.inventory ??= []);
  const gear = clone(gearOf(g, m)!);
  if (what.armour) {
    gear.armour = gear.armour.filter((x, k) => x !== what.armour || gear.armour.indexOf(what.armour!) !== k);
    inv.push({ uid: newUid(g), kind: 'armour', def: what.armour, ...(isSized(what.armour) ? { size: sheet.attributes.STO } : {}) });
  } else if (what.itemKey && gear.items[what.itemKey]) {
    const it = gear.items[what.itemKey];
    delete gear.items[what.itemKey];
    for (const l of gear.loadouts) {
      if (l.main === what.itemKey) l.main = null;
      if (l.off === what.itemKey) l.off = null;
    }
    gear.loadouts = gear.loadouts.filter((l) => l.main || l.off);
    if (!gear.loadouts.length) gear.loadouts.push({ name: 'Unarmed', main: null, off: null });
    inv.push({ uid: newUid(g), kind: 'weapon', def: it.def, ...(it.count ? { count: it.count } : {}) });
  }
  m.gear = gear;
}

// ---------------------------------------------------------------------------
// Markets
// ---------------------------------------------------------------------------

const MARKETS = ['city', 'town', 'port', 'village', 'dwarfHold', 'elvenHaven'];
/** Where loot and animals can be sold, and for what share of the list price. */
export function marketShare(s: Site | null): number {
  if (!s || s.hostile || !MARKETS.includes(s.kind)) return 0;
  return s.kind === 'village' ? 1 / 3 : 0.5;
}

// ---------------------------------------------------------------------------
// Animals
// ---------------------------------------------------------------------------

export interface AnimalDef {
  kind: AnimalKind;
  name: string;
  sv: string;
  /** Price with tack: saddle and bridle for mounts, saddlebags for pack animals (III 3610–3640). */
  price: number;
  STY: number;
  /** Carries a rider. */
  mount: boolean;
  /** Carries 2×STY without slowing (KH 1999); a riding animal's rider takes most of that. */
  packKg: number;
  /** Stabling per night (III 3584–3590). */
  stable: number;
  /** Who can sell it. */
  sold: string[];
}

export const ANIMALS: Record<AnimalKind, AnimalDef> = {
  ridingHorse: { kind: 'ridingHorse', name: 'Riding horse', sv: 'Ridhäst', price: 3000 + 40 + 20, STY: 29, mount: true, packKg: 15, stable: 10, sold: ['city', 'town', 'port', 'village'] },
  warhorse: { kind: 'warhorse', name: 'Warhorse', sv: 'Stridshäst', price: 7000 + 40 + 20, STY: 32, mount: true, packKg: 20, stable: 15, sold: ['city'] },
  pony: { kind: 'pony', name: 'Pony', sv: 'Ponny', price: 2500 + 40 + 20, STY: 22, mount: true, packKg: 10, stable: 6, sold: ['city', 'town', 'village', 'dwarfHold'] },
  mule: { kind: 'mule', name: 'Mule', sv: 'Mula', price: 3750 + 30, STY: 25, mount: false, packKg: 50, stable: 7, sold: ['city', 'town', 'port', 'dwarfHold'] },
  donkey: { kind: 'donkey', name: 'Donkey', sv: 'Åsna', price: 1900 + 30, STY: 20, mount: false, packKg: 40, stable: 7, sold: ['city', 'town', 'village', 'port'] },
  draughtHorse: { kind: 'draughtHorse', name: 'Draught horse', sv: 'Arbetshäst', price: 5000 + 30, STY: 32, mount: false, packKg: 64, stable: 10, sold: ['city', 'town'] },
};

export const animalsForSale = (s: Site): AnimalDef[] => (s.hostile ? [] : Object.values(ANIMALS).filter((a) => a.sold.includes(s.kind)));

/** Small folk ride ponies (house rule: STO 9 or less). */
export const canRide = (a: AnimalDef, sheet: CharacterSheet) => a.mount && (a.kind === 'pony' || sheet.attributes.STO > 9);

/** Is everyone in the company mounted? (Assigns mounts: big folk first to horses, ponies to whoever is left.) */
export function mounted(g: OverworldGame): boolean {
  const members = g.state.party.members.map((m) => g.sheetOf(m)).filter((s): s is CharacterSheet => !!s);
  const mounts = (g.state.animals ?? []).map((a) => ANIMALS[a.kind]).filter((a) => a.mount);
  if (!members.length || mounts.length < members.length) return false;
  // Horses carry only big folk (STO over 9); ponies carry anyone. Feasible when there are ponies for the small and
  // enough mounts for all.
  const ponies = mounts.filter((a) => a.kind === 'pony').length;
  const small = members.filter((s) => s.attributes.STO <= 9).length;
  return ponies >= small && mounts.length >= members.length;
}

/** Riding helps only where horses can stretch their legs. */
const OPEN: ReadonlySet<Biome> = new Set(['grassland', 'steppe', 'beach', 'hills', 'desert', 'tundra', 'ashland']);
export function ridingFactor(g: OverworldGame, tile: number, road: boolean): number {
  if (!mounted(g) || g.state.party.aboard) return 1;
  return road || OPEN.has(BIOMES[g.world.biome[tile]]) ? 20 / 25 : 1;
}

/** Rida (SMI, primary): FV or base chance. */
export const rideFv = (s: CharacterSheet) => s.skills.ride ?? baseChance(s.attributes.SMI);

// ---------------------------------------------------------------------------
// Burden
// ---------------------------------------------------------------------------

export interface MemberBurden {
  member: PartyMember;
  STY: number;
  /** What they wear and carry themselves (armour at half weight), kg. */
  own: number;
  /** Their share of the pack, kg. */
  pack: number;
  total: number;
  /** III 3376: 0, −1, −2, −4, −6, −8; null = over 6×STY, can't move. */
  penalty: number | null;
  movement: number;
}

export interface Burden {
  packKg: number;
  animalKg: number;
  members: MemberBurden[];
  /** Travel time multiplier from the most burdened member (null = the company can't move). */
  factor: number | null;
}

export function packWeight(g: OverworldGame): number {
  const st = g.state;
  const items = (st.inventory ?? []).reduce((s, it) => s + itemWeight(it), 0);
  return Math.round((items + st.party.rations * RATION_KG + coinKg(st.party.gold)) * 10) / 10;
}

export const animalCapacity = (g: OverworldGame) => (g.state.animals ?? []).reduce((s, a) => s + ANIMALS[a.kind].packKg, 0);

/** A what-if for burden(): one member wears other gear, and the pack holds some more kg. */
export interface BurdenChange {
  memberId: string;
  gear: CharacterSheet['equipment'];
  extraPackKg: number;
}

export function burden(g: OverworldGame, change?: BurdenChange): Burden {
  const packKg = Math.round((packWeight(g) + (change?.extraPackKg ?? 0)) * 10) / 10;
  const animalKg = animalCapacity(g);
  const rest = Math.max(0, packKg - animalKg);
  const sheetFor = (m: PartyMember) => {
    const s = g.sheetOf(m);
    return s && change?.memberId === m.id ? { ...s, equipment: change.gear } : s;
  };
  const sheets = g.state.party.members.map((m) => ({ m, s: sheetFor(m) })).filter((x): x is { m: PartyMember; s: CharacterSheet } => !!x.s);
  const totalSty = sheets.reduce((n, x) => n + x.s.attributes.STY, 0) || 1;
  const members = sheets.map(({ m, s }) => {
    const d = deriveStats(s);
    const share = Math.round(((rest * s.attributes.STY) / totalSty) * 10) / 10;
    const total = Math.round((d.load + share) * 10) / 10;
    const r = total / Math.max(1, s.attributes.STY);
    const penalty = r <= 1 ? 0 : r <= 2 ? -1 : r <= 3 ? -2 : r <= 4 ? -4 : r <= 5 ? -6 : r <= 6 ? -8 : null;
    return { member: m, STY: s.attributes.STY, own: d.load, pack: share, total, penalty, movement: d.ffBase };
  });
  let factor: number | null = 1;
  for (const b of members) {
    if (b.penalty === null) factor = null;
    else if (factor !== null) factor = Math.max(factor, b.movement / Math.max(1, b.movement + b.penalty));
  }
  return { packKg, animalKg, members, factor };
}

export const BURDEN_LABEL = (p: number | null) => (p === null ? 'over-burdened' : p === 0 ? 'unburdened' : p === -1 ? 'loaded (−1)' : p === -2 ? 'heavily loaded (−2)' : `staggering (${p})`);

export function newAnimal(g: OverworldGame, kind: AnimalKind, rng: Rng): Animal {
  const names = ['Bramble', 'Thistle', 'Ash', 'Clover', 'Storm', 'Hazel', 'Pepper', 'Dusk', 'Moss', 'Barley', 'Flint', 'Willow'];
  return { id: `a${g.state.nextId++}`, kind, name: rng.pick(names) };
}
