import { PRESETS } from '../../data/presets';
import { raceDef } from '../../data/races';
import type { CharacterSheet } from '../../engine/types';
import type { CustomCharacter } from '../../ui/customCharacters';

/**
 * Character integration boundary.
 *
 * The overworld never owns character data: a party member is just a `characterId` plus travel state (health, PSY,
 * XP, injuries). Everything else – attributes, skills, gear, spells – comes from a CharacterProvider, which by
 * default reads the simulator's presets and the characters made in the character builder (CustomCharacter, kept
 * in localStorage by App). To plug in another character store, implement this interface and pass it to
 * <OverworldScreen characters={…}/>.
 */
export interface CharacterRef {
  id: string;
  name: string;
  professionName: string;
  race: string;
  description: string;
  /** A hero from Hjältarnas Handbok. */
  hero: boolean;
  /** Made in the character builder (rather than a preset). */
  custom: boolean;
  caster: boolean;
}

export interface CharacterProvider {
  /** Every character that may join the party (recruitment lists, the new-game picker). */
  list(): CharacterRef[];
  /** The full sheet, for combat and the member details panel. Null if the character no longer exists. */
  sheet(id: string): CharacterSheet | null;
  /**
   * Optional hook: a member earned experience points (EP) in a skill on the road (I 4563). `skill` is a sheet
   * skill key, `tech:<id>` or `spell:<id>`.
   */
  onExperience?(characterId: string, skill: string, gained: number, unspent: number): void;
  /**
   * Optional hook: after a week's rest a member's EP raised a skill. The overworld applies the raise on top of
   * your sheet itself; wire this to write it back into the character builder.
   */
  onSkillImproved?(characterId: string, skill: string, from: number, to: number): void;
  /** Optional hook: a member died. */
  onFallen?(characterId: string, cause: string): void;
}

export function refOf(sheet: CharacterSheet, custom: boolean): CharacterRef {
  return {
    id: sheet.id,
    name: sheet.name,
    professionName: sheet.professionName,
    race: raceDef(sheet.race).name,
    description: sheet.description,
    hero: !!sheet.hero,
    custom,
    caster: !!sheet.magic,
  };
}

/** The default provider: the builder's custom characters first, then the simulator presets (eastern ones left out). */
export function defaultCharacterProvider(customs: CustomCharacter[]): CharacterProvider {
  const presets = PRESETS.filter((p) => !p.eastern);
  return {
    list: () => [...customs.map((c) => refOf(c.sheet, true)), ...presets.map((p) => refOf(p, false))],
    sheet: (id) => customs.find((c) => c.id === id)?.sheet ?? presets.find((p) => p.id === id) ?? null,
  };
}

// ---------------------------------------------------------------------------
// What the overworld reads from a sheet
// ---------------------------------------------------------------------------

const SCOUTS = new Set(['ranger', 'thief', 'assassin', 'ninja', 'bountyHunter']);

/** Scouts see one hex further. */
export const isScout = (s: CharacterSheet) => SCOUTS.has(s.profession) || (s.skills.spotDanger ?? 0) >= 14;
/** Elves see further and walk the deep woods without losing sight. */
export const isElf = (s: CharacterSheet) => s.race === 'elf' || s.race === 'halfelf';
/** Dwarves (perfect night vision) keep their sight at night. */
export const seesInDark = (s: CharacterSheet) => !!raceDef(s.race).darkVision;
/** Best sneaking skill in the party member, for slipping away from a fight. */
export const stealthOf = (s: CharacterSheet) => Math.max(s.skills.sneak ?? 0, s.skills.hide ?? 0, Math.floor(s.attributes.SMI / 2));

/** Silver (sm) to hire a character at a settlement. Heroes and wizards cost more. */
export function hireCost(s: CharacterSheet): number {
  const best = Math.max(0, ...Object.values(s.skills));
  let cost = 300 + best * 30;
  if (s.magic) cost += 400;
  if (s.hero) cost += 600 * s.hero.status;
  return Math.round(cost / 50) * 50;
}
