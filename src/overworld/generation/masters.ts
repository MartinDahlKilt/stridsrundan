import { BIOMES } from '../world/biomes';
import { hexDistance } from '../world/hex';
import type { Rng } from '../world/rng';
import type { Culture, Master, Site } from '../world/types';
import { personName, uniqueName, word, type Tongue } from './names';
import type { GenCtx, RealmResult } from './realms';

/**
 * Masters who teach (I 4532–4561, III 440–500, KH 2791–2850).
 *
 * Rare by design: about every other city of Men, a few towns, most Dwarf-holds and Elven havens. Magic masters
 * live only in the wizards' towers out in the wilds. One or two weapon academies stand in secluded high places
 * ("i kloster på ensliga bergstoppar", KH 2803), far from any road.
 *
 * Race and trade follow the land (KH 2811–2819): fencing masters (rapier and main gauche) in trading cities by the
 * coast or a great river, knightly sword masters in inland kingdoms, rangers in towns on the edge of the wilds;
 * Dwarves teach axes, hammers and crossbows; Elves the longbow and woodcraft.
 */

interface Trade {
  title: string;
  skills: [string, number][];
  lore: string;
}

const pickFv = (rng: Rng, main: boolean) => (main ? 17 + rng.int(1, 5) : 17 + rng.int(0, 2));

const TRADES: Record<string, Trade[]> = {
  menPort: [
    { title: 'Fencing master', skills: [['rapier', 1], ['mainGauche', 0], ['twoWeapons', 0], ['tech:lunge', 0], ['tech:feint', 0]], lore: 'Teaches the rapier and the parrying dagger to merchants’ sons in a hall above the harbour.' },
    { title: 'Master bowman of the guard', skills: [['lightCrossbow', 1], ['heavyCrossbow', 0], ['spotDanger', 0]], lore: 'Drills the city watch on the walls.' },
  ],
  menInland: [
    { title: 'Sword master', skills: [['longsword', 1], ['bastardSword', 0], ['heaterShield', 0], ['tech:strike', 0]], lore: 'A grey knight who has trained a generation of squires in the castle yard.' },
    { title: 'Master-at-arms', skills: [['broadsword', 1], ['kiteShield', 0], ['shortSpear', 0], ['fallTechnique', 0]], lore: 'Keeps the lord’s armoury and teaches anyone who can pay.' },
    { title: 'Master of the great sword', skills: [['greatSword', 1], ['halberd', 0], ['tech:strike', 0]], lore: 'Fought in full plate in the old wars; now teaches the two-handed blade.' },
  ],
  menBorder: [
    { title: 'Ranger', skills: [['track', 1], ['survival', 0], ['longbow', 0], ['sneak', 0], ['hide', 0], ['traps', 0]], lore: 'Back from twenty years on the marches, and willing to teach the wild ways.' },
  ],
  dwarves: [
    { title: 'Axe master', skills: [['battleAxe', 1], ['broadAxe', 0], ['largeRoundShield', 0], ['tech:strike', 0]], lore: 'A grizzled hold-warden; the axe is the dwarves’ oldest friend.' },
    { title: 'Hammer master', skills: [['warHammer', 1], ['greatHammer', 0], ['heaterShield', 0], ['fightInDarkness', 0]], lore: 'Teaches the hammer in the deep halls, where there is never daylight.' },
    { title: 'Crossbow master', skills: [['heavyCrossbow', 1], ['lightCrossbow', 0], ['spotDanger', 0]], lore: 'Builds and shoots the finest crossbows under the mountain.' },
  ],
  elves: [
    { title: 'Master archer', skills: [['longbow', 1], ['shortBow', 0], ['spotDanger', 0], ['sneak', 0]], lore: 'Can split a falling leaf at a hundred paces, and is patient with clumsy students – mostly.' },
    { title: 'Wood warden', skills: [['track', 1], ['survival', 0], ['hide', 0], ['sneak', 0], ['traps', 0]], lore: 'Knows every trail of the elder wood and teaches those the Elves trust.' },
  ],
  academy: [
    { title: 'Academy of the Long Blade', skills: [['longsword', 1], ['tech:strike', 0], ['tech:thrust', 0], ['tech:killingBlow', 0], ['tech:predictOpening', 0]], lore: 'A monastery of the sword. The master accepts only students who have overcome hardship to come here.' },
    { title: 'School of the Rapier', skills: [['rapier', 1], ['mainGauche', 0], ['tech:lunge', 0], ['tech:feint', 0], ['tech:bindBlade', 0]], lore: 'A secluded school of the thrusting blade, its students in grey.' },
    { title: 'Hall of the Axe', skills: [['battleAxe', 1], ['largeRoundShield', 0], ['tech:strike', 0], ['tech:kneeStrike', 0], ['tech:painStrike', 0]], lore: 'A stark hall on a windswept height where axe and shield are drilled from dawn to dusk.' },
  ],
};

const MAGIC_SPELLS = ['shield', 'flamingHand', 'fire', 'lightning', 'frost', 'gust', 'whirlwind', 'iceBall', 'fireball', 'boulder', 'freeze', 'innerFire'];

const RACE: Record<Culture, Master['race']> = { men: 'human', elves: 'elf', dwarves: 'dwarf', orcs: 'human' };

export function placeMasters(ctx: GenCtx, r: RealmResult, sites: Site[], rng: Rng): Master[] {
  const masters: Master[] = [];
  const scale = (ctx.width * ctx.height) / (256 * 192);
  const nearWater = (i: number) => ctx.nb.slice(i * 6, i * 6 + 6).some((j) => j >= 0 && ['sea', 'ocean'].includes(BIOMES[ctx.biome[j]]));
  const nearestCulture = (tile: number): Culture => {
    let best: Culture = 'men';
    let bd = Infinity;
    r.realms.forEach((realm, k) => {
      if (realm.hostile) return;
      const d = hexDistance(ctx, tile, r.capitals[k]);
      if (d < bd) {
        bd = d;
        best = realm.culture;
      }
    });
    return best;
  };
  const make = (site: Site, trade: Trade, race: Master['race'], tongue: Tongue, opts: { magic?: boolean; academy?: boolean } = {}) => {
    masters.push({
      id: `master-${masters.length + 1}`,
      name: uniqueName(rng, ctx.usedNames, () => personName(rng, tongue)),
      race,
      title: trade.title,
      siteId: site.id,
      INT: 13 + rng.int(0, 5),
      KAR: 8 + rng.int(0, 8),
      magic: !!opts.magic,
      academy: !!opts.academy,
      skills: trade.skills.map(([key, main]) => ({ key, fv: pickFv(rng, main === 1) })),
      lore: trade.lore,
    });
  };

  // Magic masters are very rare: about half the wizards' towers, but at least one in every world.
  const towers = sites.filter((s) => s.kind === 'wizardTower');
  const teaching = new Set(towers.filter(() => rng.chance(0.5)).map((s) => s.id));
  if (!teaching.size && towers.length) teaching.add(rng.pick(towers).id);
  for (const s of sites) {
    if (s.hostile) continue;
    const realm = s.realm >= 0 ? r.realms[s.realm] : null;
    const culture = realm?.culture;
    if (s.kind === 'city' && culture === 'men' && rng.chance(0.55)) {
      const port = s.port || nearWater(s.tile) || ctx.riverFlow[s.tile] > 0;
      const race = rng.chance(0.1) ? 'halfelf' : 'human';
      make(s, rng.pick(port && rng.chance(0.6) ? TRADES.menPort : TRADES.menInland), race, 'men');
    } else if ((s.kind === 'town' || s.kind === 'port') && rng.chance(0.12)) {
      if (culture === 'dwarves') make(s, rng.pick(TRADES.dwarves), 'dwarf', 'dwarves');
      else {
        const border = r.cost[s.tile] > 15 * Math.sqrt(scale) || s.realm < 0;
        make(s, rng.pick(border ? TRADES.menBorder : s.port ? TRADES.menPort : TRADES.menInland), 'human', 'men');
      }
    } else if (s.kind === 'dwarfHold' && rng.chance(0.7)) make(s, rng.pick(TRADES.dwarves), 'dwarf', 'dwarves');
    else if (s.kind === 'elvenHaven' && rng.chance(0.6)) make(s, rng.pick(TRADES.elves), 'elf', 'elves');
    else if (s.kind === 'wizardTower' && teaching.has(s.id)) {
      // The only magic masters: elementalists in the remote towers (III 440–500).
      const spells = rng.shuffle([...MAGIC_SPELLS]).slice(0, rng.int(4, 6));
      const elf = nearestCulture(s.tile) === 'elves' && rng.chance(0.5);
      make(
        s,
        {
          title: 'Wizard of the elements',
          skills: [['school:elemental', 1], ...spells.map((sp): [string, number] => [`spell:${sp}`, 0])],
          lore: 'Lives alone with the stars and the winds. Will teach the elemental arts – for a price, and only to those who already have the gift.',
        },
        elf ? 'elf' : 'human',
        elf ? 'elves' : 'ancient',
        { magic: true },
      );
    }
  }

  // Secluded weapon academies on lonely heights, far from roads and towns (KH 2802–2805).
  const want = Math.max(1, Math.round(1.5 * Math.sqrt(scale)));
  const main = Math.max(...ctx.landSizes);
  const cands: number[] = [];
  for (let i = 0; i < ctx.biome.length; i += 2) {
    const b = BIOMES[ctx.biome[i]];
    if ((b !== 'hills' && b !== 'mountains') || ctx.landSizes[ctx.landmass[i]] < main / 4) continue;
    if (r.realm[i] >= 0 && r.realms[r.realm[i]].hostile) continue;
    cands.push(i);
  }
  rng.shuffle(cands);
  let made = 0;
  for (const tile of cands) {
    if (made >= want) break;
    if (sites.some((s) => hexDistance(ctx, s.tile, tile) < 8)) continue;
    const culture = nearestCulture(tile);
    const tongue: Tongue = culture === 'orcs' ? 'men' : culture;
    const site: Site = {
      id: `academy-${made + 1}`,
      kind: 'academy',
      name: uniqueName(rng, ctx.usedNames, () => rng.pick([`Monastery of ${word(rng, tongue)}`, `${word(rng, tongue)} Academy`, `The Hermitage of ${word(rng, tongue)}`])),
      tile,
      realm: r.realm[tile],
      culture: culture === 'orcs' ? 'men' : culture,
      level: 1,
      port: false,
      hostile: false,
      description: 'A weapon academy in a lonely high place. Few know the way, and the master accepts only worthy students.',
    };
    sites.push(site);
    const race = RACE[culture];
    const trades = race === 'dwarf' ? [TRADES.academy[2]] : race === 'elf' ? [TRADES.academy[1]] : TRADES.academy;
    make(site, rng.pick(trades), race, tongue, { academy: true });
    made++;
  }
  return masters;
}
