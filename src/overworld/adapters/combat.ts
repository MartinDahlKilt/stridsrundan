import { generateMap } from '../../engine/mapgen';
import { DEFAULT_RULES, type RulesConfig } from '../../engine/rules';
import { CombatSession } from '../../engine/session';
import type { CombatantSetup } from '../../engine/state';
import type { Light, MapPreset, MapSize } from '../../engine/terrain';
import { LOCATIONS, LOCATION_NAMES, type CharacterSheet, type Combatant, type CombatState } from '../../engine/types';
import type { FightConfig } from '../../ui/App';

/**
 * Combat integration boundary.
 *
 * The overworld describes a fight as an EncounterRequest (who fights, where, in what light, who ambushes whom) and
 * gets a CombatOutcome back (who is still standing, health and PSY left, which enemies fell). It never looks
 * inside the fight. The default adapter below runs the existing simulator: `autoResolve` plays the fight
 * AI-vs-AI headlessly, `startInteractive` hands back a CombatSession for the existing CombatScreen with the heroes
 * under the player's control. Replace either function to route fights elsewhere.
 */
export interface EncounterHero {
  memberId: string;
  sheet: CharacterSheet;
  /** Health (fraction of total KP) and PSY (fraction) the hero brings from the road. */
  health: number;
  psy: number;
}

export interface EncounterEnemy {
  templateId: string;
  sheet: CharacterSheet;
}

export interface EncounterRequest {
  id: string;
  title: string;
  heroes: EncounterHero[];
  enemies: EncounterEnemy[];
  /** Battlefield setting (from the biome or the site). */
  battlefield: MapPreset;
  light: Light;
  /** The enemy starts hidden and can steal up on the heroes. */
  ambush: boolean;
  /** The heroes start hidden (they saw the enemy coming and lie in wait). */
  heroesHidden?: boolean;
  seed: number;
}

export type HeroFate = 'standing' | 'unconscious' | 'dying' | 'dead' | 'incapacitated';

export interface HeroResult {
  memberId: string;
  health: number;
  psy: number;
  fate: HeroFate;
  /** Lasting injuries worth noting on the road (badly hurt locations). */
  injuries: string[];
}

export interface CombatOutcome {
  result: 'victory' | 'defeat' | 'draw';
  rounds: number;
  heroes: HeroResult[];
  /** Template ids of the enemies who were taken out. */
  enemiesDefeated: string[];
  /** A few highlights from the combat log. */
  summary: string[];
  /** The heroes' skill rolls (for experience): member id, skill key, outcome. Optional for other adapters. */
  skillUses?: { memberId: string; skill: string; outcome: 'perfect' | 'success' | 'failure' | 'fumble' }[];
}

export interface InteractiveCombat {
  session: CombatSession;
  /** For the existing CombatScreen component. */
  config: FightConfig;
  /** Read the result (call when the fight is over; a fight left unfinished counts as a retreat/draw). */
  outcome(): CombatOutcome;
  /** Hand the heroes to the AI and play the rest of the fight out. */
  autoFinish(): void;
}

export interface CombatAdapter {
  autoResolve(req: EncounterRequest): CombatOutcome;
  startInteractive(req: EncounterRequest): InteractiveCombat;
}

// ---------------------------------------------------------------------------
// Default adapter: the existing simulator
// ---------------------------------------------------------------------------

function mapSize(total: number): MapSize {
  return total <= 4 ? 'small' : total <= 8 ? 'medium' : 'large';
}

function setups(req: EncounterRequest, heroController: 'human' | 'ai'): CombatantSetup[] {
  return [
    ...req.heroes.map((h) => ({ sheet: h.sheet, team: 0, controller: heroController, hidden: !!req.heroesHidden })),
    ...req.enemies.map((e) => ({ sheet: e.sheet, team: 1, controller: 'ai' as const, hidden: req.ambush })),
  ];
}

/** Wounds and spent PSY carry into the fight. */
function applyTravelState(c: Combatant, health: number, psy: number): void {
  const h = Math.max(0.05, Math.min(1, health));
  c.kpTotal.cur = Math.max(1, Math.round(c.kpTotal.max * h));
  // Old wounds are spread over the body, so each location keeps somewhat more than the total.
  const loc = Math.min(1, h + 0.2);
  for (const l of LOCATIONS) c.kp[l].cur = Math.max(1, Math.round(c.kp[l].max * loc));
  c.psy = Math.max(0, Math.round(c.psyMax * Math.max(0, Math.min(1, psy))));
}

function makeSession(req: EncounterRequest, heroController: 'human' | 'ai', rules: Partial<RulesConfig>): CombatSession {
  const merged = { ...DEFAULT_RULES, ...rules };
  const map = generateMap({ preset: req.battlefield, size: mapSize(req.heroes.length + req.enemies.length), seed: req.seed, light: req.light }, merged.grid);
  const session = new CombatSession(setups(req, heroController), req.seed, rules, map);
  // The generator has not started yet, so the combatants can still be adjusted.
  req.heroes.forEach((h, i) => applyTravelState(session.state.combatants[i], h.health, h.psy));
  return session;
}

/** Read a finished (or abandoned) fight back into overworld terms. */
export function outcomeOf(req: EncounterRequest, state: CombatState): CombatOutcome {
  const heroes: HeroResult[] = req.heroes.map((h, i) => {
    const c = state.combatants[i];
    const fate: HeroFate = c.status === 'active' ? 'standing' : (c.outKind ?? 'unconscious');
    const injuries = LOCATIONS.filter((l) => c.kp[l].cur <= 0).map((l) => `${LOCATION_NAMES[l]} badly wounded`);
    return {
      memberId: h.memberId,
      health: Math.max(0, c.kpTotal.cur) / Math.max(1, c.kpTotal.max),
      psy: Math.max(0, c.psy) / Math.max(1, c.psyMax),
      fate,
      injuries,
    };
  });
  const enemies = state.combatants.slice(req.heroes.length);
  const result = state.over && state.winner === 0 ? 'victory' : state.over && state.winner === 1 ? 'defeat' : 'draw';
  const summary = state.log
    .filter((e) => e.tone === 'critical' || (e.tone === 'status' && e.depth <= 1))
    .slice(-6)
    .map((e) => e.text);
  return {
    result,
    rounds: state.round,
    heroes,
    enemiesDefeated: enemies.map((c, k) => (c.status === 'out' ? req.enemies[k].templateId : null)).filter((x): x is string => !!x),
    summary,
    skillUses: (state.skillUses ?? []).flatMap((u) => {
      const i = state.combatants.findIndex((c) => c.id === u.id);
      return i >= 0 && i < req.heroes.length ? [{ memberId: req.heroes[i].memberId, skill: u.skill, outcome: u.outcome }] : [];
    }),
  };
}

export function createSimulatorCombatAdapter(rules: Partial<RulesConfig> = {}): CombatAdapter {
  return {
    autoResolve(req) {
      const s = makeSession(req, 'ai', rules);
      s.advance('untilHuman', 400000);
      return outcomeOf(req, s.state);
    },
    startInteractive(req) {
      const session = makeSession(req, 'human', rules);
      const config: FightConfig = {
        fighters: session.state.combatants.map((c, i) => ({ key: `ow-${i}`, presetId: c.sheet.id, controller: c.controller, team: c.team })),
        seed: req.seed,
        rules,
        pauseAfterEachAction: false,
      };
      return {
        session,
        config,
        outcome: () => outcomeOf(req, session.state),
        autoFinish() {
          for (const c of session.state.combatants) c.controller = 'ai';
          if (session.pending) session.autoAnswer();
          session.advance('untilHuman', 400000);
        },
      };
    },
  };
}

export const defaultCombatAdapter = createSimulatorCombatAdapter();
