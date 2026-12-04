import { CombatScreen } from '../../ui/CombatScreen';
import type { CombatOutcome, InteractiveCombat } from '../adapters/combat';

/**
 * A fight from the overworld, played in the existing combat simulator screen with the heroes under the player's
 * control. When it is over, "Return to the map" hands the outcome back.
 */
export function BattleView({ fight, title, onDone }: { fight: InteractiveCombat; title: string; onDone: (o: CombatOutcome) => void }) {
  return (
    <div className="ow-battle">
      <CombatScreen
        session={fight.session}
        config={fight.config}
        onNewFight={() => undefined}
        onRematch={() => undefined}
        embedded={{
          title: `⚔ ${title}`,
          exitLabel: 'Return to the map ▶',
          onExit: () => onDone(fight.outcome()),
          onAutoFinish: () => fight.autoFinish(),
        }}
      />
    </div>
  );
}
