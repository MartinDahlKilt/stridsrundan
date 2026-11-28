/**
 * Every skill of the basic rules and the KH/MH/TL handbooks – docs/character-creation-rules.md §8.
 * Weapon skills, languages, crafts, instruments, magic schools and weapon techniques are generated per instance
 * (see creation/model.ts for the keys).
 */
import type { Attribute } from '../../engine/types';

export interface CSkillDef {
  id: string;
  sv: string;
  name: string;
  /** null: special (mother tongues) or varies. */
  attr: Attribute | null;
  kind: 'primary' | 'secondary';
  /** Category B (I 1791). */
  b?: boolean;
  /** Group heading in the UI. */
  group: 'primary' | 'knowledge' | 'physical' | 'social' | 'combat' | 'magic' | 'craft';
  source: 'I' | 'KH' | 'MH' | 'TL';
  /**
   * Extra professions/families that may take it as a profession skill, from the skill description's "Yrken"
   * (`@warrior`, `@mage`, `@bard`, `@assassin`, `@thief`, `@all` or profession ids).
   */
  alsoFor?: string[];
  /** Aliases used in the profession lists (OCR spellings, other names). */
  aliases?: string[];
  note?: string;
}

const P = (id: string, sv: string, name: string, attr: Attribute | null, group: CSkillDef['group'] = 'primary', extra: Partial<CSkillDef> = {}): CSkillDef => ({
  id, sv, name, attr, kind: 'primary', group, source: 'I', ...extra,
});
const S = (id: string, sv: string, name: string, attr: Attribute | null, group: CSkillDef['group'], extra: Partial<CSkillDef> = {}): CSkillDef => ({
  id, sv, name, attr, kind: 'secondary', group, source: 'I', ...extra,
});
const words = (s: string) => s.split(/\s+/).filter(Boolean);

export const CSKILLS: CSkillDef[] = [
  // Primary skills (I 1896–1915) + TL Smyga osedd.
  P('bluffa', 'Bluffa', 'Bluff', 'KAR', 'primary', { note: 'TL lists it as secondary; kept primary (CC-17).' }),
  P('finnaDoldaTing', 'Finna dolda ting', 'Find hidden things', 'INT'),
  P('forstaHjalpen', 'Första hjälpen', 'First aid', 'INT'),
  P('gommaSig', 'Gömma sig', 'Hide', 'INT'),
  P('hoppa', 'Hoppa', 'Jump', 'SMI'),
  P('klattra', 'Klättra', 'Climb', 'SMI'),
  P('kopsla', 'Köpslå', 'Haggle', 'KAR'),
  P('lyssna', 'Lyssna', 'Listen', 'INT'),
  P('rida', 'Rida', 'Ride', 'SMI'),
  P('sjunga', 'Sjunga', 'Sing', 'KAR'),
  P('slagsmal', 'Slagsmål', 'Brawling', 'STY'),
  P('smyga', 'Smyga', 'Sneak', 'SMI'),
  P('spara', 'Spåra', 'Track', 'INT'),
  P('stjalaForemal', 'Stjäla föremål', 'Steal items', 'SMI'),
  P('upptackaFara', 'Upptäcka fara', 'Spot danger', 'PSY'),
  P('vardera', 'Värdera', 'Appraise', 'INT'),
  P('overtala', 'Övertala', 'Persuade', 'KAR'),
  P('smygaOsedd', 'Smyga osedd', 'Sneak unseen', 'SMI', 'primary', { source: 'TL', note: 'Starts at ⌊(Smyga + Gömma sig)/2⌋ (CC-21).' }),

  // Basic secondary skills (I 1920–1987, 2728–4460).
  S('administration', 'Administration', 'Administration', 'INT', 'knowledge', { b: true }),
  S('akrobatik', 'Akrobatik', 'Acrobatics', 'SMI', 'physical', { b: true }),
  S('alkemi', 'Alkemi', 'Alchemy', 'INT', 'knowledge'),
  S('astrologi', 'Astrologi', 'Astrology', 'INT', 'knowledge'),
  S('avvapna', 'Avväpna', 'Disarm', 'SMI', 'combat'),
  S('buktala', 'Buktala', 'Ventriloquism', 'PSY', 'social'),
  S('barsarkagang', 'Bärsärkagång', 'Berserk', 'PSY', 'combat', { aliases: ['Bärsärkargång'] }),
  S('dans', 'Dans', 'Dance', 'SMI', 'physical'),
  S('djurhelning', 'Djurhelning', 'Animal healing', 'INT', 'knowledge'),
  S('djurtraning', 'Djurträning', 'Animal training', 'PSY', 'social'),
  S('draVapen', 'Dra vapen', 'Draw weapon', 'SMI', 'combat'),
  S('drogkunskap', 'Drogkunskap', 'Drug lore', 'INT', 'knowledge'),
  S('forfalskning', 'Förfalskning', 'Forgery', 'INT', 'craft'),
  S('geografi', 'Geografi', 'Geography', 'INT', 'knowledge', { b: true }),
  S('geologi', 'Geologi', 'Geology', 'INT', 'knowledge', { b: true }),
  S('giftkunskap', 'Giftkunskap', 'Poison lore', 'INT', 'knowledge', { aliases: ['Gifdcunskap'] }),
  S('gyckelkonster', 'Gyckelkonster', 'Juggling and tricks', 'SMI', 'physical', { b: true, aliases: ['Gycklekonster', 'Gyckclkonster'] }),
  S('hanteraFallor', 'Hantera fällor', 'Handle traps', 'SMI', 'craft'),
  S('hasardspel', 'Hasardspel', 'Gambling', 'PSY', 'social'),
  S('heraldik', 'Heraldik', 'Heraldry', 'INT', 'knowledge', { b: true }),
  S('historia', 'Historia', 'History', 'INT', 'knowledge', { b: true }),
  S('hypnotisera', 'Hypnotisera', 'Hypnotise', 'PSY', 'social', { aliases: ['Hypnos'] }),
  S('knopar', 'Knopar', 'Knots', 'SMI', 'craft'),
  S('kulturkannedom', 'Kulturkännedom', 'Cultural knowledge', 'INT', 'knowledge'),
  S('kOmDemoner', 'Kunskap om demoner', 'Demon lore', 'INT', 'knowledge', { b: true, aliases: ['Kännedom om demoner'] }),
  S('kOmMagi', 'Kunskap om magi', 'Magic lore', 'INT', 'knowledge', { b: true, aliases: ['Kännedom om magi'] }),
  S('kOmOdoda', 'Kunskap om odöda', 'Undead lore', 'INT', 'knowledge', { b: true, aliases: ['Kännedom om odöda'] }),
  S('lasdyrkning', 'Låsdyrkning', 'Lock picking', 'SMI', 'craft'),
  S('lakekonst', 'Läkekonst', 'Medicine', 'INT', 'knowledge'),
  S('lappLasning', 'Läppläsning', 'Lip reading', 'INT', 'social'),
  S('magiskKanalisering', 'Magisk kanalisering', 'Magic channelling', 'INT', 'magic'),
  S('massage', 'Massage', 'Massage', 'SMI', 'physical', { alsoFor: words('helare munk krigarmunk') }),
  S('muta', 'Muta', 'Bribe', 'KAR', 'social'),
  S('malning', 'Målning', 'Painting', 'SMI', 'craft'),
  S('navigation', 'Navigation', 'Navigation', 'INT', 'knowledge', { aliases: ['Navigera'] }),
  S('orientering', 'Orientering', 'Orienteering', 'INT', 'knowledge'),
  S('rakning', 'Räkning', 'Arithmetic', 'INT', 'knowledge', { b: true }),
  S('schack', 'Schack & brädspel', 'Chess and board games', 'INT', 'knowledge', { aliases: ['Schack och brädspel', 'Go (Schack & brädspel)', 'Go'] }),
  S('simma', 'Simma', 'Swim', 'SMI', 'physical', { b: true }),
  S('sjokunnighet', 'Sjökunnighet', 'Seamanship', 'INT', 'knowledge'),
  S('skadespeleri', 'Skådespeleri', 'Acting', 'KAR', 'social'),
  S('sprakkunskap', 'Språkkunskap', 'Linguistics', 'INT', 'knowledge', { b: true }),
  S('spaVader', 'Spå väder', 'Weather lore', 'INT', 'knowledge'),
  S('stavhopp', 'Stavhopp', 'Pole vault', 'SMI', 'physical'),
  S('stridskonster', 'Stridskonster', 'Martial arts', 'SMI', 'combat', { aliases: ['Stridskonst', 'en valfri Stridskonst'], note: 'Base cost = the sum of the chosen techniques (I 4005).' }),
  S('teckensprak', 'Teckenspråk', 'Sign language', 'INT', 'social', { aliases: ['Teckenspråk (tjuv)', 'Teckenspråk (lönnmördare)', 'Teckenspråk (tjuv, lönnmördare)', 'Teckenspråk (kultist)', 'Teckenspråk (jägare)', 'Teckenspråk (Tiggare)'] }),
  S('undreVarlden', 'Undre världen', 'Underworld', 'INT', 'social', { b: true }),
  S('zoologi', 'Zoologi', 'Zoology', 'INT', 'knowledge', { b: true }),
  S('anterhake', 'Änterhake', 'Grappling hook', 'SMI', 'physical', { aliases: ['Anterhake', 'Ante rhake'] }),
  S('ortkunskap', 'Örtkunskap', 'Herb lore', 'INT', 'knowledge', { aliases: ['Ortkunskap', 'Örtkunskåp'] }),
  S('overlevnad', 'Överlevnad', 'Survival', 'INT', 'knowledge'),

  // KH (KH 1104–1370).
  S('anfallBakifran', 'Anfall bakifrån', 'Attack from behind', 'SMI', 'combat', { source: 'KH', alsoFor: words('barbar gladiator krigarmunk soldat prisjagare vapenmastare tjuv lonnmordare @assassin stratrovare hantlangare') }),
  S('brottasMedDjur', 'Brottas med djur', 'Wrestle animals', 'STY', 'combat', { source: 'KH', alsoFor: words('barbar gladiator utbygdsjagare') }),
  S('brytaGrepp', 'Bryta grepp', 'Break hold', 'STY', 'combat', { source: 'KH', alsoFor: words('@warrior munk') }),
  S('duellera', 'Duellera', 'Duelling', 'INT', 'combat', { source: 'KH', b: true, alsoFor: words('gladiator paladin riddare sprathok vapenmastare bard lardMan') }),
  S('fallteknik', 'Fallteknik', 'Fall technique', 'SMI', 'combat', { source: 'KH', alsoFor: words('@warrior lonnmordare munk tjuv utbygdsjagare gycklare spion kunskapare kultist gentlemannatjuv stratrovare hantlangare') }),
  S('harskri', 'Härskri', 'War cry', 'KAR', 'combat', { source: 'KH', alsoFor: words('@warrior sjofarare') }),
  S('kamouflage', 'Kamouflage', 'Camouflage', 'SMI', 'physical', { source: 'KH', alsoFor: words('barbar krigarmunk prisjagare soldat lonnmordare tjuv utbygdsjagare spion kunskapare kultist gravplundrare gentlemannatjuv ficktjuv tiggare stratrovare hantlangare gillrare') }),
  S('marschera', 'Marschera', 'March', 'FYS', 'physical', { source: 'KH', alsoFor: words('barbar prisjagare soldat utbygdsjagare') }),
  S('slaMedvetslos', 'Slå medvetslös', 'Knock out', 'STY', 'combat', { source: 'KH', alsoFor: words('@warrior lonnmordare munk sjofarare tjuv utbygdsjagare bedragare spelare spion kunskapare kultist gravplundrare gentlemannatjuv ficktjuv stratrovare hantlangare') }),
  S('slassTillHast', 'Slåss till häst', 'Mounted combat', 'SMI', 'combat', { source: 'KH', b: true, aliases: ['Strid till häst'], alsoFor: words('barbar paladin prisjagare riddare soldat vapenmastare') }),
  S('strategi', 'Strategi', 'Strategy', 'INT', 'knowledge', { source: 'KH', b: true, alsoFor: words('paladin riddare soldat vapenmastare lardMan') }),
  S('stridILuften', 'Strid i luften', 'Aerial combat', 'SMI', 'combat', { source: 'KH', b: true, aliases: ['Slåss i luften'], alsoFor: words('barbar paladin prisjagare riddare soldat vapenmastare') }),
  S('stridIMorker', 'Strid i mörker', 'Fight in darkness', 'PSY', 'combat', { source: 'KH', aliases: ['Stred i mörker'], alsoFor: words('@warrior lonnmordare munk tjuv utbygdsjagare @assassin gravplundrare gentlemannatjuv hantlangare') }),
  S('taktik', 'Taktik', 'Tactics', 'INT', 'knowledge', { source: 'KH', b: true, alsoFor: words('paladin riddare soldat vapenmastare lardMan') }),
  S('vagnsforare', 'Vagnsförare', 'Charioteer', 'SMI', 'physical', { source: 'KH', alsoFor: words('barbar gladiator paladin riddare soldat') }),

  // MH (MH 1665–1883).
  S('improviseradMagi', 'Improviserad magi', 'Improvised magic', 'INT', 'magic', { source: 'MH', b: true, alsoFor: ['@mage'], note: 'Needs the Improvised magic talent (15 BP / 30 EP).' }),
  S('kOmAlkemi', 'Kunskap om alkemi', 'Alchemy lore', 'INT', 'knowledge', { source: 'MH', b: true, alsoFor: ['@mage'] }),
  S('kOmAndeplanet', 'Kunskap om andeplanet', 'Spirit-plane lore', 'INT', 'knowledge', { source: 'MH', b: true, alsoFor: words('andebesvarjare nekromantiker arkemagiker akademiker') }),
  S('kOmAnimalMagnetism', 'Kunskap om animal magnetism', 'Animal-magnetism lore', 'INT', 'knowledge', { source: 'MH', b: true, alsoFor: ['nekromantiker'] }),
  S('kOmOvernaturliga', 'Kunskap om det övernaturliga', 'Supernatural lore', 'INT', 'knowledge', { source: 'MH', b: true, alsoFor: words('andebesvarjare akademiker arkemagiker') }),
  S('kOmSpadom', 'Kunskap om spådom', 'Divination lore', 'INT', 'knowledge', { source: 'MH', b: true, alsoFor: ['@mage'] }),
  S('kOmTeknologi', 'Kunskap om teknologi', 'Technology lore', 'INT', 'knowledge', { source: 'MH', b: true, alsoFor: words('artefaktmagiker akademiker alkemist') }),
  S('magistudier', 'Magistudier', 'Magic studies', 'INT', 'magic', { source: 'MH', alsoFor: ['@mage'] }),
  S('matlagning', 'Matlagning', 'Cooking', 'INT', 'craft', { source: 'MH', alsoFor: ['@all'] }),
  S('minimagi', 'Minimagi', 'Minimagic', 'INT', 'magic', { source: 'MH', alsoFor: ['@mage'] }),
  S('magisktPergament', 'Magiskt pergament', 'Magic parchment', 'INT', 'magic', { source: 'MH', alsoFor: ['@mage'] }),
  S('ritualmagi', 'Ritualmagi', 'Ritual magic', 'INT', 'magic', { source: 'MH', b: true, alsoFor: ['@mage'] }),

  // TL (TL 1353–1830).
  S('allmankunskap', 'Allmänkunskap', 'General knowledge', 'INT', 'knowledge', { source: 'TL', aliases: ['Allmäniojnskap'], alsoFor: words('bard bedragare kunskapare giftmastare spion lonnmordare fixare helare lardMan munk sjofarare riddare') }),
  S('dubbeltunga', 'Dubbeltunga', 'Double tongue', 'INT', 'social', { source: 'TL', alsoFor: ['@assassin'] }),
  S('dolja', 'Dölja', 'Conceal', 'SMI', 'physical', { source: 'TL', alsoFor: words('@bard lonnmordare spion kunskapare kultist tjuv ficktjuv tiggare gillrare') }),
  S('fingerfardighet', 'Fingerfärdighet', 'Sleight of hand', 'SMI', 'physical', { source: 'TL', alsoFor: words('spelare gycklare kurtisan fingerkonstnar lonnmordare kunskapare kultist spion ficktjuv tiggare gillrare sjofarare') }),
  S('fly', 'Fly', 'Escape', 'SMI', 'physical', { source: 'TL', alsoFor: words('bedragare spelare gycklare lonnmordare spion kunskapare kultist @thief krigare utbygdsjagare') }),
  S('forfora', 'Förföra', 'Seduce', 'KAR', 'social', { source: 'TL', alsoFor: words('bard bedragare kurtisan spion kunskapare gentlemannatjuv krigare riddare') }),
  S('forhora', 'Förhöra', 'Interrogate', 'KAR', 'social', { source: 'TL', alsoFor: words('@assassin tjuv gentlemannatjuv stratrovare hantlangare gillrare krigare lardMan sjofarare riddare') }),
  S('forkladnad', 'Förklädnad', 'Disguise', 'INT', 'social', { source: 'TL', alsoFor: words('bard bedragare gycklare lonnmordare kunskapare kultist spion tjuv gentlemannatjuv magiker') }),
  S('haleri', 'Häleri', 'Fencing stolen goods', 'INT', 'social', { source: 'TL', alsoFor: words('spelare fingerkonstnar tjuv ficktjuv fixare gillrare gravplundrare hantlangare tiggare krigare sjofarare') }),
  S('imiteraRoster', 'Imitera röster', 'Imitate voices', 'INT', 'social', { source: 'TL', alsoFor: words('bard bedragare gycklare lonnmordare') }),
  S('kOmTakvagar', 'Kunskap om takvägar', 'Rooftop routes', 'INT', 'knowledge', { source: 'TL', alsoFor: words('tjuv gentlemannatjuv hantlangare gillrare fixare') }),
  S('ljuga', 'Ljuga', 'Lie', 'INT', 'social', { source: 'TL', alsoFor: words('@bard @assassin tjuv ficktjuv fixare gillrare gravplundrare hantlangare stratrovare tiggare lardMan sjofarare') }),
  S('provsmaka', 'Provsmaka', 'Taste and smell', 'INT', 'knowledge', { source: 'TL', alsoFor: ['@all'] }),
  S('skugga', 'Skugga', 'Shadow (tail)', 'SMI', 'physical', { source: 'TL', aliases: ['Skygga'], alsoFor: words('spelare gycklare lonnmordare kunskapare kultist spion tjuv gentlemannatjuv ficktjuv tiggare stratrovare hantlangare krigare utbygdsjagare') }),
  S('spelaDod', 'Spela död', 'Play dead', 'PSY', 'physical', { source: 'TL', alsoFor: words('lonnmordare kultist') }),
  S('spakonst', 'Spåkonst', 'Fortune telling', 'PSY', 'social', { source: 'TL', alsoFor: words('bard bedragare gycklare kurtisan fingerkonstnar magiker munk sjofarare') }),
  S('tigga', 'Tigga', 'Beg', 'PSY', 'social', { source: 'TL', alsoFor: words('bedragare ficktjuv tiggare') }),
  S('tortyr', 'Tortyr', 'Torture', 'INT', 'social', { source: 'TL', alsoFor: words('@assassin tjuv hantlangare krigare lardMan magiker') }),
  S('utbrytarkonst', 'Utbrytarkonst', 'Escapology', 'SMI', 'physical', { source: 'TL', alsoFor: words('bard fingerkonstnar gycklare lonnmordare kunskapare kultist spion gillrare krigare') }),
  S('stadskunskap', 'Stadskunskap', 'City lore', 'INT', 'knowledge', { source: 'TL', note: 'Only mentioned by special abilities; not described (CC-18).' }),

  // Eastern lists (KH 6640–6760) – undescribed (CC-18).
  S('baraRustning', 'Bära rustning', 'Wear armour', 'SMI', 'combat', { source: 'KH', note: 'Never described (CC-18).' }),
  S('ledarskap', 'Ledarskap', 'Leadership', 'KAR', 'social', { source: 'KH', note: 'Never described (CC-18).' }),
  S('ninjavapen', 'Ninjavapen', 'Ninja weapons', 'SMI', 'combat', { source: 'KH', note: 'A weapon skill covering the ninja weapons (KH 6982).' }),
];

export const CSKILL_BY_ID = new Map(CSKILLS.map((s) => [s.id, s]));

export function cskill(id: string): CSkillDef {
  const s = CSKILL_BY_ID.get(id);
  if (!s) throw new Error(`Unknown skill "${id}"`);
  return s;
}

/** Normalise a Swedish skill name for lookups in the profession lists. */
export const normName = (s: string) =>
  s
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^(en|ett|maximalt (en|ett) )?valfri(tt)? /, '')
    .trim();

const BY_NAME = new Map<string, string>();
for (const s of CSKILLS) for (const n of [s.sv, ...(s.aliases ?? [])]) BY_NAME.set(normName(n), s.id);

export function skillIdByName(sv: string): string | undefined {
  return BY_NAME.get(normName(sv));
}

/** Weapon techniques taught by weapon academies (KH 2921–2950). `sim` = the simulator's technique id. */
export const WEAPON_TECHNIQUES: { id: string; sv: string; name: string; attr: Attribute; cost: number; sim?: string }[] = [
  { id: 'anfallBakifran', sv: 'Anfall bakifrån', name: 'Slip behind', attr: 'SMI', cost: 1 },
  { id: 'avvapna', sv: 'Avväpna', name: 'Disarm', attr: 'SMI', cost: 2 },
  { id: 'brytaVapen', sv: 'Bryta vapen', name: 'Break weapon', attr: 'SMI', cost: 1 },
  { id: 'distrahera', sv: 'Distrahera', name: 'Distract', attr: 'SMI', cost: 1 },
  { id: 'draVapen', sv: 'Dra vapen', name: 'Draw weapon', attr: 'SMI', cost: 3 },
  { id: 'dodandeAnfall', sv: 'Dödande anfall', name: 'Killing blow', attr: 'SMI', cost: 2, sim: 'killingBlow' },
  { id: 'flygandeHugg', sv: 'Flygande hugg', name: 'Flying cut', attr: 'SMI', cost: 2 },
  { id: 'forutseBlotta', sv: 'Förutse blotta', name: 'Predict opening', attr: 'INT', cost: 1, sim: 'predictOpening' },
  { id: 'hugg', sv: 'Hugg', name: 'Strike', attr: 'STY', cost: 1, sim: 'strike' },
  { id: 'harskri', sv: 'Härskri', name: 'War cry', attr: 'PSY', cost: 2 },
  { id: 'kanesManover', sv: 'Kanes manöver', name: "Kane's manoeuvre", attr: 'SMI', cost: 2 },
  { id: 'kastaSvard', sv: 'Kasta svärd', name: 'Throw sword', attr: 'SMI', cost: 1 },
  { id: 'knahugg', sv: 'Knähugg', name: 'Knee strike', attr: 'SMI', cost: 1, sim: 'kneeStrike' },
  { id: 'krossandeSlag', sv: 'Krossande slag', name: 'Crushing blow', attr: 'STY', cost: 2 },
  { id: 'langStot', sv: 'Lång stöt', name: 'Lunge', attr: 'SMI', cost: 2, sim: 'lunge' },
  { id: 'parering', sv: 'Parering', name: 'Parry', attr: 'SMI', cost: 1 },
  { id: 'psykiskDuell', sv: 'Psykisk duell', name: 'Psychic duel', attr: 'PSY', cost: 3 },
  { id: 'skoldanfall', sv: 'Sköldanfall', name: 'Shield attack', attr: 'STY', cost: 1 },
  { id: 'smartstot', sv: 'Smärtstöt', name: 'Pain strike', attr: 'SMI', cost: 1, sim: 'painStrike' },
  { id: 'stot', sv: 'Stöt', name: 'Thrust', attr: 'SMI', cost: 1, sim: 'thrust' },
  { id: 'svepandeHugg', sv: 'Svepande hugg', name: 'Sweeping cut', attr: 'SMI', cost: 3 },
  { id: 'tvingaUrBalans', sv: 'Tvinga ur balans', name: 'Unbalance', attr: 'STY', cost: 1 },
  { id: 'undanmanover', sv: 'Undanmanöver', name: 'Evasion', attr: 'SMI', cost: 1 },
  { id: 'virvelvindsanfall', sv: 'Virvelvindsanfall', name: 'Whirlwind attack', attr: 'SMI', cost: 2 },
  { id: 'vridaKlinga', sv: 'Vrida klinga', name: 'Bind blade', attr: 'SMI', cost: 1, sim: 'bindBlade' },
];

/** Martial-art techniques with base costs (I 4025–4050). `sim` = the simulator's martial technique key. */
export const MARTIAL_TECHNIQUES: { id: string; sv: string; name: string; cost: number }[] = [
  { id: 'avvapning', sv: 'Avväpning', name: 'Disarm', cost: 1 },
  { id: 'bakatspark', sv: 'Bakåtspark', name: 'Back kick', cost: 0.5 },
  { id: 'bedovningsslag', sv: 'Bedövningsslag', name: 'Stunning blow', cost: 1 },
  { id: 'blindStrid', sv: 'Blind strid', name: 'Blind fighting', cost: 2 },
  { id: 'dubbelslag', sv: 'Dubbelslag', name: 'Double punch', cost: 1 },
  { id: 'dubbelspark', sv: 'Dubbelspark', name: 'Double kick', cost: 1.5 },
  { id: 'fallteknik', sv: 'Fallteknik/Rullningar', name: 'Falls and rolls', cost: 0.5 },
  { id: 'fint', sv: 'Fint', name: 'Feint', cost: 0.5 },
  { id: 'hoppspark', sv: 'Hoppspark', name: 'Jump kick', cost: 1 },
  { id: 'hogtKast', sv: 'Högt kast', name: 'High throw', cost: 1 },
  { id: 'initiativbonus', sv: 'Initiativbonus', name: 'Initiative bonus', cost: 0.5 },
  { id: 'krosslag', sv: 'Krosslag', name: 'Crushing blow', cost: 1 },
  { id: 'liggandeStrid', sv: 'Liggande/Knästående strid', name: 'Fighting prone/kneeling', cost: 1 },
  { id: 'lagtKast', sv: 'Lågt kast', name: 'Low throw', cost: 0.5 },
  { id: 'lasning', sv: 'Låsning/Neddragning', name: 'Lock/takedown', cost: 1 },
  { id: 'normaltSlag', sv: 'Normalt slag', name: 'Normal punch', cost: 0.5 },
  { id: 'normalSpark', sv: 'Normal spark', name: 'Normal kick', cost: 0.5 },
  { id: 'obevapnadParering', sv: 'Obeväpnad parering av vapen', name: 'Unarmed weapon parry', cost: 0.5 },
  { id: 'rundspark', sv: 'Rundspark', name: 'Roundhouse kick', cost: 1 },
  { id: 'stalsattning', sv: 'Stålsättning', name: 'Steeling', cost: 1 },
  { id: 'uppresning', sv: 'Uppresning', name: 'Kip-up', cost: 0.5 },
  { id: 'vidvinkelsyn', sv: 'Vidvinkelsyn', name: 'Wide-angle vision', cost: 1 },
];

/** The magic schools and MH sub-schools (III 18, MH 4786). */
export type SchoolId = 'animism' | 'elemental' | 'mentalism';
export const SCHOOLS: { id: SchoolId; sv: string; name: string; subs: { id: string; sv: string; name: string }[] }[] = [
  { id: 'animism', sv: 'Animism', name: 'Animism', subs: [{ id: 'djurhamn', sv: 'Djurhamn', name: 'Animal guise' }, { id: 'vaxtriket', sv: 'Växtrikets magi', name: 'Plant magic' }] },
  {
    id: 'elemental',
    sv: 'Elementarmagi',
    name: 'Elemental magic',
    subs: [
      { id: 'jord', sv: 'Jordmagi', name: 'Earth magic' },
      { id: 'luft', sv: 'Luftmagi', name: 'Air magic' },
      { id: 'eld', sv: 'Eldmagi', name: 'Fire magic' },
      { id: 'vatten', sv: 'Vattenmagi', name: 'Water magic' },
      { id: 'kold', sv: 'Köldmagi', name: 'Cold magic' },
    ],
  },
  {
    id: 'mentalism',
    sv: 'Mentalism',
    name: 'Mentalism',
    subs: [
      { id: 'kroppskontroll', sv: 'Kroppskontroll', name: 'Body control' },
      { id: 'illusionism', sv: 'Illusionism', name: 'Illusionism' },
      { id: 'dodensmagi', sv: 'Dödens magi', name: 'Death magic' },
    ],
  },
];
export const schoolDef = (id: string) => SCHOOLS.find((s) => s.id === id)!;
export const subSchoolDef = (id: string) => SCHOOLS.flatMap((s) => s.subs.map((x) => ({ ...x, school: s.id }))).find((x) => x.id === id);
