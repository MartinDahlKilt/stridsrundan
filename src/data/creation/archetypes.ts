/**
 * Archetypes (Karaktärer) – optional personality templates, no rule effects (KH 570).
 * KH 534–1103, KH 6762–6954 (eastern), MH 1246–1663, TL 1041–1170. `fits` = recommended professions (ids, or a family "@…").
 */
export interface Archetype {
  sv: string;
  name: string;
  book: 'KH' | 'MH' | 'TL';
  ref: string;
  fits: string[] | 'all';
}

const A = (sv: string, name: string, book: Archetype['book'], ref: string, fits: string[] | 'all'): Archetype => ({ sv, name, book, ref, fits });

export const ARCHETYPES: Archetype[] = [
  A('Den arrogante ädlingen', 'The arrogant noble', 'KH', 'KH 608', ['sprathok', 'paladin', 'riddare']),
  A('Det cyniska hyrsvärdet', 'The cynical sellsword', 'KH', 'KH 641', ['barbar', 'gladiator', 'krigare', 'prisjagare', 'soldat']),
  A('Ensamvargen', 'The lone wolf', 'KH', 'KH 676', ['barbar', 'riddare', 'paladin', 'prisjagare', 'vapenmastare', 'ronin', 'budoka']),
  A('Den girige', 'The greedy one', 'KH', 'KH 707', ['barbar', 'gladiator', 'krigare', 'prisjagare', 'soldat']),
  A('Den godhjärtade jätten', 'The kind-hearted giant', 'KH', 'KH 731', ['barbar', 'krigare', 'krigarmunk', 'gladiator', 'soldat']),
  A('Hämnaren', 'The avenger', 'KH', 'KH 763', 'all'),
  A('Idealisten', 'The idealist', 'KH', 'KH 802', ['vapenmastare', 'krigarmunk', 'paladin']),
  A('Korsfararen mot ondskan', 'The crusader against evil', 'KH', 'KH 840', ['krigarmunk', 'paladin', 'riddare']),
  A('Den känslokalle dråparen', 'The cold-blooded killer', 'KH', 'KH 867', ['barbar', 'gladiator', 'krigare', 'prisjagare', 'soldat', 'vapenmastare', '@assassin']),
  A('Rebellen', 'The rebel', 'KH', 'KH 895', ['barbar', 'sprathok']),
  A('Den självutnämnde ledaren', 'The self-appointed leader', 'KH', 'KH 921', 'all'),
  A('Den unge dåren', 'The young fool', 'KH', 'KH 956', ['barbar', 'krigare', 'sprathok']),
  A('Den ädle riddaren', 'The noble knight', 'KH', 'KH 991', ['riddare', 'paladin']),
  A('Den ädle vilden', 'The noble savage', 'KH', 'KH 1021', ['barbar']),
  A('Den ödestyngde hjälten', 'The doomed hero', 'KH', 'KH 1055', 'all'),
  A('Jizamurajen', 'The country samurai', 'KH', 'KH 6800', ['samuraj', 'ronin', 'budoka']),
  A('Krigsherren', 'The warlord', 'KH', 'KH 6829', ['samuraj']),
  A('Trotjänaren', 'The faithful retainer', 'KH', 'KH 6858', ['samuraj', 'budoka']),
  A('Den unge spolingen', 'The young upstart', 'KH', 'KH 6879', ['samuraj', 'budoka']),
  A('Yrkesmördaren', 'The professional killer', 'KH', 'KH 6914', ['ninja']),
  A('Den åldrade vapenmästaren', 'The aged weapon master', 'KH', 'KH 6935', ['kensai']),
  A('Den uråldriga ärkemagikern', 'The ancient archmage', 'MH', 'MH 1321', ['arkemagiker']),
  A('Den förklädde magikern', 'The disguised magician', 'MH', 'MH 1358', ['larling', 'bastardmagiker', '@mage']),
  A('Den maktgalna magikern', 'The power-mad magician', 'MH', 'MH 1391', ['nekromantiker', 'alkemist', 'artefaktmagiker', 'arkemagiker']),
  A('Den mystiska främlingen', 'The mysterious stranger', 'MH', 'MH 1432', ['@mage']),
  A('Mörkrets furste', 'The prince of darkness', 'MH', 'MH 1470', ['nekromantiker', 'arkemagiker']),
  A('Den oförsiktige lärjungen', 'The careless disciple', 'MH', 'MH 1507', ['larling']),
  A('Den inåtvända eremiten', 'The introverted hermit', 'MH', 'MH 1539', ['alkemist', 'artefaktmagiker', 'akademiker', 'arkemagiker']),
  A('Livsnjutaren', 'The bon vivant', 'MH', 'MH 1564', ['larling', 'andebesvarjare']),
  A('Showmannen', 'The showman', 'MH', 'MH 1595', ['@mage']),
  A('Makten bakom tronen', 'The power behind the throne', 'MH', 'MH 1629', ['@mage']),
  A('Ensamvargen (TL)', 'The lone wolf (thieves)', 'TL', 'TL 1064', ['@bard', '@assassin', '@thief']),
  A('Den våghalsige tjuven', 'The daredevil thief', 'TL', 'TL 1070', ['@bard', '@assassin', '@thief']),
  A('Den girige (TL)', 'The greedy one (thieves)', 'TL', 'TL 1092', ['@bard', '@assassin', '@thief']),
  A('Den hederlige tjuven', 'The honest thief', 'TL', 'TL 1097', ['@bard', '@thief']),
  A('Hämnaren (TL)', 'The avenger (thieves)', 'TL', 'TL 1117', ['@bard', '@assassin', '@thief']),
  A('Den äregirige', 'The ambitious one', 'TL', 'TL 1128', ['@bard', '@assassin', '@thief']),
  A('Den slipprige', 'The slippery one', 'TL', 'TL 1153', ['@bard', '@assassin', '@thief']),
];

/** Minimagic spells (MH 1986–2295), 1 BP or 2 EP each. */
export const MINIMAGI = [
  'Bevara', 'Döda', 'Gräva', 'Hämta', 'Is', 'Kasta', 'Koka', 'Kyla/Värma', 'Ljussken', 'Lyfta', 'Läka', 'Läsa', 'Musik', 'Mörker', 'Regnskydd',
  'Rena', 'Rent', 'Skriva', 'Släcka', 'Smak', 'Sudda', 'Torrt', 'Tända', 'Tystnad', 'Vatten', 'Vind', 'Vindskydd', 'Vända', 'Öppna och stänga', 'Örfil',
];

/** Fingerkonstnär's minimagic list (TL 244) – from another book; names only. */
export const CONJURER_MINIMAGI = [
  'Ljusspel', 'Bläddra', 'Knäppa', 'Tryckvåg', 'Kyla/Värme', 'Minilyft', 'Vindpust', 'Vissling', 'Väldoft', 'Öppna/Stänga', 'Lugna', 'Svordom', 'Oordning',
  'Kalla kårar', 'Följeflöjt', 'Röstförvrängning', 'Stämma', 'Takt', 'Glimt', 'Individuell distraktion', 'Osynliggöra litet föremål', 'Vag skepnad', 'Sjätte sinne', 'Utstrålning',
];
