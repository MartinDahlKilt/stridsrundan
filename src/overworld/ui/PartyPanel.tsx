import { useState } from 'react';
import type { CharacterSheet } from '../../engine/types';
import { skillInfo, skillName } from '../simulation/experience';
import { BURDEN_LABEL, burden, mounted } from '../simulation/gear';
import type { OverworldGame } from '../simulation/game';
import type { PartyMember } from '../world/types';

function Bar({ value, kind, label }: { value: number; kind: 'hp' | 'psy'; label: string }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className={`ow-bar ${kind}`} title={`${label}: ${Math.round(v * 100)}%`}>
      <div style={{ width: `${v * 100}%` }} />
    </div>
  );
}

/** Experience saved per skill, raises so far, and bonus points to place. */
function Experience({ member, sheet }: { member: PartyMember; sheet: CharacterSheet }) {
  const ep = Object.entries(member.ep ?? {}).filter(([, n]) => n > 0);
  const raised = Object.entries(member.improved ?? {}).filter(([, n]) => n > 0);
  if (!ep.length && !raised.length && !member.bonusEp) return <div className="muted">No experience yet – succeed at a skill to earn some.</div>;
  return (
    <div className="ow-exp">
      {ep.length > 0 && (
        <div>
          EP:{' '}
          {ep
            .map(([k, n]) => {
              const info = skillInfo(sheet, k);
              return `${skillName(sheet, k)} ${n}${info?.costNext ? `/${info.costNext}` : ''}`;
            })
            .join(', ')}
        </div>
      )}
      {(member.bonusEp ?? 0) > 0 && <div>Bonus points to place: {member.bonusEp}</div>}
      {raised.length > 0 && <div className="good">Improved: {raised.map(([k, n]) => `${skillName(sheet, k)} +${n}`).join(', ')}</div>}
    </div>
  );
}

/** The company: heroes with health and PSY, supplies, and the state of the march. */
export function PartyPanel({ game, onInventory }: { game: OverworldGame; onInventory: () => void }) {
  const load = burden(game);
  const worst = load.members.reduce<number | null>((w, x) => (x.penalty === null || w === null ? null : Math.min(w, x.penalty)), 0);
  const p = game.state.party;
  const [open, setOpen] = useState<string | null>(null);
  const sight = game.sight();
  const days = p.members.length ? p.rations / p.members.length : 0;
  return (
    <div className="ow-party sheet">
      <div className="ow-panel-head">
        <h4>{p.name}</h4>
        <span className="muted small">{p.members.length}/6</span>
      </div>
      <ul className="ow-members">
        {p.members.map((m) => {
          const sheet = game.sheetOf(m);
          const status = m.health < 0.1 ? 'down' : m.health < 0.5 ? 'wounded' : 'ready';
          return (
            <li key={m.id} className={`ow-member ${status}`}>
              <button className="ow-member-row" onClick={() => setOpen(open === m.id ? null : m.id)} title="Show details">
                <span className="ow-member-name">{m.name}</span>
                <span className="muted small">
                  {m.race} {m.professionName.replace(/\s*\(.*\)/, '')}
                </span>
                <Bar value={m.health} kind="hp" label="Health (KP)" />
                <Bar value={m.psy} kind="psy" label="PSY" />
              </button>
              {open === m.id && (
                <div className="ow-member-detail small">
                  <div>
                    Health {Math.round(m.health * 100)}% · PSY {Math.round(m.psy * 100)}%
                  </div>
                  {sheet && <Experience member={m} sheet={sheet} />}
                  {sheet && (
                    <div className="muted">
                      STY {sheet.attributes.STY} · FYS {sheet.attributes.FYS} · SMI {sheet.attributes.SMI} · PSY {sheet.attributes.PSY}
                      {sheet.magic ? ` · ${Object.keys(sheet.magic.spells).length} spells` : ''}
                    </div>
                  )}
                  {sheet && <div className="muted">{sheet.equipment.loadouts.map((l) => l.name).join(' / ')}</div>}
                  {m.injuries.length > 0 && <div className="bad">{m.injuries.join(', ')}</div>}
                  {status === 'down' && <div className="warn">Too badly hurt to fight – rest or use herbs.</div>}
                  <div className="ow-member-actions">
                    <button className="small" disabled={p.herbs <= 0 || m.health >= 1} onClick={() => game.useHerb(m.id)}>
                      Use herbs ({p.herbs})
                    </button>
                    <button className="small" disabled={p.members.length <= 1} onClick={() => confirm(`Dismiss ${m.name} from the company?`) && game.dismiss(m.id)}>
                      Dismiss
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="ow-supplies">
        <span title="Silver coins (sm) – 10 sm make a gold coin">
          <b>◉</b> {p.gold} sm
        </span>
        <span title={`Rations – about ${days.toFixed(1)} days for the company`} className={days < 2 ? 'bad' : ''}>
          <b>❖</b> {p.rations} rations
        </span>
        <span title="Healing herbs">
          <b>✿</b> {p.herbs} herbs
        </span>
      </div>
      <div className="small ow-load">
        <span title="Pack weight / what the animals carry">
          Pack {load.packKg} kg{load.animalKg ? ` (animals carry ${load.animalKg})` : ''} ·{' '}
          <span className={worst === null || worst < -1 ? 'bad' : ''}>{BURDEN_LABEL(worst)}</span>
          {(game.state.animals ?? []).length > 0 && ` · ${(game.state.animals ?? []).length} animal${(game.state.animals ?? []).length === 1 ? '' : 's'}${mounted(game) ? ', mounted' : ''}`}
        </span>
        <button className="small" onClick={onInventory}>
          Pack & gear{(game.state.inventory ?? []).length ? ` (${(game.state.inventory ?? []).length})` : ''}
        </button>
      </div>
      <div className="muted small ow-sight">
        Sight {sight.radius} leagues{p.aboard && p.vessel ? ` · aboard the ${p.vessel.name}` : p.vessel ? ` · ship at anchor` : ''}
        {p.hoursAwake > 16 ? ' · weary' : ''}
      </div>
    </div>
  );
}
