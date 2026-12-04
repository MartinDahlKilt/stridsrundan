/**
 * Overworld data model.
 *
 * Two halves:
 * - `WorldData` – everything generated from the seed (terrain, rivers, realms, sites, roads). It is never saved: the
 *   same seed and size always regenerate exactly the same world, so a save only needs the seed.
 * - `WorldState` – everything that changes in play (fog of war, party, cleared camps, roaming bands, contracts,
 *   time, the log). This is what persistence/ saves, exports and imports.
 */
import type { Dims } from './hex';

export type WorldSizeId = 'small' | 'medium' | 'large';

export const WORLD_SIZES: Record<WorldSizeId, { name: string; width: number; height: number }> = {
  small: { name: 'Small (128 × 96)', width: 128, height: 96 },
  medium: { name: 'Medium (192 × 144)', width: 192, height: 144 },
  large: { name: 'Large (256 × 192)', width: 256, height: 192 },
};

export type Culture = 'men' | 'elves' | 'dwarves' | 'orcs';

export interface Realm {
  id: number;
  name: string;
  culture: Culture;
  /** Heraldic colour for borders and the political wash. */
  color: string;
  /** Hostile realms send out war-bands and their settlements are strongholds and camps. */
  hostile: boolean;
  capital: string;
  /** Short description for the info panel. */
  lore: string;
}

export type SiteKind =
  | 'city'
  | 'town'
  | 'village'
  | 'elvenHaven'
  | 'dwarfHold'
  | 'mine'
  | 'outpost'
  | 'port'
  | 'ruin'
  | 'barrow'
  | 'wizardTower'
  | 'orcCamp'
  | 'stronghold'
  | 'banditCamp'
  | 'ferry'
  | 'academy';

export interface Site {
  id: string;
  kind: SiteKind;
  name: string;
  tile: number;
  /** Owning realm, −1 in the wilds. */
  realm: number;
  culture: Culture | 'ancient' | 'wild';
  /** Settlement size 1–3 (prices, services), or danger level 1–5 for hostile sites. */
  level: number;
  /** A harbour: ships can be chartered here. */
  port: boolean;
  hostile: boolean;
  /** The other landing of a ferry. */
  ferryTo?: string;
  description: string;
}

/**
 * A master who teaches (I 4532–4561): FV 17 or more in what they teach and INT 13+. Their race and trade follow
 * the land they live in. Magic masters live only in remote wizards' towers; weapon academies (KH 2791) sit in
 * secluded places.
 */
export interface Master {
  id: string;
  name: string;
  race: 'human' | 'elf' | 'dwarf' | 'halfelf';
  /** Trade, e.g. "Fencing master", "Wizard of the elements". */
  title: string;
  siteId: string;
  INT: number;
  KAR: number;
  magic: boolean;
  /** An academy (KH): priced by the year and by the student's KAR. */
  academy: boolean;
  /** Skill key (sheet key, `tech:<id>`, `spell:<id>`, `school:<school>`) and the master's FV. */
  skills: { key: string; fv: number }[];
  lore: string;
}

/**
 * A smith (I ≈3240–3260, Hantverk): Kunnig – standard goods at the list price; Mästare – weapons BV +2, up to twice
 * the price; Framstående mästare – weapons damage +1 and BV +4, armour absorption +1, up to ten times the price.
 * Only dwarven masters work mithril (III ≈3079).
 */
export interface Smith {
  id: string;
  siteId: string;
  name: string;
  race: 'human' | 'elf' | 'dwarf' | 'halfelf';
  /** What they make. */
  craft: 'weapons' | 'armour';
  tier: 'common' | 'master' | 'grand';
  mithril: boolean;
  /** Whose styles they forge (decides the stock). */
  style: 'men' | 'dwarves' | 'elves' | 'village';
  title: string;
}

/** A named piece of geography (forest, mountain range, desert, sea) for map labels. */
export interface GeoRegion {
  id: number;
  name: string;
  kind: 'forest' | 'mountains' | 'hills' | 'desert' | 'badlands' | 'marsh' | 'tundra' | 'ashland' | 'plains' | 'sea' | 'lake' | 'isle';
  /** Tile used as label anchor (the most interior tile). */
  anchor: number;
  size: number;
}

export interface WorldData extends Dims {
  seed: number;
  size: WorldSizeId;
  /** Biome index per tile (see world/biomes.ts). */
  biome: Uint8Array;
  /** 0–1; SEA_LEVEL is the coast. */
  elevation: Float32Array;
  moisture: Float32Array;
  temperature: Float32Array;
  /** Downstream tile for river tiles, −1 elsewhere. */
  riverTo: Int32Array;
  /** Water flowing through the tile (0 = no river). */
  riverFlow: Float32Array;
  /** 0 none, 1 ford, 2 bridge – a safe crossing of a great river. */
  crossing: Uint8Array;
  /** Road directions per tile (bit `dir` set = road towards that neighbour). */
  roads: Uint8Array;
  /** Realm id per tile, −1 = wilds. */
  realm: Int16Array;
  /** Geographic region id per tile, −1 = none. */
  region: Int16Array;
  /** Land mass id per tile (−1 for water). */
  landmass: Int32Array;
  realms: Realm[];
  sites: Site[];
  regions: GeoRegion[];
  masters: Master[];
  smiths: Smith[];
  /** Neighbour table: neighbours[i·6 + dir], −1 off the map. */
  neighbours: Int32Array;
  /** tile → index into `sites`. */
  siteAt: Map<number, number>;
  /** Thresholds for river size. */
  riverMinor: number;
  riverMajor: number;
}

export const SEA_LEVEL = 0.4;

// ---------------------------------------------------------------------------
// Play state
// ---------------------------------------------------------------------------

export interface PartyMember {
  /** Overworld id of this member (stable while in the party). */
  id: string;
  /** Character id in the character provider (preset id or custom-… id from the builder). */
  characterId: string;
  /** Cached for display; the character provider stays the source of truth. */
  name: string;
  professionName: string;
  race: string;
  /** Remaining health as a fraction of total KP (0–1). */
  health: number;
  /** Remaining PSY as a fraction of the PSY attribute (0–1). */
  psy: number;
  /** Experience points earned in all, for display (EP per skill are in `ep`). */
  xp: number;
  /** Unspent experience points per skill (sheet skill key, `tech:<id>`, `spell:<id>`), I 4563. */
  ep?: Record<string, number>;
  /** Skills that have already earned EP since this member last slept (I 4569–4574). */
  epUsed?: string[];
  /** FV raised through experience, per skill – applied on top of the character provider's sheet. */
  improved?: Record<string, number>;
  /** Bonus points for completed missions, free to place on any skill (I 4582–4591). */
  bonusEp?: number;
  /** Equipment changed on the road (looted gear equipped, items stowed); replaces the sheet's equipment. */
  gear?: import('../../engine/types').CharacterSheet['equipment'];
  /** Lingering injuries from the last fights (text only). */
  injuries: string[];
  joinedDay: number;
}

/** An item in the company's shared pack. */
export interface InvItem {
  uid: string;
  kind: 'weapon' | 'armour';
  /** Item id (weapons and shields) or armour piece id. */
  def: string;
  /** Thrown weapons: how many. */
  count?: number;
  /** Body armour is made for a size: the STO of the one it was made for (III 2845; found armour 3T6+1, TL 4723). */
  size?: number;
}

export type AnimalKind = 'ridingHorse' | 'pony' | 'warhorse' | 'mule' | 'donkey' | 'draughtHorse';

export interface Animal {
  id: string;
  kind: AnimalKind;
  name: string;
}

export interface Vessel {
  /** Where the ship is: a water tile. */
  tile: number;
  name: string;
}

export interface PartyState {
  tile: number;
  /** The tile the party came from (where it withdraws to). */
  prevTile: number;
  members: PartyMember[];
  /** Money in silver coins (sm; 10 sm = 1 gm). The field keeps its old name for save compatibility. */
  gold: number;
  rations: number;
  herbs: number;
  /** Chartered ship (null without one). */
  vessel: Vessel | null;
  /** On board the ship (party tile = ship tile). */
  aboard: boolean;
  /** Planned route: the tiles still to walk, next first. */
  route: number[];
  /** Further destinations after the current route (shift-click). */
  waypoints: number[];
  /** Hours on the move since the last proper rest. */
  hoursAwake: number;
  /** Fraction of a ration owed (rations are eaten per member per day). */
  hunger: number;
  /** Member ids keeping the night watch (used for every camp; unset = a suggested watch). */
  watch?: string[];
  /** Make camp automatically at nightfall or when worn out (default on; false = march on). */
  autoCamp?: boolean;
  /** Live off the land on the march: travel a quarter slower, hunters roll every 8 hours. */
  forage?: boolean;
  /** Hours marched since the hunters last rolled. */
  forageHours?: number;
  /** A colour for the banner. */
  banner: string;
  name: string;
}

export interface SiteState {
  /** The party has been here. */
  visited?: boolean;
  /** Hostile site defeated, or ruin's guardians beaten. */
  cleared?: boolean;
  /** Treasure taken. */
  looted?: boolean;
  /** Revealed by rumour (shown on the map before it is explored). */
  rumoured?: boolean;
  /** Day the site last sent out a band. */
  lastMuster?: number;
  /** Day of last counsel/rumour purchase (once per day). */
  lastService?: number;
  /** Day the party last asked here after masters. */
  lastAsked?: number;
}

export type ThreatKind = 'orcWarband' | 'goblinRaiders' | 'bandits' | 'troll' | 'cultists';

/** A roaming band – a live threat that moves on its own and is only seen while in sight. */
export interface Threat {
  id: string;
  kind: ThreatKind;
  name: string;
  tile: number;
  /** Site that sent it out (it returns there / stops when it is cleared). */
  home: string | null;
  /** Enemy template ids (adapters/enemies.ts). */
  members: string[];
  /** Hours of movement banked. */
  budget: number;
  /** Has spotted the party and is closing in. */
  hunting: boolean;
}

export type EncounterKind = 'band' | 'ambush' | 'wandering' | 'site';

/** A fight waiting for the player's decision (saved, so a reload brings it back). */
export interface PendingEncounter {
  id: string;
  kind: EncounterKind;
  title: string;
  text: string;
  /** Enemy template ids. */
  enemies: string[];
  threatId?: string;
  siteId?: string;
  tile: number;
  /** The enemy starts hidden (they sprang an ambush). */
  ambush: boolean;
  /** The night watch saw them coming: the heroes lie in wait and start the fight hidden. */
  defended?: boolean;
  /** Chance to slip away (0 = no escape). */
  evadeChance: number;
  seed: number;
}

export type QuestKind = 'clear' | 'explore' | 'deliver';

export interface Quest {
  id: string;
  kind: QuestKind;
  /** Site that posted it (where the reward is collected). */
  issuer: string;
  target: string;
  /** In silver coins (sm). */
  reward: number;
  title: string;
  text: string;
  status: 'active' | 'done' | 'claimed';
  takenDay: number;
}

export type LogTone = 'info' | 'travel' | 'discovery' | 'danger' | 'combat' | 'good' | 'bad' | 'settlement';

export interface LogEntry {
  id: number;
  /** In-game hour (hours since the start). */
  time: number;
  tone: LogTone;
  text: string;
}

export interface Fallen {
  name: string;
  professionName: string;
  day: number;
  cause: string;
}

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

export interface WorldState {
  version: 2;
  seed: number;
  size: WorldSizeId;
  /** Hours since the start; the journey starts at 08:00 on day 1 (time 0). */
  time: number;
  /** Saved RNG stream for play. */
  rng: number;
  /** 1 per explored tile. */
  explored: Uint8Array;
  party: PartyState;
  sites: Record<string, SiteState>;
  threats: Threat[];
  quests: Quest[];
  encounter: PendingEncounter | null;
  log: LogEntry[];
  fallen: Fallen[];
  stats: { battlesWon: number; battlesLost: number; sitesCleared: number; hexesTravelled: number; evaded: number };
  camera: CameraState | null;
  /** All heroes fell – the chronicle is over. */
  gameOver: boolean;
  /** The company's shared pack. */
  inventory?: InvItem[];
  /** Horses and pack animals. */
  animals?: Animal[];
  /** Sheets of companions hired on the road (generated, unique to this world), by character id. */
  companions?: Record<string, import('../../engine/types').CharacterSheet>;
  nextId: number;
}

export const START_HOUR = 8;
export const hourOfDay = (time: number) => (((time + START_HOUR) % 24) + 24) % 24;
export const dayOf = (time: number) => Math.floor((time + START_HOUR) / 24) + 1;
