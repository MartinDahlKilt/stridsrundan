import type { CombatOutcome } from '../adapters/combat';
import { ENEMIES, groupPower } from '../adapters/enemies';
import { threatAssessment } from '../simulation/encounters';
import type { OverworldGame } from '../simulation/game';

/** A fight is about to break out: who, how bad, and the choice – command the battle, let it play out, or flee. */
export function EncounterDialog({ game, onFight, onAuto, onEvade }: { game: OverworldGame; onFight: () => void; onAuto: () => void; onEvade: () => void }) {
  const e = game.state.encounter;
  if (!e) return null;
  const counts = new Map<string, number>();
  for (const id of e.enemies.slice(0, 6)) counts.set(id, (counts.get(id) ?? 0) + 1);
  const fighters = game.fighters();
  const avgHealth = fighters.length ? fighters.reduce((s, m) => s + m.health, 0) / fighters.length : 0;
  const odds = threatAssessment(e.enemies, fighters.length, avgHealth);
  const site = e.siteId ? game.world.sites.find((s) => s.id === e.siteId) : null;
  const withdraw = e.kind === 'site';
  return (
    <div className="ow-modal-back">
      <div className={`ow-modal sheet ow-encounter ${e.ambush ? 'ambush' : ''}`} role="dialog" aria-label={e.title}>
        <div className="ow-encounter-sigil" aria-hidden="true">
          ⚔
        </div>
        <h2>{e.title}</h2>
        <p className="ow-encounter-text">{e.text}</p>
        <div className="ow-foes">
          {[...counts].map(([id, n]) => (
            <div key={id} className="ow-foe">
              <b>{n} × {ENEMIES[id].name}</b>
              <span className="muted small">{ENEMIES[id].sheet().description}</span>
            </div>
          ))}
        </div>
        <p className={`small ow-odds ${odds.tone}`}>
          {odds.label} – enemy strength {groupPower(e.enemies).toFixed(1)} against {fighters.length} hero{fighters.length === 1 ? '' : 'es'} fit to fight
          {e.ambush ? '. They have the drop on you (they start hidden).' : '.'}
        </p>
        {e.defended && (
          <p className="small good">
            Your watch saw them coming: your heroes start the fight <b>hidden</b>, lying in wait in the dark – they can strike first, even from
            behind.
          </p>
        )}
        {fighters.length < game.state.party.members.length && <p className="small warn">Badly wounded companions stay back with the baggage.</p>}
        <div className="ow-modal-actions">
          <button className="primary" disabled={!fighters.length} onClick={onFight} title="Open the combat simulator with your heroes under your command">
            Fight – take command
          </button>
          <button onClick={onAuto} title="Let the simulator fight the battle out (AI on both sides) and report the result">
            Auto-resolve
          </button>
          <button disabled={e.evadeChance <= 0} onClick={onEvade} title={e.evadeChance <= 0 ? 'There is no escape now' : undefined}>
            {withdraw ? (e.evadeChance >= 1 ? 'Withdraw' : 'Fall back') : 'Try to slip away'}
            {e.evadeChance > 0 && e.evadeChance < 1 ? ` (${Math.round(e.evadeChance * 100)}%)` : ''}
          </button>
        </div>
        {site && <p className="muted small">At {site.name}.</p>}
      </div>
    </div>
  );
}

/** After the battle. */
export function OutcomeDialog({ outcome, title, names, onClose }: { outcome: CombatOutcome; title: string; names: Record<string, string>; onClose: () => void }) {
  const head = outcome.result === 'victory' ? 'Victory!' : outcome.result === 'defeat' ? 'Defeat' : 'The fight is broken off';
  const fate: Record<string, string> = { standing: 'still standing', unconscious: 'knocked senseless', dying: 'at death’s door', dead: 'slain', incapacitated: 'out of the fight' };
  return (
    <div className="ow-modal-back">
      <div className={`ow-modal sheet ow-outcome ${outcome.result}`} role="dialog" aria-label={head}>
        <h2>{head}</h2>
        <p className="muted">
          {title}
          {outcome.rounds ? ` · ${outcome.rounds} rounds` : ''} · {outcome.enemiesDefeated.length} foe{outcome.enemiesDefeated.length === 1 ? '' : 's'} defeated
        </p>
        <ul className="ow-fates">
          {outcome.heroes.map((h) => {
            return (
              <li key={h.memberId} className={h.fate === 'dead' ? 'bad' : h.fate === 'standing' ? '' : 'warn'}>
                <b>{names[h.memberId] ?? 'A hero'}</b> – {fate[h.fate] ?? h.fate}
                {h.fate !== 'dead' && `, ${Math.round(h.health * 100)}% health`}
                {h.injuries.length > 0 && <span className="muted small"> ({h.injuries.join(', ')})</span>}
              </li>
            );
          })}
        </ul>
        {outcome.summary.length > 0 && (
          <details className="small">
            <summary>From the battle log</summary>
            <ul>
              {outcome.summary.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </details>
        )}
        <div className="ow-modal-actions">
          <button className="primary" onClick={onClose}>
            Onward
          </button>
        </div>
      </div>
    </div>
  );
}
