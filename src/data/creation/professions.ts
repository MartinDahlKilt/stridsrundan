/**
 * All professions of the basic rules, KH (incl. eastern), MH and TL – docs/character-creation-rules.md §3.
 * The skill lists are transcribed from "Möjliga yrkesfärdigheter" and resolved to skill ids at load time.
 */
import type { Attribute, Profession as SimProfession } from '../../engine/types';
import { CSKILLS, skillIdByName, type SchoolId } from './skills';

export type Family = 'warrior' | 'eastern' | 'mage' | 'bard' | 'assassin' | 'thief' | 'other';
export type AbilityTable = 'basic' | 'kh' | 'mh' | 'tlBard' | 'tlAssassin' | 'tlThief';

export interface CProfession {
  id: string;
  sv: string;
  name: string;
  family: Family;
  source: 'I' | 'KH' | 'MH' | 'TL' | 'KH-eastern';
  /** Source line for the description. */
  ref: string;
  requires: Partial<Record<Attribute, number>>;
  ability: string;
  /** 12, magicians 9. */
  maxSkills: number;
  /** Weapon skills as profession skills: a number, 'any' (Vapenfärdigheter) or 0. */
  weapons: number | 'any';
  /** Restricts which weapons count (Budoka: no swords). */
  weaponFilter?: 'noSwords';
  /** Weapons named on the list (Dolk = dagger, Trästav = quarterstaff, Kensai: katana, wakizashi, bows). */
  named: string[];
  speak: number;
  read: number;
  craft: number | 'any';
  instrument: number | 'any';
  twoWeapons: boolean;
  techniques: boolean;
  martialArts: boolean;
  /** Magic schools that may be a profession skill. 'any' = choose one of the three. */
  schools: SchoolId[] | 'any' | 'many' | null;
  /** Spells at creation. */
  spells?: { maxSv?: number; noGeneral?: boolean; maxEpShare?: number; maxCount?: number; maxS?: number };
  /** Other secondary skill ids on the list. */
  skills: string[];
  /** MH/TL professions extend this profession's list (MH: "same as the magician"). */
  inherits?: string;
  /** Simulator profession used for export. */
  sim: SimProfession;
  /** Extra notes shown on the profession page. */
  notes?: string[];
  abilityTable: AbilityTable;
}

interface Spec {
  id: string;
  sv: string;
  name: string;
  family: Family;
  source: CProfession['source'];
  ref: string;
  requires: Partial<Record<Attribute, number>>;
  ability: string;
  sim: SimProfession;
  weapons?: number | 'any';
  speak?: number;
  read?: number;
  craft?: number | 'any';
  instrument?: number | 'any';
  schools?: CProfession['schools'];
  spells?: CProfession['spells'];
  maxSkills?: number;
  inherits?: string;
  weaponFilter?: 'noSwords';
  notes?: string[];
  /** Comma-separated Swedish list (Dolk, Trästav, Två vapen, Vapentekniker, Stridskonster are recognised). */
  list: string;
}

const TABLE: Record<Family, AbilityTable> = { warrior: 'kh', eastern: 'kh', mage: 'mh', bard: 'tlBard', assassin: 'tlAssassin', thief: 'tlThief', other: 'basic' };
const NAMED: Record<string, string> = { dolk: 'dagger', trästav: 'quarterstaff', katana: 'katana', wakizashi: 'wakizashi', båge: '@bow' };

export const UNRESOLVED: string[] = [];

function build(s: Spec): CProfession {
  const named: string[] = [];
  const skills: string[] = [];
  let twoWeapons = false;
  let techniques = false;
  let martialArts = false;
  for (const raw of s.list.split(',').map((x) => x.trim()).filter(Boolean)) {
    const key = raw.toLowerCase();
    if (NAMED[key]) named.push(NAMED[key]);
    else if (key === 'två vapen') twoWeapons = true;
    else if (key === 'vapentekniker') techniques = true;
    else {
      const id = skillIdByName(raw);
      if (!id) UNRESOLVED.push(`${s.id}: ${raw}`);
      else if (id === 'stridskonster') martialArts = true;
      else if (!skills.includes(id)) skills.push(id);
    }
  }
  return {
    id: s.id,
    sv: s.sv,
    name: s.name,
    family: s.family,
    source: s.source,
    ref: s.ref,
    requires: s.requires,
    ability: s.ability,
    maxSkills: s.maxSkills ?? (s.family === 'mage' ? 9 : 12),
    weapons: s.weapons ?? 0,
    weaponFilter: s.weaponFilter,
    named,
    speak: s.speak ?? 0,
    read: s.read ?? 0,
    craft: s.craft ?? 0,
    instrument: s.instrument ?? 0,
    twoWeapons,
    techniques,
    martialArts,
    schools: s.schools ?? null,
    spells: s.spells,
    skills,
    inherits: s.inherits,
    sim: s.sim,
    notes: s.notes,
    abilityTable: TABLE[s.family],
  };
}

const MAGE_LIST =
  'Alkemi, Astrologi, Djurhelning, Djurträning, Drogkunskap, Geografi, Giftkunskap, Kulturkännedom, Kunskap om demoner, Kunskap om magi, Kunskap om odöda, Magisk kanalisering, Räkning, Simma, Språkkunskap, Trästav, Zoologi, Örtkunskap';

const SPECS: Spec[] = [
  // ----- Basic rules (I 780–1186) -----
  {
    id: 'bard', sv: 'Bard', name: 'Bard', family: 'bard', source: 'I', ref: 'I 780, TL 169', requires: { SMI: 12, KAR: 14 }, sim: 'bard',
    ability: 'Playing or singing for a minute (skill roll) raises KAR by 5 for an hour.',
    weapons: 1, speak: 2, read: 1, craft: 1, instrument: 'any',
    list: 'Administration, Akrobatik, Buktala, Dans, Djurträning, Dolk, Förfalskning, Geografi, Gyckelkonster, Hasardspel, Heraldik, Historia, Hypnotisera, Knopar, Kulturkännedom, Låsdyrkning, Läppläsning, Muta, Målning, Schack & brädspel, Simma, Skådespeleri, Språkkunskap, Trästav, Dölja, Spåkonst, Provsmaka, Förföra, Förklädnad, Ljuga, Utbrytarkonst, Allmänkunskap, Imitera röster',
  },
  {
    id: 'helare', sv: 'Helare', name: 'Healer', family: 'other', source: 'I', ref: 'I 825', requires: { INT: 12, PSY: 12 }, sim: 'healer',
    ability: 'Laying on hands heals 1 KP per SR for 1 PSY each; can cure disease and neutralise poison.',
    speak: 2, read: 1, craft: 1,
    list: 'Alkemi, Djurhelning, Dolk, Drogkunskap, Geografi, Giftkunskap, Hypnotisera, Kulturkännedom, Kunskap om demoner, Kunskap om magi, Kunskap om odöda, Läkekonst, Massage, Orientering, Simma, Trästav, Zoologi, Örtkunskap, Överlevnad',
  },
  {
    id: 'krigare', sv: 'Krigare', name: 'Warrior', family: 'warrior', source: 'I', ref: 'I 869', requires: { STY: 14, FYS: 12 }, sim: 'warrior',
    ability: '+5 on every initiative roll.',
    weapons: 'any', speak: 1, craft: 1,
    list: 'Avväpna, Bärsärkagång, Dra vapen, Dolk, Geografi, Hasardspel, Kulturkännedom, Simma, Stridskonster, Trästav, Två vapen',
  },
  {
    id: 'lardMan', sv: 'Lärd man', name: 'Scholar', family: 'other', source: 'I', ref: 'I 894', requires: { INT: 16 }, sim: 'scholar',
    ability: '−5 on every roll on the fear table.',
    speak: 4, read: 4,
    list: 'Administration, Alkemi, Astrologi, Dolk, Drogkunskap, Förfalskning, Geografi, Geologi, Giftkunskap, Hasardspel, Heraldik, Historia, Kulturkännedom, Kunskap om demoner, Kunskap om magi, Kunskap om odöda, Räkning, Schack & brädspel, Simma, Språkkunskap, Trästav, Zoologi, Örtkunskap',
  },
  {
    id: 'lonnmordare', sv: 'Lönnmördare', name: 'Assassin', family: 'assassin', source: 'I', ref: 'I 925, TL 425', requires: { SMI: 14, PSY: 12 }, sim: 'assassin',
    ability: 'An attack from behind (Smyga vs Upptäcka fara) does double damage, quadruple on a perfect roll (no SB).',
    weapons: 1, speak: 1,
    list: 'Administration, Akrobatik, Dra vapen, Dolk, Förfalskning, Geografi, Giftkunskap, Hantera fällor, Hasardspel, Hypnotisera, Knopar, Kulturkännedom, Låsdyrkning, Muta, Simma, Skådespeleri, Stavhopp, Stridskonster, Teckenspråk, Trästav, Undre världen, Änterhake, Anfall bakifrån, Fallteknik, Kamouflage, Slå medvetslös, Strid i mörker, Dölja, Tortyr, Förhöra, Ljuga, Provsmaka, Fly, Skugga, Förklädnad, Utbrytarkonst, Fingerfärdighet, Spela död, Allmänkunskap, Dubbeltunga, Imitera röster',
  },
  {
    id: 'magiker', sv: 'Magiker', name: 'Magician', family: 'mage', source: 'I', ref: 'I 964', requires: { INT: 12, PSY: 14 }, sim: 'wizard',
    ability: 'Learns spells from the start. One magic school as a profession skill.',
    speak: 3, read: 3, schools: 'any', spells: {},
    list: MAGE_LIST,
  },
  {
    id: 'munk', sv: 'Munk', name: 'Monk', family: 'other', source: 'I', ref: 'I 1004', requires: { INT: 12, PSY: 12 }, sim: 'monk',
    ability: 'Meditating a whole SR raises the FV of any skill by 1 (up to double) for one roll.',
    speak: 3, read: 3, craft: 1, instrument: 2,
    list: 'Avväpna, Djurhelning, Dolk, Drogkunskap, Förfalskning, Geografi, Giftkunskap, Heraldik, Historia, Knopar, Kulturkännedom, Kunskap om demoner, Kunskap om magi, Kunskap om odöda, Läkekonst, Massage, Målning, Räkning, Simma, Språkkunskap, Stridskonster, Trästav, Zoologi, Örtkunskap',
  },
  {
    id: 'sjofarare', sv: 'Sjöfarare', name: 'Mariner', family: 'other', source: 'I', ref: 'I 1043', requires: { FYS: 12, SMI: 12 }, sim: 'mariner',
    ability: '+5 to FYS, STO or STY on resistance rolls against elemental spells and natural elements.',
    weapons: 3, speak: 3, read: 1, craft: 1, instrument: 2,
    list: 'Akrobatik, Dans, Dolk, Geografi, Hasardspel, Gyckelkonster, Knopar, Kulturkännedom, Muta, Navigation, Orientering, Schack & brädspel, Simma, Sjökunnighet, Spå väder, Stavhopp, Trästav, Undre världen, Änterhake',
  },
  {
    id: 'riddare', sv: 'Riddare', name: 'Knight', family: 'warrior', source: 'I', ref: 'I 1074, KH 273', requires: { STY: 14, FYS: 12, PSY: 12 }, sim: 'knight',
    ability: 'Spend 5 PSY to hit any location without penalty, or to do maximum damage including SB.',
    weapons: 5, speak: 1, read: 1, instrument: 2,
    list: 'Administration, Avväpna, Dans, Djurträning, Dra vapen, Dolk, Geografi, Heraldik, Historia, Kulturkännedom, Kunskap om magi, Kunskap om odöda, Målning, Räkning, Schack & brädspel, Simma, Språkkunskap, Trästav, Två vapen, Bryta grepp, Duellera, Fallteknik, Härskri, Slå medvetslös, Slåss till häst, Strategi, Strid i luften, Strid i mörker, Taktik, Vagnsförare, Vapentekniker',
  },
  {
    id: 'tjuv', sv: 'Tjuv', name: 'Thief', family: 'thief', source: 'I', ref: 'I 1121, TL 667', requires: { SMI: 16 }, sim: 'thief',
    ability: 'Spend PSY for +1 CL each on any skill (max +3), twice between sleeps.',
    weapons: 2, speak: 1, instrument: 2,
    list: 'Administration, Akrobatik, Buktala, Dra vapen, Dolk, Drogkunskap, Förfalskning, Geografi, Giftkunskap, Hypnotisera, Gyckelkonster, Knopar, Kulturkännedom, Låsdyrkning, Läppläsning, Muta, Räkning, Simma, Skådespeleri, Stavhopp, Teckenspråk, Trästav, Undre världen, Änterhake, Anfall bakifrån, Fallteknik, Kamouflage, Slå medvetslös, Strid i mörker, Dölja, Förhöra, Ljuga, Provsmaka, Fly, Kunskap om takvägar, Skugga, Förklädnad, Fingerfärdighet, Häleri',
  },
  {
    id: 'utbygdsjagare', sv: 'Utbygdsjägare', name: 'Ranger', family: 'other', source: 'I', ref: 'I 1156', requires: { FYS: 12, SMI: 12, PSY: 12 }, sim: 'ranger',
    ability: 'Animism as a profession skill; may later learn general and animism spells up to SV 12, but no spells at the start.',
    weapons: 3, speak: 1, craft: 1, schools: ['animism'],
    list: 'Djurhelning, Djurträning, Dolk, Drogkunskap, Geografi, Geologi, Giftkunskap, Hantera fällor, Knopar, Kulturkännedom, Orientering, Simma, Spå väder, Trästav, Zoologi, Örtkunskap, Överlevnad',
  },

  // ----- Krigarens Handbok (KH 97–390) -----
  {
    id: 'barbar', sv: 'Barbar', name: 'Barbarian', family: 'warrior', source: 'KH', ref: 'KH 97', requires: { STY: 14, FYS: 15 }, sim: 'barbarian',
    ability: '+3 STO and FYS when calculating KP; +7 FYS when calculating SP.',
    weapons: 5, speak: 1,
    list: 'Anfall bakifrån, Brottas med djur, Bryta grepp, Bärsärkagång, Dolk, Dra vapen, Fallteknik, Geografi, Hantera fällor, Härskri, Kamouflage, Marschera, Orientering, Simma, Slå medvetslös, Slåss till häst, Spå väder, Strid i luften, Strid i mörker, Trästav, Vagnsförare, Zoologi, Örtkunskap, Överlevnad',
  },
  {
    id: 'gladiator', sv: 'Gladiator', name: 'Gladiator', family: 'warrior', source: 'KH', ref: 'KH 133', requires: { STY: 14, FYS: 12, SMI: 12 }, sim: 'gladiator',
    ability: '+3 BC in every weapon skill taken as a profession skill.',
    weapons: 6, speak: 2,
    list: 'Anfall bakifrån, Avväpna, Brottas med djur, Bryta grepp, Bärsärkagång, Djurträning, Dolk, Dra vapen, Duellera, Fallteknik, Geografi, Hasardspel, Härskri, Kulturkännedom, Läkekonst, Muta, Simma, Skådespeleri, Slå medvetslös, Strid i mörker, Stridskonster, Trästav, Två vapen, Vagnsförare',
  },
  {
    id: 'krigarmunk', sv: 'Krigarmunk', name: 'Warrior monk', family: 'warrior', source: 'KH', ref: 'KH 161', requires: { STY: 14, FYS: 12, SMI: 16, PSY: 15, INT: 11 }, sim: 'warriorMonk',
    ability: 'Pays only half the base cost for martial-art techniques (sum, halve, round up).',
    weapons: 1, speak: 2, read: 1, craft: 1,
    list: 'Akrobatik, Anfall bakifrån, Avväpna, Bryta grepp, Drogkunskap, Duellera, Fallteknik, Geografi, Historia, Härskri, Kamouflage, Kulturkännedom, Läkekonst, Massage, Simma, Slå medvetslös, Strid i mörker, Stridskonster, Trästav, Örtkunskap, Överlevnad',
  },
  {
    id: 'paladin', sv: 'Paladin', name: 'Paladin', family: 'warrior', source: 'KH', ref: 'KH 195', requires: { STY: 15, FYS: 12, PSY: 14, INT: 12 }, sim: 'paladin',
    ability: 'Mentalism as a profession skill and mentalism spells up to SV 12 (no general spells); at most ⅓ of the EP on spells at the start.',
    weapons: 4, speak: 2, read: 2, instrument: 1, schools: ['mentalism'], spells: { maxSv: 12, noGeneral: true, maxEpShare: 1 / 3 },
    list: 'Avväpna, Bryta grepp, Dolk, Djurträning, Dra vapen, Duellera, Fallteknik, Geografi, Heraldik, Historia, Härskri, Kulturkännedom, Kännedom om demoner, Kännedom om magi, Kännedom om odöda, Schack och brädspel, Simma, Slå medvetslös, Slåss till häst, Strategi, Strid i luften, Strid i mörker, Taktik, Trästav, Två vapen, Vagnsförare',
  },
  {
    id: 'prisjagare', sv: 'Prisjägare', name: 'Bounty hunter', family: 'warrior', source: 'KH', ref: 'KH 236', requires: { STY: 14, FYS: 12, SMI: 14 }, sim: 'bountyHunter',
    ability: 'A sixth sense for danger: always at least CL 17 in Upptäcka fara.',
    weapons: 4, speak: 2, read: 1,
    list: 'Anfall bakifrån, Avväpna, Bryta grepp, Dolk, Dra vapen, Drogkunskap, Fallteknik, Förfalskning, Geografi, Hasardspel, Historia, Hypnos, Härskri, Kamouflage, Knopar, Kulturkännedom, Låsdyrkning, Marschera, Muta, Simma, Slå medvetslös, Slåss till häst, Strid i luften, Strid i mörker, en valfri Stridskonst, Trästav, Undre världen',
  },
  {
    id: 'soldat', sv: 'Soldat', name: 'Soldier', family: 'warrior', source: 'KH', ref: 'KH 280', requires: { STY: 14, FYS: 12 }, sim: 'soldier',
    ability: 'Friends in an army who help KAR/4 times a year (number by rank). Rank costs BP: private 0, sergeant 10, captain 20, colonel 30.',
    weapons: 5, speak: 1, craft: 1,
    list: 'Administration, Anfall bakifrån, Avväpna, Bryta grepp, Djurträning, Dolk, Dra vapen, Fallteknik, Geografi, Hasardspel, Heraldik, Historia, Härskri, Kamouflage, Kulturkännedom, Marschera, Muta, Orientering, Räkning, Simma, Slå medvetslös, Slåss till häst, Strategi, Strid i luften, Strid i mörker, Taktik, Trästav, Två vapen, Vagnsförare, Överlevnad',
  },
  {
    id: 'sprathok', sv: 'Sprätthök', name: 'Swashbuckler', family: 'warrior', source: 'KH', ref: 'KH 321', requires: { STY: 14, FYS: 12, SMI: 15 }, sim: 'swashbuckler',
    ability: 'Heroic, daring stunts succeed as long as they keep the story going (GM decides).',
    weapons: 3, speak: 3, read: 2,
    list: 'Avväpna, Bryta grepp, Buktala, Dans, Dolk, Dra vapen, Duellera, Fallteknik, Förfalskning, Geografi, Hasardspel, Historia, Härskri, Kulturkännedom, Låsdyrkning, Muta, Simma, Skådespeleri, Slå medvetslös, Strid i mörker, Trästav, Två vapen, Undre världen',
  },
  {
    id: 'vapenmastare', sv: 'Vapenmästare', name: 'Weapon master', family: 'warrior', source: 'KH', ref: 'KH 360', requires: { STY: 14, FYS: 12, SMI: 15, PSY: 12 }, sim: 'weaponmaster',
    ability: 'Spend 5 PSY for one extra parry or attack in a SR. Weapon techniques as profession skills at half cost.',
    weapons: 2, speak: 3, read: 3,
    notes: ['One weapon skill – two only for weapon + shield, two one-handed weapons (with Två vapen) or a two-handed weapon (KH 386).'],
    list: 'Anfall bakifrån, Avväpna, Bryta grepp, Dans, Dolk, Dra vapen, Duellera, Fallteknik, Geografi, Historia, Härskri, Kulturkännedom, Simma, Slå medvetslös, Slåss till häst, Strategi, Strid i luften, Strid i mörker, Stridskonster, Taktik, Trästav, Vapentekniker',
  },

  // ----- Eastern (KH 6602–6760), optional -----
  {
    id: 'samuraj', sv: 'Samuraj', name: 'Samurai', family: 'eastern', source: 'KH-eastern', ref: 'KH 6613', requires: { STY: 14, FYS: 12, SMI: 12 }, sim: 'samurai',
    ability: 'Commanding voice: lower-ranking people must make a PSY roll to disobey.',
    weapons: 'any', instrument: 2,
    list: 'Administration, Avväpna, Bära rustning, Dans, Dra vapen, Dolk, Heraldik, Historia, Härskri, Kulturkännedom, Ledarskap, Målning, Räkning, Go (Schack & brädspel), Strategi, Strid till häst, Taktik, Två vapen, Vapentekniker',
  },
  {
    id: 'ronin', sv: 'Ronin', name: 'Ronin', family: 'eastern', source: 'KH-eastern', ref: 'KH 6645', requires: { STY: 14, FYS: 12, SMI: 12 }, sim: 'ronin',
    ability: 'Frighten common people (PSY vs PSY).',
    weapons: 'any', instrument: 2,
    list: 'Administration, Avväpna, Bära rustning, Dans, Dra vapen, Dolk, Hasardspel, Heraldik, Historia, Härskri, Kulturkännedom, Ledarskap, Målning, Räkning, Go (Schack & brädspel), Strategi, Strid till häst, Taktik, Två vapen, Vapentekniker, Överlevnad',
  },
  {
    id: 'kensai', sv: 'Kensai', name: 'Kensai', family: 'eastern', source: 'KH-eastern', ref: 'KH 6680', requires: { SMI: 15, PSY: 14 }, sim: 'kensai',
    ability: 'Spend 5 PSY to hit a chosen location for double damage there.',
    list: 'Avväpna, Båge, Bära rustning, Dolk, Dra vapen, Duellera, Geografi, Go (Schack & brädspel), Heraldik, Historia, Härskri, Katana, Kulturkännedom, Läkekonst, Simma, Slåss till häst, Strategi, Taktik, Två vapen, Vapentekniker, Wakizashi',
  },
  {
    id: 'budoka', sv: 'Budoka', name: 'Budoka', family: 'eastern', source: 'KH-eastern', ref: 'KH 6704', requires: { SMI: 14, PSY: 14 }, sim: 'budoka',
    ability: 'Spend 5 PSY for a blow that armour doesn’t absorb.',
    weapons: 'any', weaponFilter: 'noSwords',
    list: 'Akrobatik, Bryta grepp, Bärsärkargång, Dra vapen, Dolk, Fallteknik, Hantera fällor, Hasardspel, Härskri, Kamouflage, Knopar, Kulturkännedom, Massage, Ninjavapen, Simma, Skugga, Slå medvetslös, Stavhopp, Stridskonster, Trästav, Två vapen, Vapentekniker, Änterhake',
  },
  {
    id: 'ninja', sv: 'Ninja', name: 'Ninja', family: 'eastern', source: 'KH-eastern', ref: 'KH 6729', requires: { SMI: 14, PSY: 12 }, sim: 'ninja',
    ability: 'No penalties at night or by torchlight; CL −5 in total darkness.',
    weapons: 'any',
    list: 'Akrobatik, Bryta grepp, Bära rustning, Dra vapen, Dolk, Fallteknik, Förfalskning, Giftkunskap, Hantera fällor, Hasardspel, Hypnotisera, Kamouflage, Knopar, Kulturkännedom, Låsdyrkning, Massage, Muta, Ninjavapen, Simma, Skugga, Skådespeleri, Slå medvetslös, Stavhopp, Stridskonster, Teckenspråk, Trästav, Två vapen, Undre världen, Vapentekniker, Änterhake',
  },

  // ----- Magikerns Handbok (MH 789–1086): same list as the magician plus … -----
  { id: 'akademiker', sv: 'Akademiker', name: 'Academic', family: 'mage', source: 'MH', ref: 'MH 789', requires: { INT: 15, PSY: 14 }, sim: 'wizard', inherits: 'magiker',
    ability: 'Recognises artefacts and magic items (chance PSY, up to 3×PSY for well-known items, max 75%).', speak: 3, read: 3, schools: 'any', spells: {},
    list: 'Historia, Kunskap om alkemi, Kunskap om andeplanet, Kunskap om animal magnetism, Kunskap om det övernaturliga, Kunskap om spådom, Kunskap om teknologi' },
  { id: 'alkemist', sv: 'Alkemist', name: 'Alchemist', family: 'mage', source: 'MH', ref: 'MH 820', requires: { SMI: 12, FYS: 13, INT: 12, PSY: 14 }, sim: 'wizard', inherits: 'magiker',
    ability: 'Starts with a complete small alchemical laboratory.', speak: 3, read: 3, schools: 'any', spells: {}, list: '' },
  { id: 'andebesvarjare', sv: 'Andebesvärjare', name: 'Spirit binder', family: 'mage', source: 'MH', ref: 'MH 851', requires: { INT: 12, PSY: 15 }, sim: 'wizard', inherits: 'magiker',
    ability: 'Drives out spirits like the spell Exorcism – always succeeds unless the spirit makes a very hard PSY roll.', speak: 3, read: 3, schools: 'any', spells: {},
    list: 'Ritualmagi, Kunskap om andeplanet, Kunskap om det övernaturliga' },
  { id: 'artefaktmagiker', sv: 'Artefaktmagiker', name: 'Artificer', family: 'mage', source: 'MH', ref: 'MH 886', requires: { STY: 11, SMI: 13, INT: 12, PSY: 14 }, sim: 'wizard', inherits: 'magiker',
    ability: 'A free craft (Hantverk) at FV 12 (B3); every step of making a magic item takes half the time.', speak: 3, read: 3, schools: 'any', spells: {},
    list: 'Kunskap om teknologi' },
  { id: 'druid', sv: 'Druid', name: 'Druid', family: 'mage', source: 'MH', ref: 'MH 923', requires: { INT: 12, PSY: 14, KAR: 12 }, sim: 'wizard', inherits: 'magiker',
    ability: 'Talks freely with animals.', speak: 3, read: 3, schools: 'any', spells: {}, notes: ['Druids always learn Animism first (MH 233).'], list: 'Spå väder' },
  { id: 'bastardmagiker', sv: 'Bastardmagiker', name: 'Bastard magician', family: 'mage', source: 'MH', ref: 'MH 955', requires: { INT: 12, PSY: 14 }, sim: 'wizard', inherits: 'magiker',
    ability: 'Combines two professions: both abilities, both skill lists, the requirements of both. All magic limited to SV 10 at the start.', speak: 3, read: 3, schools: 'any', spells: { maxSv: 10 },
    notes: ['Choose the second profession below. Check the combination with your GM.'], list: '' },
  { id: 'larling', sv: 'Lärling', name: 'Apprentice', family: 'mage', source: 'MH', ref: 'MH 985', requires: { SMI: 12, INT: 12, PSY: 14 }, sim: 'wizard', inherits: 'magiker',
    ability: 'Survives the most hair-raising accidents. At most 5 spells, skill value at most 12, at most ⅓ of the points on spells (CC-14).', speak: 3, read: 3, schools: 'any',
    spells: { maxCount: 5, maxS: 12, maxEpShare: 1 / 3 }, list: '' },
  { id: 'nekromantiker', sv: 'Nekromantiker', name: 'Necromancer', family: 'mage', source: 'MH', ref: 'MH 1021', requires: { FYS: 13, INT: 12, PSY: 15 }, sim: 'wizard', inherits: 'magiker',
    ability: 'Senses death and undead within PSY×10 m; undead prefer other victims.', speak: 3, read: 3, schools: 'any', spells: {}, list: 'Kunskap om animal magnetism' },
  { id: 'arkemagiker', sv: 'Ärkemagiker', name: 'Archmage', family: 'mage', source: 'MH', ref: 'MH 1053', requires: { INT: 15, PSY: 15 }, sim: 'wizard', inherits: 'magiker',
    ability: 'May start with several magic schools. Always a Hero (175 BP), middle-aged or older; at most ¼ of the EP on non-magical skills.', speak: 3, read: 3, schools: 'many', spells: {},
    list: 'Improviserad magi, Kunskap om alkemi, Kunskap om andeplanet, Kunskap om animal magnetism, Kunskap om det övernaturliga, Kunskap om spådom, Kunskap om teknologi, Magistudier, Matlagning, Minimagi, Magiskt pergament, Ritualmagi' },

  // ----- Tjuvar och Lönnmördare: bards (TL 178–395) -----
  { id: 'bedragare', sv: 'Bedragare', name: 'Swindler', family: 'bard', source: 'TL', ref: 'TL 178', requires: { SMI: 12, INT: 14, KAR: 16 }, sim: 'bard', inherits: 'bard',
    ability: 'Bard ability, plus +5 CL in Bluffa, Köpslå or Övertala twice between sleeps.', weapons: 1, speak: 2, read: 1, craft: 'any',
    list: 'Administration, Alkemi, Astrologi, Buktala, Dolk, Förfalskning, Geografi, Hasardspel, Heraldik, Historia, Hypnotisera, Kulturkännedom, Låsdyrkning, Läppläsning, Muta, Räkning, Skådespeleri, Spå väder, Teckenspråk (tjuv), Undre världen, Slå medvetslös, Tigga, Dölja, Spåkonst, Förföra, Ljuga, Provsmaka, Fly, Förklädnad, Allmänkunskap, Imitera röster' },
  { id: 'fingerkonstnar', sv: 'Fingerkonstnär', name: 'Conjurer', family: 'bard', source: 'TL', ref: 'TL 214', requires: { SMI: 16, KAR: 14 }, sim: 'bard', inherits: 'bard',
    ability: 'Bard ability, plus up to five minimagic tricks from a list (1 PSY each).', weapons: 1, speak: 1, read: 1, craft: 'any',
    list: 'Administration, Avväpna, Dolk, Dra vapen, Geografi, Gyckelkonster, Hantera fällor, Hasardspel, Knopar, Låsdyrkning, Läppläsning, Muta, Simma, Skådespeleri, Teckenspråk (tjuv), Trästav, Undre världen, Änterhake, Dölja, Spåkonst, Ljuga, Provsmaka, Fly, Utbrytarkonst, Fingerfärdighet, Häleri' },
  { id: 'gycklare', sv: 'Gycklare', name: 'Jester', family: 'bard', source: 'TL', ref: 'TL 262', requires: { SMI: 14, KAR: 16 }, sim: 'bard', inherits: 'bard',
    ability: 'Bard ability, plus 1 PSY: a target must roll under PSY or stand amazed for 1 SR (six times between sleeps).', weapons: 1, speak: 2, read: 1, craft: 'any',
    list: 'Administration, Alkemi, Astrologi, Buktala, Dolk, Förfalskning, Geografi, Hasardspel, Heraldik, Historia, Hypnotisera, Kulturkännedom, Låsdyrkning, Läppläsning, Muta, Räkning, Skådespeleri, Spå väder, Teckenspråk (tjuv), Undre världen, Slå medvetslös, Tigga, Dölja, Spåkonst, Förföra, Ljuga, Provsmaka, Fly, Förklädnad, Allmänkunskap, Imitera röster' },
  { id: 'kurtisan', sv: 'Kurtisan', name: 'Courtesan', family: 'bard', source: 'TL', ref: 'TL 308', requires: { SMI: 12, KAR: 14 }, sim: 'bard', inherits: 'bard',
    ability: 'Bard ability, plus 5 PSY and KAR vs PSY: a target is blinded by passion for KAR hours (twice between sleeps).', weapons: 1, speak: 1, read: 1, craft: 'any', instrument: 'any',
    notes: ['Requirement printed as "KARM" (OCR) – read as KAR 14, the bard minimum.'],
    list: 'Administration, Akrobatik, Dans, Djurträning, Dolk, Geografi, Hasardspel, Hypnotisera, Gyckelkonster, Knopar, Kulturkännedom, Massage, Muta, Skådespeleri, Spåkonst, Teckenspråk (tjuv), Undre världen, Dölja, Förföra, Ljuga, Provsmaka, Fingerfärdighet' },
  { id: 'spelare', sv: 'Spelare', name: 'Gambler', family: 'bard', source: 'TL', ref: 'TL 352', requires: { SMI: 14, KAR: 14, INT: 12 }, sim: 'bard', inherits: 'bard',
    ability: 'Bard ability, plus PSY for +1 CL each (max +3) in gambling, board games or Bluffa, twice between sleeps.', weapons: 1, speak: 1, read: 1, craft: 'any',
    list: 'Administration, Avväpna, Dolk, Geografi, Förfalskning, Hasardspel, Heraldik, Historia, Hypnotisera, Kulturkännedom, Låsdyrkning, Läppläsning, Muta, Schack & brädspel, Skådespeleri, Teckenspråk (tjuv), Undre världen, Slå medvetslös, Dölja, Ljuga, Provsmaka, Fly, Skugga, Fingerfärdighet, Häleri' },

  // ----- TL assassins (TL 437–650) -----
  { id: 'kunskapare', sv: 'Kunskapare', name: 'Infiltrator', family: 'assassin', source: 'TL', ref: 'TL 437', requires: { SMI: 14, INT: 12, PSY: 12, KAR: 12 }, sim: 'assassin', inherits: 'lonnmordare',
    ability: 'Assassin ability and the bard ability.', weapons: 'any', speak: 2, read: 1, craft: 'any', instrument: 'any',
    list: 'Administration, Akrobatik, Avväpna, Dans, Dolk, Dra vapen, Förfalskning, Geografi, Hantera fällor, Hasardspel, Historia, Heraldik, Knopar, Kulturkännedom, Låsdyrkning, Läppläsning, Muta, Orientering, Schack & brädspel, Simma, Skådespeleri, Språkkunskap, Stavhopp, Stridskonster, Teckenspråk, Två vapen, Trästav, Undre världen, Änterhake, Överlevnad, Anfall bakifrån, Fallteknik, Kamouflage, Slå medvetslös, Strid i mörker, Dölja, Tortyr, Förhöra, Förföra, Ljuga, Provsmaka, Fly, Skugga, Förklädnad, Utbrytarkonst, Fingerfärdighet, Allmänkunskap, Dubbeltunga' },
  { id: 'giftmastare', sv: 'Giftmästare', name: 'Poisoner', family: 'assassin', source: 'TL', ref: 'TL 484', requires: { SMI: 14, INT: 16, PSY: 12 }, sim: 'assassin', inherits: 'lonnmordare',
    ability: 'Assassin ability, plus improvised poison (INT roll; STY 1T6 + PSY spent, max 6), twice between sleeps.', weapons: 2, speak: 2, read: 1, craft: 'any',
    list: 'Administration, Alkemi, Astrologi, Dolk, Drogkunskap, Geografi, Giftkunskap, Kulturkännedom, Läkekonst, Räkning, Stridskonster, Teckenspråk (lönnmördare), Undre världen, Zoologi, Örtkunskap, Anfall bakifrån, Strid i mörker, Tortyr, Förhöra, Ljuga, Provsmaka, Allmänkunskap, Dubbeltunga' },
  { id: 'kultist', sv: 'Kultist', name: 'Cultist', family: 'assassin', source: 'TL', ref: 'TL 532', requires: { SMI: 14, PSY: 12 }, sim: 'assassin', inherits: 'lonnmordare',
    ability: 'Assassin ability, plus +2 CL in combat and −1 to every KP and SP loss; can’t be persuaded; 35% chance of a divine gift.', weapons: 'any', speak: 2, read: 1,
    list: 'Administration, Avväpna, Bärsärkagång, Dolk, Dra vapen, Geografi, Giftkunskap, Hypnotisera, Knopar, Kulturkännedom, Kunskap om demoner, Kunskap om magi, Låsdyrkning, Simma, Stavhopp, Stridskonster, Teckenspråk (kultist), Trästav, Två vapen, Överlevnad, Anfall bakifrån, Fallteknik, Kamouflage, Slå medvetslös, Strid i mörker, Dölja, Tortyr, Förhöra, Ljuga, Provsmaka, Fly, Skygga, Förklädnad, Utbrytarkonst, Fingerfärdighet, Spela död, Dubbeltunga' },
  { id: 'spion', sv: 'Spion', name: 'Spy', family: 'assassin', source: 'TL', ref: 'TL 584', requires: { SMI: 14, INT: 14, PSY: 14, KAR: 14 }, sim: 'assassin', inherits: 'lonnmordare',
    ability: 'Assassin ability, plus 5 PSY for a piece of information about a person (twice between sleeps).', weapons: 'any', speak: 3, read: 2, craft: 'any', instrument: 'any',
    list: 'Administration, Avväpna, Dans, Dolk, Dra vapen, Drogkunskap, Förfalskning, Geografi, Hantera fällor, Hasardspel, Historia, Heraldik, Knopar, Kulturkännedom, Låsdyrkning, Läppläsning, Muta, Orientering, Schack & brädspel, Simma, Skådespeleri, Språkkunskap, Teckenspråk, Två vapen, Trästav, Undre världen, Överlevnad, Anfall bakifrån, Fallteknik, Kamouflage, Slå medvetslös, Strid i mörker, Dölja, Tortyr, Förhöra, Förföra, Ljuga, Provsmaka, Fly, Skugga, Förklädnad, Utbrytarkonst, Fingerfärdighet, Allmänkunskap, Dubbeltunga' },

  // ----- TL thieves (TL 678–1027) -----
  { id: 'ficktjuv', sv: 'Ficktjuv', name: 'Pickpocket', family: 'thief', source: 'TL', ref: 'TL 678', requires: { SMI: 16 }, sim: 'thief', inherits: 'tjuv',
    ability: 'Thief ability, plus CL in Stjäla föremål never below 5; the risk of witnesses is halved.', weapons: 1, speak: 1, craft: 'any',
    list: 'Administration, Dolk, Dra vapen, Geografi, Hasardspel, Knopar, Kulturkännedom, Låsdyrkning, Muta, Teckenspråk (tjuv), Trästav, Undre världen, Kamouflage, Slå medvetslös, Tigga, Dölja, Ljuga, Provsmaka, Fly, Skugga, Fingerfärdighet, Häleri' },
  { id: 'fixare', sv: 'Fixare', name: 'Fixer', family: 'thief', source: 'TL', ref: 'TL 721', requires: { SMI: 16, INT: 9, KAR: 12 }, sim: 'thief', inherits: 'tjuv',
    ability: 'Thief ability, plus 6 PSY to sense how to arrange a fence, informant, corrupt guard … (once between sleeps).', weapons: 2, speak: 1, read: 1, craft: 'any',
    list: 'Administration, Dolk, Förfalskning, Geografi, Giftkunskap, Hasardspel, Heraldik, Historia, Kulturkännedom, Kunskap om magi, Läppläsning, Muta, Räkning, Schack & brädspel, Simma, Språkkunskap, Teckenspråk (tjuv), Undre världen, Slå medvetslös, Dölja, Förhöra, Förföra, Ljuga, Provsmaka, Fly, Kunskap om takvägar, Allmänkunskap, Häleri' },
  { id: 'gentlemannatjuv', sv: 'Gentlemannatjuv', name: 'Gentleman thief', family: 'thief', source: 'TL', ref: 'TL 764', requires: { SMI: 16, KAR: 14 }, sim: 'thief', inherits: 'tjuv',
    ability: 'Thief ability, plus 3 PSY turns a fumble into a plain failure (twice between sleeps).', weapons: 2, speak: 3, read: 2, instrument: 'any',
    list: 'Administration, Akrobatik, Avväpna, Dans, Djurträning, Dolk, Dra vapen, Geografi, Hantera fällor, Hasardspel, Heraldik, Historia, Knopar, Kulturkännedom, Kunskap om magi, Låsdyrkning, Massage, Muta, Målning, Räkning, Schack & brädspel, Simma, Språkkunskap, Stavhopp, Trästav, Två vapen, Undre världen, Änterhake, Fallteknik, Fly, Kamouflage, Slå medvetslös, Strid i mörker, Förhöra, Förföra, Provsmaka, Skugga, Förklädnad, Kunskap om takvägar' },
  { id: 'gillrare', sv: 'Gillrare', name: 'Trapsmith', family: 'thief', source: 'TL', ref: 'TL 809', requires: { SMI: 16, INT: 16 }, sim: 'thief', inherits: 'tjuv',
    ability: 'Thief ability, plus PSY for +1 CL each (max +3) in traps, locks, fine smithing, Finna dolda ting or Knopar (six times between sleeps).', weapons: 2, speak: 1, read: 1, craft: 'any',
    list: 'Administration, Dolk, Geografi, Geologi, Hantera fällor, Knopar, Kulturkännedom, Kunskap om magi, Låsdyrkning, Muta, Orientering, Räkning, Schack & brädspel, Teckenspråk (tjuv), Undre världen, Kamouflage, Dölja, Förhöra, Ljuga, Provsmaka, Fly, Kunskap om takvägar, Utbrytarkonst, Fingerfärdighet, Häleri' },
  { id: 'gravplundrare', sv: 'Gravplundrare', name: 'Grave robber', family: 'thief', source: 'TL', ref: 'TL 847', requires: { SMI: 16, PSY: 12 }, sim: 'thief', inherits: 'tjuv',
    ability: 'Thief ability, plus +5 FYS on every resistance roll against disease.', weapons: 2, speak: 1, read: 1, craft: 'any',
    list: 'Administration, Dolk, Förfalskning, Geografi, Giftkunskap, Hantera fällor, Historia, Heraldik, Knopar, Kulturkännedom, Kunskap om odöda, Låsdyrkning, Muta, Orientering, Räkning, Teckenspråk (tjuv), Undre världen, Trästav, Kamouflage, Slå medvetslös, Strid i mörker, Ljuga, Provsmaka, Fly, Häleri' },
  { id: 'hantlangare', sv: 'Hantlangare', name: 'Enforcer', family: 'thief', source: 'TL', ref: 'TL 880', requires: { STY: 14, SMI: 16 }, sim: 'thief', inherits: 'tjuv',
    ability: 'Thief ability and the warrior ability (+5 initiative).', weapons: 3, speak: 1, craft: 'any',
    list: 'Administration, Avväpna, Dolk, Dra vapen, Bärsärkagång, Geografi, Hasardspel, Knopar, Kulturkännedom, Muta, Simma, Stavhopp, Teckenspråk (tjuv), Trästav, Två vapen, Undre världen, Anfall bakifrån, Fallteknik, Kamouflage, Slå medvetslös, Strid i mörker, Tortyr, Förhöra, Ljuga, Provsmaka, Fly, Kunskap om takvägar, Skugga, Häleri' },
  { id: 'stratrovare', sv: 'Stråtrövare', name: 'Highwayman', family: 'thief', source: 'TL', ref: 'TL 913', requires: { FYS: 12, SMI: 16 }, sim: 'thief', inherits: 'tjuv',
    ability: 'Thief ability, plus always CL 10 in survival in forests and +1 CL in Gömma sig, Orientering, Kamouflage, Smyga and Spåra in forests.', weapons: 3, speak: 1, craft: 'any',
    list: 'Djurhelning, Djurträning, Dolk, Geografi, Geologi, Giftkunskap, Hantera fällor, Knopar, Kulturkännedom, Muta, Orientering, Simma, Spå väder, Teckenspråk (jägare), Trästav, Undre världen, Zoologi, Örtkunskap, Överlevnad, Anfall bakifrån, Fallteknik, Kamouflage, Slå medvetslös, Förhöra, Provsmaka, Fly, Ljuga, Skugga' },
  { id: 'tiggare', sv: 'Tiggare', name: 'Beggar', family: 'thief', source: 'TL', ref: 'TL 947', requires: { SMI: 16 }, sim: 'thief', inherits: 'tjuv',
    ability: 'Thief ability, plus feigning misery (PSY vs INT, +2 steps per handicap). Always destitute and owns nothing but rags, a staff and a bowl.', weapons: 1, speak: 1,
    list: 'Administration, Dolk, Dra vapen, Geografi, Hasardspel, Knopar, Kulturkännedom, Låsdyrkning, Läppläsning, Muta, Spå väder, Spåkonst, Teckenspråk (Tiggare), Trästav, Undre världen, Kamouflage, Slå medvetslös, Tigga, Dölja, Ljuga, Provsmaka, Fly, Skugga, Fingerfärdighet, Häleri' },
];

export const CPROFESSIONS: CProfession[] = SPECS.map(build);
const BY_ID = new Map(CPROFESSIONS.map((p) => [p.id, p]));

export function cprofession(id: string): CProfession {
  const p = BY_ID.get(id);
  if (!p) throw new Error(`Unknown profession "${id}"`);
  return p;
}

export const FAMILY_NAMES: Record<Family, string> = {
  warrior: 'Warriors (krigaryrken)',
  eastern: 'Eastern warriors (österländska yrken)',
  mage: 'Magicians (magikeryrken)',
  bard: 'Bards (bardyrken)',
  assassin: 'Assassins (lönnmördaryrken)',
  thief: 'Thieves (tjuvyrken)',
  other: 'Other professions',
};

/** Does a skill's "Yrken" token list name this profession (directly, by family or by its parent)? */
function namedBy(tokens: string[] | undefined, p: CProfession): boolean {
  if (!tokens) return false;
  for (const t of tokens) {
    if (t === '@all') return true;
    if (t === `@${p.family}` && p.family !== 'eastern') return true;
    if (t === p.id) return true;
    // MH professions have "the same skills as the magician".
    if (p.source === 'MH' && t === p.inherits) return true;
  }
  return false;
}

/** The secondary skills (by id) that may be profession skills for the profession (and a bastard's second profession). */
export function professionSkillIds(p: CProfession, second?: CProfession): Set<string> {
  const out = new Set<string>();
  const add = (q: CProfession) => {
    q.skills.forEach((s) => out.add(s));
    if (q.source === 'MH' && q.inherits) BY_ID.get(q.inherits)!.skills.forEach((s) => out.add(s));
    for (const s of CSKILLS) if (s.kind === 'secondary' && namedBy(s.alsoFor, q)) out.add(s.id);
  };
  add(p);
  if (second) add(second);
  out.delete('stridskonster');
  return out;
}

/** Soldier ranks (KH 289). */
export const SOLDIER_RANKS = [
  { id: 'private', sv: 'Menig', name: 'Private', bp: 0 },
  { id: 'sergeant', sv: 'Sergeant', name: 'Sergeant', bp: 10 },
  { id: 'captain', sv: 'Kapten', name: 'Captain', bp: 20 },
  { id: 'colonel', sv: 'Överste', name: 'Colonel', bp: 30 },
];
