import { raceDef } from '../../data/races';
import { rollSkill } from '../../engine/skill';
import type { CharacterSheet } from '../../engine/types';
import { isElf, isScout, seesInDark, stealthOf, type CharacterProvider } from '../adapters/character';
import type { CombatAdapter, CombatOutcome, EncounterRequest } from '../adapters/combat';
import { ENEMIES, MAX_SIDE } from '../adapters/enemies';
import { generateWorld } from '../generation';
import { BIOMES, BIOME_DEFS, biomeDef, type BiomeDef } from '../world/biomes';
import { hexDistance } from '../world/hex';
import { Rng, hash32 } from '../world/rng';
import {
  dayOf,
  hourOfDay,
  type GeoRegion,
  type InvItem,
  type LogTone,
  type PartyMember,
  type Realm,
  type Site,
  type SiteState,
  type Threat,
  type WorldData,
  type WorldSizeId,
  type WorldState,
} from '../world/types';
import { checkRaid, planWatch, sleepNeed, suggestWatch, watchName, type WatchPlan } from './camp';
import { bandEncounter, rollWandering, roadEvent, siteEncounter } from './encounters';
import {
  ANIMALS,
  burden,
  equip,
  itemName,
  isSized,
  itemValue,
  listPrice,
  lootFrom,
  marketShare,
  newAnimal,
  rideFv,
  ridingFactor,
  unequip,
  type InvItemRef,
} from './gear';
import { forgeDays, variantId } from './smithy';
import type { QualityId } from '../../data/quality';
import { convertEp, earnEp, epSleepNeed, skillInfo, skillName, withImprovements, type Raise } from './experience';
import { lesson, weekRolls, weeklyCost, type TrainingPlan } from './training';
import { MARCH_FORAGE_HOURS, MARCH_SLOWDOWN, fishBlocked, huntBlocked, huntRoles, rollFishing, rollHunt, type ForageResult } from './foraging';
import { findRoute, isWater, stepHours, travelOpts, type Route } from './movement';
import { compass, garrisonOf, MAX_PARTY, siteKindName, updateQuests } from './settlements';
import { advanceThreats, muster, spawnInitialThreats } from './threats';
import { computeVisible, explore, isDusk, isNight, partySight, revealDisc, type SightTraits } from './visibility';
import { weatherAt, type Weather } from './weather';

/**
 * The overworld game: owns the generated world and the play state and implements every action. Pure TypeScript
 * (no DOM, no storage) – the UI subscribes for changes and the persistence layer saves `state`.
 */
export interface GameDeps {
  characters: CharacterProvider;
  combat: CombatAdapter;
}

export interface NewGameOptions {
  seed: number;
  size: WorldSizeId;
  /** Character ids for the starting company (1–6). */
  heroes: string[];
  partyName?: string;
}

export interface StepReport {
  moved: boolean;
  /** Why travel stopped (encounter, a band sighted, blocked …). */
  stopped?: string;
  /** The company made camp instead of moving (the route is kept; carry on with the next step). */
  camped?: boolean;
}

export interface TileInfo {
  tile: number;
  explored: boolean;
  visible: boolean;
  biome: BiomeDef;
  realm: Realm | null;
  region: GeoRegion | null;
  site: Site | null;
  siteState: SiteState;
  river: 'great river' | 'river' | null;
  crossing: 'ford' | 'bridge' | null;
  road: boolean;
  threats: Threat[];
}

/** A skill roll by a member, for experience. */
export interface MemberSkillUse {
  memberId: string;
  skill: string;
  outcome: 'perfect' | 'success' | 'failure' | 'fumble';
}

const LOG_MAX = 300;
const MAX_LIGHT_HOURS = 16;
/** Automatic camps start from this hour and last until dawn. */
const NIGHTFALL = 20;
const DAWN = 6;

export class OverworldGame {
  readonly world: WorldData;
  state: WorldState;
  characters: CharacterProvider;
  combat: CombatAdapter;
  rng: Rng;
  /** 1 for tiles in sight right now. */
  readonly visible: Uint8Array;
  visibleList: number[] = [];
  /** Bumped whenever anything changes (UI re-render). */
  version = 0;
  /** Bumped when explored/visible tiles change (fog redraw). */
  fogVersion = 0;
  /** Bumped when site states change (map icons). */
  sitesVersion = 0;
  private listeners = new Set<() => void>();
  /** The watch plan while the company sleeps (raids on the camp are checked against it). */
  private camp: WatchPlan | null = null;
  /** Lodging with meals (a week at the inn): no rations are eaten. */
  private fed = false;

  constructor(world: WorldData, state: WorldState, deps: GameDeps) {
    this.world = world;
    this.state = state;
    this.characters = deps.characters;
    this.combat = deps.combat;
    this.rng = new Rng(state.rng);
    this.visible = new Uint8Array(world.width * world.height);
    this.updateSight(false);
  }

  /** Start a new chronicle: generate the world, place the company in a city of Men, reveal the homeland. */
  static create(opts: NewGameOptions, deps: GameDeps, world: WorldData = generateWorld(opts.seed, opts.size)): OverworldGame {
    const rng = new Rng(hash32(opts.seed, 99));
    const menCaps = world.realms.filter((r) => r.culture === 'men').map((r) => world.sites.find((s) => s.id === r.capital)!);
    const home = menCaps.length ? rng.pick(menCaps) : world.sites.find((s) => !s.hostile)!;
    const state: WorldState = {
      version: 2,
      seed: opts.seed,
      size: opts.size,
      time: 0,
      rng: hash32(opts.seed, 7),
      explored: new Uint8Array(world.width * world.height),
      party: {
        tile: home.tile,
        prevTile: home.tile,
        members: [],
        gold: 1500,
        rations: 18,
        herbs: 2,
        vessel: null,
        aboard: false,
        route: [],
        waypoints: [],
        hoursAwake: 0,
        hunger: 0,
        banner: '#b88a2c',
        name: opts.partyName?.trim() || 'The Company',
      },
      sites: {},
      threats: [],
      quests: [],
      encounter: null,
      log: [],
      fallen: [],
      stats: { battlesWon: 0, battlesLost: 0, sitesCleared: 0, hexesTravelled: 0, evaded: 0 },
      camera: null,
      gameOver: false,
      nextId: 1,
    };
    const g = new OverworldGame(world, state, deps);
    for (const id of opts.heroes.slice(0, MAX_PARTY)) g.recruit(id, true);
    spawnInitialThreats(world, state, g.rng);
    // Nothing roams right next to the starting city.
    state.threats = state.threats.filter((t) => hexDistance(world, t.tile, home.tile) > 10);
    revealDisc(world, state, home.tile, 5);
    const realm = world.realms[home.realm];
    if (realm) for (const s of world.sites) if (s.realm === realm.id) (state.sites[s.id] ??= {}).rumoured = true;
    (state.sites[home.id] ??= {}).visited = true;
    g.log(`${state.party.name} sets out from ${home.name}${realm ? `, in ${realm.name}` : ''}. The roads of the wide world lie open.`, 'info');
    g.log('You know the towns of your homeland by repute; beyond its borders the map is blank.', 'info');
    g.updateSight(false);
    g.changed();
    return g;
  }

  // -------------------------------------------------------------------------------------------------------
  // Change notification
  // -------------------------------------------------------------------------------------------------------

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  changed(): void {
    this.state.rng = this.rng.s;
    this.version++;
    for (const fn of this.listeners) fn();
  }

  log(text: string, tone: LogTone = 'info'): void {
    const s = this.state;
    s.log.push({ id: s.nextId++, time: s.time, tone, text });
    if (s.log.length > LOG_MAX) s.log.splice(0, s.log.length - LOG_MAX);
  }

  // -------------------------------------------------------------------------------------------------------
  // Party
  // -------------------------------------------------------------------------------------------------------

  /** A character's sheet: a companion hired on the road, or from the character provider. */
  characterSheet(id: string): CharacterSheet | null {
    return this.state.companions?.[id] ?? this.characters.sheet(id);
  }

  /** Hire a companion met on the road: their sheet is kept in the save from now on. */
  hireCompanion(sheet: CharacterSheet): void {
    (this.state.companions ??= {})[sheet.id] = sheet;
    this.recruit(sheet.id);
  }

  /** The member's sheet with the skills raised through experience. */
  sheetOf(m: PartyMember): CharacterSheet | null {
    const s = this.characterSheet(m.characterId);
    return s ? withImprovements(m.gear ? { ...s, equipment: m.gear } : s, m.improved) : null;
  }

  /** The sheet as the character provider has it (without overworld raises). */
  baseSheetOf(m: PartyMember): CharacterSheet | null {
    return this.characterSheet(m.characterId);
  }

  private sheets(): CharacterSheet[] {
    return this.state.party.members.map((m) => this.sheetOf(m)).filter((s): s is CharacterSheet => !!s);
  }

  traits(): SightTraits {
    const sh = this.sheets();
    return { scouts: sh.filter(isScout).length, elves: sh.filter(isElf).length, darkSight: sh.some(seesInDark) };
  }

  /** The party sneaks about as well as its average member. */
  stealth(): number {
    const sh = this.sheets();
    return sh.length ? sh.reduce((s, x) => s + stealthOf(x), 0) / sh.length : 10;
  }

  weather(): Weather {
    return weatherAt(this.world, this.state.time, this.state.party.tile);
  }

  sight() {
    return partySight(this.world, this.state, this.traits(), this.weather().sightPenalty);
  }

  recruit(characterId: string, quiet = false): void {
    const sheet = this.characterSheet(characterId);
    const p = this.state.party;
    if (!sheet || p.members.length >= MAX_PARTY || p.members.some((m) => m.characterId === characterId)) return;
    p.members.push({
      id: `m${this.state.nextId++}`,
      characterId,
      name: sheet.name,
      professionName: sheet.professionName,
      race: raceDef(sheet.race).name,
      health: 1,
      psy: 1,
      xp: 0,
      injuries: [],
      joinedDay: dayOf(this.state.time),
    });
    if (!quiet) this.log(`${sheet.name}, ${sheet.professionName.toLowerCase()}, joins the company.`, 'good');
    this.updateSight(false);
    this.changed();
  }

  dismiss(memberId: string): void {
    const p = this.state.party;
    if (p.members.length <= 1) return;
    const m = p.members.find((x) => x.id === memberId);
    if (!m) return;
    p.members = p.members.filter((x) => x !== m);
    this.log(`${m.name} leaves the company.`, 'info');
    this.updateSight(false);
    this.changed();
  }

  // -------------------------------------------------------------------------------------------------------
  // Experience (simulation/experience.ts)
  // -------------------------------------------------------------------------------------------------------

  /**
   * Experience for successful skill use (I 4563): the first success per skill since the member last slept gives
   * 1 EP (a perfect roll 1T3+1). Logs one line for the company.
   */
  awardEp(uses: MemberSkillUse[]): void {
    const parts: string[] = [];
    for (const m of this.state.party.members) {
      const sheet = this.sheetOf(m);
      if (!sheet) continue;
      const mine = uses.filter((u) => u.memberId === m.id);
      if (!mine.length) continue;
      const gains = earnEp(m, sheet, mine, this.rng);
      for (const gn of gains) this.characters.onExperience?.(m.characterId, gn.skill, gn.points, m.ep?.[gn.skill] ?? 0);
      if (gains.length) parts.push(`${m.name}: ${gains.map((gn) => `${skillName(sheet, gn.skill)} +${gn.points}${gn.perfect ? ' (perfect)' : ''}`).join(', ')}`);
    }
    if (parts.length) this.log(`Experience – ${parts.join('; ')}.`, 'good');
  }

  /** Bonus points for a completed mission (I 4582): every member may place them on any skill. */
  giveBonusEp(points: number, reason: string): void {
    for (const m of this.state.party.members) m.bonusEp = (m.bonusEp ?? 0) + points;
    this.log(`Each hero earns ${points} bonus experience point${points === 1 ? '' : 's'} for ${reason}, to place on any skill after a week's rest.`, 'good');
  }

  /** After a proper sleep (6 hours, 2 for Elves) skills can earn experience again. */
  private slept(m: PartyMember, hours: number): void {
    const s = this.baseSheetOf(m);
    if (s && hours >= epSleepNeed(s)) m.epUsed = [];
  }

  /** A full night at an inn: every member has slept. */
  sleptAtInn(): void {
    for (const m of this.state.party.members) m.epUsed = [];
  }

  /**
   * A week's rest in a settlement (I 4576–4580): seven days at the inn, meals included. Everyone heals fully and
   * turns experience points into skill values; `bonus` places bonus points (memberId → skill → points).
   */
  restWeek(costPerHead: number, bonus: Record<string, Record<string, number>> = {}): Raise[] {
    const st = this.state;
    const p = st.party;
    if (st.encounter || st.gameOver || p.aboard) return [];
    p.gold -= costPerHead * p.members.length + this.stabling(7);
    p.route = [];
    this.log('The company takes rooms for a week of rest.', 'settlement');
    // Meals at the inn: the company's own rations are spared.
    this.fed = true;
    for (let d = 0; d < 7 && !st.encounter; d++) this.passTime(24, true);
    this.fed = false;
    p.hunger = 0;
    p.hoursAwake = 0;
    const all: Raise[] = [];
    for (const m of p.members) {
      m.health = 1;
      m.psy = 1;
      m.injuries = [];
      m.epUsed = [];
      const base = this.baseSheetOf(m);
      if (!base) continue;
      const raises = convertEp(m, base, bonus[m.id] ?? {});
      for (const r of raises) this.characters.onSkillImproved?.(m.characterId, r.skill, r.from, r.to);
      if (raises.length) this.log(`${m.name} improves: ${raises.map((r) => `${r.name} ${r.from} → ${r.to}`).join(', ')}.`, 'good');
      all.push(...raises);
    }
    if (!all.length) this.log('A quiet week. Nobody had gathered enough experience to improve a skill.', 'info');
    this.updateSight();
    this.changed();
    return all;
  }

  /**
   * Train with a master for some weeks (simulation/training.ts, I 4532–4561). Fees and board are paid week by
   * week; each student makes two attribute rolls a week for EP in the skill, which become FV as soon as there are
   * enough (never above the attribute, and only while the master is more than 3 ahead). Training stops early if
   * the money runs out or something happens. Afterwards the stay counts as a week's rest: everyone is healed and
   * EP from the road are turned into FV too. Returns the number of weeks trained.
   */
  trainWithMaster(plan: TrainingPlan): number {
    const st = this.state;
    const p = st.party;
    const master = this.world.masters.find((m) => m.id === plan.masterId);
    if (!master || st.encounter || st.gameOver || p.aboard || !plan.lessons.length) return 0;
    const alone = plan.lessons.length === 1;
    const site = this.world.sites.find((s) => s.id === master.siteId)!;
    this.log(`The company settles in at ${site.name} while ${plan.lessons.length === 1 ? 'one of you trains' : `${plan.lessons.length} of you train`} with ${master.name}, ${master.title.toLowerCase()}.`, 'settlement');
    p.route = [];
    let weeks = 0;
    for (let w = 1; w <= plan.weeks; w++) {
      const cost = weeklyCost(this, plan);
      if (p.gold < cost) {
        this.log(`The money runs out after ${weeks} week${weeks === 1 ? '' : 's'} – the training ends.`, 'bad');
        break;
      }
      p.gold -= cost;
      this.fed = true;
      this.passTime(24 * 7, true);
      this.fed = false;
      if (st.encounter) break;
      weeks++;
      const lines: string[] = [];
      for (const l of plan.lessons) {
        const m = p.members.find((x) => x.id === l.memberId);
        const sheet = m && this.sheetOf(m);
        const skill = master.skills.find((s) => s.key === l.key);
        if (!m || !sheet || !skill) continue;
        const ls = lesson(master, sheet, l.key, skill.fv, alone);
        if (ls.reason) {
          lines.push(`${m.name}: ${ls.name} – ${ls.reason}`);
          continue;
        }
        const r = weekRolls(this, ls);
        m.ep ??= {};
        m.improved ??= {};
        m.ep[l.key] = (m.ep[l.key] ?? 0) + r.ep;
        if (m.improved[l.key] === undefined && ls.newSkill) m.improved[l.key] = 0;
        // Training EP become FV at once – up to the attribute, and while the master is still ahead.
        const before = ls.studentFv;
        for (;;) {
          const info = skillInfo(this.sheetOf(m)!, l.key);
          if (!info || info.costNext === null || (ls.cap !== null && info.fv >= ls.cap) || info.fv + 3 >= skill.fv || m.ep[l.key] < info.costNext) break;
          m.ep[l.key] -= info.costNext;
          m.improved[l.key] = (m.improved[l.key] ?? 0) + 1;
        }
        const after = skillInfo(this.sheetOf(m)!, l.key)?.fv ?? before;
        if (after > before) this.characters.onSkillImproved?.(m.characterId, l.key, before, after);
        lines.push(`${m.name}: ${ls.name} (${r.text}) +${r.ep} EP${after > before ? ` → FV ${before} → ${after}` : ''}`);
      }
      this.log(`Week ${w} of training – ${lines.join('; ')}.`, 'good');
    }
    if (weeks) {
      // A week or more off the road counts as the rest that turns experience into skill (I 4576).
      for (const m of p.members) {
        m.health = 1;
        m.psy = 1;
        m.injuries = [];
        m.epUsed = [];
        const base = this.baseSheetOf(m);
        if (!base) continue;
        const raises = convertEp(m, base, {}).filter((r) => !plan.lessons.some((l) => l.memberId === m.id && l.key === r.skill));
        for (const r of raises) this.characters.onSkillImproved?.(m.characterId, r.skill, r.from, r.to);
        if (raises.length) this.log(`${m.name} also improves from experience: ${raises.map((r) => `${r.name} ${r.from} → ${r.to}`).join(', ')}.`, 'good');
      }
      p.hunger = 0;
      p.hoursAwake = 0;
    }
    this.updateSight();
    this.changed();
    return weeks;
  }

  // -------------------------------------------------------------------------------------------------------
  // Gear, pack and animals (simulation/gear.ts)
  // -------------------------------------------------------------------------------------------------------

  /** Daily Rida roll at +10 for every rider (II 370–383); a failure is a small mishap. */
  private rideRolls(): void {
    const dice = { d: (n: number) => this.rng.int(1, n) };
    const mishaps: string[] = [];
    for (const m of this.state.party.members) {
      const s = this.sheetOf(m);
      if (!s) continue;
      const fv = rideFv(s);
      const r = rollSkill(dice, fv, fv + 10);
      if (r.outcome === 'success' || r.outcome === 'perfect') continue;
      m.health = Math.max(0.05, m.health - 0.04);
      mishaps.push(`${m.name} (Rida ${r.roll} vs ${fv + 10})`);
    }
    if (mishaps.length) this.log(`A horse shies and throws its rider: ${mishaps.join(', ')} – bruised, nothing worse.`, 'bad');
  }

  buyAnimal(kind: keyof typeof ANIMALS): void {
    const a = ANIMALS[kind];
    if (this.state.party.gold < a.price) return;
    this.state.party.gold -= a.price;
    const animal = newAnimal(this, kind, this.rng);
    (this.state.animals ??= []).push(animal);
    this.log(`You buy ${animal.name}, a ${a.name.toLowerCase()}, for ${a.price} sm with tack.`, 'settlement');
    this.changed();
  }

  sellAnimal(id: string): void {
    const share = marketShare(this.currentSite());
    const a = (this.state.animals ?? []).find((x) => x.id === id);
    if (!a || !share) return;
    const price = Math.round(ANIMALS[a.kind].price * share);
    this.state.animals = this.state.animals!.filter((x) => x !== a);
    this.state.party.gold += price;
    this.log(`You sell ${a.name} for ${price} sm.`, 'settlement');
    this.changed();
  }

  sellItem(uid: string): void {
    const share = marketShare(this.currentSite());
    const it = (this.state.inventory ?? []).find((x) => x.uid === uid);
    if (!it || !share) return;
    const price = Math.round(itemValue(it) * share);
    this.state.inventory = this.state.inventory!.filter((x) => x !== it);
    this.state.party.gold += price;
    this.log(`You sell ${itemName(it)} for ${price} sm.`, 'settlement');
    this.changed();
  }

  dropItem(uid: string): void {
    this.state.inventory = (this.state.inventory ?? []).filter((x) => x.uid !== uid);
    this.changed();
  }

  equipItem(memberId: string, uid: string): boolean {
    const m = this.state.party.members.find((x) => x.id === memberId);
    const it = (this.state.inventory ?? []).find((x) => x.uid === uid);
    if (!m || !it || this.state.encounter) return false;
    const ok = equip(this, m, it);
    if (ok) this.log(`${m.name} takes ${itemName(it)}.`, 'info');
    this.changed();
    return ok;
  }

  unequipItem(memberId: string, what: InvItemRef): void {
    const m = this.state.party.members.find((x) => x.id === memberId);
    if (!m || this.state.encounter) return;
    unequip(this, m, what);
    this.changed();
  }

  /**
   * Buy from a smith (simulation/smithy.ts). Body armour is made to measure for `forMemberId`. Quality work takes
   * time (house rule: a week for master work, two for eminent and mithril); the company boards in town meanwhile.
   * With `equipNow` the piece goes straight onto the member, otherwise into the pack.
   */
  buyFromSmith(smithId: string, kind: 'weapon' | 'armour', def: string, quality: QualityId | null, forMemberId: string, equipNow: boolean): boolean {
    const st = this.state;
    const p = st.party;
    const smith = this.world.smiths.find((s) => s.id === smithId);
    const m = p.members.find((x) => x.id === forMemberId);
    if (!smith || !m || st.encounter || p.aboard) return false;
    const id = variantId(def, quality);
    const price = listPrice(kind, id);
    const days = forgeDays(quality);
    const upkeep = days * (12 * p.members.length) + this.stabling(days);
    if (p.gold < price + upkeep) return false;
    p.gold -= price + upkeep;
    const sheet = this.sheetOf(m)!;
    const it: InvItem = { uid: `i${st.nextId++}`, kind, def: id, ...(kind === 'armour' && isSized(def) ? { size: sheet.attributes.STO } : {}) };
    if (days) {
      this.log(`${smith.name} sets to work on ${itemName(it)}. The company waits ${days} days in town (${upkeep} sm board and stabling).`, 'settlement');
      this.fed = true;
      for (let d = 0; d < days && !st.encounter; d++) this.passTime(24, true);
      this.fed = false;
      p.hunger = 0;
    }
    (st.inventory ??= []).push(it);
    this.log(`You buy ${itemName(it)} from ${smith.name} for ${price} sm.`, 'settlement');
    if (equipNow) equip(this, m, it);
    this.changed();
    return true;
  }

  /** Stabling for the animals for some nights (III 3584–3590). */
  stabling(nights: number): number {
    return (this.state.animals ?? []).reduce((s, a) => s + ANIMALS[a.kind].stable, 0) * nights;
  }

  useHerb(memberId: string): void {
    const p = this.state.party;
    const m = p.members.find((x) => x.id === memberId);
    if (!m || p.herbs <= 0 || m.health >= 1) return;
    p.herbs--;
    m.health = Math.min(1, m.health + 0.3);
    this.log(`Herbs are bound on ${m.name}’s wounds.`, 'good');
    this.changed();
  }

  // -------------------------------------------------------------------------------------------------------
  // Camp and night watch (simulation/camp.ts)
  // -------------------------------------------------------------------------------------------------------

  /** The night watch the company will keep: the chosen roster (still in the company), or a suggestion. */
  watchRoster(): string[] {
    const p = this.state.party;
    return p.watch ? p.watch.filter((id) => p.members.some((m) => m.id === id)) : suggestWatch(this);
  }

  setWatch(ids: string[]): void {
    this.state.party.watch = ids;
    this.changed();
  }

  /** Hours a camp made now would last: until dawn (at least 8) in the evening or at night, or on the march; else 8. */
  campHours(auto: boolean): number {
    const h = hourOfDay(this.state.time);
    const evening = h >= 18 || h < DAWN;
    return auto || evening ? Math.max(8, (DAWN - h + 24) % 24) : 8;
  }

  /**
   * Camp, keeping the night watch (`watch`: member ids, saved as the company's roster; default the roster).
   * Sleep heals a little; PSY comes back 1 point per hour of rest and 1 per 3 hours on watch (III 218–223);
   * too little sleep leaves the company tired. Raiders may come in the night – the watch decides whether they
   * are seen in time. The night passes hour by hour, so a raid strikes at its real time, in the dark, and only
   * the hours slept until then count. By hand the camp ends the march; an automatic camp keeps the route.
   */
  makeCamp(auto = false, watch?: string[]): void {
    if (this.state.encounter || this.state.gameOver || this.state.party.aboard) return;
    const p = this.state.party;
    if (watch) p.watch = watch;
    const b = biomeDef(this.world.biome[p.tile]);
    const hours = this.campHours(auto);
    const plan = planWatch(this, this.watchRoster(), hours);
    const reason = p.hoursAwake > MAX_LIGHT_HOURS ? 'Worn out after a long march, the company' : 'Night falls; the company';
    this.log(
      auto ? `${reason} makes camp in the ${b.name.toLowerCase()} until dawn.` : `You make camp in the ${b.name.toLowerCase()}${isNight(this.state.time) ? ' under the stars' : ''}.`,
      'travel',
    );
    const watches = Array.from(
      { length: plan.shifts },
      (_, k) => `${watchName(k, plan.shifts)} – ${plan.entries.filter((e) => e.shift === k).map((e) => e.member.name).join(' and ')}`,
    );
    this.log(plan.shifts ? `Night watch (${(hours / plan.shifts).toFixed(1).replace('.0', '')} h each): ${watches.join('; ')}.` : 'Nobody keeps watch – the whole company sleeps.', 'info');
    const keep = auto ? { route: p.route, waypoints: p.waypoints } : null;
    p.route = [];
    this.camp = plan;
    const raid = rollWandering(this.world, this.state, false, this.stealth() + 2, this.rng);
    const raidAt = raid ? this.rng.range(1, hours - 0.5) : Infinity;
    let slept = 0;
    while (slept < hours - 1e-9 && !this.state.encounter) {
      const step = Math.min(1, hours - slept, raidAt > slept ? raidAt - slept : 1);
      this.passTime(step, true);
      slept += step;
      if (raid && !this.state.encounter && slept >= raidAt - 1e-9) {
        this.campRaid(raid);
        break;
      }
    }
    // Rest: healing in proportion to the hours slept, PSY by the rules (1/h resting, 1 per 3 h on watch).
    const f = slept / hours;
    const healer = this.sheets().some((s) => s.profession === 'healer' || s.profession === 'monk');
    const short: string[] = [];
    for (const e of plan.entries) {
      const m = e.member;
      if (!p.members.includes(m)) continue;
      const heal = (p.rations > 0 ? 0.12 : 0.04) + (healer ? 0.08 : 0);
      m.health = Math.min(1, m.health + heal * ((e.restHours * f) / hours));
      m.psy = Math.min(1, m.psy + Math.min(e.psyMissing, Math.floor(e.restHours * f + (e.watchHours * f) / 3)) / Math.max(1, e.sheet.attributes.PSY));
      if (e.shortOfSleep || e.restHours * f < sleepNeed(e.sheet)) short.push(m.name);
      this.slept(m, e.restHours * f);
    }
    if (this.state.encounter) {
      p.hoursAwake = 8;
      this.camp = null;
      this.changed();
      return;
    }
    p.hoursAwake = short.length ? 6 : 0;
    if (short.length) this.log(`${short.join(' and ')} got too little sleep – the company will tire sooner today.`, 'bad');
    this.camp = null;
    if (keep) {
      p.route = keep.route;
      p.waypoints = keep.waypoints;
      this.log('At first light the company breaks camp and marches on.', 'travel');
    }
    this.updateSight();
    this.changed();
  }

  /** Raiders reach the sleeping camp: the watch (or a light sleeper) may see them in time. */
  private campRaid(e: NonNullable<WorldState['encounter']>): void {
    const plan = this.camp!;
    const check = checkRaid(this, plan, e.enemies);
    for (const line of check.lines) this.log(line, 'info');
    this.awardEp(check.uses);
    const who = e.title.replace(/^Ambush! /, '');
    if (check.outcome === 'spotted') {
      e.kind = 'band';
      e.ambush = false;
      e.defended = true;
      e.evadeChance = check.early ? 0.9 : 0.7;
      e.title = `Raiders in the night: ${who}`;
      e.text = `The watch spots them ${check.early ? 'far off' : 'creeping towards the camp'}. The company arms itself in silence and lies in wait in the dark – they will not see you until you strike.`;
      this.raise(e, 'Your watch raises the alarm!');
    } else if (check.outcome === 'woken') {
      e.kind = 'band';
      e.ambush = false;
      e.defended = false;
      e.evadeChance = 0.3;
      e.title = `Raiders in the night: ${who}`;
      e.text = 'A sleeper wakes at a snapped twig and shouts the alarm – the company scrambles up just as the raiders reach the camp.';
      this.raise(e, 'Woken in the night!');
    } else {
      e.kind = 'ambush';
      e.ambush = true;
      e.defended = false;
      e.evadeChance = 0;
      e.title = `Ambush! ${who}`;
      e.text = 'The raiders are among the bedrolls before anyone stirs.';
      this.raise(e, 'Your camp is overrun in the night!');
    }
  }

  /**
   * Should the company stop for the night before the next step? At nightfall (20–05) after at least 6 hours on
   * the move, or any time after 16 hours on the move – unless the route ends within 3 hours (push on and arrive),
   * the company is at sea (the crew sails on), or automatic camps are turned off.
   */
  campDue(): boolean {
    const p = this.state.party;
    if (p.autoCamp === false || p.aboard || !p.route.length || this.state.encounter) return false;
    const h = hourOfDay(this.state.time);
    const night = h >= NIGHTFALL || h < DAWN - 1;
    if (!(p.hoursAwake > MAX_LIGHT_HOURS || (night && p.hoursAwake >= 6))) return false;
    const o = this.opts();
    let left = 0;
    let prev = p.tile;
    p.route.forEach((t, k) => {
      left += stepHours(this.world, prev, t, o, k === p.route.length - 1) ?? 0;
      prev = t;
    });
    return left > 3 || p.waypoints.length > 0;
  }

  setAutoCamp(on: boolean): void {
    this.state.party.autoCamp = on;
    this.changed();
  }

  // -------------------------------------------------------------------------------------------------------
  // Hunting and fishing (simulation/foraging.ts)
  // -------------------------------------------------------------------------------------------------------

  /** Spend about 4 hours hunting, snaring and foraging. Returns null if it isn't possible here. */
  hunt(): ForageResult | null {
    if (huntBlocked(this)) return null;
    return this.forage(rollHunt(this), 'hunt');
  }

  /** Spend 3 hours fishing (by a river, lake or shore, or from the ship). */
  fish(): ForageResult | null {
    if (fishBlocked(this)) return null;
    return this.forage(rollFishing(this), 'fish');
  }

  private forage(res: ForageResult, kind: 'hunt' | 'fish'): ForageResult {
    const p = this.state.party;
    p.route = [];
    this.log(kind === 'hunt' ? `The company spends ${res.hours} hours hunting and foraging.` : `The company spends ${res.hours} hours fishing.`, 'travel');
    for (const line of res.lines) this.log(line, 'info');
    this.passTime(res.hours, false);
    p.rations += res.rations;
    this.log(
      res.rations ? `The ${kind === 'hunt' ? 'hunt' : 'fishing'} brings in ${res.rations} rations (now ${p.rations}).` : `The ${kind === 'hunt' ? 'hunters' : 'anglers'} come back empty-handed.`,
      res.rations ? 'good' : 'bad',
    );
    this.awardEp(res.uses);
    if (!this.state.encounter && !p.aboard) {
      const e = rollWandering(this.world, this.state, false, this.stealth(), this.rng);
      if (e) this.raise(e, 'While you were busy, something found you.');
    }
    this.updateSight();
    this.changed();
    return res;
  }

  /** Live off the land on the march (travel a quarter slower; the hunters roll every 8 hours). */
  setForaging(on: boolean): void {
    this.state.party.forage = on;
    this.state.party.forageHours = 0;
    this.changed();
  }

  canForageOnMarch(): boolean {
    return huntRoles(this).some((r) => r.canHunt);
  }

  // -------------------------------------------------------------------------------------------------------
  // Time
  // -------------------------------------------------------------------------------------------------------

  /** Let hours pass: rations are eaten, bands move, new days muster new bands. */
  passTime(hours: number, resting: boolean): void {
    const st = this.state;
    const p = st.party;
    const dayBefore = dayOf(st.time);
    const seenBefore = new Set(this.visibleThreats().map((t) => t.id));
    st.time += hours;
    if (!resting) p.hoursAwake += hours;
    if (!this.fed) p.hunger += (p.members.length * hours) / 24;
    let starving = false;
    while (p.hunger >= 1) {
      p.hunger -= 1;
      if (p.rations > 0) p.rations--;
      else starving = true;
    }
    if (starving) {
      for (const m of p.members) m.health = Math.max(0.05, m.health - 0.04);
      this.log('The company goes hungry. Find food soon!', 'bad');
    } else if (p.rations > 0 && p.rations <= p.members.length * 2) {
      if (dayOf(st.time) !== dayBefore) this.log(`Rations are running low (${p.rations} left) – hunt or fish to stretch them.`, 'bad');
    }
    for (let d = dayBefore + 1; d <= dayOf(st.time); d++) muster(this.world, st, d, this.rng);
    const contact = advanceThreats(this.world, st, hours, this.rng, this.stealth());
    if (contact.length && !st.encounter && this.camp) {
      // A band finds the camp: the night watch decides whether it is seen in time.
      this.campRaid(bandEncounter(this.world, st, contact[0], false, this.stealth(), this.rng));
    } else if (contact.length && !st.encounter) {
      const t = contact[0];
      const b = biomeDef(this.world.biome[p.tile]);
      const ambush = !seenBefore.has(t.id) && (b.height === 1 || b.id === 'marsh' || isNight(st.time)) && this.rng.chance(0.6);
      this.raise(bandEncounter(this.world, st, t, ambush, this.stealth(), this.rng));
    }
  }

  private raise(e: NonNullable<WorldState['encounter']>, prefix?: string): void {
    this.state.encounter = e;
    this.state.party.route = [];
    this.log(`${prefix ? `${prefix} ` : ''}${e.title}: ${e.text}`, 'danger');
  }

  // -------------------------------------------------------------------------------------------------------
  // Sight and discovery
  // -------------------------------------------------------------------------------------------------------

  updateSight(announce = true): void {
    this.visibleList = computeVisible(this.world, this.state, this.traits(), this.visible, this.weather().sightPenalty);
    const fresh = explore(this.state, this.visibleList);
    if (announce) this.announce(fresh);
    this.fogVersion++;
  }

  private announce(fresh: number[]): void {
    for (const i of fresh) {
      const k = this.world.siteAt.get(i);
      if (k === undefined) continue;
      const s = this.world.sites[k];
      if (this.state.sites[s.id]?.rumoured || this.state.sites[s.id]?.visited) continue;
      this.log(`You sight ${s.name}, ${article(siteKindName(s))}, to the ${compass(this, this.state.party.tile, s.tile)}.`, s.hostile ? 'danger' : 'discovery');
    }
  }

  /** Reveal a disc of the map (counsel, rumours). */
  revealAround(tile: number, r: number): void {
    const fresh = revealDisc(this.world, this.state, tile, r);
    for (const i of fresh) {
      const k = this.world.siteAt.get(i);
      if (k !== undefined) (this.state.sites[this.world.sites[k].id] ??= {}).rumoured = true;
    }
    this.fogVersion++;
    this.sitesVersion++;
  }

  /** Learn of an unexplored place of note near `from`. */
  rumour(from: number, quiet = false): void {
    const w = this.world;
    const range = 60 * (w.width / 256);
    const cands = w.sites
      .filter((s) => s.kind !== 'ferry' && !this.state.explored[s.tile] && !this.state.sites[s.id]?.rumoured)
      .map((s) => ({ s, d: hexDistance(w, from, s.tile) }))
      .filter((x) => x.d <= range)
      .sort((a, b) => a.d - b.d)
      .slice(0, 4);
    if (!cands.length) {
      if (!quiet) this.log('Nobody has anything new to tell.', 'info');
      return;
    }
    const { s, d } = this.rng.pick(cands);
    (this.state.sites[s.id] ??= {}).rumoured = true;
    revealDisc(w, this.state, s.tile, 1);
    this.fogVersion++;
    this.sitesVersion++;
    this.log(`${quiet ? 'The wizard names' : 'Rumour speaks of'} ${s.name}, ${article(siteKindName(s))} some ${d} leagues to the ${compass(this, from, s.tile)}.`, 'discovery');
  }

  visibleThreats(): Threat[] {
    return this.state.threats.filter((t) => this.visible[t.tile]);
  }

  // -------------------------------------------------------------------------------------------------------
  // Travel
  // -------------------------------------------------------------------------------------------------------

  private opts() {
    return travelOpts(this.state, this.traits().elves > 0);
  }

  /** Hostile camps are destinations, never waypoints. */
  private avoid = (i: number) => {
    const k = this.world.siteAt.get(i);
    if (k === undefined) return false;
    const s = this.world.sites[k];
    return s.hostile && !this.state.sites[s.id]?.cleared;
  };

  /** Plan a route from the party (or from the end of the current route if `append`). */
  plan(dest: number, append = false): Route | null {
    const p = this.state.party;
    const from = append && p.route.length ? p.route[p.route.length - 1] : p.tile;
    return findRoute(this.world, this.state, from, dest, this.opts(), this.avoid);
  }

  /** Set the route (or add a waypoint after the current route). Returns false if there is no way. */
  setDestination(dest: number, append = false): boolean {
    const p = this.state.party;
    if (this.state.encounter || this.state.gameOver) return false;
    if (append && p.route.length) {
      p.waypoints.push(dest);
      this.changed();
      return true;
    }
    const r = this.plan(dest);
    if (!r) return false;
    p.route = r.tiles;
    p.waypoints = [];
    this.changed();
    return true;
  }

  clearRoute(): void {
    this.state.party.route = [];
    this.state.party.waypoints = [];
    this.changed();
  }

  /** One step in a hex direction (0 = east, clockwise). */
  stepDirection(dir: number): StepReport {
    const p = this.state.party;
    const j = this.world.neighbours[p.tile * 6 + dir];
    if (j < 0) return { moved: false, stopped: 'The edge of the world.' };
    if (stepHours(this.world, p.tile, j, this.opts(), true) === null) return { moved: false, stopped: 'You cannot go that way.' };
    p.route = [j];
    p.waypoints = [];
    return this.step();
  }

  /** Walk (or sail) one hex along the route – or make camp first, if it is time. */
  step(): StepReport {
    const st = this.state;
    const p = st.party;
    const w = this.world;
    if (st.encounter || st.gameOver) return { moved: false, stopped: 'encounter' };
    if (!p.route.length && p.waypoints.length) {
      const next = p.waypoints.shift()!;
      const r = this.plan(next);
      if (r) p.route = r.tiles;
    }
    if (!p.route.length) return { moved: false };
    if (this.campDue()) {
      this.makeCamp(true);
      return this.state.encounter ? { moved: false, stopped: 'encounter' } : { moved: false, camped: true };
    }
    const from = p.tile;
    const next = p.route[0];
    const final = p.route.length === 1;
    let h = stepHours(w, from, next, this.opts(), final);
    if (h === null) {
      p.route = [];
      this.log('The way is blocked.', 'bad');
      this.changed();
      return { moved: false, stopped: 'blocked' };
    }
    if (p.hoursAwake > MAX_LIGHT_HOURS && !p.aboard) {
      h *= 1.25;
      if (p.hoursAwake - h <= MAX_LIGHT_HOURS) this.log('The company is weary – make camp soon, or travel will be slow.', 'bad');
    }
    const marchForage = !!p.forage && !p.aboard && this.canForageOnMarch();
    if (marchForage) h *= MARCH_SLOWDOWN;
    // Burden (III 3376) slows the march to the most loaded member's pace; riding (II 370) speeds it on open ground.
    if (!p.aboard) {
      const b = burden(this);
      if (b.factor === null) {
        p.route = [];
        this.log('The company is over-burdened and cannot move. Drop or sell something, or buy a pack animal.', 'bad');
        this.changed();
        return { moved: false, stopped: 'over-burdened' };
      }
      h *= b.factor * ridingFactor(this, next, (w.roads[from] & w.roads[next]) !== 0 || w.roads[next] !== 0);
    }
    const dayBeforeStep = dayOf(st.time);
    const seenBefore = new Set(this.visibleThreats().map((t) => t.id));
    const realmBefore = w.realm[from];
    const biomeBefore = w.biome[from];

    p.prevTile = from;
    p.tile = next;
    p.route.shift();
    st.stats.hexesTravelled++;
    if (p.aboard && p.vessel) {
      if (isWater(w, next)) p.vessel.tile = next;
      else {
        p.aboard = false;
        this.log(`You go ashore. The ${p.vessel.name} rides at anchor, waiting.`, 'travel');
      }
    } else if (p.vessel && next === p.vessel.tile) {
      p.aboard = true;
      this.log(`You board the ${p.vessel.name}.`, 'travel');
    }

    this.passTime(h, false);
    this.updateSight();
    if (dayOf(st.time) !== dayBeforeStep && ridingFactor(this, next, true) < 1) this.rideRolls();

    // Living off the land: the hunters range out along the way.
    if (marchForage) {
      p.forageHours = (p.forageHours ?? 0) + h;
      if (p.forageHours >= MARCH_FORAGE_HOURS) {
        p.forageHours -= MARCH_FORAGE_HOURS;
        const res = rollHunt(this);
        p.rations += res.rations;
        const best = res.lines.find((l) => / rations \(/.test(l));
        this.log(
          res.rations ? `Living off the land: the hunters bring in ${res.rations} rations (now ${p.rations}).${best ? ` ${best}` : ''}` : 'Living off the land: the hunters come back empty-handed.',
          res.rations ? 'good' : 'info',
        );
        this.awardEp(res.uses);
      }
    }

    const realm = w.realm[next];
    if (realm !== realmBefore) {
      if (realm >= 0) this.log(`You cross into ${w.realms[realm].name}.${w.realms[realm].hostile ? ' The air smells of smoke and iron.' : ''}`, w.realms[realm].hostile ? 'danger' : 'travel');
      else if (realmBefore >= 0) this.log('You leave the settled lands behind and enter the wilds.', 'travel');
    } else if (biomeBefore !== w.biome[next] && !p.aboard && this.rng.chance(0.25)) {
      this.log(BIOME_DEFS[BIOMES[w.biome[next]]].flavour, 'travel');
    }

    let stopped: string | undefined;
    const k = w.siteAt.get(next);
    if (k !== undefined && !st.encounter) {
      const s = w.sites[k];
      const sst = (st.sites[s.id] ??= {});
      const first = !sst.visited;
      sst.visited = true;
      this.sitesVersion++;
      updateQuests(this, { visited: s.id });
      if (s.hostile && !sst.cleared) {
        this.beginSiteFight(s, false);
      } else if (!p.route.length || first) {
        this.log(`You arrive at ${s.name}, ${article(siteKindName(s))}. ${first ? s.description : ''}`.trim(), 'settlement');
        if (s.kind !== 'village' || !p.route.length) stopped = 'arrived';
      }
    }
    if (!st.encounter) {
      const e = rollWandering(w, st, w.roads[next] !== 0, this.stealth(), this.rng);
      if (e) this.raise(e);
    }
    if (!st.encounter) {
      const ev = roadEvent(w, st, this.rng);
      if (ev) this.log(ev.text, ev.tone);
    }
    const newly = this.visibleThreats().filter((t) => !seenBefore.has(t.id));
    if (newly.length && !st.encounter) {
      const t = newly[0];
      this.log(`${t.name} sighted to the ${compass(this, p.tile, t.tile)}, ${hexDistance(w, p.tile, t.tile)} leagues off${t.hunting ? ' – and they have seen you!' : '.'}`, 'danger');
      stopped = 'threat';
    }
    if (st.encounter) stopped = 'encounter';
    if (stopped && stopped !== 'arrived') {
      p.route = [];
      p.waypoints = [];
    } else if (stopped === 'arrived' && p.route.length) {
      stopped = undefined;
    }
    this.changed();
    return { moved: true, stopped };
  }

  boardShip(): void {
    const p = this.state.party;
    if (!p.vessel || p.aboard) return;
    p.prevTile = p.tile;
    p.tile = p.vessel.tile;
    p.aboard = true;
    p.route = [];
    this.log(`You board the ${p.vessel.name}. Choose a course across the water.`, 'travel');
    this.updateSight();
  }

  /** Send the chartered ship home. */
  releaseShip(): void {
    const p = this.state.party;
    if (!p.vessel || p.aboard) return;
    this.log(`The ${p.vessel.name} sails for home.`, 'travel');
    p.vessel = null;
    this.changed();
  }

  teleport(tile: number): void {
    const p = this.state.party;
    p.prevTile = p.tile;
    p.tile = tile;
    p.route = [];
    p.waypoints = [];
    const k = this.world.siteAt.get(tile);
    if (k !== undefined) (this.state.sites[this.world.sites[k].id] ??= {}).visited = true;
    this.updateSight();
  }

  // -------------------------------------------------------------------------------------------------------
  // Queries for the UI
  // -------------------------------------------------------------------------------------------------------

  siteAt(tile: number): Site | null {
    const k = this.world.siteAt.get(tile);
    return k === undefined ? null : this.world.sites[k];
  }

  currentSite(): Site | null {
    return this.state.party.aboard ? null : this.siteAt(this.state.party.tile);
  }

  /** Known camps and ruins next to the company that are still guarded (to scout or attack from outside). */
  guardedNearby(): Site[] {
    const p = this.state.party;
    if (p.aboard) return [];
    const out: Site[] = [];
    for (let q = 0; q < 6; q++) {
      const j = this.world.neighbours[p.tile * 6 + q];
      const s = j >= 0 ? this.siteAt(j) : null;
      if (s && (s.hostile || s.kind === 'ruin' || s.kind === 'barrow') && !this.state.sites[s.id]?.cleared && this.siteKnown(s)) out.push(s);
    }
    return out;
  }

  /** Is a site shown on the map (explored or heard of)? */
  siteKnown(s: Site): boolean {
    return !!this.state.explored[s.tile] || !!this.state.sites[s.id]?.rumoured;
  }

  tileInfo(tile: number): TileInfo {
    const w = this.world;
    const site = this.siteAt(tile);
    const flow = w.riverFlow[tile];
    return {
      tile,
      explored: !!this.state.explored[tile],
      visible: !!this.visible[tile],
      biome: biomeDef(w.biome[tile]),
      realm: w.realm[tile] >= 0 ? w.realms[w.realm[tile]] : null,
      region: w.region[tile] >= 0 ? w.regions[w.region[tile]] : null,
      site,
      siteState: site ? (this.state.sites[site.id] ?? {}) : {},
      river: flow >= w.riverMajor ? 'great river' : flow > 0 ? 'river' : null,
      crossing: w.crossing[tile] === 2 ? 'bridge' : w.crossing[tile] === 1 ? 'ford' : null,
      road: w.roads[tile] !== 0,
      threats: this.visible[tile] ? this.state.threats.filter((t) => t.tile === tile) : [],
    };
  }

  timeOfDay(): { hour: number; day: number; phase: 'night' | 'dawn' | 'day' | 'dusk' } {
    const hour = hourOfDay(this.state.time);
    const phase = isNight(this.state.time) ? 'night' : isDusk(this.state.time) ? (hour < 12 ? 'dawn' : 'dusk') : 'day';
    return { hour, day: dayOf(this.state.time), phase };
  }

  // -------------------------------------------------------------------------------------------------------
  // Fights
  // -------------------------------------------------------------------------------------------------------

  /** The defenders of a site turn out (voluntary = the party attacks; then backing off is always possible). */
  beginSiteFight(s: Site, voluntary: boolean): void {
    const e = siteEncounter(this.state, s, garrisonOf(this, s), this.rng);
    e.evadeChance = voluntary ? 1 : 0.6;
    this.raise(e);
    this.changed();
  }

  /** Heroes able to fight (badly wounded members stay back with the baggage). */
  fighters(): PartyMember[] {
    return this.state.party.members.filter((m) => m.health >= 0.1 && this.sheetOf(m));
  }

  /** Everything the combat simulator needs for the pending encounter. */
  encounterRequest(): EncounterRequest | null {
    const e = this.state.encounter;
    if (!e) return null;
    const site = e.siteId ? this.world.sites.find((s) => s.id === e.siteId) : undefined;
    const b = biomeDef(this.world.biome[e.tile]);
    const battlefield =
      site?.kind === 'barrow' || site?.kind === 'ruin' ? 'dungeon' : site?.kind === 'stronghold' ? 'town' : site?.kind === 'mine' ? 'cave' : b.battlefield;
    const hour = hourOfDay(this.state.time);
    const light = battlefield === 'dungeon' ? 'dim' : hour >= 7 && hour < 18 ? 'day' : hour >= 5 && hour < 21 ? 'dim' : 'dark';
    return {
      id: e.id,
      title: e.title,
      heroes: this.fighters().map((m) => ({ memberId: m.id, sheet: this.sheetOf(m)!, health: m.health, psy: m.psy })),
      enemies: e.enemies.slice(0, MAX_SIDE).map((id) => ({ templateId: id, sheet: ENEMIES[id].sheet() })),
      battlefield,
      light,
      ambush: e.ambush,
      heroesHidden: !!e.defended,
      seed: e.seed,
    };
  }

  /** Fight it out with the AI on both sides. */
  autoResolve(): CombatOutcome | null {
    const req = this.encounterRequest();
    if (!req) return null;
    if (!req.heroes.length) {
      const o: CombatOutcome = { result: 'defeat', rounds: 0, heroes: [], enemiesDefeated: [], summary: ['Nobody is fit to fight.'] };
      this.resolve(o);
      return o;
    }
    const o = this.combat.autoResolve(req);
    this.resolve(o);
    return o;
  }

  /** Try to slip away. Returns true on success; on failure the enemy closes and the fight must be fought. */
  evade(): boolean {
    const st = this.state;
    const e = st.encounter;
    if (!e || e.evadeChance <= 0) return false;
    if (this.rng.chance(e.evadeChance)) {
      st.encounter = null;
      st.stats.evaded++;
      if (e.threatId) {
        const t = st.threats.find((x) => x.id === e.threatId);
        if (t) {
          t.hunting = false;
          t.budget = -6;
        }
      }
      if (e.kind === 'site') {
        // Walked into the camp: fall back the way you came. Attacked from next door: just don't go in.
        if (st.party.tile === e.tile) this.teleport(st.party.prevTile);
        this.log(e.evadeChance >= 1 ? 'You think better of it and withdraw.' : 'You fall back before they can close.', 'travel');
      } else this.log('You slip away into the wild before they can bring you to battle.', 'good');
      this.changed();
      return true;
    }
    e.evadeChance = 0;
    this.log('They cut off your escape – you must fight!', 'danger');
    this.changed();
    return false;
  }

  /** Apply a fight's result: wounds, deaths, experience, loot, cleared sites, routs. */
  resolve(o: CombatOutcome): void {
    const st = this.state;
    const p = st.party;
    const e = st.encounter;
    if (!e) return;
    st.encounter = null;
    // Experience for every skill used successfully in the fight (before anyone is struck from the roll).
    this.awardEp(o.skillUses ?? []);
    const victory = o.result === 'victory';
    const site = e.siteId ? this.world.sites.find((s) => s.id === e.siteId) : undefined;

    for (const r of o.heroes) {
      const m = p.members.find((x) => x.id === r.memberId);
      if (!m) continue;
      m.psy = r.psy;
      m.injuries = [...new Set([...m.injuries, ...r.injuries])].slice(-4);
      const dies = r.fate === 'dead' || (r.fate === 'dying' && !victory);
      if (dies) {
        p.members = p.members.filter((x) => x !== m);
        const cause = site ? `fell at ${site.name}` : `fell fighting ${e.title.replace(/^Ambush! /, '').toLowerCase()}`;
        st.fallen.push({ name: m.name, professionName: m.professionName, day: dayOf(st.time), cause });
        this.characters.onFallen?.(m.characterId, cause);
        this.log(`${m.name} ${cause}.`, 'bad');
        continue;
      }
      m.health = Math.max(r.fate === 'standing' ? 0.05 : 0.02, r.health);
      if (r.fate === 'dying') this.log(`${m.name} is dying – the others staunch the wounds just in time.`, 'bad');
    }

    if (victory) {
      st.stats.battlesWon++;
      const gold = o.enemiesDefeated.reduce((s, id) => s + this.rng.int(...(ENEMIES[id]?.gold ?? [0, 30])), 0);
      p.gold += gold;
      this.log(`Victory${o.rounds ? ` after ${o.rounds} rounds` : ''}! You take ${gold} sm from the fallen.`, 'combat');
      // Their gear: the better-armed (leaders and veterans) keep it in better shape.
      const loot = o.enemiesDefeated.flatMap((id) => {
        const t = ENEMIES[id];
        return t ? lootFrom(this, t.sheet(), t.power >= 1.6, this.rng) : [];
      });
      if (loot.length) {
        (st.inventory ??= []).push(...loot);
        this.log(`Loot: ${loot.map(itemName).join(', ')} (worth some ${loot.reduce((s, it) => s + itemValue(it), 0)} sm).`, 'good');
      }
      if (e.threatId) st.threats = st.threats.filter((t) => t.id !== e.threatId);
      if (site) {
        const sst = (st.sites[site.id] ??= {});
        sst.cleared = true;
        st.stats.sitesCleared++;
        this.sitesVersion++;
        // A destroyed camp's bands lose heart and scatter.
        if (site.hostile) st.threats = st.threats.filter((t) => t.home !== site.id);
        this.log(site.hostile ? `${site.name} is cleared! Its bands will trouble the land no more.` : `The guardians of ${site.name} are destroyed.`, 'good');
        updateQuests(this, { cleared: site.id });
      }
    } else if (o.result === 'defeat') {
      st.stats.battlesLost++;
      if (p.members.length) {
        const lost = Math.floor(p.gold / 2);
        p.gold -= lost;
        p.rations = Math.floor(p.rations * 0.6);
        for (const m of p.members) m.health = Math.max(0.1, m.health);
        const animals = st.animals ?? [];
        st.animals = animals.filter(() => this.rng.chance(0.5));
        const inv = st.inventory ?? [];
        st.inventory = inv.filter(() => this.rng.chance(0.5));
        if (animals.length > st.animals.length || inv.length > st.inventory.length)
          this.log(`In the rout ${animals.length - st.animals.length} animal(s) and ${inv.length - st.inventory.length} item(s) from the pack are lost.`, 'bad');
        const refuge = this.nearestRefuge();
        if (refuge) {
          this.passTime(12, true);
          this.teleport(refuge.tile);
          this.log(`Defeated, the survivors flee and limp into ${refuge.name}, losing ${lost} sm on the way.`, 'bad');
        } else this.log(`Defeated, the survivors scatter and regroup, losing ${lost} sm.`, 'bad');
      }
    } else {
      this.log('Neither side can win the day; both draw back.', 'combat');
      if (e.kind === 'site' && p.tile === e.tile) this.teleport(p.prevTile);
    }

    if (!p.members.length) {
      st.gameOver = true;
      this.log(`${p.name} is no more. Their tale ends here.`, 'bad');
    }
    this.updateSight();
    this.changed();
  }

  /** Nearest friendly settlement on the same land (for routs). */
  private nearestRefuge(): Site | null {
    const w = this.world;
    const here = this.state.party.tile;
    const lm = w.landmass[here];
    let best: Site | null = null;
    let bd = Infinity;
    for (const s of w.sites) {
      if (s.hostile || s.kind === 'ruin' || s.kind === 'barrow' || s.kind === 'ferry' || w.landmass[s.tile] !== lm) continue;
      const d = hexDistance(w, here, s.tile);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  }
}

function article(noun: string): string {
  return `${/^[aeiouAEIOU]/.test(noun) ? 'an' : 'a'} ${noun.toLowerCase()}`;
}
