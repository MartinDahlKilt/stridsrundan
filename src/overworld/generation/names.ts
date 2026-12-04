import type { Rng } from '../world/rng';

/**
 * Name generators. Each culture has its own sound – flowing Elvish, hard Dwarvish, Anglo-Norse Mannish, harsh
 * Orkish and an old ancient tongue for ruins – built from syllables, so every world has its own place names.
 * Generated names that happen to match well-known names from published fantasy are rejected and re-rolled, so the
 * world stays original.
 */
export type Tongue = 'elves' | 'dwarves' | 'men' | 'orcs' | 'ancient';

const SYL: Record<Tongue, { pre: string[]; mid: string[]; end: string[] }> = {
  elves: {
    pre: ['Ae', 'El', 'Ith', 'Lin', 'Cael', 'Sil', 'Nim', 'Tha', 'Ela', 'Mir', 'Ara', 'Fae', 'Lae', 'Ser', 'Ili', 'Quen', 'Yav', 'Ner', 'Ess', 'Ola', 'Vae', 'Ilu', 'Sae', 'Ein'],
    mid: ['', '', 'la', 'ri', 'the', 'lo', 'ne', 'va', 'si', 'ma', 're', 'wy', 'ny', 'li', 'sa'],
    end: ['wen', 'thas', 'riel', 'las', 'sil', 'lien', 'mar', 'ith', 'ael', 'wyn', 'eth', 'iel', 'is', 'ara', 'ion', 'aen', 'ys', 'olin', 'esse'],
  },
  dwarves: {
    pre: ['Bar', 'Dor', 'Kaz', 'Grim', 'Bor', 'Gund', 'Az', 'Kel', 'Brak', 'Drum', 'Nar', 'Zir', 'Hurn', 'Rag', 'Bal', 'Thur', 'Kor', 'Dvar', 'Grun', 'Mor', 'Tor', 'Hel'],
    mid: ['', '', 'a', 'u', 'i', 'o'],
    end: ['ak', 'im', 'ur', 'ek', 'gar', 'zan', 'bek', 'rund', 'grom', 'hald', 'dor', 'heim', 'gal', 'nak', 'bar', 'dun', 'rik', 'thal'],
  },
  men: {
    pre: ['Ald', 'Bran', 'Cael', 'Dun', 'Ed', 'Fen', 'Gar', 'Hal', 'Ost', 'Mar', 'Ran', 'Wes', 'Thal', 'Bel', 'Cor', 'Har', 'Lyn', 'Ash', 'Brom', 'Wil', 'Kel', 'Ever', 'Stan', 'Wyn', 'Hart', 'Elm', 'Thorn', 'Red', 'Black', 'Oak', 'Sal', 'Ard', 'Ebb'],
    mid: ['', '', '', 'en', 'ing', 'ow', 'ar', 'el', 'ley', 'er'],
    end: ['ford', 'mere', 'wick', 'stead', 'by', 'ham', 'holt', 'gard', 'burg', 'ton', 'dale', 'well', 'minster', 'bridge', 'haven', 'mouth', 'fell', 'crest', 'field', 'moor', 'cote', 'thorpe', 'barrow'],
  },
  orcs: {
    pre: ['Gor', 'Ug', 'Mak', 'Zug', 'Krag', 'Durz', 'Nar', 'Lug', 'Shak', 'Grot', 'Rok', 'Skar', 'Vrag', 'Thak', 'Muz', 'Gash', 'Brug', 'Yaz', 'Kul', 'Drok'],
    mid: ['', '', 'a', 'u', 'o'],
    end: ['gash', 'murk', 'zag', 'ruk', 'dush', 'grat', 'nak', 'mog', 'buk', 'rak', 'thog', 'uz', 'skul', 'krog', 'gor', 'zul'],
  },
  ancient: {
    pre: ['Ost', 'Erm', 'Tir', 'Cal', 'Var', 'Ith', 'Nar', 'Cair', 'Esk', 'Vel', 'Ul', 'Aer', 'Hyr', 'Tal', 'Zeph', 'Om', 'Ael', 'Kyr', 'Sar', 'Ves'],
    mid: ['', '', 'a', 'e', 'o', 'u', 'an'],
    end: ['thar', 'ion', 'dros', 'mael', 'gost', 'achor', 'enor', 'eth', 'ys', 'aran', 'ultha', 'ond', 'ir', 'oth', 'amas', 'urin'],
  },
};

/** Names (and fragments) from well-known published settings that generated names must not reproduce. */
const BLOCK = [
  'gondor', 'mordor', 'rohan', 'lorien', 'rivendell', 'isengard', 'moria', 'erebor', 'arnor', 'mirkwood', 'fangorn', 'minas', 'tirith', 'edoras',
  'harad', 'rhun', 'eriador', 'numenor', 'angmar', 'guldur', 'elrond', 'gandalf', 'saruman', 'sauron', 'aragorn', 'galadriel', 'legolas',
  'gimli', 'thranduil', 'durin', 'khazad', 'shire', 'hobbit', 'smaug', 'balrog', 'nazgul', 'uruk', 'orthanc', 'lothlor', 'osgiliath', 'gondolin',
  'beleriand', 'valinor', 'doriath', 'nargoth', 'thorin', 'gollum', 'elendil', 'isildur', 'anduin', 'ithil', 'mithril', 'barad', 'dunedain',
  'azog', 'bolg', 'gorbag', 'shagrat', 'lugburz', 'gorgoroth', 'udun', 'orodruin', 'cirith', 'umbar', 'amroth', 'imladris', 'esgaroth',
  'beorn', 'radagast', 'silmar', 'arwen', 'eowyn', 'faramir', 'boromir', 'denethor', 'theoden', 'grishn', 'ugluk', 'tharbad', 'bree',
  'helmsdeep', 'weathertop', 'lindon', 'mithlond', 'caradhras', 'ered', 'ossiriand', 'dagorlad', 'ithilien', 'anorien', 'dale',
  'berlin', 'london', 'paris', 'boston', 'oxford',
];
const BLOCK_EXACT = new Set(['misty mountains', 'grey mountains', 'iron hills', 'white mountains', 'blue mountains', 'ash mountains', 'dead marshes', 'brown lands', 'old forest', 'greenwood', 'lone mountain', 'golden wood', 'grey havens', 'black gate', 'dark tower', 'lonely mountain']);

export function allowed(name: string): boolean {
  const flat = name.toLowerCase().replace(/[^a-z]/g, '');
  if (BLOCK.some((b) => flat.includes(b) && !(b === 'dale' && flat.endsWith('dale') && flat.length > 6))) return false;
  return !BLOCK_EXACT.has(name.toLowerCase().replace(/^the /, ''));
}

/** A single word in the given tongue. */
export function word(rng: Rng, tongue: Tongue): string {
  const s = SYL[tongue];
  for (let tries = 0; tries < 40; tries++) {
    let w = rng.pick(s.pre) + rng.pick(s.mid) + rng.pick(s.end);
    w = w.replace(/(.)\1\1/g, '$1$1');
    if (w.length > 11 || /([aeiouy])\1|ys.*ys|([aeiou]){3}/i.test(w)) continue;
    w = w[0] + w.slice(1).toLowerCase();
    if (allowed(w)) return w;
  }
  return rng.pick(s.pre) + rng.pick(s.end);
}

const PERSON_MEN = {
  pre: ['Ald', 'Bran', 'Cad', 'Ed', 'Gar', 'Hal', 'Os', 'Ran', 'Wil', 'Bert', 'Ead', 'God', 'Leof', 'Sig', 'Wulf', 'Al', 'Ber', 'Cyn', 'Hild', 'Ros'],
  end: ['ric', 'win', 'mund', 'bert', 'wald', 'helm', 'gar', 'ard', 'wyn', 'frith', 'ston', 'ward', 'a', 'gyth', 'run', 'lin'],
};

/** A personal name: Men get Anglo-Norse names; the other tongues' words already sound like names. */
export function personName(rng: Rng, tongue: Tongue): string {
  if (tongue !== 'men') return word(rng, tongue);
  for (let i = 0; i < 20; i++) {
    const n = rng.pick(PERSON_MEN.pre) + rng.pick(PERSON_MEN.end);
    if (allowed(n)) return n;
  }
  return 'Aldric';
}

/** A name not already used (`used` is updated). */
export function uniqueName(_rng: Rng, used: Set<string>, make: () => string): string {
  for (let i = 0; i < 60; i++) {
    const n = make();
    if (!used.has(n) && allowed(n)) {
      used.add(n);
      return n;
    }
  }
  const n = `${make()} ${used.size}`;
  used.add(n);
  return n;
}

export function realmName(rng: Rng, culture: 'men' | 'elves' | 'dwarves' | 'orcs', base: string): string {
  switch (culture) {
    case 'men':
      return rng.pick([`Kingdom of ${base}`, `The ${base} Mark`, `Principality of ${base}`, `The Reach of ${base}`, `${base}`, `Free Cities of ${base}`]);
    case 'elves':
      return rng.pick([`The Woodland Realm of ${base}`, `${base}`, `The Hidden Realm of ${base}`, `The Silver Wood of ${base}`]);
    case 'dwarves':
      return rng.pick([`The Holds of ${base}`, `${base} Under-Mountain`, `The Deep Realm of ${base}`]);
    case 'orcs':
      return rng.pick([`The Dominion of ${base}`, `The Black Lands of ${base}`, `${base}, the Burning Waste`, `The Horde of ${base}`]);
  }
}

const SITE_FORMS: Record<string, (rng: Rng, w: string, tongue: Tongue) => string> = {
  settlement: (_r, w) => w,
  elvenHaven: (rng, w) => rng.pick([w, `${w} Glade`, `Haven of ${w}`, `${w} Bower`]),
  dwarfHold: (rng, w) => rng.pick([`${w}hold`, `${w} Deep`, `Halls of ${w}`, `${w} Gate`]),
  mine: (rng, w) => rng.pick([`${w} Mine`, `${w} Delvings`, `${w} Shafts`, `The ${w} Lode`]),
  outpost: (rng, w) => rng.pick([`${w} Watch`, `Fort ${w}`, `${w} Tower`, `${w} Keep`]),
  ruin: (rng, w) => rng.pick([`Ruins of ${w}`, `Fallen ${w}`, `${w}, the Broken City`, `The Shattered Halls of ${w}`, `Old ${w}`]),
  barrow: (rng, w) => rng.pick([`${w} Barrows`, `Tomb of ${w}`, `Cairns of ${w}`, `${w} Howe`]),
  wizardTower: (rng, w) => rng.pick([`The Tower of ${w}`, `${w}’s Spire`, `The Observatory of ${w}`, `The Amber Spire`, `The Azure Tower`, `The Starward Spire`, `Tower of the Pale Moon`]),
  orcCamp: (rng, w) => rng.pick([`${w} Camp`, `${w} Warren`, `Pit of ${w}`, `${w} Pens`]),
  stronghold: (rng, w) => rng.pick([`${w}`, `Fortress of ${w}`, `${w} Citadel`, `The ${w} Bastion`]),
  banditCamp: (rng, w) => rng.pick([`${w}’s Hideout`, `Outlaw camp at ${w}`, `${w} Hollow`]),
  ferry: (rng, w) => rng.pick([`${w} Ferry`, `${w} Landing`, `${w} Crossing`]),
};

export function siteName(rng: Rng, form: keyof typeof SITE_FORMS, tongue: Tongue): string {
  return SITE_FORMS[form](rng, word(rng, tongue), tongue);
}

const ADJ = {
  forest: ['Whispering', 'Tangled', 'Shadow', 'Elder', 'Thorn', 'Hollow', 'Silver', 'Moss', 'Raven', 'Wolf', 'Ember', 'Bramble', 'Briar', 'Fern'],
  darkForest: ['Gloom', 'Black', 'Spider', 'Thorn', 'Night', 'Dread', 'Rot', 'Grave', 'Hollow'],
  mountains: ['Storm', 'Cloud', 'Frost', 'Red', 'Bitter', 'Thunder', 'Eagle', 'Anvil', 'Dragon', 'Crown', 'Sky'],
  hills: ['Barrow', 'Wind', 'Sheep', 'Green', 'Cairn', 'Heather', 'Long', 'Bracken'],
  desert: ['Burning', 'Singing', 'Glass', 'Bone', 'Amber', 'Thirst', 'Golden'],
  marsh: ['Mire', 'Reed', 'Fever', 'Sunken', 'Weeping', 'Fog'],
  plains: ['Wide', 'Horse', 'Wind', 'Golden', 'Long', 'Barley', 'Sky'],
  sea: ['Grey', 'Sundering', 'Western', 'Pearl', 'Stormy', 'Whale', 'Siren', 'Saltmist', 'Shining'],
};

export function regionName(rng: Rng, kind: string, tongue: Tongue, dark: boolean): string {
  const w = word(rng, tongue);
  switch (kind) {
    case 'forest':
      return dark
        ? rng.pick([`The ${rng.pick(ADJ.darkForest)}wood`, `The ${rng.pick(ADJ.darkForest)} Forest`, `Forest of ${w}`])
        : rng.pick([`The ${rng.pick(ADJ.forest)}wood`, `${w} Forest`, `The ${rng.pick(ADJ.forest)} Weald`, `The Woods of ${w}`, `${w}wood`]);
    case 'mountains':
      return rng.pick([`The ${rng.pick(ADJ.mountains)} Mountains`, `The ${w} Range`, `Mountains of ${w}`, `${w} Peaks`]).replace('the the', 'the');
    case 'hills':
      return rng.pick([`The ${rng.pick(ADJ.hills)} Downs`, `${w} Hills`, `The ${rng.pick(ADJ.hills)} Fells`]);
    case 'desert':
      return rng.pick([`The ${rng.pick(ADJ.desert)} Sands`, `Desert of ${w}`, `The ${w} Erg`]);
    case 'badlands':
      return rng.pick([`The Red Wastes of ${w}`, `${w} Badlands`, `The Broken Lands`, `The Scarred Mesas`]);
    case 'marsh':
      return rng.pick([`The ${rng.pick(ADJ.marsh)} Fens`, `${w} Marshes`, `The ${rng.pick(ADJ.marsh)}mere`]);
    case 'tundra':
      return rng.pick([`The Frozen Waste of ${w}`, `The Pale Wastes`, `${w} Ice`, `The White Silence`]);
    case 'ashland':
      return rng.pick([`The Cinderlands`, `The Ashen Plain of ${w}`, `The Smoking Waste`, `The Burnt Lands of ${w}`]);
    case 'plains':
      return rng.pick([`The ${rng.pick(ADJ.plains)} Plains`, `The Fields of ${w}`, `The ${w} Steppe`, `The ${rng.pick(ADJ.plains)} Wold`]);
    case 'sea':
      return rng.pick([`The ${rng.pick(ADJ.sea)} Sea`, `Sea of ${w}`, `The Bay of ${w}`, `The ${rng.pick(ADJ.sea)} Sound`]);
    case 'lake':
      return rng.pick([`Lake ${w}`, `${w} Water`, `The ${w}mere`]);
    case 'isle':
      return rng.pick([`Isle of ${w}`, `${w} Isles`, `The ${w} Holm`]);
    default:
      return w;
  }
}

export const SHIP_NAMES = ['Swan of the West', 'Grey Gull', 'Saltwind', 'Seafoam', 'Starfarer', 'Morning Tide', 'Kingfisher', 'Silver Wake', 'Wavecutter', 'Sea Lantern'];
