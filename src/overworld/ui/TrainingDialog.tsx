import { useState } from 'react';
import { sheetSkills } from '../../data/skills';
import { previewConversion, skillInfo, type SkillInfo } from '../simulation/experience';
import type { OverworldGame } from '../simulation/game';
import { weekPrice } from '../simulation/settlements';
import type { PartyMember, Site } from '../world/types';

const CATEGORY: Record<SkillInfo['category'], string> = { primary: 'Primary', profession: 'Profession', secondary: 'Secondary', spell: 'Spell' };

/** Every skill a member could improve: those with EP saved first, then the rest of the sheet. */
function skillsOf(g: OverworldGame, m: PartyMember): SkillInfo[] {
  const sheet = g.sheetOf(m);
  if (!sheet) return [];
  const keys = new Set([...Object.keys(m.ep ?? {}), ...sheetSkills(sheet).map(([k]) => k), ...Object.keys(sheet.magic?.spells ?? {}).map((id) => `spell:${id}`)]);
  return [...keys]
    .map((k) => skillInfo(sheet, k))
    .filter((x): x is SkillInfo => !!x)
    .sort((a, b) => (m.ep?.[b.key] ?? 0) - (m.ep?.[a.key] ?? 0) || a.name.localeCompare(b.name));
}

/**
 * A week's rest (I 4576–4580): experience points become skill values. Base cost per FV: primary 2, profession 3,
 * secondary 5, spells by school value – times the multiplier for the FV the skill already has (I 1608–1680).
 * Bonus points from contracts can be placed on any skill first.
 */
export function TrainingDialog({ game, site, onClose }: { game: OverworldGame; site: Site; onClose: () => void }) {
  const members = game.state.party.members;
  const [who, setWho] = useState(members[0]?.id ?? '');
  const [bonus, setBonus] = useState<Record<string, Record<string, number>>>({});
  const m = members.find((x) => x.id === who) ?? members[0];
  const placed = (id: string) => Object.values(bonus[id] ?? {}).reduce((s, n) => s + n, 0);
  const left = (x: PartyMember) => (x.bonusEp ?? 0) - placed(x.id);
  const add = (skill: string, d: number) =>
    setBonus((b) => {
      const mine = { ...(b[m.id] ?? {}) };
      mine[skill] = Math.max(0, (mine[skill] ?? 0) + d);
      return { ...b, [m.id]: mine };
    });
  const base = m ? game.baseSheetOf(m) : null;
  const preview = m && base ? previewConversion(m, base, bonus[m.id] ?? {}) : [];
  const cost = weekPrice(site) * members.length;
  const rows = m ? skillsOf(game, m) : [];
  return (
    <div className="ow-modal-back">
      <div className="ow-modal sheet ow-train" role="dialog" aria-label="Rest a week and train">
        <h2>Rest a week and train</h2>
        <p className="small muted">
          Seven days at the inn in {site.name} ({cost} sm for the company, meals included). Everyone heals fully, and experience points earned on the
          road become skill values – they can't be cashed in while the adventure goes on (I 4576). Raising a skill costs its base cost (primary 2,
          profession 3, secondary 5; spells by school value) times the multiplier for the FV it already has; secondary skills can't exceed their
          attribute.
        </p>
        <div className="ow-train-tabs">
          {members.map((x) => (
            <button key={x.id} className={`small${x.id === m?.id ? ' on' : ''}`} onClick={() => setWho(x.id)}>
              {x.name}
              {(x.bonusEp ?? 0) > 0 && ` · ${left(x)} bonus`}
            </button>
          ))}
        </div>
        {m && (
          <>
            {preview.length > 0 ? (
              <p className="good small">After the week: {preview.map((r) => `${r.name} ${r.from} → ${r.to}`).join(', ')}.</p>
            ) : (
              <p className="muted small">Not enough experience yet to raise any skill.</p>
            )}
            <div className="ow-train-table">
              <table className="ow-watch">
                <thead>
                  <tr>
                    <th>Skill</th>
                    <th>Type</th>
                    <th>FV</th>
                    <th title="Experience points saved in the skill">EP</th>
                    <th title="EP needed to raise the FV by one">Next FV</th>
                    {(m.bonusEp ?? 0) > 0 && <th>Bonus</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const ep = m.ep?.[r.key] ?? 0;
                    const b = bonus[m.id]?.[r.key] ?? 0;
                    return (
                      <tr key={r.key} className={ep + b >= (r.costNext ?? Infinity) ? 'on' : ''}>
                        <td>{r.name}</td>
                        <td className="muted">{CATEGORY[r.category]}</td>
                        <td>{r.fv}</td>
                        <td>{ep || '—'}</td>
                        <td>{r.costNext === null ? `max (${r.cap})` : `${r.costNext} EP`}</td>
                        {(m.bonusEp ?? 0) > 0 && (
                          <td className="ow-bonus">
                            <button className="small" disabled={b <= 0} onClick={() => add(r.key, -1)} aria-label="less">
                              −
                            </button>
                            {b}
                            <button className="small" disabled={left(m) <= 0 || r.costNext === null} onClick={() => add(r.key, 1)} aria-label="more">
                              +
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
        <div className="ow-modal-actions">
          <button
            className="primary"
            disabled={game.state.party.gold < cost}
            onClick={() => {
              game.restWeek(weekPrice(site), bonus);
              onClose();
            }}
          >
            Rest a week ({cost} sm)
          </button>
          <button onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
