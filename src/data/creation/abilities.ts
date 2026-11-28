/**
 * Special abilities (Särskilda förmågor) – docs/character-creation-rules.md §5.
 * Basic table I 1361–1403, KH 479–531, MH 487–540, TL family replacements TL 396, 639, 1028.
 */
import type { Attribute, SpecialAbility } from '../../engine/types';
import type { AbilityTable } from './professions';

/** What a result does to the character sheet. Anything not listed here is recorded as text only. */
export type AbilityEffect =
  | { t: 'skill'; skill: string; fv: number } // +FV in a named skill (may be a secondary skill: known but not raisable)
  | { t: 'setSkill'; skill: string; fv: number } // FV x in a skill (e.g. Matlagning 10)
  | { t: 'choose'; filter: ChooseFilter; fv: number; count?: number; raiseLimit?: boolean }
  | { t: 'hobbyist' } // FV 3 in a secondary skill that can be learned from the start
  | { t: 'extraProfSkills'; n: number }
  | { t: 'attrChoice' } // +1 on three attributes or +2 on one
  | { t: 'attr'; attr: Attribute; n: number }
  | { t: 'handed'; v: 'dubbelhant' | 'ambidextrous' }
  | { t: 'kpx' }
  | { t: 'spx' }
  | { t: 'cheapSecondary' }
  | { t: 'halfCost'; scope: 'one' | 'weapons' }
  | { t: 'absolutePitch' }
  | { t: 'language'; fv: number }
  | { t: 'minimagi'; n: number }
  | { t: 'wildMagic' }
  | { t: 'sim'; ability: SpecialAbility }
  | { t: 'shapechanger'; animals: string[] }
  | { t: 'note'; prompt: string }; // free-text choice (Baneman race, Kluven personlighet profession)

export type ChooseFilter = 'secondary' | 'any' | 'weapon' | 'knowledge' | 'mageSkill' | 'school' | 'spell' | 'instrumentOrSing';

export interface AbilityResult {
  min: number;
  max: number;
  sv: string;
  name: string;
  text: string;
  effects: AbilityEffect[];
}

const R = (min: number, max: number, sv: string, name: string, text: string, ...effects: AbilityEffect[]): AbilityResult => ({ min, max, sv, name, text, effects });

const SHAPES_BASIC = ['wolf', 'bear', 'hawk', 'deer', 'swan', 'cat'];
const SHAPES_KH = ['wolf', 'bear', 'lion', 'wolverine', 'eagle', 'tiger'];

export const BASIC: AbilityResult[] = [
  R(3, 4, 'Valfri sekundär färdighet', 'Any secondary skill', '+1 FV in a secondary skill of your choice (not forbidden skills).', { t: 'choose', filter: 'secondary', fv: 1 }),
  R(5, 6, 'Sjöfararbakgrund', 'Seafaring background', '+2 FV in Sjökunnighet and Navigation.', { t: 'skill', skill: 'sjokunnighet', fv: 2 }, { t: 'skill', skill: 'navigation', fv: 2 }),
  R(7, 8, 'Starka vrister', 'Strong ankles', '+3 FV in Hoppa.', { t: 'skill', skill: 'hoppa', fv: 3 }),
  R(9, 10, 'Bråkig uppväxt', 'Rough upbringing', '+3 FV in Slagsmål.', { t: 'skill', skill: 'slagsmal', fv: 3 }),
  R(11, 12, 'Hantverkarbakgrund', 'Craftsman background', '+3 FV in a craft of your choice.', { t: 'choose', filter: 'any', fv: 3 }),
  R(13, 14, 'Smidig kropp', 'Supple body', '+3 FV in Akrobatik.', { t: 'skill', skill: 'akrobatik', fv: 3 }),
  R(15, 16, 'Köpmannabakgrund', 'Merchant background', '+3 FV in Värdera.', { t: 'skill', skill: 'vardera', fv: 3 }),
  R(17, 18, 'God koordinationsförmåga', 'Good coordination', '+3 FV in Två vapen.', { t: 'note', prompt: '+3 FV in a Two weapons combination' }),
  R(19, 20, 'Hobbyist', 'Hobbyist', 'FV 3 in a secondary skill of your choice that you may learn from the start (not forbidden skills).', { t: 'hobbyist' }),
  R(21, 22, 'Starka nypor', 'Strong grip', 'Always +3 CL in Klättra.'),
  R(23, 24, 'Mottagligt medium', 'Receptive medium', 'Always +5 CL in Magisk kanalisering as the passive party.'),
  R(25, 26, 'Hängiven student', 'Devoted student', '+2 to any FV; any limit on that FV is also raised by 2 (not forbidden skills).', { t: 'choose', filter: 'any', fv: 2, raiseLimit: true }),
  R(27, 28, 'Övertygande tonfall', 'Convincing tone', 'Always +3 CL in Övertala and Muta.'),
  R(29, 30, 'Sjätte sinne', 'Sixth sense', '+1 FV in Upptäcka fara and Finna dolda ting.', { t: 'skill', skill: 'upptackaFara', fv: 1 }, { t: 'skill', skill: 'finnaDoldaTing', fv: 1 }),
  R(31, 32, 'Stirrande blick', 'Staring eyes', 'Always +5 CL in Hypnotisera.'),
  R(33, 34, 'Magikänsla', 'Sense for magic', 'Always +5 CL in Känna magi.'),
  R(35, 36, 'Gott språksinne', 'Gift for languages', 'FV 20 (B5) in speaking and reading/writing a language of your choice.', { t: 'language', fv: 20 }),
  R(37, 38, 'Stort kunskapsområde', 'Wide knowledge', 'Two more secondary skills of your choice as profession skills.', { t: 'extraProfSkills', n: 2 }),
  R(39, 40, 'God bågskytt', 'Good archer', 'All ranges of all projectile weapons +25%.', { t: 'sim', ability: 'goodArcher' }),
  R(41, 42, 'Absolut gehör', 'Perfect pitch', 'Base cost for Spela instrument and Sjunga is always 1.', { t: 'absolutePitch' }),
  R(43, 44, 'Precisionssinne', 'Precision', '+1 CL with all weapon skills.', { t: 'sim', ability: 'precision' }),
  R(45, 46, 'Dubbelhänt', 'Either-handed', 'See Handedness.', { t: 'handed', v: 'dubbelhant' }),
  R(47, 48, 'God tidskänsla', 'Sense of time', 'Always knows the time within 10 minutes.'),
  R(49, 51, 'Absolut ögonmått', 'Perfect eye', 'Judges distances within 5%.'),
  R(52, 54, 'Mycket uppmärksam', 'Very observant', 'Always +2 CL in Finna dolda ting and Upptäcka fara.'),
  R(55, 55, 'Blixtrande reflexer', 'Lightning reflexes', '+3 on every initiative roll.', { t: 'sim', ability: 'lightningReflexes' }),
  R(56, 56, 'Bärsärk', 'Berserker', '+5 FV in Bärsärkagång.', { t: 'skill', skill: 'barsarkagang', fv: 5 }),
  R(57, 57, 'Gott balanssinne', 'Good balance', '+5 SMI for balance and landing on your feet.'),
  R(58, 58, 'Hästarnas herre', 'Master of horses', '+10 FV in Rida; never thrown from a horse.', { t: 'skill', skill: 'rida', fv: 10 }),
  R(59, 59, 'Ambidextriös', 'Ambidextrous', 'See Handedness.', { t: 'handed', v: 'ambidextrous' }),
  R(60, 60, 'Djurvän', 'Friend of animals', 'Ordinary animals never attack you.'),
  R(61, 61, 'Turgubbe', 'Lucky', 'Spend 1 PSY for +1 CL (once per roll).'),
  R(62, 62, 'Magisk empati', 'Magical empathy', 'Identify the spells in a magic item if your PSY overcomes its effect grades.'),
  R(63, 63, 'Gudarnas gunstling', 'Favoured by the gods', 'When KP reach zero, 25% chance your god restores all KP.'),
  R(64, 64, 'Lättlärd', 'Quick learner', 'Base cost of secondary skills is 4.', { t: 'cheapSecondary' }),
  R(65, 65, 'Extremt smärttålig', 'Extremely tough', 'Total KP ×1.5 (also the locations).', { t: 'kpx' }, { t: 'sim', ability: 'tough' }),
  R(66, 66, 'Snabbslående', 'Quick striker', 'Always strikes first in each SR.', { t: 'sim', ability: 'quickStriker' }),
  R(67, 67, 'Baneman', 'Bane', '+5 CL on every attack against a sworn race or people.', { t: 'note', prompt: 'Sworn enemy (race or people)' }),
  R(68, 68, 'God kroppskontroll', 'Body control', 'Normal FYS roll: +5 STY and STY skills for 3 SR, twice a day.'),
  R(69, 69, 'Järnnäve', 'Iron fist', 'Always maximum damage unarmed.'),
  R(70, 70, 'Extremt orädd', 'Fearless', '−5 on every fear-table roll.'),
  R(71, 71, 'Orubblig vilja', 'Unshakeable will', '+5 PSY in PSY vs PSY resistance rolls.'),
  R(72, 72, 'Härdig mot element', 'Hardened to the elements', '+5 FYS on resistance rolls against fire, cold, water, wind.'),
  R(73, 73, 'Gott läkekött', 'Quick healer', 'KP lost to violence or elemental spells heal twice as fast.'),
  R(74, 74, 'God mental kontroll', 'Mental control', 'Regain spell PSY in half the time (non-magicians: as 73).'),
  R(75, 75, 'Naturlig färdighet med vapen', 'Natural with a weapon', '+5 FV in a weapon skill of your choice.', { t: 'choose', filter: 'weapon', fv: 5 }),
  R(76, 76, 'Kluven personlighet', 'Split personality', 'Also the profession ability of any other profession.', { t: 'note', prompt: 'Second profession ability' }),
  R(77, 77, 'God känsla för yrket', 'Feel for the profession', 'The cost of one spell or profession skill is always halved (round up).', { t: 'halfCost', scope: 'one' }),
  R(78, 78, 'Hamnbytare', 'Shapechanger', 'Can turn into an animal (1T6): wolf, bear, hawk, deer, swan, cat.', { t: 'shapechanger', animals: SHAPES_BASIC }),
  R(79, 79, 'Snabb uppfattningsförmåga', 'Quick perception', '+5 CL on melee parries; can parry projectiles you see coming.', { t: 'sim', ability: 'quickPerception' }),
  R(80, 80, 'God PSY-potential', 'PSY potential', '−5 on rolls to raise PSY.'),
  R(81, 999, 'Höjd grundegenskap', 'Raised attribute', '+1 on three different attributes or +2 on one.', { t: 'attrChoice' }),
];

export const KH: AbilityResult[] = [
  BASIC[0], BASIC[1], BASIC[2], BASIC[3],
  R(11, 12, 'Smedsson', 'Smith’s son', '+3 FV in Smide (a craft).', { t: 'skill', skill: 'craft:Smide', fv: 3 }),
  BASIC[5],
  R(15, 16, 'Spejare', 'Scout', '+3 FV in Orientering.', { t: 'skill', skill: 'orientering', fv: 3 }),
  BASIC[7],
  R(19, 20, 'Soldatbakgrund', 'Soldier background', '+3 FV in Taktik and Strategi.', { t: 'skill', skill: 'taktik', fv: 3 }, { t: 'skill', skill: 'strategi', fv: 3 }),
  BASIC[9],
  R(23, 24, 'Hästkännare', 'Horse expert', 'Always picks the best horse of a herd.'),
  R(25, 26, 'Gott immunförsvar', 'Strong immune system', 'FYS counts double against disease.'),
  R(27, 28, 'Naturlig ledare', 'Natural leader', '+2 KAR and +5 morale for troops you lead.', { t: 'attr', attr: 'KAR', n: 2 }),
  BASIC[13],
  R(31, 32, 'Nattsyn', 'Night vision', 'Sees unhindered by star- and moonlight; no combat penalties at night (not in pitch darkness).', { t: 'sim', ability: 'nightVision' }),
  R(33, 34, 'Dra snabbt', 'Fast draw', '+3 FV in Dra vapen.', { t: 'skill', skill: 'draVapen', fv: 3 }),
  BASIC[16], BASIC[17], BASIC[18],
  R(41, 42, 'Gifttålig', 'Poison resistant', 'FYS counts double against poison.'),
  R(43, 44, 'Snabbfotad', 'Fleet-footed', 'Movement can be doubled for up to 10 SR in a row.'),
  R(45, 46, 'Precisionssinne', 'Precision', '+1 CL with all weapon skills.', { t: 'sim', ability: 'precision' }),
  R(47, 48, 'Dubbelhänt', 'Either-handed', 'See Handedness.', { t: 'handed', v: 'dubbelhant' }),
  R(49, 50, 'God tidskänsla', 'Sense of time', 'Always knows the time within 10 minutes.'),
  R(51, 52, 'Mycket uppmärksam', 'Very observant', 'Always +2 CL in Finna dolda ting and Upptäcka fara.'),
  R(53, 54, 'Blixtrande reflexer', 'Lightning reflexes', '+3 on every initiative roll.', { t: 'sim', ability: 'lightningReflexes' }),
  R(55, 56, 'Bärsärk', 'Berserker', '+5 FV in Bärsärkagång.', { t: 'skill', skill: 'barsarkagang', fv: 5 }),
  BASIC[27], BASIC[28], BASIC[29], BASIC[30],
  R(61, 61, 'Tur', 'Luck', 'Spend 1 PSY for +1 CL (once per roll).'),
  R(62, 62, 'Kattfotad', 'Cat-footed', 'Always lands on your feet, loses no action from falls, half fall damage.'),
  BASIC[33],
  R(64, 64, 'Smärttålig', 'Pain tolerant', 'Total SP ×1.5 (also the locations).', { t: 'spx' }, { t: 'sim', ability: 'painTolerant' }),
  R(65, 65, 'Stryktålig', 'Tough', 'Total KP ×1.5 (also the locations).', { t: 'kpx' }, { t: 'sim', ability: 'tough' }),
  BASIC[36], BASIC[37], BASIC[38], BASIC[39], BASIC[40],
  R(71, 71, 'Extremt god nattsyn', 'Superb night vision', 'Fights unhindered in complete darkness.', { t: 'sim', ability: 'nightVision' }),
  BASIC[42], BASIC[43],
  R(74, 74, 'Finna blotta', 'Find the gap', 'Opponents’ armour absorbs 3 less KP (never below 0).', { t: 'sim', ability: 'findOpening' }),
  R(75, 75, 'Extrem empati', 'Extreme empathy', '+10 FV in Rida, Slåss till häst and Strid i luften.', { t: 'skill', skill: 'rida', fv: 10 }, { t: 'skill', skill: 'slassTillHast', fv: 10 }, { t: 'skill', skill: 'stridILuften', fv: 10 }),
  BASIC[46],
  R(77, 77, 'God känsla för yrket', 'Feel for the profession', 'Learning weapon skills costs half (round up, after multiplying).', { t: 'halfCost', scope: 'weapons' }),
  R(78, 78, 'Hamnbytare', 'Shapechanger', 'Can turn into an animal (1T6): wolf, bear, lion, wolverine, eagle, tiger.', { t: 'shapechanger', animals: SHAPES_KH }),
  BASIC[49],
  R(80, 80, 'Extremt snabb', 'Extremely fast', 'One extra action every SR.', { t: 'sim', ability: 'extremelyFast' }),
  BASIC[51],
];

export const MH: AbilityResult[] = [
  BASIC[0], BASIC[1],
  R(7, 8, 'Kock', 'Cook', 'FV 10 in Matlagning.', { t: 'setSkill', skill: 'matlagning', fv: 10 }),
  R(9, 10, 'Född bokmal', 'Born bookworm', '+3 FV in Läsa/Skriva.', { t: 'note', prompt: '+3 FV in reading/writing (which language?)' }),
  BASIC[4], BASIC[5], BASIC[6],
  R(17, 18, 'Kunnig', 'Knowledgeable', '+3 FV in a knowledge skill of your choice.', { t: 'choose', filter: 'knowledge', fv: 3 }),
  R(19, 20, 'Hobbymänniska', 'Hobbyist', 'FV 3 in a secondary skill of your choice that you may learn from the start.', { t: 'hobbyist' }),
  BASIC[9], BASIC[10], BASIC[11],
  R(27, 28, 'Magikerbakgrund', 'Magician background', '+3 FV in a magician skill (not spells or schools).', { t: 'choose', filter: 'mageSkill', fv: 3 }),
  BASIC[13],
  R(31, 32, 'Född hypnotisör', 'Born hypnotist', '+5 CL in Hypnotisera.'),
  R(33, 34, 'Magikänsla', 'Sense for magic', '+5 CL in Känna magi.'),
  BASIC[16], BASIC[17],
  R(39, 40, 'Lätt att lära magi', 'Easy to learn magic', '+1 FV in three spells of your choice.', { t: 'choose', filter: 'spell', fv: 1, count: 3 }),
  BASIC[19], BASIC[20],
  R(45, 46, 'Alvvän', 'Elf friend', '+5 FV in speaking Alviska.', { t: 'skill', skill: 'speak:Alviska', fv: 5 }),
  BASIC[22], BASIC[23], BASIC[24], BASIC[25],
  R(56, 56, 'Demonsläkt', 'Demon blood', 'Speaks a demon language at FV 12.', { t: 'setSkill', skill: 'speak:Demonspråk', fv: 12 }),
  BASIC[27], BASIC[28],
  R(59, 59, 'Lätt för improviserad magi', 'Talent for improvised magic', '+3 FV in Improviserad magi.', { t: 'skill', skill: 'improviseradMagi', fv: 3 }),
  BASIC[30],
  R(61, 61, 'Tur', 'Luck', 'Spend 1 PSY for +1 CL (once per roll).'),
  BASIC[32], BASIC[33], BASIC[34],
  R(65, 65, 'Eldfödd', 'Fireborn', 'Protected from normal fire for 2T6 SR.'),
  R(66, 66, 'Tusen och en natt', 'Thousand and one nights', 'Owns a flying carpet.'),
  R(67, 67, 'Minimagi', 'Minimagic', 'Knows 10 minimagic spells for free.', { t: 'minimagi', n: 10 }),
  R(68, 68, 'Hög PSY', 'High PSY', '+1 PSY.', { t: 'attr', attr: 'PSY', n: 1 }),
  R(69, 69, 'Hög INT', 'High INT', '+1 INT.', { t: 'attr', attr: 'INT', n: 1 }),
  BASIC[40], BASIC[41], BASIC[42], BASIC[43],
  R(74, 74, 'God mental kontroll', 'Mental control', 'Regain spell PSY twice as fast.'),
  R(75, 75, 'Magikerämne', 'Born to study magic', '+3 FV in a magic school of your choice.', { t: 'choose', filter: 'school', fv: 3 }),
  R(76, 76, 'Kluven personlighet', 'Split personality', 'Also the profession ability of any other profession, even a non-magician one.', { t: 'note', prompt: 'Second profession ability' }),
  R(77, 77, 'God känsla för yrket', 'Feel for the profession', 'The cost of one profession skill is always halved (round up).', { t: 'halfCost', scope: 'one' }),
  R(78, 78, 'Hamnbytare', 'Shapechanger', 'Can turn into an animal (1T6): wolf, bear, lion, wolverine, eagle, tiger.', { t: 'shapechanger', animals: SHAPES_KH }),
  R(79, 79, 'Född till magiker', 'Born magician', '+5 FV in a magic school and +3 FV in three spells of that school.', { t: 'choose', filter: 'school', fv: 5 }, { t: 'choose', filter: 'spell', fv: 3, count: 3 }),
  BASIC[50],
  R(81, 999, 'Vild magi', 'Wild magic', 'Born with wild magic: 1T3 wild magical abilities for free.', { t: 'wildMagic' }),
];

const TL_COMMON = {
  bigCity: R(5, 6, 'Storstadsbakgrund', 'City background', '+2 FV in Stadskunskap and Bluffa.', { t: 'skill', skill: 'stadskunskap', fv: 2 }, { t: 'skill', skill: 'bluffa', fv: 2 }),
  thiefBg: R(11, 12, 'Tjuvbakgrund', 'Thief background', '+3 FV in Undre världen.', { t: 'skill', skill: 'undreVarlden', fv: 3 }),
  night: R(31, 32, 'Nattsyn', 'Night vision', 'Sees unhindered by star- or moonlight; no combat penalties at night. Not in pitch darkness.', { t: 'sim', ability: 'nightVision' }),
  draw: R(33, 34, 'Dra snabbt', 'Fast draw', '+3 FV in Dra vapen.', { t: 'skill', skill: 'draVapen', fv: 3 }),
  dagger: R(39, 40, 'Dolkmästare', 'Dagger master', '+3 FV in Dolk.', { t: 'skill', skill: 'weapon:dagger', fv: 3 }),
  poison: R(41, 42, 'Gifttålig', 'Poison resistant', 'Double FYS against poison.'),
};

const TL_BARD: AbilityResult[] = [
  TL_COMMON.bigCity,
  R(7, 8, 'Vän stämma', 'Sweet voice', '+3 FV in Sjunga.', { t: 'skill', skill: 'sjunga', fv: 3 }),
  R(13, 14, 'Silvertunga', 'Silver tongue', '+3 FV in Övertala.', { t: 'skill', skill: 'overtala', fv: 3 }),
  R(17, 18, 'Ormtunga', 'Snake tongue', '+2 FV in Bluffa and Ljuga.', { t: 'skill', skill: 'bluffa', fv: 2 }, { t: 'skill', skill: 'ljuga', fv: 2 }),
  R(21, 22, 'Vackert ansikte', 'Beautiful face', '+3 FV in Förföra.', { t: 'skill', skill: 'forfora', fv: 3 }),
  R(31, 32, 'Absolut gehör', 'Perfect pitch', '+5 FV in an instrument or Sjunga; never plays or sings out of tune.', { t: 'choose', filter: 'instrumentOrSing', fv: 5 }),
  R(68, 68, 'Tur i spel', 'Lucky gambler', 'Always +1T6 CL when gambling or betting.'),
  R(69, 69, 'God kroppskontroll', 'Body control', '+3 FV in Förföra and Massage.', { t: 'skill', skill: 'forfora', fv: 3 }, { t: 'skill', skill: 'massage', fv: 3 }),
];
const TL_ASSASSIN: AbilityResult[] = [
  TL_COMMON.bigCity,
  TL_COMMON.thiefBg,
  R(15, 16, 'Kampsportsbakgrund', 'Martial-arts background', '+3 FV in Stridskonster.', { t: 'skill', skill: 'stridskonster', fv: 3 }),
  R(23, 24, 'Tyst smygare', 'Silent sneak', '+2 FV in Smyga and Smyga osedd.', { t: 'skill', skill: 'smyga', fv: 2 }, { t: 'skill', skill: 'smygaOsedd', fv: 2 }),
  TL_COMMON.night,
  TL_COMMON.draw,
  TL_COMMON.dagger,
  TL_COMMON.poison,
  R(62, 62, 'Skendöd', 'Feign death', 'Can sink into a death-like trance for up to FYS hours, once a week.'),
];
const TL_THIEF: AbilityResult[] = [
  TL_COMMON.bigCity,
  TL_COMMON.thiefBg,
  R(21, 22, 'Flinka fingrar', 'Nimble fingers', '+3 FV in Stjäla föremål.', { t: 'skill', skill: 'stjalaForemal', fv: 3 }),
  R(23, 24, 'Kattfot', 'Cat’s paw', '+3 FV in Smyga.', { t: 'skill', skill: 'smyga', fv: 3 }),
  TL_COMMON.night,
  TL_COMMON.draw,
  R(35, 36, 'Vardagligt utseende', 'Everyday face', 'Witnesses must roll under half their INT to describe you.'),
  TL_COMMON.dagger,
  TL_COMMON.poison,
];

/** The basic table with the TL family's results replacing the ones in the same ranges. */
function withReplacements(repl: AbilityResult[]): AbilityResult[] {
  const out: AbilityResult[] = [];
  for (const r of BASIC) {
    const over = repl.filter((x) => x.min <= r.max && x.max >= r.min);
    if (!over.length) out.push(r);
    else for (const o of over) if (!out.includes(o)) out.push(o);
  }
  return out.sort((a, b) => a.min - b.min);
}

export const ABILITY_TABLES: Record<AbilityTable, { name: string; ref: string; results: AbilityResult[] }> = {
  basic: { name: 'Basic rules', ref: 'I 1361', results: BASIC },
  kh: { name: 'Krigarens Handbok', ref: 'KH 479', results: KH },
  mh: { name: 'Magikerns Handbok', ref: 'MH 487', results: MH },
  tlBard: { name: 'Basic table with the bard results (TL)', ref: 'I 1361, TL 396', results: withReplacements(TL_BARD) },
  tlAssassin: { name: 'Basic table with the assassin results (TL)', ref: 'I 1361, TL 639', results: withReplacements(TL_ASSASSIN) },
  tlThief: { name: 'Basic table with the thief results (TL)', ref: 'I 1361, TL 1028', results: withReplacements(TL_THIEF) },
};

/** Index of the result for a roll total; duplicates move to the next higher result (KH 471, CC-5). */
export function abilityIndexFor(table: AbilityResult[], total: number, taken: number[]): number {
  let i = table.findIndex((r) => total >= r.min && total <= r.max);
  if (i < 0) i = total < table[0].min ? 0 : table.length - 1;
  while (taken.includes(i) && i < table.length - 1) i++;
  return i;
}

/** Results the handbooks only renamed – same effect as a basic result. */
const RENAMED = new Set(['Tur', 'Stryktålig', 'Hobbymänniska', 'Född hypnotisör']);
/** Same name as in the basic table but a different effect in the handbook table. */
const CHANGED = new Set(['God känsla för yrket', 'Hamnbytare', 'Absolut gehör', 'God kroppskontroll']);
const BASIC_NAMES = new Set(BASIC.map((r) => r.sv));

/**
 * Is the result special to the profession's table: new in the handbook table, or changed from the basic rules?
 * Results that only moved to other roll numbers or were renamed don't count.
 */
export function isProfessionSpecial(r: AbilityResult): boolean {
  if (BASIC.includes(r)) return false;
  if (CHANGED.has(r.sv)) return true;
  return !BASIC_NAMES.has(r.sv) && !RENAMED.has(r.sv);
}
