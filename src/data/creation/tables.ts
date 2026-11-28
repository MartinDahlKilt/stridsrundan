/**
 * Character creation tables – docs/character-creation-rules.md. Section numbers (§n) and source lines refer there.
 */
import type { Attribute } from '../../engine/types';

export type Level = 'ordinary' | 'extraordinary' | 'hero';
export type AgeGroup = 'young' | 'mature' | 'middle' | 'old';

export const AGE_GROUPS: AgeGroup[] = ['young', 'mature', 'middle', 'old'];
export const AGE_NAMES: Record<AgeGroup, { name: string; sv: string }> = {
  young: { name: 'Young', sv: 'Ung' },
  mature: { name: 'Mature', sv: 'Mogen' },
  middle: { name: 'Middle-aged', sv: 'Medelålders' },
  old: { name: 'Old', sv: 'Gammal' },
};

/** §1 – BP levels (KH 22, MH 720, TL 17). */
export const LEVELS: Record<Level, { name: string; sv: string; bp: number; abilityRolls: number; ep: Record<AgeGroup, number>; maxFv: Record<AgeGroup, number>; text: string }> = {
  ordinary: {
    name: 'Ordinary',
    sv: 'Vanlig',
    bp: 125,
    abilityRolls: 1,
    ep: { young: 150, mature: 200, middle: 250, old: 300 },
    maxFv: { young: 13, mature: 15, middle: 17, old: 19 },
    text: 'An ordinary person who has lived a fairly normal life before the adventure begins. May be noble or skilled, but has done no heroic deeds.',
  },
  extraordinary: {
    name: 'Extraordinary',
    sv: 'Extraordinär',
    bp: 150,
    abilityRolls: 2,
    ep: { young: 175, mature: 225, middle: 275, old: 325 },
    maxFv: { young: 15, mature: 17, middle: 19, old: 20 },
    text: 'More of a hero: has had adventures before. The gods keep an eye on them.',
  },
  hero: {
    name: 'Hero',
    sv: 'Hjälte',
    bp: 175,
    abilityRolls: 3,
    ep: { young: 200, mature: 250, middle: 300, old: 350 },
    maxFv: { young: 17, mature: 19, middle: 20, old: 20 },
    text: 'Chosen by the gods for great deeds. High attributes and more skills – for epic adventures.',
  },
};

/** §4 – attribute purchase (I 1205). Index = value. */
const ATTR_COST: Record<number, number> = { 3: 0, 4: 1, 5: 2, 6: 3, 7: 5, 8: 7, 9: 9, 10: 10, 11: 11, 12: 12, 13: 14, 14: 17, 15: 20, 16: 25, 17: 30, 18: 40 };
export const ATTR_MIN = 3;
export const ATTR_MAX = 18;
export const attributeCost = (v: number) => ATTR_COST[Math.max(ATTR_MIN, Math.min(ATTR_MAX, v))];

/** §4 – STO relative to the race's normal value (I 1227–1255). Positive = BP spent, negative = BP gained. */
const STO_UP = [0, 2, 4, 6, 8, 10];
const STO_DOWN = [0, 1, 2, 3, 5, 7];
export function stoCost(delta: number): number {
  if (delta >= 0) return STO_UP[Math.min(delta, 5)];
  return -STO_DOWN[Math.min(-delta, 5)];
}

/** §7 – age (I 1503–1575). */
export const AGE_MODS: Record<AgeGroup, Partial<Record<Attribute, number>>> = {
  young: { STY: -1, FYS: 1, SMI: 1, PSY: -1 },
  mature: {},
  middle: { STY: -2, FYS: -1, SMI: -1, INT: 1, PSY: 2, KAR: 1 },
  old: { STY: -5, FYS: -3, SMI: -3, INT: 1, PSY: 4, KAR: 1 },
};
export const AGE_CAPITAL: Record<AgeGroup, number> = { young: 1, mature: 1.5, middle: 2, old: 2.5 };

/** §9.1 – base chance (I 1586). */
export function baseChance(attr: number): number {
  if (attr <= 3) return 0;
  if (attr <= 8) return 1;
  if (attr <= 12) return 2;
  if (attr <= 16) return 3;
  if (attr <= 20) return 4;
  return 5;
}

/** §9.2 – row 0 of the cost multiplier table (I 1640). cum(0) = 0; beyond 21 +5 per FV. */
const CUM = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 21, 24, 27, 31, 35, 39, 44];
export function cumulative(fv: number): number {
  if (fv <= 0) return 0;
  if (fv < CUM.length) return CUM[fv];
  return CUM[CUM.length - 1] + 5 * (fv - (CUM.length - 1));
}
/** Multiplier for raising FV `from` → `to` (multiply with the base cost). */
export const costMultiplier = (from: number, to: number) => (to <= from ? 0 : cumulative(to) - cumulative(from));

/** §9.2 – spell base cost by school value (I 1664). */
export function spellBaseCost(sv: number): number {
  if (sv <= 3) return 2;
  return 2 + 2 * Math.ceil((sv - 3) / 3);
}

/** §6.1 – handedness (I 1428). */
export type Handed = 'right' | 'left' | 'dubbelhant' | 'ambidextrous';
export function handednessFor(total: number): Handed {
  if (total <= 11) return 'right';
  if (total <= 14) return 'left';
  if (total <= 18) return 'dubbelhant';
  return 'ambidextrous';
}
export const HANDED_NAMES: Record<Handed, string> = { right: 'Right-handed (Höger)', left: 'Left-handed (Vänster)', dubbelhant: 'Either hand (Dubbelhänt)', ambidextrous: 'Ambidextrous (Ambidextriös)' };

/** §6.2 – sight / hearing (KH 441–462). */
export function senseFor(total: number): { name: string; sv: string; mod: number } {
  if (total <= 1) return { name: 'Poor', sv: 'Dålig', mod: -2 };
  if (total === 2) return { name: 'Impaired', sv: 'Nedsatt', mod: -1 };
  if (total <= 4) return { name: 'Normal', sv: 'Normal', mod: 0 };
  if (total <= 6) return { name: 'Good', sv: 'God', mod: 1 };
  if (total <= 9) return { name: 'Very good', sv: 'Mycket god', mod: 2 };
  return { name: 'Excellent', sv: 'Utmärkt', mod: 3 };
}

/** §6.3 – social class. `tier` drives the mother-tongue BC (§9.3). */
export type SocialTier = 'none' | 'lowerLower' | 'upperLower' | 'lowerMiddle' | 'upperMiddle' | 'upper' | 'noble';
export interface SocialClass {
  sv: string;
  name: string;
  tier: SocialTier;
}
const SOCIAL: [number, string, string, SocialTier][] = [
  [2, 'Egendomslös', 'Destitute (slave, serf, beggar monk)', 'none'],
  [4, 'Lägre underklass', 'Lower lower class (beggar, gravedigger)', 'lowerLower'],
  [7, 'Högre underklass', 'Upper lower class (apprentice, journeyman, novice)', 'upperLower'],
  [11, 'Lägre medelklass', 'Lower middle class (craftsman, working merchant, guard)', 'lowerMiddle'],
  [16, 'Högre medelklass', 'Upper middle class (fine craftsman, merchant, priest, freeholder)', 'upperMiddle'],
  [22, 'Lägre överklass', 'Lower upper class (councillor, courtier, master craftsman)', 'upper'],
  [29, 'Högre överklass', 'Upper upper class (mayor, guild master, royal official)', 'upper'],
  [37, 'Lågadel', 'Lesser nobility (knight, baron, earl, bishop)', 'noble'],
  [Infinity, 'Högadel', 'High nobility (count, duke, prince, king)', 'noble'],
];
export function socialFor(total: number): SocialClass {
  const r = SOCIAL.find(([max]) => total <= max)!;
  return { sv: r[1], name: r[2], tier: r[3] };
}

/** §6.3 – eastern social background (KH 6955). */
const EASTERN_SOCIAL: [number, string, string, SocialTier][] = [
  [1, 'Eta', 'Outcast', 'none'],
  [2, 'Egendomslös', 'Destitute', 'none'],
  [4, 'Lägre underklass', 'Lower lower class', 'lowerLower'],
  [6, 'Högre underklass', 'Upper lower class', 'upperLower'],
  [8, 'Lägre medelklass', 'Lower middle class', 'lowerMiddle'],
  [10, 'Högre medelklass', 'Upper middle class', 'upperMiddle'],
  [13, 'Jordlös adel', 'Landless nobility', 'noble'],
  [16, 'Lågadel', 'Lesser nobility', 'noble'],
  [18, 'Adel', 'Nobility', 'noble'],
  [Infinity, 'Högadel', 'High nobility', 'noble'],
];
export function easternSocialFor(total: number): SocialClass {
  const r = EASTERN_SOCIAL.find(([max]) => total <= max)!;
  return { sv: r[1], name: r[2], tier: r[3] };
}

/** §6.4 – starting capital in silver marks (I 1489). */
const CAPITAL: [number, number][] = [
  [2, 200], [4, 400], [7, 600], [11, 1000], [16, 2000], [22, 3000], [29, 5000], [37, 10000], [46, 20000], [56, 30000], [Infinity, 50000],
];
export const capitalFor = (total: number) => CAPITAL.find(([max]) => total <= max)![1];

/** §9.3 – mother tongue BC (I 2425, 2650). */
export function nativeSpeakBC(tier: SocialTier): number {
  return tier === 'upper' || tier === 'noble' ? 20 : 16;
}
export function nativeReadBC(tier: SocialTier, int: number): number {
  const hi = int >= 15;
  switch (tier) {
    case 'upper':
    case 'noble':
      return hi ? 20 : 16;
    case 'upperMiddle':
      return hi ? 16 : 11;
    case 'lowerMiddle':
      return hi ? 11 : 5;
    case 'upperLower':
      return hi ? 5 : 1;
    default:
      return hi ? 1 : 0;
  }
}

/** Category B skill level (I 1817). */
export function bLevel(fv: number): number {
  if (fv <= 0) return 0;
  if (fv <= 4) return 1;
  if (fv <= 10) return 2;
  if (fv <= 15) return 3;
  if (fv <= 19) return 4;
  return 5;
}

/** §2 – race extras for creation: BP cost, age years, mother tongues. Racial attribute data lives in data/races.ts. */
export const RACE_CREATION: Record<string, { bp: number; ages: Record<AgeGroup, string>; speak: string[]; read: string[]; note?: string }> = {
  human: { bp: 10, ages: { young: '16–20', mature: '21–45', middle: '46–60', old: '61–80' }, speak: ['a human language'], read: ['a human language'] },
  elf: { bp: 25, ages: { young: '—', mature: '—', middle: '—', old: '—' }, speak: ['Alviska', 'a human language'], read: ['Alviska', 'a human language'], note: 'Elves never age: Young for EP and capital, Mature for attributes and max FV.' },
  dwarf: { bp: 25, ages: { young: '21–40', mature: '41–150', middle: '151–250', old: '251–400' }, speak: ['Dvärgiska', 'a human language'], read: ['Dvärgiska'] },
  halfelf: { bp: 15, ages: { young: '30–40', mature: '41–70', middle: '71–100', old: '101–130' }, speak: ['Alviska', 'a human language'], read: ['a human language'] },
  halfling: { bp: 15, ages: { young: '20–30', mature: '31–60', middle: '61–75', old: '76–100' }, speak: ['a human language'], read: ['a human language'] },
  halforc: { bp: 10, ages: { young: '12–18', mature: '19–30', middle: '31–45', old: '46–55' }, speak: ['Svartiska', 'a human language'], read: ['a human language'] },
  duck: { bp: 0, ages: { young: '16–20', mature: '21–40', middle: '41–60', old: '61–80' }, speak: ['a human language'], read: ['a human language'] },
};

/** A line of a roll table: totals min–max (inclusive; Infinity = "or more", −Infinity = "or less"). */
export interface RangeRow {
  min: number;
  max: number;
  label: string;
  text?: string;
}

/** The roll tables as data, for display with probabilities (the lookup functions above stay the source of truth). */
export const HANDEDNESS_ROWS: RangeRow[] = [
  { min: -Infinity, max: 11, label: 'Höger', text: 'Right-handed' },
  { min: 12, max: 14, label: 'Vänster', text: 'Left-handed' },
  { min: 15, max: 18, label: 'Dubbelhänt', text: 'Either hand, not both at once' },
  { min: 19, max: Infinity, label: 'Ambidextriös', text: 'Both hands at once' },
];
export const SENSE_ROWS = (what: string): RangeRow[] => [
  { min: -Infinity, max: 1, label: 'Dålig', text: `Poor, −2 ${what}` },
  { min: 2, max: 2, label: 'Nedsatt', text: `Impaired, −1 ${what}` },
  { min: 3, max: 4, label: 'Normal', text: 'Normal, ±0' },
  { min: 5, max: 6, label: 'God', text: `Good, +1 ${what}` },
  { min: 7, max: 9, label: 'Mycket god', text: `Very good, +2 ${what}` },
  { min: 10, max: Infinity, label: 'Utmärkt', text: `Excellent, +3 ${what}` },
];
const toRows = (t: [number, string, string, SocialTier][]): RangeRow[] =>
  t.map(([max, sv, name], i) => ({ min: i === 0 ? -Infinity : t[i - 1][0] + 1, max, label: sv, text: name }));
export const SOCIAL_ROWS: RangeRow[] = toRows(SOCIAL);
export const EASTERN_SOCIAL_ROWS: RangeRow[] = toRows(EASTERN_SOCIAL);
export const CAPITAL_ROWS: RangeRow[] = CAPITAL.map(([max, sm], i) => ({ min: i === 0 ? -Infinity : CAPITAL[i - 1][0] + 1, max, label: `${sm.toLocaleString('sv-SE')} sm` }));

/** Probability of each total of `count` dice with `sides` sides. */
export function diceDistribution(count: number, sides: number): Map<number, number> {
  let dist = new Map<number, number>([[0, 1]]);
  for (let i = 0; i < count; i++) {
    const next = new Map<number, number>();
    for (const [t, p] of dist) for (let f = 1; f <= sides; f++) next.set(t + f, (next.get(t + f) ?? 0) + p / sides);
    dist = next;
  }
  return dist;
}
