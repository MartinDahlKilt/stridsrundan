import { garrisonFor, groupPower, ENEMIES } from '../adapters/enemies';
import { hireCost } from '../adapters/character';
import { SHIP_NAMES } from '../generation/names';
import { centreOf, hexDistance } from '../world/hex';
import { Rng, hash32 } from '../world/rng';
import { dayOf, type AnimalKind, type Quest, type Site, type SiteKind } from '../world/types';
import type { OverworldGame } from './game';
import { raceDef } from '../../data/races';
import { localCompanions } from './companions';
import { animalsForSale, hoardItem, itemName } from './gear';
import { previewConversion } from './experience';
import { isWater } from './movement';

/**
 * What the party can do at a site: inns, markets, hiring, contract boards, harbours and ferries in friendly
 * settlements; counsel at wizard towers; exploring ruins; assaulting camps; searching what has been cleared.
 */
export type ServiceGroup = 'rest' | 'market' | 'smiths' | 'animals' | 'hire' | 'masters' | 'contracts' | 'travel' | 'lore' | 'danger' | 'loot';

export interface Service {
  id: string;
  group: ServiceGroup;
  label: string;
  detail?: string;
  cost?: number;
  /** Why it can't be used right now. */
  disabled?: string;
}

export const MAX_PARTY = 6;
const FRIENDLY_SETTLEMENT: SiteKind[] = ['city', 'town', 'village', 'port', 'elvenHaven', 'dwarfHold', 'mine', 'outpost'];
const HIRING: SiteKind[] = ['city', 'town', 'port', 'village', 'elvenHaven', 'dwarfHold', 'mine'];
const BOARD: SiteKind[] = ['city', 'town', 'port', 'outpost', 'dwarfHold', 'elvenHaven'];

const RACE_NAMES = { human: 'human', elf: 'elf', dwarf: 'dwarf', halfelf: 'half-elf' } as const;

const KIND_NAMES: Record<SiteKind, string> = {
  city: 'City',
  town: 'Town',
  village: 'Village',
  elvenHaven: 'Elven haven',
  dwarfHold: 'Dwarf-hold',
  mine: 'Dwarven mine',
  outpost: 'Border outpost',
  port: 'Harbour town',
  ruin: 'Ancient ruin',
  barrow: 'Barrow-downs',
  wizardTower: 'Wizard’s tower',
  orcCamp: 'Orc camp',
  stronghold: 'Orc stronghold',
  banditCamp: 'Outlaw camp',
  ferry: 'Ferry',
  academy: 'Weapon academy',
};

export function siteKindName(s: Site): string {
  if (s.kind === 'village' && s.culture === 'elves') return 'Elven refuge';
  if (s.kind === 'town' && s.culture === 'dwarves') return 'Dwarf-town';
  return KIND_NAMES[s.kind];
}

const week = (time: number) => Math.floor((dayOf(time) - 1) / 7);
const siteIndex = (g: OverworldGame, s: Site) => g.world.sites.indexOf(s);
const isFriendlySettlement = (s: Site) => !s.hostile && FRIENDLY_SETTLEMENT.includes(s.kind);

/** Compass direction from one tile to another, for rumours ("to the north-east"). */
export function compass(g: OverworldGame, from: number, to: number): string {
  const a = centreOf(g.world, from);
  const b = centreOf(g.world, to);
  const ang = Math.atan2(-(b.y - a.y), b.x - a.x);
  const dirs = ['east', 'north-east', 'north', 'north-west', 'west', 'south-west', 'south', 'south-east'];
  return dirs[(Math.round(ang / (Math.PI / 4)) + 8) % 8];
}

/** The defenders of a hostile site or ruin – fixed per site, so scouting and retreating show the same foes. */
export function garrisonOf(g: OverworldGame, s: Site): string[] {
  return garrisonFor(s, new Rng(hash32(g.world.seed, siteIndex(g, s), 77)));
}

// ---------------------------------------------------------------------------
// Contracts
// ---------------------------------------------------------------------------

/** Contracts posted at a site this week (deterministic per site and week; ones already taken are left out). */
export function offeredContracts(g: OverworldGame, s: Site): Quest[] {
  if (!BOARD.includes(s.kind) || s.hostile) return [];
  const w = g.world;
  const st = g.state;
  const rng = new Rng(hash32(w.seed, siteIndex(g, s), week(st.time), 5));
  const range = 45 * (w.width / 256);
  const cands: Quest[] = [];
  const day = dayOf(st.time);
  const mk = (kind: Quest['kind'], target: Site, reward: number, title: string, text: string): Quest => ({
    id: `q-${s.id}-${kind}-${target.id}`,
    kind,
    issuer: s.id,
    target: target.id,
    reward,
    title,
    text,
    status: 'active',
    takenDay: day,
  });
  for (const t of w.sites) {
    if (t === s) continue;
    const d = hexDistance(w, s.tile, t.tile);
    if (d > range) continue;
    const dir = compass(g, s.tile, t.tile);
    const tst = st.sites[t.id];
    if (t.hostile && !tst?.cleared)
      cands.push(mk('clear', t, 400 + 300 * t.level, `Destroy ${t.name}`, `The ${siteKindName(t).toLowerCase()} ${d} leagues to the ${dir} has been raiding our lands. Burn it out.`));
    else if ((t.kind === 'ruin' || t.kind === 'barrow') && !tst?.cleared)
      cands.push(mk('explore', t, 300 + 200 * t.level, `Explore ${t.name}`, `Scholars pay well for news of ${t.name}, ${d} leagues to the ${dir}. Clear out whatever lairs there.`));
    else if (isFriendlySettlement(t) && d >= 10 && t.kind !== 'outpost')
      cands.push(mk('deliver', t, 120 + Math.round(d * 9), `Letters for ${t.name}`, `Carry sealed letters to ${t.name}, ${d} leagues to the ${dir}.`));
  }
  rng.shuffle(cands);
  const taken = new Set(st.quests.map((q) => q.id));
  // Prefer a mix: at most one of each kind first, then fill up.
  const out: Quest[] = [];
  for (const kind of ['clear', 'explore', 'deliver'] as const) {
    const q = cands.find((c) => c.kind === kind && !taken.has(c.id));
    if (q) out.push(q);
  }
  return out;
}

/** Mark contracts complete when their target has been cleared or visited. */
export function updateQuests(g: OverworldGame, event: { cleared?: string; visited?: string }): void {
  for (const q of g.state.quests) {
    if (q.status !== 'active') continue;
    const done = (q.kind === 'deliver' && event.visited === q.target) || (q.kind !== 'deliver' && event.cleared === q.target);
    if (done) {
      q.status = 'done';
      const issuer = g.world.sites.find((s) => s.id === q.issuer);
      g.log(`Contract fulfilled: ${q.title}. Return to ${issuer?.name ?? 'the issuer'} for ${q.reward} sm.`, 'good');
    }
  }
}

// ---------------------------------------------------------------------------
// Services
// ---------------------------------------------------------------------------

/**
 * Prices in silver coins (sm), from the price list in the basic rules (III, Utrustning). The list is for a large
 * city; out in the country food and lodging may be cheaper, so villages and mines take a little less for a bed.
 */
export const PRICES = {
  /** Sovsal (common room), per person and day. */
  bed: 10,
  /** Skeppsskorpor, one day's ration. */
  ration: 2,
  /** Överskeppning vid färjeläge, per person. */
  ferry: 5,
  /** A round of ale for the room (öl 4 sm per litre) to loosen tongues. */
  rumours: 20,
  /** Horoskop 10 sm per question – the wizard answers a handful. */
  counsel: 50,
  /** Sjöresa runs 20 sm per person and day; a ship and crew of your own for as long as you need. */
  charter: 400,
  /** Not in the list: a bundle of healing herbs. */
  herbs: 80,
  /** A good dinner for whoever knows where the masters live. */
  askMasters: 30,
};

function innPrice(s: Site, members: number): number {
  if (s.kind === 'elvenHaven' || (s.kind === 'village' && s.culture === 'elves')) return 0;
  if (s.kind === 'outpost') return 0;
  const bed = s.kind === 'village' || s.kind === 'mine' ? Math.round(PRICES.bed * 0.8) : PRICES.bed;
  return bed * members;
}
const rationPrice = () => PRICES.ration;
/** A week at the inn per person: seven nights' beds and two simple meals a day (stuvning 1 sm, limpa 1 sm). */
export const weekPrice = (s: Site) => 7 * (innPrice(s, 1) + 2);
const herbPrice = (s: Site) => Math.round(PRICES.herbs * (s.culture === 'elves' ? 0.6 : s.kind === 'wizardTower' ? 0.75 : s.kind === 'village' ? 1.25 : 1));

/**
 * Companions for hire this week: local folk of the settlement's people and trades (simulation/companions.ts).
 * In the big places (cities, Elven havens, Dwarf-holds) your own characters from the character builder may be
 * found too.
 */
export function recruitsAt(g: OverworldGame, s: Site): { id: string; name: string; professionName: string; race: string; cost: number; custom: boolean; lore: string }[] {
  if (!HIRING.includes(s.kind) || s.hostile) return [];
  const inParty = new Set(g.state.party.members.map((m) => m.characterId));
  const fallen = new Set(g.state.fallen.map((f) => f.name));
  const local = localCompanions(g, s).map((c) => ({ id: c.id, name: c.name, professionName: c.professionName, race: raceDef(c.race).name, cost: hireCost(c), custom: false, lore: c.description }));
  const big = s.kind === 'city' || s.kind === 'elvenHaven' || s.kind === 'dwarfHold';
  const own = big
    ? g.characters
        .list()
        .filter((c) => c.custom && !inParty.has(c.id) && !fallen.has(c.name))
        .flatMap((c) => {
          const sheet = g.characters.sheet(c.id);
          return sheet ? [{ id: c.id, name: c.name, professionName: c.professionName, race: c.race, cost: hireCost(sheet), custom: true, lore: c.description }] : [];
        })
    : [];
  return [...local, ...own];
}

export function servicesAt(g: OverworldGame, s: Site): Service[] {
  const st = g.state;
  const p = st.party;
  const sst = st.sites[s.id] ?? {};
  const out: Service[] = [];
  const gold = (cost: number) => (p.gold < cost ? `Needs ${cost} sm` : undefined);
  const day = dayOf(st.time);

  if (isFriendlySettlement(s)) {
    const price = innPrice(s, p.members.length) + g.stabling(1);
    const restLabel = s.kind === 'outpost' ? 'Bunk with the garrison' : s.culture === 'elves' ? 'Rest under the Elves’ protection' : s.kind === 'mine' ? 'Sleep in the dwarves’ guest hall' : 'Rest at the inn';
    out.push({ id: 'rest', group: 'rest', label: restLabel, detail: s.kind === 'outpost' ? '10 hours. Heals half of your wounds.' : '10 hours. Heals all wounds, restores PSY.', cost: price, disabled: gold(price) });
    const week = weekPrice(s) * p.members.length + g.stabling(7);
    // Would the week raise anything? (Bonus points are placed in the dialog, so they are only mentioned.)
    const ready = p.members.flatMap((m) => {
      const base = g.baseSheetOf(m);
      const raises = base ? previewConversion(m, base) : [];
      return raises.length ? [`${m.name}: ${raises.map((r) => `${r.name} ${r.from} → ${r.to}`).join(', ')}`] : [];
    });
    const bonus = p.members.reduce((n, m) => n + (m.bonusEp ?? 0), 0);
    out.push({
      id: 'train',
      group: 'rest',
      label: ready.length ? 'Rest a week and train ✦ skills ready to improve' : 'Rest a week and train',
      detail: `Seven days at the inn, meals included. Heals everyone and turns experience points into skill values (I 4576). ${
        ready.length ? `Will improve – ${ready.join('; ')}.` : 'Nobody has enough experience yet to raise a skill.'
      }${bonus ? ` ${bonus} bonus point${bonus === 1 ? '' : 's'} to place.` : ''}`,
      cost: week,
      disabled: gold(week),
    });
    out.push({ id: 'rations', group: 'market', label: 'Buy 5 rations', cost: rationPrice() * 5, disabled: gold(rationPrice() * 5) });
    if (s.kind !== 'outpost' && s.kind !== 'mine') out.push({ id: 'herbs', group: 'market', label: 'Buy healing herbs', detail: 'Heals 30% of one hero’s wounds.', cost: herbPrice(s), disabled: gold(herbPrice(s)) });
    if (s.level >= 2 || s.kind === 'village')
      out.push({ id: 'rumours', group: 'lore', label: 'Buy a round and listen for rumours', detail: 'Learn where something worth finding lies.', cost: PRICES.rumours, disabled: sst.lastService === day ? 'You have heard all the talk here today' : gold(PRICES.rumours) });
    for (const q of st.quests.filter((q) => q.issuer === s.id && q.status === 'done'))
      out.push({ id: `claim:${q.id}`, group: 'contracts', label: `Collect reward: ${q.title}`, detail: `${q.reward} sm` });
    for (const q of offeredContracts(g, s)) out.push({ id: `contract:${q.id}`, group: 'contracts', label: q.title, detail: `${q.text} Reward ${q.reward} sm.` });
    for (const r of recruitsAt(g, s))
      out.push({
        id: `hire:${r.id}`,
        group: 'hire',
        label: `Hire ${r.name}`,
        detail: `${r.race} ${r.professionName}${r.custom ? ' – your own character from the builder' : ` – ${r.lore}`}`,
        cost: r.cost,
        disabled: p.members.length >= MAX_PARTY ? 'The company is full (6)' : gold(r.cost),
      });
    if (s.port) {
      const ship = p.vessel;
      if (ship && hexDistance(g.world, ship.tile, s.tile) <= 1) out.push({ id: 'board', group: 'travel', label: `Board the ${ship.name}`, detail: 'Sail the coasts and seas. Step ashore anywhere.' });
      else out.push({ id: 'charter', group: 'travel', label: 'Charter a ship', detail: 'A ship and crew of your own. Sail anywhere on the water, land on any shore.', cost: PRICES.charter, disabled: gold(PRICES.charter) });
    }
  }
  if (s.kind === 'ferry' && s.ferryTo) {
    const other = g.world.sites.find((x) => x.id === s.ferryTo)!;
    const cost = PRICES.ferry * p.members.length;
    out.push({ id: 'ferry', group: 'travel', label: `Take the ferry to ${other.name}`, detail: '3 hours across the water.', cost, disabled: gold(cost) });
  }
  if (s.kind === 'wizardTower') {
    out.push({ id: 'counsel', group: 'lore', label: 'Seek the wizard’s counsel', detail: 'The wizard shows you the lands around from the tower’s top, names the places of note, and restores your spirits (PSY).', cost: PRICES.counsel, disabled: sst.lastService !== undefined && day - sst.lastService < 3 ? 'The wizard is not to be disturbed again so soon' : gold(PRICES.counsel) });
    out.push({ id: 'herbs', group: 'market', label: 'Buy a healing draught', cost: herbPrice(s), disabled: gold(herbPrice(s)) });
  }
  // Smiths (simulation/smithy.ts) – the dialog handles buying.
  for (const sm of g.world.smiths.filter((x) => x.siteId === s.id))
    out.push({
      id: `smith:${sm.id}`,
      group: 'smiths',
      label: `Visit ${sm.name}, ${sm.title.toLowerCase()}`,
      detail:
        sm.tier === 'grand'
          ? `Eminent work${sm.mithril ? ' – and mithril' : ''}: ${sm.craft === 'weapons' ? 'weapons with +1 damage and BV +4' : 'armour with +1 absorption'}, at ten times the price.`
          : sm.tier === 'master'
            ? 'Master work: weapons with BV +2, at twice the price.'
            : 'Standard wares at the list price. Sells and buys.',
    });
  // The horse market (III 3610–3640).
  for (const a of animalsForSale(s))
    out.push({
      id: `buy:${a.kind}`,
      group: 'animals',
      label: `Buy a ${a.name.toLowerCase()} (${a.sv})`,
      detail: a.mount
        ? `A mount for ${a.kind === 'pony' ? 'anyone – small folk can only ride ponies' : 'anyone over STO 9'}; carries ${a.packKg} kg besides its rider. With saddle and bridle. Stabling ${a.stable} sm a night.`
        : `A pack animal that carries ${a.packKg} kg. With saddlebags. Stabling ${a.stable} sm a night.`,
      cost: a.price,
      disabled: gold(a.price),
    });
  // Masters who teach (simulation/training.ts) – the dialog handles the rest.
  for (const m of g.world.masters.filter((x) => x.siteId === s.id))
    out.push({
      id: `master:${m.id}`,
      group: 'masters',
      label: `Train with ${m.name}`,
      detail: `${m.title} (${RACE_NAMES[m.race]}). ${m.lore}`,
    });
  if ((s.kind === 'city' || s.kind === 'town' || s.kind === 'port') && !s.hostile)
    out.push({
      id: 'askMasters',
      group: 'masters',
      label: 'Ask after masters of the art',
      detail: 'Somebody always knows of a great teacher somewhere – for the price of a good dinner.',
      cost: PRICES.askMasters,
      disabled: sst.lastAsked === day ? 'Nobody here knows any more today' : gold(PRICES.askMasters),
    });
  const guarded = s.hostile || s.kind === 'ruin' || s.kind === 'barrow';
  if (guarded && !sst.cleared) {
    const enemies = garrisonOf(g, s);
    const verb = s.hostile ? 'Attack' : 'Explore';
    out.push({ id: 'assault', group: 'danger', label: `${verb} ${s.name}`, detail: s.hostile ? `Defended by about ${enemies.length} foes.` : 'Something guards the place.' });
    if (s.hostile) out.push({ id: 'scout', group: 'danger', label: 'Scout the defences', detail: '2 hours. Count the defenders – you may be spotted.' });
  }
  if (guarded && sst.cleared && !sst.looted) out.push({ id: 'search', group: 'loot', label: 'Search the place', detail: 'Take what the defenders hoarded.' });
  return out;
}

export function perform(g: OverworldGame, s: Site, id: string): void {
  const st = g.state;
  const p = st.party;
  const sst = (st.sites[s.id] ??= {});
  const service = servicesAt(g, s).find((x) => x.id === id);
  if (!service || service.disabled) return;
  const pay = (n = service.cost ?? 0) => {
    p.gold -= n;
  };
  const [verb, arg] = id.includes(':') ? [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)] : [id, ''];
  switch (verb) {
    case 'rest': {
      pay();
      g.passTime(10, true);
      g.sleptAtInn();
      const half = s.kind === 'outpost';
      for (const m of p.members) {
        m.health = half ? Math.min(1, m.health + (1 - m.health) / 2) : 1;
        m.psy = 1;
        if (!half) m.injuries = [];
      }
      p.hoursAwake = 0;
      g.log(half ? `You rest at ${s.name}. The garrison’s surgeon sees to the worst of your wounds.` : `You rest at ${s.name}. Wounds are bound, spirits restored.`, 'settlement');
      break;
    }
    case 'rations':
      pay();
      p.rations += 5;
      g.log(`You buy 5 rations in ${s.name}.`, 'settlement');
      break;
    case 'herbs':
      pay();
      p.herbs += 1;
      g.log(`You buy healing herbs in ${s.name}.`, 'settlement');
      break;
    case 'rumours': {
      pay();
      sst.lastService = dayOf(st.time);
      g.rumour(s.tile);
      break;
    }
    case 'contract': {
      const q = offeredContracts(g, s).find((x) => x.id === arg);
      if (!q) return;
      st.quests.push(q);
      const target = g.world.sites.find((x) => x.id === q.target)!;
      (st.sites[target.id] ??= {}).rumoured = true;
      g.log(`Contract taken: ${q.title}.`, 'settlement');
      break;
    }
    case 'claim': {
      const q = st.quests.find((x) => x.id === arg);
      if (!q || q.status !== 'done') return;
      q.status = 'claimed';
      p.gold += q.reward;
      // Bonus points for a mission (1–4, I 4582–4591): the harder the job, the more.
      const target = g.world.sites.find((x) => x.id === q.target);
      const bonus = q.kind === 'deliver' ? 1 : q.kind === 'explore' ? 2 : target?.kind === 'stronghold' ? 4 : 3;
      g.giveBonusEp(bonus, `“${q.title}”`);
      g.log(`${s.name} pays ${q.reward} sm for “${q.title}”.`, 'good');
      break;
    }
    case 'askMasters': {
      pay();
      sst.lastAsked = dayOf(st.time);
      const known = (m: { siteId: string }) => {
        const site = g.world.sites.find((x) => x.id === m.siteId)!;
        return g.siteKnown(site);
      };
      const cands = g.world.masters
        .filter((m) => !known(m))
        .map((m) => ({ m, site: g.world.sites.find((x) => x.id === m.siteId)! }))
        .sort((a, b) => hexDistance(g.world, s.tile, a.site.tile) - hexDistance(g.world, s.tile, b.site.tile));
      if (!cands.length) {
        g.log('Nobody can name a master you do not already know of.', 'info');
        break;
      }
      const { m, site } = cands[0];
      (st.sites[site.id] ??= {}).rumoured = true;
      g.revealAround(site.tile, 1);
      g.log(`An old soldier over his ale speaks of ${m.name}, ${m.title.toLowerCase()}, at ${site.name} – ${hexDistance(g.world, s.tile, site.tile)} leagues to the ${compass(g, s.tile, site.tile)}.`, 'discovery');
      break;
    }
    case 'master':
    case 'smith':
      break; // handled by a dialog
    case 'buy':
      g.buyAnimal(arg as AnimalKind);
      break;
    case 'train':
      g.restWeek(weekPrice(s));
      break;
    case 'hire': {
      pay();
      const local = localCompanions(g, s).find((c) => c.id === arg);
      if (local) g.hireCompanion(local);
      else g.recruit(arg);
      break;
    }
    case 'charter': {
      pay();
      const water = g.world.neighbours.slice(s.tile * 6, s.tile * 6 + 6).filter((j) => j >= 0 && isWater(g.world, j));
      if (!water.length) return;
      p.vessel = { tile: water[0], name: g.rng.pick(SHIP_NAMES) };
      g.boardShip();
      g.log(`You charter the ${p.vessel.name}. Her captain awaits your orders.`, 'settlement');
      break;
    }
    case 'board':
      g.boardShip();
      break;
    case 'ferry': {
      pay();
      const other = g.world.sites.find((x) => x.id === s.ferryTo)!;
      g.passTime(3, false);
      g.teleport(other.tile);
      g.log(`The ferry carries you across to ${other.name}.`, 'travel');
      break;
    }
    case 'counsel': {
      pay();
      sst.lastService = dayOf(st.time);
      for (const m of p.members) m.psy = 1;
      g.revealAround(s.tile, Math.round(10 * Math.max(1, g.world.width / 256)));
      for (let k = 0; k < 3; k++) g.rumour(s.tile, true);
      g.log('From the high windows the wizard shows you the lands around, naming every hill and ruin.', 'discovery');
      break;
    }
    case 'scout': {
      g.passTime(2, false);
      const enemies = garrisonOf(g, s);
      const counts = new Map<string, number>();
      for (const e of enemies) counts.set(ENEMIES[e].name, (counts.get(ENEMIES[e].name) ?? 0) + 1);
      g.log(`Your scouts count ${[...counts].map(([n, c]) => `${c} × ${n}`).join(', ')} at ${s.name} (strength ${groupPower(enemies).toFixed(1)}).`, 'discovery');
      if (g.rng.chance(0.2)) {
        g.log('A sentry spots your scouts!', 'danger');
        g.beginSiteFight(s, false);
      }
      break;
    }
    case 'assault':
      g.beginSiteFight(s, true);
      break;
    case 'search': {
      sst.looted = true;
      const gold = g.rng.int(100, 300) * s.level;
      p.gold += gold;
      const herbs = g.rng.chance(0.5) ? 1 : 0;
      p.herbs += herbs;
      const found =
        s.kind === 'ruin' || s.kind === 'barrow'
          ? g.rng.pick(['an ancient crown set with dull garnets', 'a casket of old-kingdom coins', 'grave-goods of gold and amber', 'a chest of tarnished silver plate'])
          : g.rng.pick(['a strongbox of stolen coin', 'plunder from a dozen raids', 'a merchant’s missing purse']);
      g.log(`Searching ${s.name} you find ${found}: ${gold} sm${herbs ? ' and healing herbs' : ''}.`, 'good');
      // Old gear in the hoard: more of it in the bigger places.
      const items = Array.from({ length: g.rng.int(0, Math.min(3, s.level)) }, () => hoardItem(g, g.rng));
      if (items.length) {
        (st.inventory ??= []).push(...items);
        g.log(`Among the hoard: ${items.map(itemName).join(', ')}.`, 'good');
      }
      break;
    }
  }
  g.changed();
}
