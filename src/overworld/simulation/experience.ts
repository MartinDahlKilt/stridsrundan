import { CSPELLS } from '../../data/creation/spells';
import { cumulative, spellBaseCost } from '../../data/creation/tables';
import { classifySkills, skillDef } from '../../data/skills';
import { SPELLS } from '../../data/spells';
import { ITEMS } from '../../data/items';
import { weaponFV } from '../../engine/character';
import { baseChance } from '../../engine/skill';
import type { CharacterSheet, SkillUse } from '../../engine/types';
import type { Rng } from '../world/rng';
import type { PartyMember } from '../world/types';

/**
 * Experience (I 4477–4598, "Hur man blir bättre").
 *
 * - Earning: the first time a character uses a skill successfully after a sleep of at least six hours (two for
 *   Elves) gives 1 experience point (EP) in that skill; a perfect roll gives 1T3+1. Then no more EP in that skill
 *   until the character has slept again (I 4563–4574). Category B skills improve only by training.
 * - Spending: EP buy FV the way starting skills are bought (I 1608–1680): base cost 2 EP for a primary skill,
 *   3 for a profession skill, 5 for a secondary skill, times the multiplier from the table (row = FV you have,
 *   column = FV you want). Spells: the base cost comes from the spell's school value (skolvärde, I 1664).
 * - Secondary skills can never exceed the attribute they are based on (I 4493).
 * - EP can't be turned into FV during an adventure – only after an unbroken rest of at least seven days
 *   (I 4576–4580): the "rest a week" service in towns.
 * - Bonus points for a completed mission (1–4, I 4582–4591) are free for the player to place on any skill.
 *
 * Keys: sheet skill keys (weapon ids, spotDanger, track …), `tech:<id>` for weapon techniques, `spell:<id>`
 * for spells. Raises are kept per member (`improved`) and applied on top of the character provider's sheet, so
 * the builder stays the source of truth for everything else.
 */

export const EP_SLEEP = 6;
export const ELF_EP_SLEEP = 2;
export const epSleepNeed = (s: CharacterSheet) => (s.race === 'elf' ? ELF_EP_SLEEP : EP_SLEEP);

export type SkillCategory = 'primary' | 'profession' | 'secondary' | 'spell';

export interface SkillInfo {
  key: string;
  name: string;
  fv: number;
  category: SkillCategory;
  /** Base cost in EP before the multiplier. */
  base: number;
  /** Highest FV experience can reach (secondary skills: the attribute), null = no limit. */
  cap: number | null;
  /** EP to raise the FV by one; null at the cap. */
  costNext: number | null;
}

export const SCHOOL_NAMES = { elemental: 'Elementarmagi', animism: 'Animism', mentalism: 'Mentalism' } as const;

const BASE: Record<Exclude<SkillCategory, 'spell'>, number> = { primary: 2, profession: 3, secondary: 5 };

/** EP to raise a skill with this base cost from FV `fv` to `fv + 1` (the multiplier table, I 1640). */
export const stepCost = (base: number, fv: number) => base * (cumulative(fv + 1) - cumulative(fv));

/** The school value (skolvärde) of a simulator spell, from the builder's spell list. */
export function schoolValue(spellId: string): number {
  return CSPELLS.find((s) => s.sim === spellId)?.sv_ ?? 6;
}

/** A sheet with the member's raises applied. */
export function withImprovements(sheet: CharacterSheet, improved: Record<string, number> | undefined): CharacterSheet {
  if (!improved || !Object.keys(improved).length) return sheet;
  const skills = { ...sheet.skills };
  const techniques = { ...(sheet.techniques ?? {}) };
  const spells = sheet.magic ? { ...sheet.magic.spells } : null;
  const schools: Partial<Record<'elemental' | 'animism' | 'mentalism', number>> | null = sheet.magic ? { ...sheet.magic.schools } : null;
  for (const [key, n] of Object.entries(improved)) {
    if (key.startsWith('school:')) {
      const id = key.slice(7) as 'elemental' | 'animism' | 'mentalism';
      if (schools) schools[id] = (schools[id] ?? 0) + n;
    } else if (key.startsWith('spell:')) {
      if (spells) spells[key.slice(6)] = (spells[key.slice(6)] ?? 0) + n;
    } else if (key.startsWith('tech:')) techniques[key.slice(5)] = (techniques[key.slice(5)] ?? 0) + n;
    else {
      const def = skillDef(key);
      // Unlearned: primary skills start at the base chance, weapons at half the best FV in their group (§2.7).
      const start = skills[key] ?? (def?.kind === 'primary' && def.attribute ? baseChance(sheet.attributes[def.attribute]) : ITEMS[key] ? weaponFV(sheet, key) : 0);
      skills[key] = start + n;
    }
  }
  return {
    ...sheet,
    skills,
    ...(sheet.techniques || Object.keys(techniques).length ? { techniques } : {}),
    ...(sheet.magic && spells ? { magic: { ...sheet.magic, spells, schools: schools ?? sheet.magic.schools } } : {}),
  };
}

/** Category, FV and costs of one skill on a sheet; null if it can't improve by use (not known, category B …). */
export function skillInfo(sheet: CharacterSheet, key: string): SkillInfo | null {
  if (key.startsWith('school:')) {
    // Magiskola (III 65): secondary, INT; a profession skill for magicians. Raised only by a teacher (III 446).
    const id = key.slice(7) as 'elemental' | 'animism' | 'mentalism';
    const fv = sheet.magic?.schools[id];
    if (fv === undefined) return null;
    const prof = sheet.profession === 'wizard' || sheet.profession === 'archmage';
    const base = prof ? 3 : 5;
    const cap = prof ? null : sheet.attributes.INT;
    return { key, name: SCHOOL_NAMES[id], fv, category: prof ? 'profession' : 'secondary', base, cap, costNext: cap !== null && fv >= cap ? null : stepCost(base, fv) };
  }
  if (key.startsWith('spell:')) {
    const id = key.slice(6);
    const fv = sheet.magic?.spells[id];
    if (fv === undefined) return null;
    const base = spellBaseCost(schoolValue(id));
    return { key, name: SPELLS[id]?.sv ?? id, fv, category: 'spell', base, cap: null, costNext: stepCost(base, fv) };
  }
  const row = classifySkills(sheet).find((r) => r.key === key);
  const def = row?.def ?? skillDef(key);
  if (!def) return null;
  let fv: number;
  let category: Exclude<SkillCategory, 'spell'>;
  if (row) {
    fv = row.fv;
    category = row.category;
  } else if (def.kind === 'primary' && def.attribute) {
    // Everyone has the primary skills, at least at the base chance (I 1603).
    fv = baseChance(sheet.attributes[def.attribute]);
    category = 'primary';
  } else return null;
  const cap = category === 'secondary' && def.attribute ? sheet.attributes[def.attribute] : null;
  const base = BASE[category];
  return { key, name: def.sv, fv, category, base, cap, costNext: cap !== null && fv >= cap ? null : stepCost(base, fv) };
}

/** A skill name for the log (Swedish, as on the character sheet). */
export function skillName(sheet: CharacterSheet, key: string): string {
  return skillInfo(sheet, key)?.name ?? skillDef(key)?.sv ?? key;
}

/**
 * Skill info for training: also for a skill the student doesn't have yet (learnt from FV 0 – secondary skills,
 * spells and schools can be taught, I 4532). Null if it can't be taught to this character at all.
 */
export function trainInfo(sheet: CharacterSheet, key: string): SkillInfo | null {
  const known = skillInfo(sheet, key);
  if (known) return known;
  if (key.startsWith('spell:') || key.startsWith('school:')) {
    if (!sheet.magic) return null;
    return skillInfo(withImprovements(sheet, { [key]: 0 }), key);
  }
  if (!skillDef(key)) return null;
  // A weapon not yet learnt starts at half the best FV in its group (§2.7); anything else at 0.
  return skillInfo({ ...sheet, skills: { ...sheet.skills, [key]: ITEMS[key] ? weaponFV(sheet, key) : 0 } }, key);
}

/** Training can never raise a skill above the attribute it is based on (I 4495–4499); spells have no limit. */
export function trainingCap(sheet: CharacterSheet, key: string): number | null {
  if (key.startsWith('spell:')) return null;
  if (key.startsWith('school:')) return sheet.attributes.INT;
  const def = skillDef(key);
  return def?.attribute ? sheet.attributes[def.attribute] : null;
}

export interface EpGain {
  skill: string;
  points: number;
  perfect: boolean;
}

/**
 * Hand out EP for successful skill uses. Only the first success per skill since the member last slept counts;
 * a perfect roll gives 1T3+1. Returns what was gained.
 */
export function earnEp(member: PartyMember, sheet: CharacterSheet, uses: Pick<SkillUse, 'skill' | 'outcome'>[], rng: Rng): EpGain[] {
  const best = new Map<string, boolean>();
  for (const u of uses) {
    if (u.outcome !== 'success' && u.outcome !== 'perfect') continue;
    best.set(u.skill, best.get(u.skill) || u.outcome === 'perfect');
  }
  const gains: EpGain[] = [];
  member.ep ??= {};
  member.epUsed ??= [];
  for (const [skill, perfect] of best) {
    if (member.epUsed.includes(skill) || !skillInfo(sheet, skill)) continue;
    const points = perfect ? rng.int(1, 3) + 1 : 1;
    member.ep[skill] = (member.ep[skill] ?? 0) + points;
    member.epUsed.push(skill);
    member.xp += points;
    gains.push({ skill, points, perfect });
  }
  return gains;
}

export interface Raise {
  skill: string;
  name: string;
  from: number;
  to: number;
  spent: number;
}

/**
 * Turn EP into FV (after a week's rest): for every skill, buy FV while the EP last and the cap allows. Bonus
 * points placed on skills (`bonus`) are added first. Changes `member.ep` and `member.improved`.
 */
export function convertEp(member: PartyMember, baseSheet: CharacterSheet, bonus: Record<string, number> = {}, only?: string): Raise[] {
  member.ep ??= {};
  member.improved ??= {};
  for (const [k, n] of Object.entries(bonus)) {
    if (n <= 0) continue;
    member.ep[k] = (member.ep[k] ?? 0) + n;
    member.bonusEp = Math.max(0, (member.bonusEp ?? 0) - n);
  }
  const raises: Raise[] = [];
  for (const skill of Object.keys(member.ep)) {
    if (only && skill !== only) continue;
    let sheet = withImprovements(baseSheet, member.improved);
    const start = skillInfo(sheet, skill);
    if (!start) continue;
    let info: SkillInfo | null = start;
    let spent = 0;
    while (info && info.costNext !== null && member.ep[skill] >= info.costNext) {
      member.ep[skill] -= info.costNext;
      spent += info.costNext;
      member.improved[skill] = (member.improved[skill] ?? 0) + 1;
      sheet = withImprovements(baseSheet, member.improved);
      info = skillInfo(sheet, skill);
    }
    if (!member.ep[skill]) delete member.ep[skill];
    if (info && info.fv > start.fv) raises.push({ skill, name: start.name, from: start.fv, to: info.fv, spent });
  }
  return raises;
}

/** What a week's rest would bring (without changing anything). */
export function previewConversion(member: PartyMember, baseSheet: CharacterSheet, bonus: Record<string, number> = {}): Raise[] {
  const copy: PartyMember = { ...member, ep: { ...(member.ep ?? {}) }, improved: { ...(member.improved ?? {}) } };
  return convertEp(copy, baseSheet, bonus);
}
