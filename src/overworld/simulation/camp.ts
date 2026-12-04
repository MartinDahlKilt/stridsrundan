import { createCombatant } from '../../engine/character';
import { sneakFV, spotDangerCL } from '../../engine/facing';
import { rollSkill, type SkillRoll } from '../../engine/skill';
import type { CharacterSheet } from '../../engine/types';
import { ENEMIES } from '../adapters/enemies';
import type { PartyMember } from '../world/types';
import type { MemberSkillUse, OverworldGame } from './game';
import { isNight } from './visibility';

/**
 * Making camp and keeping watch.
 *
 * Rules used:
 * - PSY comes back at 1 point per hour of complete rest, or 1 per 3 hours of physical activity (III 218–223).
 *   Standing watch counts as activity.
 * - A night's sleep: a sleep period of 8 hours, 4 for Elves (TL ≈200); at least 6 hours count as a night's sleep
 *   (HH 764). Less than that leaves the company short of sleep (it tires sooner the next day).
 * - Noticing danger is Upptäcka fara (I 2680). Sleepers notice far worse – the monster tables give sleeping
 *   creatures about half (e.g. "Upptäcka fara (vaken) 19 / (sovande) 9", II ≈2633).
 * - Sneaking up is Smyga; metal armour clinks and halves it (III 2971–2974). Opposed as in the simulator
 *   (combat-rules §7.5): the watcher's CL is reduced by the sneak's differensvärde. Smyga and Upptäcka fara are
 *   counted exactly as the simulator counts them (engine/facing.ts: race bonuses, great helm −5, bounty hunter 17).
 * - House rules: a group sneaks as well as its clumsiest member; darkness gives the raiders +5 (the simulator's
 *   darkness bonus for hiding); the watch is split into at most three watches, with two watchers each when there
 *   are more than three.
 */

const MIN_SLEEP = 6;
const ELF_SLEEP = 4;
const MAX_WATCHES = 3;

/** "first", "middle", "last" (or "all night" for a lone watcher). */
export const watchName = (shift: number, shifts: number) => (shifts === 1 ? 'all night' : shifts === 2 ? ['first', 'last'][shift] : ['first', 'middle', 'last'][shift]);

export const sleepNeed = (s: CharacterSheet) => (s.race === 'elf' ? ELF_SLEEP : MIN_SLEEP);

const asCombatant = (s: CharacterSheet) => createCombatant(s, 'camp', 0, 'ai', { x: 0, y: 0 });

/**
 * Upptäcka fara as the simulator counts it (engine/facing.ts): FV or base chance, race bonus (Elves +4,
 * half-elves +2); a bounty hunter never has less than CL 17. The great helm's −5 doesn't apply: nobody keeps one
 * on by the campfire.
 */
export function spotDanger(s: CharacterSheet): { fv: number; floor: number } {
  const bare = { ...s, equipment: { ...s.equipment, armour: s.equipment.armour.filter((a) => a !== 'greatHelm') } };
  const r = spotDangerCL(asCombatant(bare));
  return { fv: r.fv, floor: r.floor };
}

export interface WatchEntry {
  member: PartyMember;
  sheet: CharacterSheet;
  watching: boolean;
  /** Which watch (0 first, 1 middle, 2 last) – watchers only. */
  shift: number;
  watchHours: number;
  restHours: number;
  /** PSY points back (rest 1/h, watch 1 per 3 h), capped at what is missing. */
  psyGain: number;
  psyMissing: number;
  shortOfSleep: boolean;
  spot: { fv: number; floor: number };
}

export interface WatchPlan {
  hours: number;
  shifts: number;
  entries: WatchEntry[];
}

/** Who watches when, and what it costs each of them in rest. */
export function planWatch(g: OverworldGame, watcherIds: string[], hours: number): WatchPlan {
  const members = g.state.party.members.filter((m) => g.sheetOf(m));
  const watchers = watcherIds.filter((id) => members.some((m) => m.id === id));
  const shifts = Math.min(MAX_WATCHES, watchers.length);
  const shiftHours = shifts ? hours / shifts : 0;
  const entries = members.map((m) => {
    const sheet = g.sheetOf(m)!;
    const k = watchers.indexOf(m.id);
    const watching = k >= 0;
    const watchHours = watching ? shiftHours : 0;
    const restHours = hours - watchHours;
    const psyMissing = Math.round(sheet.attributes.PSY * (1 - m.psy));
    return {
      member: m,
      sheet,
      watching,
      shift: watching ? k % shifts : -1,
      watchHours,
      restHours,
      psyGain: Math.min(psyMissing, Math.floor(restHours + watchHours / 3)),
      psyMissing,
      shortOfSleep: restHours < sleepNeed(sheet),
      spot: spotDanger(sheet),
    };
  });
  return { hours, shifts, entries };
}

/**
 * A sensible watch: the sharpest eyes among those who can spare the sleep. Wounded heroes and casters short of
 * PSY rest. As many watches as it takes for every watcher to still get a night's sleep (6 hours, HH 764) – three
 * for a 10-hour night – but at least two, if that many can be spared. Elves (4 hours' sleep) are favoured.
 */
export function suggestWatch(g: OverworldGame, hours = g.campHours(false)): string[] {
  const members = g.state.party.members.filter((m) => g.sheetOf(m));
  if (members.length <= 1) return [];
  const needsRest = (m: PartyMember) => m.health < 0.5 || (!!g.sheetOf(m)!.magic && m.psy < 0.75);
  const score = (m: PartyMember) => {
    const s = g.sheetOf(m)!;
    return spotDanger(s).fv + (s.race === 'elf' ? 4 : 0);
  };
  const able = members.filter((m) => m.health >= 0.1 && !needsRest(m)).sort((a, b) => score(b) - score(a));
  let enough = MAX_WATCHES;
  for (let n = 1; n <= MAX_WATCHES; n++)
    if (hours - hours / n >= MIN_SLEEP) {
      enough = n;
      break;
    }
  return able.slice(0, Math.max(Math.min(2, able.length), Math.min(enough, able.length))).map((m) => m.id);
}

export type RaidOutcome = 'spotted' | 'woken' | 'surprised';

export interface RaidCheck {
  outcome: RaidOutcome;
  /** Spotted with a perfect roll: seen far off. */
  early: boolean;
  lines: string[];
  /** The heroes' Upptäcka fara rolls, for experience. */
  uses: MemberSkillUse[];
}

const fmt = (r: SkillRoll) => `${r.roll} vs ${r.cl}${r.outcome === 'perfect' ? ', perfect' : r.outcome === 'fumble' ? ', fumble' : ''}`;
const ok = (r: SkillRoll) => r.outcome === 'success' || r.outcome === 'perfect';

/** Smyga of an enemy template, as the simulator counts it (halved in metal armour, III 2971–2974). */
function sneakOf(id: string): { fv: number; note: string; name: string } {
  const s = ENEMIES[id]?.sheet();
  if (!s) return { fv: 5, note: '', name: id };
  return { ...sneakFV(asCombatant(s)), name: s.name };
}

/** Raiders creep up on the camp: does the watch (or a light sleeper) notice them in time? */
export function checkRaid(g: OverworldGame, plan: WatchPlan, raiders: string[]): RaidCheck {
  const dice = { d: (n: number) => g.rng.int(1, n) };
  const lines: string[] = [];
  const uses: MemberSkillUse[] = [];
  const dark = isNight(g.state.time) ? 5 : 0;
  // The clumsiest raider gives the group away.
  const sneak = raiders.map(sneakOf).sort((a, b) => a.fv - b.fv)[0] ?? { fv: 5, note: '', name: 'raider' };
  const s = rollSkill(dice, sneak.fv, sneak.fv + dark);
  const diff = ok(s) ? s.cl - s.roll : 0;
  lines.push(`The raiders creep closer – ${sneak.name}, Smyga ${fmt(s)}${dark ? ' (+5 darkness)' : ''}${sneak.note}${diff ? `: −${diff} to notice them` : ': they are heard coming'}.`);

  const watchers = plan.entries.filter((e) => e.watching && e.member.health >= 0.1);
  if (watchers.length) {
    const shift = g.rng.int(0, plan.shifts - 1);
    const onDuty = watchers.filter((e) => e.shift === shift);
    for (const w of onDuty) {
      const r = rollSkill(dice, w.spot.fv, Math.max(w.spot.floor, w.spot.fv - diff));
      uses.push({ memberId: w.member.id, skill: 'spotDanger', outcome: r.outcome });
      lines.push(`${w.member.name} is on watch – Upptäcka fara ${fmt(r)}.`);
      if (ok(r)) return { outcome: 'spotted', early: r.outcome === 'perfect', lines, uses };
    }
  } else lines.push('Nobody keeps watch.');

  for (const e of plan.entries.filter((x) => !x.watching)) {
    const sleeping = Math.floor(e.spot.fv / 2);
    const r = rollSkill(dice, sleeping, sleeping - diff);
    uses.push({ memberId: e.member.id, skill: 'spotDanger', outcome: r.outcome });
    if (ok(r)) {
      lines.push(`${e.member.name} wakes with a start – Upptäcka fara asleep (half) ${fmt(r)}.`);
      return { outcome: 'woken', early: false, lines, uses };
    }
  }
  lines.push('Nobody wakes.');
  return { outcome: 'surprised', early: false, lines, uses };
}
