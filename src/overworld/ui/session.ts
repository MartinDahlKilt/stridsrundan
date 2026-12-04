import type { CharacterProvider } from '../adapters/character';
import type { CombatAdapter } from '../adapters/combat';
import { generateWorld } from '../generation';
import { autosaver, clearSave, loadSave, writeSave } from '../persistence/save';
import { OverworldGame, type NewGameOptions } from '../simulation/game';
import type { WorldState } from '../world/types';

/**
 * Keeps the running game alive while the player is in another section of the app (switching tabs doesn't
 * regenerate the world or lose anything), loads it from localStorage on first visit, and autosaves on change.
 */
let current: OverworldGame | null = null;
const saver = autosaver(() => current?.state ?? null);
let unsub: (() => void) | null = null;

function attach(g: OverworldGame): OverworldGame {
  unsub?.();
  current = g;
  // Handy in the dev console (and for browser tests): window.__overworld.state …
  if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __overworld: OverworldGame }).__overworld = g;
  unsub = g.subscribe(() => saver.touch());
  return g;
}

/** The game already in memory (instant), or null. */
export function gameInMemory(deps: { characters: CharacterProvider; combat: CombatAdapter }): OverworldGame | null {
  if (!current) return null;
  current.characters = deps.characters;
  current.combat = deps.combat;
  return current;
}

/** The game in memory, or the saved one (regenerates its world – takes a moment), or null. */
export function currentGame(deps: { characters: CharacterProvider; combat: CombatAdapter }): OverworldGame | null {
  if (current) return gameInMemory(deps);
  const state = loadSave();
  if (!state) return null;
  return attach(new OverworldGame(generateWorld(state.seed, state.size), state, deps));
}

export function hasSavedGame(): boolean {
  return !!current || !!(typeof localStorage !== 'undefined' && localStorage.getItem('stridsrundan.overworld.save'));
}

export function startNewGame(opts: NewGameOptions, deps: { characters: CharacterProvider; combat: CombatAdapter }): OverworldGame {
  const g = attach(OverworldGame.create(opts, deps));
  writeSave(g.state);
  return g;
}

export function loadGameState(state: WorldState, deps: { characters: CharacterProvider; combat: CombatAdapter }): OverworldGame {
  const g = attach(new OverworldGame(generateWorld(state.seed, state.size), state, deps));
  writeSave(g.state);
  return g;
}

export function forgetGame(): void {
  unsub?.();
  unsub = null;
  current = null;
  clearSave();
}

/** Save now (leaving the page, switching sections). */
export const flushSave = () => saver.flush();
/** Schedule a save without notifying listeners (camera moves). */
export const touchSave = () => saver.touch();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => saver.flush());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saver.flush();
  });
}
