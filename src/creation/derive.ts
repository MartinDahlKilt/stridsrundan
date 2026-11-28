/**
 * Everything that follows from the builder's choices – BP and EP accounting, attributes, rolls, skills and
 * spells. Rules: docs/character-creation-rules.md (§n below).
 */
import { ITEMS, itemDef } from '../data/items';
import { raceDef, type RaceDef } from '../data/races';
import { GROUP_ATTRIBUTE } from '../data/skills';
import { bodyPoints, damageBonus, movement, RACE_MOVEMENT } from '../data/tables';
import { ABILITY_TABLES, abilityIndexFor, type AbilityEffect, type AbilityResult } from '../data/creation/abilities';
import { cprofession, professionSkillIds, SOLDIER_RANKS, type CProfession } from '../data/creation/professions';
import { ARMOUR_PRICES, WEAPON_PRICES } from '../data/creation/prices';
import { CSKILLS, CSKILL_BY_ID, MARTIAL_TECHNIQUES, SCHOOLS, WEAPON_TECHNIQUES, schoolDef, subSchoolDef, type SchoolId } from '../data/creation/skills';
import { CSPELLS, cspell, type CSpell } from '../data/creation/spells';
import {
  AGE_CAPITAL, AGE_MODS, LEVELS, RACE_CREATION, nativeReadBC, nativeSpeakBC, attributeCost, baseChance, capitalFor, cumulative, easternSocialFor, handednessFor,
  senseFor, socialFor, spellBaseCost, stoCost, type AgeGroup, type Handed, type Level, type SocialClass,
} from '../data/creation/tables';
import type { Attribute, Attributes } from '../engine/types';
import { ALL_ATTRS, BUY_ATTRS, type CreationState, type PayWith } from './model';

export interface BpItem {
  label: string;
  bp: number;
}

export type SkillCategory = 'primary' | 'profession' | 'secondary';

export interface SkillRow {
  key: string;
  name: string;
  sv: string;
  attr: Attribute | null;
  category: SkillCategory;
  /** Where the starting value comes from. */
  startNote: string;
  /** Starting value: BC (or a fixed value). */
  start: number;
  /** Bought FV (start + EP). */
  base: number;
  /** Bonuses from race, abilities, sight and hearing (CC-12). */
  bonus: number;
  bonusNotes: string[];
  fv: number;
  /** Can EP be spent on it? */
  learnable: boolean;
  /** EP base cost per multiplier step. */
  baseCost: number;
  halfCost: boolean;
  cost: number;
  /** Highest bought FV allowed. */
  max: number;
  b: boolean;
  /** Counts as a magical skill (Ärkemagiker ¼ rule). */
  magical: boolean;
  /** Weapon-group minimum (I 4334). */
  groupMin?: number;
}

export interface SpellRow {
  spell: CSpell;
  s: number;
  bonus: number;
  cost: number;
  /** FV of the school (or sub-school) that limits it. */
  schoolFv: number;
  problems: string[];
}

export interface AbilityOutcome {
  index: number;
  total: number;
  result: AbilityResult;
}

/** Collected special-ability effects (§5). */
export interface AbilityEffects {
  bonus: Record<string, { n: number; from: string }[]>;
  set: Record<string, { n: number; from: string }>;
  limitRaise: Record<string, number>;
  hobbyist: string[];
  extraProfSkills: number;
  attr: Partial<Record<Attribute, number>>;
  handed: Handed | null;
  kpx: boolean;
  spx: boolean;
  cheapSecondary: boolean;
  halfCost: 'one' | 'weapons' | null;
  absolutePitch: boolean;
  minimagi: number;
  wildMagic: boolean;
  sim: string[];
  notes: string[];
}

export interface Derived {
  level: Level;
  levelForced: boolean;
  prof: CProfession | null;
  second: CProfession | null;
  race: RaceDef | null;
  bp: { total: number; items: BpItem[]; spent: number; remaining: number };
  attrs: { creation: Attributes; withAbilities: Attributes; final: Attributes };
  requirements: Partial<Record<Attribute, number>>;
  unmet: string[];
  abilityTable: AbilityResult[];
  abilityTableName: string;
  abilities: (AbilityOutcome | null)[];
  effects: AbilityEffects;
  handed: { value: Handed; fromAbility: boolean } | null;
  sight: { mod: number; name: string; total: number } | null;
  hearing: { mod: number; name: string; total: number } | null;
  hearingAffectsListen: boolean;
  social: { cls: SocialClass; total: number | null; fixed: string | null } | null;
  socialDice: { count: number; sides: number; add: number; bpAllowed: boolean; fixed: string | null };
  capital: { total: number | null; base: number; amount: number; capped: boolean; fixed: boolean } | null;
  rankBp: number;
  age: { group: AgeGroup; epGroup: AgeGroup; attrGroup: AgeGroup; maxFv: number; capitalMult: number; ep: number } | null;
  ep: { total: number; items: BpItem[]; spent: number; remaining: number; spells: number; nonMagic: number };
  isMage: boolean;
  /** Spells can be learned at the start (magicians, paladins). */
  canLearnSpells: boolean;
  schools: { id: SchoolId; fv: number; profession: boolean }[];
  skills: SkillRow[];
  spells: SpellRow[];
  martialBase: number;
  stats: { kp: number; sp: number; kpLoc: Record<string, number>; spLoc: Record<string, number>; sb: string; ff: number; actions: number };
  allowedProfSkills: Set<string>;
  equipment: { cost: number; items: { label: string; price: number }[] };
}

const nameOf = (key: string): { name: string; sv: string; attr: Attribute | null; b: boolean } => {
  const [kind, rest] = key.includes(':') ? [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)] : ['', key];
  switch (kind) {
    case '': {
      const s = CSKILL_BY_ID.get(key);
      return s ? { name: s.name, sv: s.sv, attr: s.attr, b: !!s.b } : { name: key, sv: key, attr: null, b: false };
    }
    case 'weapon': {
      const d = ITEMS[rest];
      return d ? { name: d.name, sv: d.sv, attr: GROUP_ATTRIBUTE[d.group], b: false } : { name: rest, sv: rest, attr: null, b: false };
    }
    case 'twoWeapons': {
      const [a, b] = rest.split('+');
      const da = ITEMS[a];
      const db = ITEMS[b];
      const attr = da && db && GROUP_ATTRIBUTE[da.group] === GROUP_ATTRIBUTE[db.group] ? GROUP_ATTRIBUTE[da.group] : 'SMI';
      return { name: `Two weapons: ${da?.name ?? a} + ${db?.name ?? b}`, sv: `Två vapen (${da?.sv ?? a} + ${db?.sv ?? b})`, attr, b: false };
    }
    case 'speak':
      return { name: `Speak ${rest}`, sv: `Tala ${rest}`, attr: 'INT', b: true };
    case 'read':
      return { name: `Read/write ${rest}`, sv: `Läsa/Skriva ${rest}`, attr: 'INT', b: true };
    case 'craft':
      return { name: `Craft: ${rest}`, sv: `Hantverk: ${rest}`, attr: null, b: true };
    case 'instrument':
      return { name: `Play ${rest}`, sv: `Spela ${rest}`, attr: 'KAR', b: false };
    case 'school': {
      const s = schoolDef(rest);
      return { name: s.name, sv: s.sv, attr: 'INT', b: false };
    }
    case 'sub': {
      const s = subSchoolDef(rest);
      return { name: `${s?.name ?? rest} (sub-school)`, sv: s?.sv ?? rest, attr: 'INT', b: false };
    }
    case 'tech': {
      const t = WEAPON_TECHNIQUES.find((x) => x.id === rest);
      return { name: `Technique: ${t?.name ?? rest}`, sv: `Vapenteknik: ${t?.sv ?? rest}`, attr: t?.attr ?? 'SMI', b: false };
    }
    case 'senseMagic': {
      const s = schoolDef(rest);
      return { name: `Sense magic (${s.name})`, sv: `Känna ${s.sv.toLowerCase()}`, attr: 'PSY', b: false };
    }
    case 'spell': {
      const s = cspell(rest);
      return { name: s?.sv ?? rest, sv: s?.sv ?? rest, attr: null, b: false };
    }
    default:
      return { name: key, sv: key, attr: null, b: false };
  }
};
export const skillLabel = (key: string) => {
  const n = nameOf(key);
  return n.name === n.sv ? n.name : `${n.name} (${n.sv})`;
};
export const skillInfo = nameOf;

/** Language names for the race's mother tongues (§2). */
export function nativeLanguages(s: CreationState): { speak: string[]; read: string[] } {
  if (!s.race) return { speak: [], read: [] };
  const rc = RACE_CREATION[s.race];
  const human = s.details.languages.native.trim() || 'Human language';
  const fix = (l: string) => (l === 'a human language' ? human : l);
  return { speak: rc.speak.map(fix), read: rc.read.map(fix) };
}

export function isMagicalKey(key: string): boolean {
  if (key.startsWith('school:') || key.startsWith('sub:') || key.startsWith('spell:') || key.startsWith('senseMagic:')) return true;
  return CSKILL_BY_ID.get(key)?.group === 'magic';
}

export function socialDiceFor(prof: CProfession | null): Derived['socialDice'] {
  if (prof?.id === 'tiggare') return { count: 0, sides: 0, add: 0, bpAllowed: false, fixed: 'Egendomslös' };
  if (prof?.id === 'ninja') return { count: 0, sides: 0, add: 0, bpAllowed: false, fixed: 'Eta' };
  if (prof && ['samuraj', 'ronin', 'kensai'].includes(prof.id)) return { count: 1, sides: 10, add: 10, bpAllowed: true, fixed: null };
  if (prof?.id === 'budoka') return { count: 1, sides: 6, add: 0, bpAllowed: false, fixed: null };
  return { count: 2, sides: 6, add: 0, bpAllowed: true, fixed: null };
}

function collectEffects(outcomes: (AbilityOutcome | null)[], s: CreationState): AbilityEffects {
  const e: AbilityEffects = {
    bonus: {}, set: {}, limitRaise: {}, hobbyist: [], extraProfSkills: 0, attr: {}, handed: null, kpx: false, spx: false,
    cheapSecondary: false, halfCost: null, absolutePitch: false, minimagi: 0, wildMagic: false, sim: [], notes: [],
  };
  const addBonus = (key: string, n: number, from: string) => (e.bonus[key] ??= []).push({ n, from });
  outcomes.forEach((o, ri) => {
    if (!o) return;
    const from = o.result.sv;
    const roll = s.abilityRolls[ri];
    const choices = roll && roll.choicesFor === o.result.sv ? roll.choices : {};
    o.result.effects.forEach((eff: AbilityEffect, ei) => {
      const c = choices[ei] ?? {};
      switch (eff.t) {
        case 'skill':
          addBonus(eff.skill, eff.fv, from);
          break;
        case 'setSkill':
          e.set[eff.skill] = { n: eff.fv, from };
          break;
        case 'choose':
          if (eff.count) (c.skills ?? []).forEach((k) => addBonus(k, eff.fv, from));
          else if (c.skill) {
            addBonus(c.skill, eff.fv, from);
            if (eff.raiseLimit) e.limitRaise[c.skill] = (e.limitRaise[c.skill] ?? 0) + eff.fv;
          }
          break;
        case 'hobbyist':
          if (c.skill) e.hobbyist.push(c.skill);
          break;
        case 'language':
          if (c.text?.trim()) {
            e.set[`speak:${c.text.trim()}`] = { n: eff.fv, from };
            e.set[`read:${c.text.trim()}`] = { n: eff.fv, from };
          }
          break;
        case 'extraProfSkills':
          e.extraProfSkills += eff.n;
          break;
        case 'attrChoice': {
          const a = c.attrs ?? [];
          if (a.length === 1) e.attr[a[0]] = (e.attr[a[0]] ?? 0) + 2;
          else a.forEach((x) => (e.attr[x] = (e.attr[x] ?? 0) + 1));
          break;
        }
        case 'attr':
          e.attr[eff.attr] = (e.attr[eff.attr] ?? 0) + eff.n;
          break;
        case 'handed':
          e.handed = e.handed === 'ambidextrous' ? 'ambidextrous' : eff.v;
          break;
        case 'kpx':
          e.kpx = true;
          break;
        case 'spx':
          e.spx = true;
          break;
        case 'cheapSecondary':
          e.cheapSecondary = true;
          break;
        case 'halfCost':
          e.halfCost = eff.scope;
          break;
        case 'absolutePitch':
          e.absolutePitch = true;
          break;
        case 'minimagi':
          e.minimagi += eff.n;
          break;
        case 'wildMagic':
          e.wildMagic = true;
          break;
        case 'sim':
          if (!e.sim.includes(eff.ability)) e.sim.push(eff.ability);
          break;
        case 'shapechanger':
          e.notes.push(`${from}: ${c.animal ? eff.animals[c.animal - 1] : 'animal not rolled yet'}`);
          break;
        case 'note':
          e.notes.push(`${from}: ${c.text?.trim() || eff.prompt}`);
          break;
      }
    });
    if (!o.result.effects.some((x) => x.t !== 'note' && x.t !== 'shapechanger')) e.notes.push(`${from}: ${o.result.text}`);
  });
  return e;
}

const payEp = (p: PayWith, ep: number) => (p === 'ep' ? ep : 0);

export function derive(s: CreationState): Derived {
  const prof = s.profession ? cprofession(s.profession) : null;
  const second = prof?.id === 'bastardmagiker' && s.secondProfession ? cprofession(s.secondProfession) : null;
  const race = s.race ? raceDef(s.race) : null;
  const levelForced = prof?.id === 'arkemagiker';
  const level: Level = levelForced ? 'hero' : s.level;
  const L = LEVELS[level];

  // --- Attributes (§4)
  const creation = {} as Attributes;
  for (const a of BUY_ATTRS) creation[a] = s.bought[a] + (race?.mods[a] ?? 0);
  creation.STO = (race?.sto.normal ?? 13) + s.stoDelta;

  const requirements: Partial<Record<Attribute, number>> = { ...(prof?.requires ?? {}) };
  for (const [a, v] of Object.entries(second?.requires ?? {}) as [Attribute, number][]) requirements[a] = Math.max(requirements[a] ?? 0, v);
  const unmet = (Object.entries(requirements) as [Attribute, number][]).filter(([a, v]) => creation[a] < v).map(([a, v]) => `${a} ${creation[a]} (needs ${v})`);

  // --- Special abilities (§5)
  const tableKey = !prof ? 'basic' : prof.id === 'bastardmagiker' ? 'mh' : prof.abilityTable;
  const abilityTable = ABILITY_TABLES[tableKey].results;
  const taken: number[] = [];
  const abilities: (AbilityOutcome | null)[] = Array.from({ length: L.abilityRolls }, (_, i) => {
    const r = s.abilityRolls[i];
    if (!r || r.dice === null || r.bp < 1) return null;
    const total = r.dice + Math.min(40, r.bp);
    const index = abilityIndexFor(abilityTable, total, taken);
    taken.push(index);
    return { index, total, result: abilityTable[index] };
  });
  const effects = collectEffects(abilities, s);

  const withAbilities = { ...creation };
  for (const [a, n] of Object.entries(effects.attr) as [Attribute, number][]) withAbilities[a] += n;

  // --- Age (§7)
  let age: Derived['age'] = null;
  if (s.race === 'elf') {
    age = { group: 'mature', epGroup: 'young', attrGroup: 'mature', maxFv: L.maxFv.mature, capitalMult: AGE_CAPITAL.young, ep: L.ep.young };
  } else if (s.age) {
    age = { group: s.age, epGroup: s.age, attrGroup: s.age, maxFv: L.maxFv[s.age], capitalMult: AGE_CAPITAL[s.age], ep: L.ep[s.age] };
  }
  const final = { ...withAbilities };
  if (age) for (const [a, n] of Object.entries(AGE_MODS[age.attrGroup]) as [Attribute, number][]) final[a] = Math.max(1, final[a] + n);
  for (const a of ALL_ATTRS) final[a] = Math.max(1, final[a]);

  // --- Background (§6)
  const handed: Derived['handed'] = effects.handed
    ? { value: effects.handed, fromAbility: true }
    : s.handedness.dice !== null
      ? { value: handednessFor(s.handedness.dice + s.handedness.bp), fromAbility: false }
      : null;
  const sense = (r: { bp: number; dice: number | null }) => {
    if (r.dice === null) return null;
    const v = senseFor(r.dice + r.bp);
    return { mod: v.mod, name: `${v.name} (${v.sv})`, total: r.dice + r.bp };
  };
  const sight = sense(s.sight);
  const hearing = sense(s.hearing);
  const hearingAffectsListen = !!prof && ['bard', 'assassin', 'thief'].includes(prof.family);

  const socialDice = socialDiceFor(prof);
  let social: Derived['social'] = null;
  if (socialDice.fixed) social = { cls: socialDice.fixed === 'Eta' ? easternSocialFor(1) : socialFor(2), total: null, fixed: socialDice.fixed };
  else if (s.social.dice !== null) {
    const total = s.social.dice + socialDice.add + (socialDice.bpAllowed ? s.social.bp : 0);
    social = { cls: socialDice.sides === 6 && socialDice.count === 2 ? socialFor(total) : easternSocialFor(total), total, fixed: null };
  }

  const rankBp = prof?.id === 'soldat' ? (SOLDIER_RANKS.find((r) => r.id === s.soldierRank)?.bp ?? 0) : 0;
  let capital: Derived['capital'] = null;
  if (prof?.id === 'tiggare') capital = { total: null, base: 0, amount: 0, capped: false, fixed: true };
  else if (s.capital.dice !== null) {
    let total = s.capital.dice + s.capital.bp + Math.ceil((socialDice.bpAllowed ? s.social.bp : 0) / 2) + Math.floor(rankBp / 2);
    let capped = false;
    if (social?.total != null && total > social.total + 10) {
      total = social.total + 10;
      capped = true;
    }
    const base = capitalFor(total);
    capital = { total, base, amount: Math.round(base * (age?.capitalMult ?? 1)), capped, fixed: false };
  }

  // --- BP (§1)
  const items: BpItem[] = [];
  if (race) items.push({ label: `Race: ${race.name}`, bp: RACE_CREATION[race.id].bp });
  if (rankBp) items.push({ label: `Rank: ${SOLDIER_RANKS.find((r) => r.id === s.soldierRank)?.name}`, bp: rankBp });
  items.push({ label: 'Attributes', bp: BUY_ATTRS.reduce((sum, a) => sum + attributeCost(s.bought[a]), 0) });
  if (s.stoDelta) items.push({ label: `STO ${s.stoDelta > 0 ? '+' : ''}${s.stoDelta}`, bp: stoCost(s.stoDelta) });
  s.abilityRolls.slice(0, L.abilityRolls).forEach((r, i) => r.bp > 0 && items.push({ label: `Special ability roll ${i + 1}`, bp: r.bp }));
  if (!effects.handed && s.handedness.bp) items.push({ label: 'Handedness', bp: s.handedness.bp });
  if (s.sight.bp) items.push({ label: 'Sight', bp: s.sight.bp });
  if (s.hearing.bp) items.push({ label: 'Hearing', bp: s.hearing.bp });
  if (socialDice.bpAllowed && s.social.bp) items.push({ label: 'Social class', bp: s.social.bp });
  if (prof?.id !== 'tiggare' && s.capital.bp) items.push({ label: 'Starting capital', bp: s.capital.bp });
  const isMage = prof?.family === 'mage';
  if (isMage) {
    const paidMini = Math.max(0, s.magic.minimagi.length - effects.minimagi);
    if (s.magic.minimagiPay === 'bp' && paidMini) items.push({ label: `Minimagic ×${paidMini}`, bp: paidMini });
    if (s.magic.improvised === 'bp') items.push({ label: 'Improvised magic', bp: 15 });
    if (s.magic.wild === 'bp' && !effects.wildMagic) items.push({ label: 'Wild magic', bp: 15 });
    if (s.magic.familiar === 'bp') items.push({ label: 'Familiar', bp: 7 });
  }
  const spent = items.reduce((a, b) => a + b.bp, 0);
  const bp = { total: L.bp, items, spent, remaining: L.bp - spent };

  // --- Skills (§8–9)
  const allowedProfSkills = prof ? professionSkillIds(prof, second ?? undefined) : new Set<string>();
  const maxFv = age?.maxFv ?? L.maxFv.mature;
  const picks = new Set(s.profSkills);
  const gladiator = prof?.id === 'gladiator' || second?.id === 'gladiator';
  const bonusOf = (key: string): { n: number; notes: string[] } => {
    const list = effects.bonus[key] ?? [];
    const notes = list.map((b) => `${b.n > 0 ? '+' : ''}${b.n} ${b.from}`);
    let n = list.reduce((a, b) => a + b.n, 0);
    const rb = race?.skillBonus ?? {};
    const raceKey: Record<string, string> = { spotDanger: 'upptackaFara', hide: 'gommaSig', brawling: 'slagsmal', sneak: 'smyga' };
    for (const [k, v] of Object.entries(rb)) {
      if (raceKey[k] === key) {
        n += v;
        notes.push(`+${v} ${race!.sv}`);
      }
    }
    if ((s.race === 'elf' || s.race === 'halfelf') && key === 'lyssna') {
      const v = s.race === 'elf' ? 4 : 2;
      n += v;
      notes.push(`+${v} ${race!.sv}`);
    }
    if (sight && (key === 'upptackaFara' || key === 'finnaDoldaTing') && sight.mod) {
      n += sight.mod;
      notes.push(`${sight.mod > 0 ? '+' : ''}${sight.mod} sight`);
    }
    if (hearing && hearing.mod && (key === 'upptackaFara' || (key === 'lyssna' && hearingAffectsListen))) {
      n += hearing.mod;
      notes.push(`${hearing.mod > 0 ? '+' : ''}${hearing.mod} hearing`);
    }
    return { n, notes };
  };

  const rows: SkillRow[] = [];
  const mk = (key: string, category: SkillCategory, start: number, startNote: string, opts: Partial<SkillRow> = {}): SkillRow => {
    const info = nameOf(key);
    const learnable = opts.learnable ?? true;
    let baseCost = category === 'primary' ? 2 : category === 'profession' ? 3 : effects.cheapSecondary ? 4 : 5;
    if (effects.absolutePitch && (key === 'sjunga' || key.startsWith('instrument:'))) baseCost = 1;
    if (opts.baseCost !== undefined) baseCost = opts.baseCost;
    const base = learnable ? Math.max(start, s.fv[key] ?? start) : start;
    let cost = baseCost * (cumulative(base) - cumulative(start));
    let half = false;
    if ((effects.halfCost === 'one' && s.halfCost === key) || (effects.halfCost === 'weapons' && key.startsWith('weapon:'))) half = true;
    if (opts.halfCost) half = true;
    if (half) cost = Math.ceil(cost / 2);
    const b = bonusOf(key);
    return {
      key, name: info.name, sv: info.sv, attr: info.attr, category, startNote, start, base, bonus: b.n, bonusNotes: b.notes, fv: Math.max(0, base + b.n),
      learnable, baseCost, halfCost: half, cost, max: maxFv + (effects.limitRaise[key] ?? 0), b: info.b, magical: isMagicalKey(key), ...opts,
    };
  };
  const bc = (attr: Attribute | null) => (attr ? baseChance(final[attr]) : 0);

  // Primary skills.
  for (const sk of CSKILLS.filter((x) => x.kind === 'primary' && x.id !== 'smygaOsedd')) rows.push(mk(sk.id, 'primary', bc(sk.attr), 'BC'));
  const nat = nativeLanguages(s);
  const tier = social?.cls.tier ?? 'lowerMiddle';
  nat.speak.forEach((l) => rows.push(mk(`nativeSpeak:${l}`, 'primary', nativeSpeakBC(tier), 'mother tongue', { name: `Speak ${l} (mother tongue)`, sv: `Tala ${l}`, b: true, attr: 'INT' })));
  nat.read.forEach((l) =>
    rows.push(
      mk(`nativeRead:${l}`, 'primary', nativeReadBC(tier, final.INT), 'social class and INT', { name: `Read/write ${l} (mother tongue)`, sv: `Läsa/Skriva ${l}`, b: true, attr: 'INT' }),
    ),
  );
  if (s.race === 'dwarf') rows.push(mk('geologi', 'primary', 5, 'dwarf'));
  {
    const smyga = rows.find((r) => r.key === 'smyga')!;
    const gom = rows.find((r) => r.key === 'gommaSig')!;
    rows.push(mk('smygaOsedd', 'primary', Math.floor((smyga.fv + gom.fv) / 2), '½(Smyga + Gömma sig)'));
  }

  // Profession skills.
  const weaponRows: SkillRow[] = [];
  for (const key of s.profSkills) {
    if (key === 'tech' || key === 'stridskonster') continue;
    const info = nameOf(key);
    if (key.startsWith('twoWeapons:')) continue; // after the weapons
    let start = bc(info.attr);
    let note = 'BC';
    if (key.startsWith('craft:')) start = baseChance(Math.max(final.SMI, final.INT));
    if (gladiator && key.startsWith('weapon:')) {
      start += 3;
      note = 'BC +3 gladiator';
    }
    const row = mk(key, 'profession', start, note);
    rows.push(row);
    if (key.startsWith('weapon:')) weaponRows.push(row);
  }
  for (const key of s.profSkills.filter((k) => k.startsWith('twoWeapons:'))) {
    const [a, b] = key.slice(11).split('+');
    const fa = rows.find((r) => r.key === `weapon:${a}`)?.fv ?? 0;
    const fb = rows.find((r) => r.key === `weapon:${b}`)?.fv ?? 0;
    const lo = Math.min(fa, fb);
    rows.push(mk(key, 'profession', Math.floor(lo / 2), '½ of the lower weapon FV', { max: Math.min(lo, maxFv) }));
  }
  // Martial arts (I 3997): one FV for every technique; base cost = the technique sum.
  const krigarmunk = prof?.id === 'krigarmunk';
  const sum = s.martialTechniques.reduce((a, t) => a + (MARTIAL_TECHNIQUES.find((x) => x.id === t)?.cost ?? 0), 0);
  const martialBase = Math.ceil(krigarmunk ? Math.ceil(sum) / 2 : sum);
  if (picks.has('stridskonster')) rows.push(mk('stridskonster', 'profession', bc('SMI'), 'BC', { baseCost: martialBase, learnable: martialBase > 0 }));
  // Weapon techniques (KH 2873): own FV each, never above the highest weapon FV.
  if (picks.has('tech')) {
    const vm = prof?.id === 'vapenmastare' || second?.id === 'vapenmastare';
    const topWeapon = Math.max(0, ...rows.filter((r) => r.key.startsWith('weapon:')).map((r) => r.fv));
    for (const key of Object.keys(s.fv).filter((k) => k.startsWith('tech:'))) {
      rows.push(mk(key, 'profession', bc(nameOf(key).attr), 'BC', { halfCost: vm, max: Math.min(maxFv, topWeapon), baseCost: 3 * (WEAPON_TECHNIQUES.find((t) => `tech:${t.id}` === key)?.cost ?? 1) }));
    }
  }
  // Magic schools and sub-schools (MH 4786–4792).
  const schools: Derived['schools'] = [];
  for (const sc of SCHOOLS) {
    const row = rows.find((r) => r.key === `school:${sc.id}`);
    const fv = row?.fv ?? 0;
    if (row) schools.push({ id: sc.id, fv, profession: true });
    for (const sub of sc.subs) {
      const key = `sub:${sub.id}`;
      const free = Math.min(fv, 7);
      if (s.fv[key] !== undefined && row) rows.push(mk(key, 'profession', free, 'school FV (max 7)', { halfCost: true, magical: true }));
    }
  }
  // Känna magi for magicians (I 3524): FV = school FV, otherwise BC.
  if (isMage)
    for (const sc of SCHOOLS) {
      const fv = schools.find((x) => x.id === sc.id)?.fv;
      rows.push(mk(`senseMagic:${sc.id}`, 'primary', fv ?? bc('PSY'), fv !== undefined ? '= school FV' : 'BC', { learnable: false }));
    }
  // Secondary skills known through abilities.
  const known = new Set(rows.map((r) => r.key));
  for (const key of effects.hobbyist) if (!known.has(key)) (rows.push(mk(key, 'secondary', 3, 'Hobbyist')), known.add(key));
  for (const [key, v] of Object.entries(effects.set)) {
    const r = rows.find((x) => x.key === key);
    if (r) {
      if (r.start < v.n) Object.assign(r, mk(key, r.category, v.n, v.from, { learnable: r.learnable }));
    } else (rows.push(mk(key, 'secondary', v.n, v.from, { learnable: false })), known.add(key));
  }
  if (s.race === 'duck' && !known.has('simma')) (rows.push(mk('simma', 'secondary', 20, 'duck', { learnable: false })), known.add('simma'));
  if (prof?.id === 'artefaktmagiker' || second?.id === 'artefaktmagiker') {
    // A free craft at FV 12 (MH 886): known like a profession skill.
    const key = `craft:${s.freeCraft.trim() || 'craft of your choice'}`;
    const r = rows.find((x) => x.key === key);
    if (r) Object.assign(r, mk(key, r.category, Math.max(12, r.start), 'artificer: free FV 12'));
    else (rows.push(mk(key, 'secondary', 12, 'artificer: free FV 12', { learnable: false })), known.add(key));
  }
  for (const key of Object.keys(effects.bonus)) {
    if (known.has(key) || key.startsWith('spell:') || key.startsWith('school:')) continue;
    rows.push(mk(key, 'secondary', 0, 'ability', { learnable: false }));
    known.add(key);
  }
  // Weapon-group minimum (I 4334).
  const all = rows.filter((r) => r.key.startsWith('weapon:'));
  for (const r of all) {
    const g = ITEMS[r.key.slice(7)]?.group;
    const top = Math.max(0, ...all.filter((x) => ITEMS[x.key.slice(7)]?.group === g && x !== r).map((x) => x.fv));
    r.groupMin = Math.floor(top / 2);
  }

  // --- Spells (§10)
  const canLearnSpells = isMage || prof?.id === 'paladin';
  const spells: SpellRow[] = [];
  const schoolFv = (sp: CSpell): number => {
    if (sp.school === 'general') return Math.max(0, ...schools.map((x) => x.fv));
    const main = schools.find((x) => x.id === sp.school)?.fv ?? 0;
    if (!sp.sub) return main;
    const spec = rows.find((r) => r.key === `sub:${sp.sub}`);
    return spec ? spec.fv : Math.min(main, 7);
  };
  const lim = prof?.spells ?? {};
  for (const [id, sVal] of Object.entries(s.spells)) {
    const sp = cspell(id);
    if (!sp) continue;
    const problems: string[] = [];
    const fvLimit = schoolFv(sp);
    if (!canLearnSpells) problems.push('only magicians (and paladins) learn spells at the start');
    if (sp.sv_ > fvLimit) problems.push(`needs ${sp.sub ? subSchoolDef(sp.sub)?.sv : sp.school === 'general' ? 'a school' : schoolDef(sp.school).sv} FV ${sp.sv_} (has ${fvLimit})`);
    if (lim.maxSv && sp.sv_ > lim.maxSv) problems.push(`${prof!.sv}: school value at most ${lim.maxSv}`);
    if (lim.noGeneral && sp.school === 'general') problems.push(`${prof!.sv} can’t learn general spells`);
    if (prof?.id === 'paladin' && sp.school !== 'mentalism' && sp.school !== 'general') problems.push('paladins only learn mentalism');
    const maxS = Math.min(maxFv, lim.maxS ?? 99);
    if (sVal > maxS) problems.push(`skill value at most ${maxS}`);
    let cost = spellBaseCost(sp.sv_) * cumulative(sVal);
    if (effects.halfCost === 'one' && s.halfCost === `spell:${id}`) cost = Math.ceil(cost / 2);
    const bonus = (effects.bonus[`spell:${id}`] ?? []).reduce((a, b) => a + b.n, 0);
    spells.push({ spell: sp, s: sVal, bonus, cost, schoolFv: fvLimit, problems });
  }

  // --- EP (§9)
  const epItems: BpItem[] = [];
  if (age) epItems.push({ label: `Age (${age.epGroup === age.group ? age.group : 'elf: young'}, ${L.name})`, bp: age.ep });
  if (bp.remaining > 0) epItems.push({ label: `${bp.remaining} unspent BP × 5`, bp: bp.remaining * 5 });
  if (isMage) {
    const paidMini = Math.max(0, s.magic.minimagi.length - effects.minimagi);
    if (s.magic.minimagiPay === 'ep' && paidMini) epItems.push({ label: `Minimagic ×${paidMini}`, bp: -2 * paidMini });
    const t = (p: PayWith, n: number, label: string) => payEp(p, n) && epItems.push({ label, bp: -n });
    t(s.magic.improvised, 30, 'Improvised magic');
    if (!effects.wildMagic) t(s.magic.wild, 30, 'Wild magic');
    t(s.magic.familiar, 14, 'Familiar');
  }
  const epTotal = epItems.reduce((a, b) => a + b.bp, 0);
  const skillEp = rows.reduce((a, r) => a + r.cost, 0);
  const spellEp = spells.reduce((a, r) => a + r.cost, 0);
  const nonMagic = rows.filter((r) => !r.magical).reduce((a, r) => a + r.cost, 0);
  const ep = { total: epTotal, items: epItems, spent: skillEp + spellEp, remaining: epTotal - skillEp - spellEp, spells: spellEp, nonMagic };

  // --- Derived stats (§4.1)
  const barb = prof?.id === 'barbar' || second?.id === 'barbar';
  let kp = Math.ceil((final.FYS + (barb ? 3 : 0) + final.STO + (barb ? 3 : 0)) / 2);
  if (effects.kpx) kp = Math.floor(kp * 1.5);
  let sp = (final.FYS + (barb ? 7 : 0)) * 2;
  if (effects.spx) sp = Math.floor(sp * 1.5);
  const stats = {
    kp,
    sp,
    kpLoc: bodyPoints(kp),
    spLoc: bodyPoints(sp),
    sb: damageBonus(final.STY + final.STO),
    ff: movement(final.STO + final.FYS + final.SMI) + (s.race ? (RACE_MOVEMENT[s.race] ?? 0) : 0),
    actions: final.SMI > 18 ? 3 : 2,
  };

  // --- Equipment (§11)
  const eqItems = [
    ...s.equipment.weapons.map((id) => ({ label: ITEMS[id] ? itemDef(id).name : id, price: WEAPON_PRICES[id] ?? 0 })),
    ...s.equipment.armour.map((id) => ({ label: id, price: ARMOUR_PRICES[id] ?? 0 })),
  ];

  return {
    level, levelForced, prof, second, race,
    bp,
    attrs: { creation, withAbilities, final },
    requirements, unmet,
    abilityTable, abilityTableName: ABILITY_TABLES[tableKey].name, abilities, effects,
    handed, sight, hearing, hearingAffectsListen,
    social, socialDice, capital, rankBp,
    age, ep, isMage, canLearnSpells, schools,
    skills: rows, spells, martialBase, stats, allowedProfSkills,
    equipment: { cost: eqItems.reduce((a, b) => a + b.price, 0), items: eqItems },
  };
}

/** All the spells the character could pick (school allowed); the UI filters by school FV. */
export function spellChoices(d: Derived): CSpell[] {
  if (!d.canLearnSpells) return [];
  const own = new Set(d.schools.map((x) => x.id));
  return CSPELLS.filter((sp) => (sp.school === 'general' ? !d.prof?.spells?.noGeneral : own.has(sp.school)));
}
