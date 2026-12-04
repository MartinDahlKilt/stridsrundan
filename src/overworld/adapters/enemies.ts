import { presetById } from '../../data/presets';
import type { Attributes, CharacterSheet, Profession, Race } from '../../engine/types';
import type { Rng } from '../world/rng';
import type { Site, ThreatKind } from '../world/types';

/**
 * The overworld's enemies, as ordinary CharacterSheets the combat simulator can run. The rules have no orc race,
 * so orcs are built on the half-orc race with orcish names, gear and stats; trolls are huge humans with a club.
 * Swap or extend these freely – anything that is a valid CharacterSheet works.
 */
export interface EnemyTemplate {
  id: string;
  name: string;
  /** Experience shared by the party for defeating one. */
  xp: number;
  /** Silver carried, in sm (min, max). */
  gold: [number, number];
  /** Rough fighting strength, for group sizing and the threat estimate shown to the player. */
  power: number;
  sheet: () => CharacterSheet;
}

interface SheetSpec {
  id: string;
  name: string;
  race: Race;
  profession: Profession;
  professionName: string;
  description: string;
  attributes: Attributes;
  skills: Record<string, number>;
  items: Record<string, { def: string; count?: number }>;
  loadouts: [string, string | null, string | null][];
  armour: string[];
  ammo?: Record<string, number>;
}

function build(s: SheetSpec): CharacterSheet {
  return {
    id: s.id,
    name: s.name,
    profession: s.profession,
    professionName: s.professionName,
    race: s.race,
    description: s.description,
    attributes: s.attributes,
    handedness: 'right',
    skills: s.skills,
    equipment: {
      items: s.items,
      ...(s.ammo ? { ammo: s.ammo } : {}),
      loadouts: s.loadouts.map(([name, main, off]) => ({ name, main, off })),
      armour: s.armour,
    },
  };
}

const A = (STY: number, FYS: number, SMI: number, INT: number, PSY: number, KAR: number, STO: number): Attributes => ({ STY, FYS, SMI, INT, PSY, KAR, STO });

export const ENEMIES: Record<string, EnemyTemplate> = {
  orcWarrior: {
    id: 'orcWarrior',
    name: 'Orc Warrior',
    xp: 12,
    gold: [10, 60],
    power: 1,
    sheet: () =>
      build({
        id: 'orcWarrior',
        name: 'Orc Warrior',
        race: 'halforc',
        profession: 'warrior',
        professionName: 'Orc warrior',
        description: 'A snarling orc with a notched scimitar and a hide shield.',
        attributes: A(15, 14, 11, 7, 9, 5, 13),
        skills: { scimitar: 12, smallRoundShield: 10, brawling: 10, spotDanger: 9 },
        items: { blade: { def: 'scimitar' }, shield: { def: 'smallRoundShield' } },
        loadouts: [['Scimitar + shield', 'blade', 'shield']],
        armour: ['leather-complete', 'leatherCap'],
      }),
  },
  orcArcher: {
    id: 'orcArcher',
    name: 'Orc Archer',
    xp: 12,
    gold: [10, 50],
    power: 0.9,
    sheet: () =>
      build({
        id: 'orcArcher',
        name: 'Orc Archer',
        race: 'halforc',
        profession: 'soldier',
        professionName: 'Orc archer',
        description: 'Black-fletched arrows and a curved knife.',
        attributes: A(13, 13, 13, 8, 9, 5, 12),
        skills: { smallBow: 12, falchion: 9, brawling: 8, spotDanger: 11 },
        items: { bow: { def: 'smallBow' }, blade: { def: 'falchion' } },
        ammo: { arrow: 16 },
        loadouts: [
          ['Bow', 'bow', null],
          ['Falchion', 'blade', null],
        ],
        armour: ['leather-complete'],
      }),
  },
  orcBrute: {
    id: 'orcBrute',
    name: 'Black Orc Brute',
    xp: 25,
    gold: [40, 140],
    power: 1.8,
    sheet: () =>
      build({
        id: 'orcBrute',
        name: 'Black Orc Brute',
        race: 'halforc',
        profession: 'barbarian',
        professionName: 'Black orc',
        description: 'A hulking black orc in scavenged mail, swinging a battle axe.',
        attributes: A(18, 17, 11, 7, 11, 5, 16),
        skills: { battleAxe: 14, largeRoundShield: 11, brawling: 12, spotDanger: 10 },
        items: { axe: { def: 'battleAxe' }, shield: { def: 'largeRoundShield' } },
        loadouts: [['Battle axe + shield', 'axe', 'shield']],
        armour: ['chain-mailShirt', 'openHelm', 'leather-legs'],
      }),
  },
  orcChieftain: {
    id: 'orcChieftain',
    name: 'Orc Warlord',
    xp: 60,
    gold: [200, 600],
    power: 2.8,
    sheet: () =>
      build({
        id: 'orcChieftain',
        name: 'Orc Warlord',
        race: 'halforc',
        profession: 'warrior',
        professionName: 'Orc warlord',
        description: 'Scarred, cunning and cruel, in black plate taken from a fallen knight.',
        attributes: A(19, 17, 13, 10, 14, 9, 16),
        skills: { bastardSword: 16, heaterShield: 13, brawling: 12, spotDanger: 12 },
        items: { sword: { def: 'bastardSword' }, shield: { def: 'heaterShield' } },
        loadouts: [
          ['Bastard sword + shield', 'sword', 'shield'],
          ['Bastard sword (two hands)', 'sword', null],
        ],
        armour: ['chain-hauberk', 'visorHelm'],
      }),
  },
  goblin: {
    id: 'goblin',
    name: 'Goblin Skirmisher',
    xp: 6,
    gold: [0, 30],
    power: 0.55,
    sheet: () =>
      build({
        id: 'goblin',
        name: 'Goblin Skirmisher',
        race: 'halforc',
        profession: 'thief',
        professionName: 'Goblin',
        description: 'Small, quick and spiteful, with a spear and a sling.',
        attributes: A(9, 11, 15, 8, 8, 4, 7),
        skills: { shortSpear: 10, sling: 11, brawling: 7, spotDanger: 12, hide: 12, sneak: 12 },
        items: { spear: { def: 'shortSpear' }, sling: { def: 'sling' } },
        ammo: { stone: 12 },
        loadouts: [
          ['Sling', 'sling', null],
          ['Short spear', 'spear', null],
        ],
        armour: ['padded-complete'],
      }),
  },
  bandit: {
    id: 'bandit',
    name: 'Bandit',
    xp: 9,
    gold: [30, 120],
    power: 0.9,
    sheet: () =>
      build({
        id: 'bandit',
        name: 'Bandit',
        race: 'human',
        profession: 'thief',
        professionName: 'Outlaw',
        description: 'A desperate outlaw with a hand axe and a grudge.',
        attributes: A(13, 12, 13, 10, 10, 9, 12),
        skills: { handAxe: 11, buckler: 9, dagger: 9, brawling: 9, spotDanger: 10, sneak: 10, hide: 10 },
        items: { axe: { def: 'handAxe' }, buckler: { def: 'buckler' } },
        loadouts: [['Hand axe + buckler', 'axe', 'buckler']],
        armour: ['padded-complete', 'leatherCap'],
      }),
  },
  banditArcher: {
    id: 'banditArcher',
    name: 'Outlaw Bowman',
    xp: 10,
    gold: [30, 120],
    power: 0.9,
    sheet: () =>
      build({
        id: 'banditArcher',
        name: 'Outlaw Bowman',
        race: 'human',
        profession: 'ranger',
        professionName: 'Outlaw bowman',
        description: 'A poacher turned highwayman, deadly from the treeline.',
        attributes: A(14, 12, 15, 11, 10, 9, 12),
        skills: { smallBow: 13, shortSword: 10, brawling: 8, spotDanger: 12, sneak: 12, hide: 12 },
        items: { bow: { def: 'smallBow' }, sword: { def: 'shortSword' } },
        ammo: { arrow: 18 },
        loadouts: [
          ['Bow', 'bow', null],
          ['Short sword', 'sword', null],
        ],
        armour: ['leather-complete'],
      }),
  },
  banditCaptain: {
    id: 'banditCaptain',
    name: 'Outlaw Captain',
    xp: 30,
    gold: [150, 450],
    power: 1.6,
    sheet: () =>
      build({
        id: 'banditCaptain',
        name: 'Outlaw Captain',
        race: 'human',
        profession: 'soldier',
        professionName: 'Deserter captain',
        description: 'A deserter from some king’s army, still in his old mail.',
        attributes: A(15, 14, 14, 12, 12, 13, 13),
        skills: { broadsword: 14, heaterShield: 12, brawling: 10, spotDanger: 12 },
        items: { sword: { def: 'broadsword' }, shield: { def: 'heaterShield' } },
        loadouts: [['Broadsword + shield', 'sword', 'shield']],
        armour: ['chain-mailShirt', 'openHelm'],
      }),
  },
  troll: {
    id: 'troll',
    name: 'Hill Troll',
    xp: 80,
    gold: [100, 500],
    power: 3.2,
    sheet: () =>
      build({
        id: 'troll',
        name: 'Hill Troll',
        race: 'human',
        profession: 'barbarian',
        professionName: 'Troll',
        description: 'A stone-skinned giant twice the height of a man, swinging an uprooted tree.',
        attributes: A(30, 26, 8, 4, 10, 3, 24),
        skills: { greatClub: 12, brawling: 14, spotDanger: 6 },
        items: { club: { def: 'greatClub' } },
        loadouts: [['Great club', 'club', null]],
        armour: ['hardLeather-complete'],
      }),
  },
  barrowThrall: {
    id: 'barrowThrall',
    name: 'Barrow Thrall',
    xp: 15,
    gold: [20, 100],
    power: 1.1,
    sheet: () =>
      build({
        id: 'barrowThrall',
        name: 'Barrow Thrall',
        race: 'human',
        profession: 'soldier',
        professionName: 'Restless dead',
        description: 'A corpse in rotted mail, bound to its grave by old sorcery. It feels no fear.',
        attributes: A(15, 18, 10, 3, 18, 1, 13),
        skills: { longsword: 12, brawling: 8 },
        items: { sword: { def: 'longsword' } },
        loadouts: [['Longsword (two hands)', 'sword', null]],
        armour: ['chain-hauberk'],
      }),
  },
  cultist: {
    id: 'cultist',
    name: 'Shadow Cultist',
    xp: 10,
    gold: [20, 80],
    power: 0.8,
    sheet: () =>
      build({
        id: 'cultist',
        name: 'Shadow Cultist',
        race: 'human',
        profession: 'assassin',
        professionName: 'Cultist',
        description: 'A hooded zealot with a sacrificial dagger.',
        attributes: A(11, 11, 14, 11, 13, 8, 11),
        skills: { dagger: 13, throwingKnife: 11, brawling: 8, sneak: 12, hide: 12, spotDanger: 10 },
        items: { dagger: { def: 'dagger' }, knives: { def: 'throwingKnife', count: 3 } },
        loadouts: [
          ['Throwing knives', 'knives', null],
          ['Dagger', 'dagger', null],
        ],
        armour: ['cloth-complete'],
      }),
  },
  sorcerer: {
    id: 'sorcerer',
    name: 'Renegade Sorcerer',
    xp: 45,
    gold: [100, 400],
    power: 2,
    // A fire wizard from the simulator's presets, turned to darker purposes.
    sheet: () => ({ ...presetById('pyromancer'), id: 'sorcerer', name: 'Renegade Sorcerer', professionName: 'Renegade sorcerer', description: 'A wizard who sold his art to the Shadow.' }),
  },
};

export function enemyTemplate(id: string): EnemyTemplate {
  const t = ENEMIES[id];
  if (!t) throw new Error(`Unknown enemy template ${id}`);
  return t;
}

export const groupPower = (ids: string[]) => ids.reduce((s, id) => s + (ENEMIES[id]?.power ?? 1), 0);

/** The most fighters one side can field in the simulator. */
export const MAX_SIDE = 6;

const fill = (rng: Rng, n: number, pool: [string, number][]): string[] => Array.from({ length: n }, () => rng.weighted(pool, ([, w]) => w)[0]);

/** Members of a roaming band of the given kind; `level` 1–5 scales its size and quality. */
export function bandMembers(kind: ThreatKind, level: number, rng: Rng): string[] {
  const lv = Math.max(1, Math.min(5, level));
  switch (kind) {
    case 'orcWarband':
      return [
        ...(lv >= 4 ? ['orcBrute'] : []),
        ...fill(rng, Math.min(MAX_SIDE - (lv >= 4 ? 1 : 0), 2 + Math.ceil(lv / 2) + rng.int(0, 1)), [
          ['orcWarrior', 3],
          ['orcArcher', 2],
          ['goblin', 1],
        ]),
      ];
    case 'goblinRaiders':
      return fill(rng, Math.min(MAX_SIDE, 3 + rng.int(0, lv)), [
        ['goblin', 4],
        ['orcArcher', 1],
      ]);
    case 'bandits':
      return [...(lv >= 3 ? ['banditCaptain'] : []), ...fill(rng, Math.min(5, 2 + rng.int(0, lv)), [
        ['bandit', 3],
        ['banditArcher', 2],
      ])];
    case 'troll':
      return lv >= 4 ? ['troll', 'goblin', 'goblin'] : ['troll'];
    case 'cultists':
      return [...(lv >= 3 ? ['sorcerer'] : []), ...fill(rng, Math.min(5, 2 + rng.int(0, lv)), [['cultist', 1]])];
  }
}

/** The defenders of a hostile site or the guardians of a ruin. */
export function garrisonFor(site: Site, rng: Rng): string[] {
  const lv = site.level;
  switch (site.kind) {
    case 'stronghold':
      return ['orcChieftain', 'orcBrute', ...fill(rng, 4, [['orcWarrior', 3], ['orcArcher', 2], ['orcBrute', 1]])];
    case 'orcCamp':
      return [...(lv >= 3 ? ['orcBrute'] : []), ...fill(rng, Math.min(5, 2 + lv), [['orcWarrior', 3], ['orcArcher', 2], ['goblin', 2]])];
    case 'banditCamp':
      return ['banditCaptain', ...fill(rng, Math.min(5, 2 + lv), [['bandit', 3], ['banditArcher', 2]])];
    case 'barrow':
      return fill(rng, Math.min(MAX_SIDE, 1 + lv), [['barrowThrall', 1]]);
    case 'ruin':
      return rng.weighted(
        [
          () => bandMembers('cultists', lv, rng),
          () => fill(rng, Math.min(MAX_SIDE, 1 + lv), [['barrowThrall', 2], ['cultist', 1]]),
          () => bandMembers('goblinRaiders', lv, rng),
          () => (lv >= 3 ? bandMembers('troll', lv, rng) : bandMembers('bandits', lv, rng)),
        ],
        () => 1,
      )();
    default:
      return fill(rng, 2 + lv, [['bandit', 1]]);
  }
}

export const THREAT_NAMES: Record<ThreatKind, string> = {
  orcWarband: 'Orc war-band',
  goblinRaiders: 'Goblin raiders',
  bandits: 'Outlaws',
  troll: 'Hill troll',
  cultists: 'Shadow cultists',
};
