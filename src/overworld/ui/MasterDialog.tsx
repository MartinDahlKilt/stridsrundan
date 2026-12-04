import { useState } from 'react';
import type { OverworldGame } from '../simulation/game';
import { BOARD, lessonsFor, weeklyCost, weeklyFee, type TrainingPlan } from '../simulation/training';

const RACE = { human: 'Human', elf: 'Elf', dwarf: 'Dwarf', halfelf: 'Half-elf' } as const;

/**
 * Training with a master (I 4532–4561): choose who trains which skill and for how many weeks. Shows each
 * student's weekly rolls (two attribute rolls, each success 1 EP), the fee (150 sm a week, magic 300; ×1.5 for a
 * student of another race, ×3 for a lone student; academies by the year and by KAR) and board for the company.
 */
export function MasterDialog({ game, masterId, onClose }: { game: OverworldGame; masterId: string; onClose: () => void }) {
  const master = game.world.masters.find((m) => m.id === masterId)!;
  const site = game.world.sites.find((s) => s.id === master.siteId)!;
  const members = game.state.party.members;
  const [pick, setPick] = useState<Record<string, string>>({});
  const [weeks, setWeeks] = useState(2);
  const lessons = Object.entries(pick)
    .filter(([, k]) => k)
    .map(([memberId, key]) => ({ memberId, key }));
  const alone = lessons.length === 1;
  const plan: TrainingPlan = { masterId, lessons, weeks };
  const perWeek = lessons.length ? weeklyCost(game, plan) : 0;
  const total = perWeek * weeks;
  const gold = game.state.party.gold;
  return (
    <div className="ow-modal-back">
      <div className="ow-modal sheet ow-train" role="dialog" aria-label={`Train with ${master.name}`}>
        <h2>
          {master.name} <span className="muted small">– {master.title}</span>
        </h2>
        <p className="small muted">
          {RACE[master.race]}, INT {master.INT}, at {site.name}. {master.lore}
        </p>
        <p className="small">
          Teaches:{' '}
          {master.skills.map((s, i) => {
            const l = lessonsFor(game, master, members[0], false).find((x) => x.key === s.key);
            return (
              <span key={s.key}>
                {i ? ', ' : ''}
                <b>{l?.name ?? s.key}</b> {s.fv}
              </span>
            );
          })}
          .
        </p>
        <p className="small muted">
          Eight hours a day, six days a week. Each week a student rolls their attribute twice (+1 per FV the master has over 18, +5 when training
          alone); every success is an experience point, and those become skill values as soon as there are enough – but never above the attribute,
          and only while the master is more than 3 ahead. The week costs{' '}
          {master.academy ? 'the academy’s fee (10 000 sm a year, adjusted by KAR)' : `${master.magic ? 300 : 150} sm a student (×1.5 if of another race, ×3 alone)`} plus{' '}
          {BOARD} sm board for everyone in the company.
        </p>
        <div className="ow-train-table">
          <table className="ow-watch">
            <thead>
              <tr>
                <th>Hero</th>
                <th>Learns</th>
                <th>FV</th>
                <th title="Each of the two weekly rolls">Roll</th>
                <th>Fee / week</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => {
                const ls = lessonsFor(game, master, m, alone && !!pick[m.id]);
                const chosen = ls.find((l) => l.key === pick[m.id]);
                const sheet = game.sheetOf(m);
                return (
                  <tr key={m.id} className={chosen ? 'on' : ''}>
                    <td>
                      <b>{m.name}</b>
                    </td>
                    <td>
                      <select value={pick[m.id] ?? ''} onChange={(e) => setPick({ ...pick, [m.id]: e.target.value })}>
                        <option value="">— does not train —</option>
                        {ls.map((l) => (
                          <option key={l.key} value={l.key} disabled={!!l.reason} title={l.reason ?? undefined}>
                            {l.name}
                            {l.newSkill ? ' (new)' : ''}
                            {l.reason ? ` – ${l.reason}` : ''}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{chosen ? `${chosen.studentFv}${chosen.cap !== null ? ` (max ${Math.min(chosen.cap, chosen.masterFv - 4)})` : ` (max ${chosen.masterFv - 4})`}` : '—'}</td>
                    <td>{chosen ? `${chosen.attribute} ${chosen.cl}` : '—'}</td>
                    <td>{chosen && sheet ? `${weeklyFee(master, sheet, alone)} sm` : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="ow-form-row">
          <label>
            Weeks
            <select value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
              {[1, 2, 3, 4, 6, 8, 12].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <p className="small">
            {lessons.length ? (
              <>
                {perWeek} sm a week – <b>{total} sm</b> for {weeks} week{weeks === 1 ? '' : 's'} (you have {gold} sm).
                {total > gold && <span className="warn"> The money will run out after {Math.floor(gold / perWeek)} week(s).</span>}
              </>
            ) : (
              'Choose who trains which skill.'
            )}
          </p>
        </div>
        <div className="ow-modal-actions">
          <button
            className="primary"
            disabled={!lessons.length || gold < perWeek}
            onClick={() => {
              game.trainWithMaster(plan);
              onClose();
            }}
          >
            Begin training
          </button>
          <button onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
