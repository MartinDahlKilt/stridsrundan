import { useState } from 'react';
import { planWatch, sleepNeed, suggestWatch, watchName } from '../simulation/camp';
import type { OverworldGame } from '../simulation/game';

/**
 * Making camp: choose who keeps the night watch. The table shows what each choice costs – hours on watch, hours
 * of sleep, PSY regained (1 per hour of rest, 1 per 3 hours on watch) – and who would sleep too little.
 * `mode: 'roster'` only edits the watch kept at every camp (also the automatic ones).
 */
export function CampDialog({ game, mode, onClose }: { game: OverworldGame; mode: 'camp' | 'roster'; onClose: () => void }) {
  const [watch, setWatch] = useState<string[]>(() => game.watchRoster());
  const hours = game.campHours(false);
  const plan = planWatch(game, watch, hours);
  const toggle = (id: string) => setWatch((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id]));
  const confirm = () => {
    if (mode === 'camp') game.makeCamp(false, watch);
    else game.setWatch(watch);
    onClose();
  };
  return (
    <div className="ow-modal-back">
      <div className="ow-modal sheet ow-camp" role="dialog" aria-label={mode === 'camp' ? 'Make camp' : 'Night watch'}>
        <h2>{mode === 'camp' ? 'Make camp' : 'Night watch'}</h2>
        <p className="small muted">
          Who keeps watch while the others sleep? The night is split into up to three watches (two watchers each with more than three). A watcher
          rolls <em>Upptäcka fara</em> against raiders sneaking up; sleepers notice them only at half. Rest brings back 1 PSY an hour, a watch only 1 per
          3 hours (III 218–223).{mode === 'roster' ? ' This watch is kept at every camp, also the automatic ones.' : ''}
        </p>
        <table className="ow-watch">
          <thead>
            <tr>
              <th>Watch</th>
              <th>Hero</th>
              <th title="Upptäcka fara, as the simulator counts it">Spot danger</th>
              <th>Health</th>
              <th>PSY</th>
              <th title={`Of a ${hours}-hour camp`}>On watch / asleep</th>
              <th>PSY back</th>
            </tr>
          </thead>
          <tbody>
            {plan.entries.map((e) => {
              const m = e.member;
              const psyMax = e.sheet.attributes.PSY;
              const needsRest = m.health < 0.5 || (e.sheet.magic && m.psy < 0.75);
              return (
                <tr key={m.id} className={e.watching ? 'on' : ''}>
                  <td>
                    <input type="checkbox" checked={e.watching} disabled={m.health < 0.1} onChange={() => toggle(m.id)} aria-label={`${m.name} keeps watch`} />
                  </td>
                  <td>
                    <b>{m.name}</b>
                    {e.sheet.race === 'elf' && <span className="muted small"> · needs only {sleepNeed(e.sheet)} h sleep</span>}
                    {needsRest && <span className="warn small"> · needs rest</span>}
                  </td>
                  <td>{e.spot.fv}</td>
                  <td>{Math.round(m.health * 100)}%</td>
                  <td>
                    {psyMax - e.psyMissing}/{psyMax}
                  </td>
                  <td className={e.shortOfSleep ? 'bad' : ''}>
                    {e.watching ? `${watchName(e.shift, plan.shifts)}, ${fmtH(e.watchHours)}` : '—'} / {fmtH(e.restHours)}
                    {e.shortOfSleep ? ' – too little sleep' : ''}
                  </td>
                  <td>{e.psyMissing ? `+${e.psyGain}` : 'full'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!watch.length && <p className="small warn">Without a watch only a light sleeper can wake the camp – raiders will most likely catch you asleep.</p>}
        <div className="ow-modal-actions">
          <button className="primary" onClick={confirm}>
            {mode === 'camp' ? `Make camp (${hours} h)` : 'Keep this watch'}
          </button>
          <button onClick={() => setWatch(suggestWatch(game))} title="The sharpest eyes among those who can spare the sleep; the wounded and casters low on PSY rest">
            Suggest a watch
          </button>
          <button onClick={() => setWatch([])}>No watch</button>
          <button onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

const fmtH = (h: number) => `${Math.round(h * 10) / 10} h`;
