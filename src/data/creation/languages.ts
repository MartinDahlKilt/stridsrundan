/**
 * Common languages (I 3622–3655: "De vanligaste språken i en typisk fantasy-värld"; MH 1218 demon language).
 * Human languages depend on the world and culture – the examples are from Ereb Altor; agree with your GM.
 */
export interface LanguageDef {
  sv: string;
  name: string;
  group: string;
  /** Has a written form (Svartiska has none, I 3642). */
  written: boolean;
  /** May be chosen as a profession skill (ancient and dragon languages can't, I 3649, 3655). */
  profession: boolean;
  note: string;
}

export const LANGUAGE_GROUPS = ['Human languages (Ereb Altor)', 'Other peoples', 'Rare languages'];

export const LANGUAGES: LanguageDef[] = [
  { sv: 'Kardiska', name: 'Kardian', group: LANGUAGE_GROUPS[0], written: true, profession: true, note: 'Spoken in Kardien (I 3632).' },
  { sv: 'Tjugiska', name: 'Tjugian', group: LANGUAGE_GROUPS[0], written: true, profession: true, note: 'Spoken in Orghin (I 3633).' },
  { sv: 'Trakoriska', name: 'Trakorian', group: LANGUAGE_GROUPS[0], written: true, profession: true, note: 'Spoken in Trakorien (I 3633).' },
  { sv: 'Alviska', name: 'Elvish', group: LANGUAGE_GROUPS[1], written: true, profession: true, note: 'Elves, half-elves and the fairy folk (I 3636).' },
  {
    sv: 'Dvärgiska',
    name: 'Dwarvish',
    group: LANGUAGE_GROUPS[1],
    written: true,
    profession: true,
    note: 'The dwarves’ language is kept secret – very few outsiders have ever been allowed to learn it (I 3638). Ask your GM.',
  },
  { sv: 'Svartiska', name: 'Black tongue', group: LANGUAGE_GROUPS[1], written: false, profession: true, note: 'Black folk: dark elves, orcs, trolls; half-orcs. No written form (I 3641).' },
  { sv: 'Uråldrigt språk', name: 'Ancient language', group: LANGUAGE_GROUPS[2], written: true, profession: false, note: 'Dead languages of old inscriptions and spells; rarely spoken. Never a profession skill (I 3645).' },
  { sv: 'Drakspråk', name: 'Dragon tongue', group: LANGUAGE_GROUPS[2], written: true, profession: false, note: 'Dragons and wyrms; full of words of magical power. Never a profession skill (I 3652).' },
  { sv: 'Demonspråk', name: 'Demon tongue', group: LANGUAGE_GROUPS[2], written: true, profession: false, note: 'Known through demon blood (MH 1218, ability Demonsläkt).' },
];

export const languageDef = (sv: string) => LANGUAGES.find((l) => l.sv.toLowerCase() === sv.trim().toLowerCase());
export const HUMAN_LANGUAGES = LANGUAGES.filter((l) => l.group === LANGUAGE_GROUPS[0]);
