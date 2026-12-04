import { professionDef } from '../../data/professions';
import { raceDef } from '../../data/races';
import type { Attribute, Attributes, CharacterSheet, Profession, Race } from '../../engine/types';
import { personName, word } from '../generation/names';
import { Rng, hash32 } from '../world/rng';
import { dayOf, type Site } from '../world/types';
import type { OverworldGame } from './game';

/**
 * Companions for hire, unique to the Wide Lands: generated per settlement and week, of the local people and
 * trades. A Dwarf-hold offers dwarf axemen and crossbowmen, an Elven haven elf archers, a village of Men a few
 * local lads and lasses, a harbour mariners – and a big city travellers of every race. Hired companions are
 * kept in the save (WorldState.companions), so they stay the same character for the rest of the journey.
 *
 * Attributes are rolled 3T6 with the race's modifiers and raised to the profession's minimums; skills and gear
 * follow the trade (and the race: dwarves fight with axes and hammers, elves with bows).
 */

type Trade = { prof: Profession; build: (r: Rng, race: Race, lvl: number) => Kit };

interface Kit {
  skills: Record<string, number>;
  items: Record<string, { def: string; count?: number }>;
  loadouts: [string, string | null, string | null][];
  armour: string[];
  ammo?: Record<string, number>;
  magic?: CharacterSheet['magic'];
}

const fv = (r: Rng, lvl: number, base = 9) => base + lvl + r.int(0, 3);

/** The common skills everyone has a little of. */
const common = (r: Rng, lvl: number) => ({ spotDanger: fv(r, lvl, 7), brawling: fv(r, lvl, 6) });

const TRADES: Record<string, Trade> = {
  warrior: {
    prof: 'warrior',
    build: (r, race, lvl) => {
      const w = race === 'dwarf' ? r.pick(['battleAxe', 'warHammer', 'broadAxe']) : race === 'halforc' ? r.pick(['battleAxe', 'spikedClub', 'falchion']) : r.pick(['broadsword', 'longsword', 'handAxe', 'mace']);
      const sh = race === 'dwarf' ? 'largeRoundShield' : r.pick(['heaterShield', 'smallRoundShield', 'kiteShield']);
      return {
        skills: { ...common(r, lvl), [w]: fv(r, lvl, 11), [sh]: fv(r, lvl, 9), fallTechnique: fv(r, lvl, 6) },
        items: { main: { def: w }, shield: { def: sh }, dagger: { def: 'dagger' } },
        loadouts: [[`${w} + shield`, 'main', 'shield']],
        armour: race === 'dwarf' ? ['chain-mailShirt', 'openHelm', 'leather-legs'] : r.pick([['chain-mailShirt', 'openHelm'], ['studded-harness', 'studded-arms', 'leatherCap'], ['hardLeather-complete', 'hardLeatherCap']]),
      };
    },
  },
  soldier: {
    prof: 'soldier',
    build: (r, race, lvl) => {
      const bow = race === 'dwarf' ? 'heavyCrossbow' : r.pick(['lightCrossbow', 'shortSpear']);
      const melee = race === 'dwarf' ? 'warHammer' : r.pick(['shortSpear', 'broadsword', 'mace']);
      const ranged = bow.endsWith('Crossbow');
      return {
        skills: { ...common(r, lvl), [melee]: fv(r, lvl, 10), heaterShield: fv(r, lvl, 8), ...(ranged ? { [bow]: fv(r, lvl, 11) } : {}) },
        items: { main: { def: melee }, shield: { def: 'heaterShield' }, ...(ranged ? { bow: { def: bow } } : {}) },
        ammo: ranged ? { bolt: 16 } : undefined,
        loadouts: ranged ? [['Crossbow', 'bow', null], [`${melee} + shield`, 'main', 'shield']] : [[`${melee} + shield`, 'main', 'shield']],
        armour: ['chain-mailShirt', 'openHelm'],
      };
    },
  },
  barbarian: {
    prof: 'barbarian',
    build: (r, _race, lvl) => {
      const w = r.pick(['greatAxe', 'battleAxe', 'greatClub']);
      return {
        skills: { ...common(r, lvl), [w]: fv(r, lvl, 12), throwingAxe: fv(r, lvl, 8), track: fv(r, lvl, 7), survival: fv(r, lvl, 8) },
        items: { main: { def: w }, axe: { def: 'throwingAxe', count: 1 } },
        loadouts: [[w, 'main', null], ['Throwing axe', 'axe', null]],
        armour: ['leather-complete', 'leatherCap'],
      };
    },
  },
  ranger: {
    prof: 'ranger',
    build: (r, race, lvl) => {
      const bow = race === 'elf' || race === 'halfelf' ? 'longbow' : race === 'halfling' ? 'sling' : r.pick(['longbow', 'shortBow']);
      const blade = race === 'halfling' ? 'shortSword' : r.pick(['shortSword', 'handAxe']);
      const ammo: Record<string, number> = bow === 'sling' ? { stone: 20 } : { arrow: 20 };
      return {
        skills: { ...common(r, lvl), [bow]: fv(r, lvl, 12), [blade]: fv(r, lvl, 9), track: fv(r, lvl, 10), survival: fv(r, lvl, 10), sneak: fv(r, lvl, 9), hide: fv(r, lvl, 9), traps: fv(r, lvl, 6) },
        items: { bow: { def: bow }, blade: { def: blade } },
        ammo,
        loadouts: [[bow, 'bow', null], [blade, 'blade', null]],
        armour: ['leather-complete', 'leatherCap'],
      };
    },
  },
  thief: {
    prof: 'thief',
    build: (r, race, lvl) => ({
      skills: { ...common(r, lvl), dagger: fv(r, lvl, 11), shortSword: fv(r, lvl, 9), sling: fv(r, lvl, 8), sneak: fv(r, lvl, 12), hide: fv(r, lvl, 12), findHidden: fv(r, lvl, 10), traps: fv(r, lvl, 9), backstab: fv(r, lvl, 8) },
      items: { sword: { def: 'shortSword' }, dagger: { def: 'dagger' }, sling: { def: 'sling' } },
      ammo: { stone: 12 },
      loadouts: [['Short sword + dagger', 'sword', 'dagger'], ['Sling', 'sling', null]],
      armour: race === 'halfling' ? ['leather-complete'] : ['padded-complete'],
    }),
  },
  mariner: {
    prof: 'mariner',
    build: (r, _race, lvl) => ({
      skills: { ...common(r, lvl), sabre: fv(r, lvl, 11), dagger: fv(r, lvl, 9), throwingKnife: fv(r, lvl, 8), fallTechnique: fv(r, lvl, 8) },
      items: { sabre: { def: 'sabre' }, dagger: { def: 'dagger' }, knives: { def: 'throwingKnife', count: 3 } },
      loadouts: [['Sabre + dagger', 'sabre', 'dagger'], ['Throwing knives', 'knives', null]],
      armour: ['padded-complete'],
    }),
  },
  knight: {
    prof: 'knight',
    build: (r, _race, lvl) => ({
      skills: { ...common(r, lvl), longsword: fv(r, lvl, 12), kiteShield: fv(r, lvl, 10), dagger: fv(r, lvl, 7) },
      items: { sword: { def: 'longsword' }, shield: { def: 'kiteShield' }, dagger: { def: 'dagger' } },
      loadouts: [['Longsword + shield', 'sword', 'shield']],
      armour: ['chain-hauberk', 'visorHelm'],
    }),
  },
  swashbuckler: {
    prof: 'swashbuckler',
    build: (r, _race, lvl) => ({
      skills: { ...common(r, lvl), rapier: fv(r, lvl, 12), mainGauche: fv(r, lvl, 10), twoWeapons: fv(r, lvl, 9), fallTechnique: fv(r, lvl, 9) },
      items: { rapier: { def: 'rapier' }, mainGauche: { def: 'mainGauche' } },
      loadouts: [['Rapier + main gauche', 'rapier', 'mainGauche']],
      armour: ['padded-complete'],
    }),
  },
  bountyHunter: {
    prof: 'bountyHunter',
    build: (r, _race, lvl) => ({
      skills: { ...common(r, lvl), lightCrossbow: fv(r, lvl, 11), broadsword: fv(r, lvl, 10), track: fv(r, lvl, 11), findHidden: fv(r, lvl, 10) },
      items: { bow: { def: 'lightCrossbow' }, sword: { def: 'broadsword' } },
      ammo: { bolt: 16 },
      loadouts: [['Crossbow', 'bow', null], ['Broadsword', 'sword', null]],
      armour: ['studded-harness', 'studded-arms', 'leatherCap'],
    }),
  },
  healer: {
    prof: 'healer',
    build: (r, _race, lvl) => ({
      skills: { ...common(r, lvl), quarterstaff: fv(r, lvl, 8), dagger: fv(r, lvl, 7), survival: fv(r, lvl, 9) },
      items: { staff: { def: 'quarterstaff' }, dagger: { def: 'dagger' } },
      loadouts: [['Quarterstaff', 'staff', null]],
      armour: ['cloth-complete'],
    }),
  },
  bard: {
    prof: 'bard',
    build: (r, _race, lvl) => ({
      skills: { ...common(r, lvl), rapier: fv(r, lvl, 9), dagger: fv(r, lvl, 8), sneak: fv(r, lvl, 8) },
      items: { rapier: { def: 'rapier' }, dagger: { def: 'dagger' } },
      loadouts: [['Rapier', 'rapier', null]],
      armour: ['padded-complete'],
    }),
  },
  wizard: {
    prof: 'wizard',
    build: (r, _race, lvl) => {
      const school = 10 + lvl + r.int(0, 2);
      return {
        skills: { ...common(r, lvl), quarterstaff: fv(r, lvl, 7) },
        items: { staff: { def: 'quarterstaff' } },
        loadouts: [['Quarterstaff', 'staff', null]],
        armour: ['cloth-complete'],
        magic: { schools: { elemental: school }, spells: { shield: fv(r, lvl, 9), flamingHand: fv(r, lvl, 8), ...(school >= 6 ? { fire: fv(r, lvl, 8) } : {}) } },
      };
    },
  },
};

type Weights = [string, number][];

const FLAVOUR: Record<string, string[]> = {
  warrior: ['A scarred veteran of the border wars.', 'Strong arm, few words, steady in a shield wall.', 'Left a lord’s service after a quarrel over pay.'],
  soldier: ['Served out a term in the garrison and wants better pay.', 'Knows drill, watches and the crossbow.', 'A deserter, some whisper – but a good one.'],
  barbarian: ['Came down from the cold hills with an axe and a hunger.', 'Speaks little of the clan that cast them out.'],
  ranger: ['Knows the wild trails and the signs of orcs.', 'Has hunted the marches since childhood.', 'Quiet, patient, a deadly shot.'],
  thief: ['Quick fingers, quicker feet.', 'Knows every back alley – and every lock.', 'Wants to be far from here for a while.'],
  mariner: ['Paid off from a merchant ship and itching to go.', 'Salt-stained, sabre-handy and fearless in a brawl.'],
  knight: ['A landless knight seeking glory and a cause.', 'Younger son of a minor house, sworn to no one yet.'],
  swashbuckler: ['A dashing blade with debts to outrun.', 'Fought three duels this month – won them all.'],
  bountyHunter: ['Hunts outlaws for the crown’s silver.', 'Has a crossbow, a list of names and patience.'],
  healer: ['Knows herbs and bonesetting; keeps a company alive.', 'Left a temple to tend the wounded on the road.'],
  bard: ['Sings for supper, and fights when the song turns sour.', 'Collects tales of heroes – and wants to be in one.'],
  wizard: ['A hedge-wizard with a little fire at their fingertips.', 'Expelled from an academy, or so the rumour goes.'],
};

/** Who lives here: races and trades by the settlement's people and kind. */
function peopleOf(g: OverworldGame, s: Site): { races: [Race, number][]; trades: Weights; count: number } {
  const realm = s.realm >= 0 ? g.world.realms[s.realm] : null;
  const culture = s.culture;
  const big = s.kind === 'city' || (s.kind === 'port' && s.level >= 2);
  const border = realm ? false : true;
  if (culture === 'dwarves' || s.kind === 'dwarfHold' || s.kind === 'mine')
    return { races: [['dwarf', 9], ['human', 1]], trades: [['warrior', 4], ['soldier', 4], ['barbarian', 1], ['thief', 1]], count: s.kind === 'dwarfHold' ? 4 : 2 };
  if (culture === 'elves')
    return { races: [['elf', 3], ['halfelf', 1]], trades: [['ranger', 5], ['warrior', 2], ['bard', 1], ['healer', 1], ['wizard', 0.5]], count: s.kind === 'elvenHaven' ? 3 : 2 };
  if (big)
    return {
      races: [['human', 10], ['elf', 2], ['dwarf', 2], ['halfling', 2], ['halfelf', 2], ['halforc', 1], ['duck', 0.4]],
      trades: [['warrior', 3], ['soldier', 3], ['knight', 1], ['swashbuckler', 1.5], ['thief', 2], ['bountyHunter', 1], ['mariner', s.port ? 3 : 0], ['healer', 1], ['bard', 1], ['ranger', 1], ['wizard', 0.4]],
      count: 6,
    };
  // Towns and villages of Men: mostly local folk.
  return {
    races: [['human', 8], ['halfling', 1], ['halfelf', 1], ['halforc', border ? 1 : 0.3]],
    trades: [['warrior', 2], ['soldier', 3], ['ranger', border ? 3 : 1.5], ['barbarian', g.world.temperature[s.tile] < 0.3 ? 2 : 0.3], ['thief', 1], ['mariner', s.port ? 2 : 0], ['healer', 1]],
    count: s.kind === 'village' ? 2 : 3,
  };
}

const ATTRS: Attribute[] = ['STY', 'FYS', 'SMI', 'INT', 'PSY', 'KAR', 'STO'];

/** Roll a character of a race and trade (3T6 + race mods, raised to the profession's minimums). */
export function makeCompanion(id: string, race: Race, tradeId: string, lvl: number, r: Rng): CharacterSheet {
  const trade = TRADES[tradeId];
  const rd = raceDef(race);
  const prof = professionDef(trade.prof);
  const attributes = Object.fromEntries(ATTRS.map((a) => [a, a === 'STO' ? r.int(rd.sto.min, rd.sto.max) : r.int(1, 6) + r.int(1, 6) + r.int(1, 6) + (rd.mods[a] ?? 0)])) as Attributes;
  for (const [a, min] of Object.entries(prof?.requires ?? {})) attributes[a as Attribute] = Math.max(attributes[a as Attribute], min as number);
  for (const a of ATTRS) attributes[a] = Math.max(3, attributes[a]);
  const kit = trade.build(r, race, lvl);
  const tongue = race === 'elf' ? 'elves' : race === 'dwarf' ? 'dwarves' : race === 'halforc' ? 'orcs' : 'men';
  const name = race === 'duck' ? r.pick(['Kvacke', 'Plask', 'Andrik', 'Näbbe', 'Fjädra']) : race === 'halfling' ? r.pick(['Pim', 'Tobbe', 'Linnet', 'Hob', 'Mirabel', 'Fosco', 'Dilly']) + ' ' + r.pick(['Bramblefoot', 'Underhill', 'Tealeaf', 'Greenbottle', 'Puddifoot']) : tongue === 'men' ? personName(r, 'men') : word(r, tongue);
  const profName = prof ? (prof.name === prof.sv ? prof.name : `${prof.name} (${prof.sv})`) : trade.prof;
  return {
    id,
    name,
    profession: trade.prof,
    professionName: profName,
    race,
    description: `${r.pick(FLAVOUR[tradeId] ?? ['Looking for work.'])}${lvl >= 3 ? ' A seasoned hand.' : ''}`,
    attributes,
    handedness: r.chance(0.1) ? 'left' : 'right',
    skills: kit.skills,
    ...(kit.magic ? { magic: kit.magic } : {}),
    equipment: {
      items: kit.items,
      ...(kit.ammo ? { ammo: kit.ammo } : {}),
      loadouts: kit.loadouts.map(([n, main, off]) => ({ name: n.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/^./, (c) => c.toUpperCase()), main, off })),
      armour: kit.armour,
    },
  };
}

/** The companions looking for work at a settlement this week (deterministic per site and week). */
export function localCompanions(g: OverworldGame, s: Site): CharacterSheet[] {
  if (s.hostile || ['ruin', 'barrow', 'ferry', 'wizardTower', 'academy', 'orcCamp', 'stronghold', 'banditCamp'].includes(s.kind)) return [];
  const week = Math.floor((dayOf(g.state.time) - 1) / 7);
  const site = g.world.sites.indexOf(s);
  const r = new Rng(hash32(g.world.seed, site, week, 31));
  const { races, trades, count } = peopleOf(g, s);
  const n = r.int(Math.max(1, count - 2), count);
  const out: CharacterSheet[] = [];
  for (let k = 0; k < n; k++) {
    const race = r.weighted(races, ([, w]) => w)[0];
    // Race leans the trade: elves to the bow, dwarves to the axe, halflings to stealth.
    const tw: Weights = trades.map(([t, w]) => [
      t,
      w * (race === 'elf' && t === 'ranger' ? 2 : 1) * (race === 'halfling' && (t === 'thief' || t === 'ranger') ? 3 : 1) * (race === 'halforc' && (t === 'barbarian' || t === 'warrior') ? 3 : 1) * (race === 'halfling' && (t === 'knight' || t === 'barbarian') ? 0 : 1) * (race === 'duck' && t !== 'thief' && t !== 'bard' && t !== 'mariner' ? 0.1 : 1),
    ]);
    const trade = r.weighted(tw, ([, w]) => w)[0];
    const lvl = r.weighted([[0, 4], [1, 4], [2, 2], [3, 1]] as [number, number][], ([, w]) => w)[0] + (s.kind === 'city' ? 1 : 0);
    out.push(makeCompanion(`local-${s.id}-w${week}-${k}`, race, trade, lvl, r));
  }
  return out.filter((c) => !g.state.party.members.some((m) => m.characterId === c.id) && !(g.state.companions ?? {})[c.id]);
}
