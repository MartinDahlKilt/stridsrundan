/**
 * The Wide Lands – the overworld section. Public surface for the rest of the app.
 *
 * - UI: <OverworldScreen customs onHome characters? combat? /> (App.tsx mounts it as the 'overworld' section).
 * - Integration points: CharacterProvider (adapters/character.ts) and CombatAdapter (adapters/combat.ts).
 * - Engine: generateWorld (generation/), OverworldGame (simulation/game.ts) – pure TypeScript, testable in Node.
 * - Persistence: save/load/export/import of the play state (persistence/save.ts).
 *
 * See docs/overworld.md.
 */
export { OverworldScreen } from './ui/OverworldScreen';
export { defaultCharacterProvider, hireCost, type CharacterProvider, type CharacterRef } from './adapters/character';
export {
  createSimulatorCombatAdapter,
  defaultCombatAdapter,
  outcomeOf,
  type CombatAdapter,
  type CombatOutcome,
  type EncounterRequest,
  type HeroResult,
  type InteractiveCombat,
} from './adapters/combat';
export { ENEMIES, bandMembers, garrisonFor, type EnemyTemplate } from './adapters/enemies';
export { generateWorld } from './generation';
export { OverworldGame, type GameDeps, type NewGameOptions } from './simulation/game';
export { clearSave, deserialise, downloadSave, exportSave, loadSave, serialise, writeSave, type SaveFile, type StorageLike } from './persistence/save';
export type * from './world/types';
