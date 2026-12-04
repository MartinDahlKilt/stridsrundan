import { SPELLS } from '../../data/spells';
import { skillDef } from '../../data/skills';
import { rollSkill } from '../../engine/skill';
import type { Attribute, CharacterSheet } from '../../engine/types';
import type { Master, PartyMember, Site } from '../world/types';
import { skillInfo, trainInfo, trainingCap, type SkillInfo } from './experience';
import type { OverworldGame } from './game';

/**
 * Training with a master (I 4532–4561; magic III 440–500; academies KH 2791–2850).
 *
 * - A teacher must be a master (FV 17+) with INT 13+, and can't teach a student whose FV is not more than 3
 *   below the master's own.
 * - Eight hours a day, six days a week. Each week the student makes two Normal attribute rolls for the skill's
 *   attribute (1T20 ≤ the attribute); each success is 1 EP in the skill. Modifications to the roll: −1 per FV the
 *   master has over 18, −5 for a lone student – a lower roll is better, so both help (our reading of the text).
 * - Cost per week: 150 sm, 300 sm for magic; ×1.5 if the student is of another race than the master; ×3 for a lone
 *   student. Premises, equipment and assistants are included – board is not (12 sm a day for everyone staying).
 * - Academies (KH): 10 000 sm a year (≈ 200 sm a week), −5 % per KAR over 12, +5 % per KAR under 8.
 * - EP from training turn into FV as soon as there are enough; training can't raise a skill above its attribute.
 * - Magic schools are raised only by training with a teacher (III 446). A spell can only be learnt when the
 *   student's school FV is at least the spell's school value.
 */

export const LESSON_FEE = 150;
export const MAGIC_FEE = 300;
export const ACADEMY_FEE = 200;
/** Board for everyone in the company, per person and week. */
export const BOARD = 7 * 12;

export interface Lesson {
  key: string;
  name: string;
  masterFv: number;
  info: SkillInfo | null;
  studentFv: number;
  attribute: Attribute;
  attrValue: number;
  /** CL of each weekly roll. */
  cl: number;
  cap: number | null;
  newSkill: boolean;
  /** Why it can't be taught (null = it can). */
  reason: string | null;
}

export const mastersAt = (g: OverworldGame, s: Site): Master[] => g.world.masters.filter((m) => m.siteId === s.id);

/** The attribute a skill is trained with. */
function attributeOf(key: string): Attribute {
  if (key.startsWith('spell:') || key.startsWith('school:')) return 'INT';
  if (key.startsWith('tech:')) return 'SMI';
  return skillDef(key)?.attribute ?? 'SMI';
}

export function lessonName(key: string, info: SkillInfo | null): string {
  if (info) return info.name;
  if (key.startsWith('spell:')) return SPELLS[key.slice(6)]?.sv ?? key;
  return skillDef(key)?.sv ?? key;
}

export function lesson(_master: Master, sheet: CharacterSheet, key: string, masterFv: number, alone: boolean): Lesson {
  const info = trainInfo(sheet, key);
  const studentFv = info?.fv ?? 0;
  const attribute = attributeOf(key);
  const attrValue = sheet.attributes[attribute];
  const cap = trainingCap(sheet, key);
  const bonus = Math.max(0, masterFv - 18) + (alone ? 5 : 0);
  let reason: string | null = null;
  if (!info) reason = key.startsWith('spell:') || key.startsWith('school:') ? 'Only those with the gift of magic can learn this.' : 'Cannot be taught to this hero.';
  else if (masterFv <= studentFv + 3) reason = `The master (FV ${masterFv}) is not more than 3 above the student (FV ${studentFv}).`;
  else if (cap !== null && studentFv >= cap) reason = `Training can't raise it above ${attribute} ${cap}.`;
  else if (key.startsWith('spell:')) {
    const sp = SPELLS[key.slice(6)];
    const school = sheet.magic?.schools[sp?.school ?? 'elemental'] ?? 0;
    if (sp && school < sp.schoolValue) reason = `Needs ${sp.school === 'elemental' ? 'Elementarmagi' : sp.school} ${sp.schoolValue} (has ${school}).`;
  }
  return { key, name: lessonName(key, info), masterFv, info, studentFv, attribute, attrValue, cl: attrValue + bonus, cap, newSkill: !!info && !skillInfo(sheet, key), reason };
}

/** What a master can teach a member, with the reason for anything that can't be taught. */
export function lessonsFor(g: OverworldGame, master: Master, member: PartyMember, alone: boolean): Lesson[] {
  const sheet = g.sheetOf(member);
  if (!sheet) return [];
  return master.skills.map((s) => lesson(master, sheet, s.key, s.fv, alone));
}

/** Fee per week for one student (I 4548–4555; academies KH 2820). */
export function weeklyFee(master: Master, sheet: CharacterSheet, alone: boolean): number {
  if (master.academy) {
    const kar = sheet.attributes.KAR;
    const mod = kar > 12 ? -0.05 * (kar - 12) : kar < 8 ? 0.05 * (8 - kar) : 0;
    return Math.round(ACADEMY_FEE * (1 + mod));
  }
  let fee = master.magic ? MAGIC_FEE : LESSON_FEE;
  if (sheet.race !== master.race) fee *= 1.5;
  if (alone) fee *= 3;
  return Math.round(fee);
}

export interface TrainingPlan {
  masterId: string;
  /** One skill per student. */
  lessons: { memberId: string; key: string }[];
  weeks: number;
}

/** Cost per week for a plan: fees for the students plus board for the whole company. */
export function weeklyCost(g: OverworldGame, plan: TrainingPlan): number {
  const master = g.world.masters.find((m) => m.id === plan.masterId);
  if (!master) return 0;
  const alone = plan.lessons.length === 1;
  let fees = 0;
  for (const l of plan.lessons) {
    const m = g.state.party.members.find((x) => x.id === l.memberId);
    const sheet = m && g.sheetOf(m);
    if (sheet) fees += weeklyFee(master, sheet, alone);
  }
  return fees + BOARD * g.state.party.members.length + g.stabling(7);
}

/** One week's two rolls for a student. Returns the EP earned and a log fragment. */
export function weekRolls(g: OverworldGame, l: Lesson): { ep: number; text: string } {
  const dice = { d: (n: number) => g.rng.int(1, n) };
  let ep = 0;
  const rolls: string[] = [];
  for (let k = 0; k < 2; k++) {
    const r = rollSkill(dice, l.attrValue, l.cl);
    const ok = r.outcome === 'success' || r.outcome === 'perfect';
    if (ok) ep++;
    rolls.push(`${r.roll}${ok ? '✓' : '✗'}`);
  }
  return { ep, text: `${l.attribute} CL ${l.cl}: ${rolls.join(' ')}` };
}
