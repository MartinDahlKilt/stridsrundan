/**
 * The character builder's state: every choice and roll the player has made. Everything else is derived
 * (creation/derive.ts). Plain JSON – exported as is.
 *
 * Skill keys:
 *   <skill id>              primary and secondary skills (data/creation/skills.ts)
 *   weapon:<item id>        weapon and shield skills
 *   twoWeapons:<a>+<b>      Två vapen for a weapon pair (item ids)
 *   speak:<language>        Tala främmande språk     read:<language>   Läsa/Skriva främmande språk
 *   nativeSpeak:<language>  Tala modersmål           nativeRead:<language>  Läsa/Skriva modersmål
 *   craft:<name>            Hantverk                 instrument:<name>      Spela instrument
 *   school:<id>             a magic school           sub:<id>               an MH sub-school (specialisation)
 *   tech:<id>               a weapon technique (KH)  senseMagic:<school>    Känna magi
 * Profession-skill picks additionally use `tech` (the list entry Vapentekniker).
 */
import type { Attribute, Race } from '../engine/types';
import type { AgeGroup, Level } from '../data/creation/tables';

export type BuyAttr = Exclude<Attribute, 'STO'>;
export const BUY_ATTRS: BuyAttr[] = ['STY', 'FYS', 'SMI', 'INT', 'PSY', 'KAR'];
export const ALL_ATTRS: Attribute[] = ['STY', 'FYS', 'SMI', 'INT', 'PSY', 'KAR', 'STO'];

/** A roll bought with BP: the dice are kept separately so the total is always dice + BP. */
export interface BpRoll {
  bp: number;
  /** Raw dice result, null until rolled. */
  dice: number | null;
}

/** Player choices for the effects of one special-ability result, by effect index. */
export interface EffectChoice {
  /** A chosen skill key. */
  skill?: string;
  /** Several skill keys (spells for "three spells"). */
  skills?: string[];
  /** Attribute increases: three different (+1 each) or one (+2). */
  attrs?: Attribute[];
  /** Free text (sworn enemy, second profession ability, language name). */
  text?: string;
  /** 1T6 for the shapechanger's animal. */
  animal?: number;
}

export interface AbilityRoll extends BpRoll {
  choices: Record<number, EffectChoice>;
  /** The result (Swedish name) the choices were made for – a different result ignores them. */
  choicesFor?: string;
}

export type PayWith = 'no' | 'bp' | 'ep';

export interface CreationState {
  version: 1;
  /** Page the player is on (UI only, kept so a saved draft reopens where it was). */
  step: number;
  /** Highest page reached. */
  reached: number;
  level: Level;
  eastern: boolean;
  /** Enter dice results by hand instead of rolling in the app (CC-6). */
  manualDice: boolean;

  race: Race | null;
  profession: string | null;
  /** Bastardmagiker's other profession (CC-22). */
  secondProfession: string | null;
  soldierRank: string;
  /** Artefaktmagiker: the free craft at FV 12 (MH 886). */
  freeCraft: string;

  /** Bought values (3–18) before race modifiers. */
  bought: Record<BuyAttr, number>;
  /** STO relative to the race's normal value. */
  stoDelta: number;

  abilityRolls: AbilityRoll[];
  handedness: BpRoll;
  sight: BpRoll;
  hearing: BpRoll;
  social: BpRoll;
  capital: BpRoll;

  magic: { minimagi: string[]; minimagiPay: Exclude<PayWith, 'no'>; improvised: PayWith; wild: PayWith; familiar: PayWith; familiarKind: string };

  age: AgeGroup | null;
  years: string;

  /** Profession-skill picks (skill keys, `tech` for Vapentekniker). */
  profSkills: string[];
  /** Bought FV (BC + EP) per skill key; missing = BC. */
  fv: Record<string, number>;
  martialTechniques: string[];
  /** Spells: skill value S by spell id. */
  spells: Record<string, number>;
  /** God känsla för yrket: the skill (or spell:<id>) bought at half cost. */
  halfCost: string | null;

  equipment: { weapons: string[]; armour: string[]; other: string };
  details: { name: string; gender: string; archetype: string; appearance: string; background: string; languages: { native: string; foreign: string } };
}

export function initialState(): CreationState {
  return {
    version: 1,
    step: 0,
    reached: 0,
    level: 'ordinary',
    eastern: false,
    manualDice: false,
    race: null,
    profession: null,
    secondProfession: null,
    soldierRank: 'private',
    freeCraft: '',
    bought: { STY: 10, FYS: 10, SMI: 10, INT: 10, PSY: 10, KAR: 10 },
    stoDelta: 0,
    abilityRolls: [],
    handedness: { bp: 0, dice: null },
    sight: { bp: 0, dice: null },
    hearing: { bp: 0, dice: null },
    social: { bp: 0, dice: null },
    capital: { bp: 0, dice: null },
    magic: { minimagi: [], minimagiPay: 'bp', improvised: 'no', wild: 'no', familiar: 'no', familiarKind: '' },
    age: null,
    years: '',
    profSkills: [],
    fv: {},
    martialTechniques: [],
    spells: {},
    halfCost: null,
    equipment: { weapons: [], armour: [], other: '' },
    details: { name: '', gender: '', archetype: '', appearance: '', background: '', languages: { native: '', foreign: '' } },
  };
}

/** Dice for the rolls (CC-6): T6 / T10 / T20 sums. */
export const rollT = (n: number, sides: number) => Array.from({ length: n }, () => 1 + Math.floor(Math.random() * sides)).reduce((a, b) => a + b, 0);

const DRAFT_KEY = 'stridsrundan.creationDraft';
export function loadDraft(): CreationState | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as CreationState;
    return s.version === 1 ? { ...initialState(), ...s } : null;
  } catch {
    return null;
  }
}
export function saveDraft(s: CreationState | null): void {
  try {
    if (s) localStorage.setItem(DRAFT_KEY, JSON.stringify(s));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* storage full or unavailable */
  }
}
