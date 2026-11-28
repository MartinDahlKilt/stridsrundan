import { CONJURER_MINIMAGI, MINIMAGI } from '../../data/creation/archetypes';
import { abilityIndexFor, isProfessionSpecial, type AbilityEffect } from '../../data/creation/abilities';
import { CPROFESSIONS, FAMILY_NAMES, SOLDIER_RANKS, cprofession, professionSkillIds, type Family } from '../../data/creation/professions';
import { CSKILLS, SCHOOLS } from '../../data/creation/skills';
import { CSPELLS } from '../../data/creation/spells';
import {
  AGE_GROUPS, AGE_MODS, AGE_NAMES, ATTR_MAX, ATTR_MIN, CAPITAL_ROWS, EASTERN_SOCIAL_ROWS, HANDEDNESS_ROWS, HANDED_NAMES, LEVELS, RACE_CREATION, SENSE_ROWS, SOCIAL_ROWS,
  attributeCost, stoCost, type AgeGroup, type Level, type RangeRow,
} from '../../data/creation/tables';
import { ITEMS } from '../../data/items';
import { RACES } from '../../data/races';
import { ATTRIBUTE_NAMES, LOCATION_NAMES, LOCATIONS, type Attribute } from '../../engine/types';
import { RACE_MOVEMENT } from '../../data/tables';
import { skillLabel } from '../../creation/derive';
import { ALL_ATTRS, BUY_ATTRS, rollT, type BpRoll, type CreationState, type EffectChoice, type PayWith } from '../../creation/model';
import { GroupedOptions, LanguagePicker, SKILL_GROUP_ORDER, skillOpt, spellOpt, weaponOpt, type Opt } from './options';
import { NumberField, ProbTable, Ref, Section, Stepper, rangeIndex, signed, type PageProps } from './widgets';

// ---------------------------------------------------------------------------
// 1. Campaign level
// ---------------------------------------------------------------------------

export function LevelPage({ s, d, change }: PageProps) {
  return (
    <>
      <p>
        The handbooks give three levels of Background Points (BP) for different kinds of campaign <Ref>KH 22, MH 720, TL 17</Ref>. The basic
        rules are the <em>Ordinary</em> level.
      </p>
      <div className="choice-grid">
        {(Object.keys(LEVELS) as Level[]).map((id) => {
          const L = LEVELS[id];
          return (
            <label key={id} className={`choice ${s.level === id ? 'chosen' : ''}`}>
              <input type="radio" name="level" checked={s.level === id} onChange={() => change((x) => void (x.level = id))} />
              <strong>
                {L.name} ({L.sv})
              </strong>
              <span className="muted"> – {L.bp} BP</span>
              <p className="small">{L.text}</p>
              <table className="mini">
                <tbody>
                  <tr>
                    <td>Special-ability rolls</td>
                    <td>{L.abilityRolls}</td>
                  </tr>
                  <tr>
                    <td>EP (young / mature / middle-aged / old)</td>
                    <td>{AGE_GROUPS.map((a) => L.ep[a]).join(' / ')}</td>
                  </tr>
                  <tr>
                    <td>Max FV from start</td>
                    <td>{AGE_GROUPS.map((a) => L.maxFv[a]).join(' / ')}</td>
                  </tr>
                </tbody>
              </table>
            </label>
          );
        })}
      </div>
      {d.levelForced && <p className="warn">An archmage is always a Hero (MH 370) – the level is fixed at Hero while that profession is chosen.</p>}
      <Section title="Options">
        <label className="check">
          <input type="checkbox" checked={s.eastern} onChange={(e) => change((x) => void (x.eastern = e.target.checked))} /> Eastern warriors (KH 6560) – the
          samurai, ronin, kensai, budoka and ninja professions and eastern weapons
        </label>
        <label className="check">
          <input type="checkbox" checked={s.manualDice} onChange={(e) => change((x) => void (x.manualDice = e.target.checked))} /> I roll my own dice – type in
          the results instead of rolling in the app
        </label>
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------
// 2. Race
// ---------------------------------------------------------------------------

export function RacePage({ s, change }: PageProps) {
  return (
    <>
      <p>
        The race costs up to 25 BP <Ref>I 551–700</Ref>. Its attribute modifiers are added after you buy the attributes; STO starts at the race’s normal
        value.
      </p>
      <div className="choice-grid">
        {RACES.map((r) => {
          const rc = RACE_CREATION[r.id];
          return (
            <label key={r.id} className={`choice ${s.race === r.id ? 'chosen' : ''}`}>
              <input type="radio" name="race" checked={s.race === r.id} onChange={() => change((x) => void (x.race = r.id))} />
              <strong>
                {r.name} ({r.sv})
              </strong>
              <span className="muted"> – {rc.bp} BP</span>
              <p className="small">
                {Object.entries(r.mods)
                  .map(([a, v]) => `${a} ${signed(v as number)}`)
                  .join(', ') || 'No attribute modifiers'}
                ; STO {r.sto.min}–{r.sto.max} (normal {r.sto.normal})
              </p>
              <p className="small muted">{r.traits}</p>
              <p className="small muted">Mother tongue: {rc.speak.join(', ')}</p>
              {rc.note && <p className="small muted">{rc.note}</p>}
            </label>
          );
        })}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// 3. Profession
// ---------------------------------------------------------------------------

const FAMILIES: Family[] = ['warrior', 'eastern', 'mage', 'bard', 'assassin', 'thief', 'other'];

export function ProfessionPage({ s, d, change }: PageProps) {
  const p = d.prof;
  const list = (id: string) => {
    const q = cprofession(id);
    const ids = [...professionSkillIds(q)].map((k) => CSKILLS.find((x) => x.id === k)?.sv ?? k);
    const extra = [
      q.weapons === 'any' ? 'any weapon skills' : q.weapons ? `${q.weapons} weapon skill${q.weapons === 1 ? '' : 's'}` : '',
      ...q.named.map((n) => (n === '@bow' ? 'Båge' : (ITEMS[n]?.sv ?? n))),
      q.speak ? `${q.speak} foreign language${q.speak === 1 ? '' : 's'} (speak)` : '',
      q.read ? `${q.read} (read/write)` : '',
      q.craft ? (q.craft === 'any' ? 'crafts' : `${q.craft} craft`) : '',
      q.instrument ? (q.instrument === 'any' ? 'instruments' : `${q.instrument} instrument${q.instrument === 1 ? '' : 's'}`) : '',
      q.twoWeapons ? 'Två vapen' : '',
      q.martialArts ? 'Stridskonster' : '',
      q.techniques ? 'Vapentekniker' : '',
      q.schools ? (q.schools === 'any' ? 'one magic school' : q.schools === 'many' ? 'magic schools' : `Magiskola: ${q.schools.join(', ')}`) : '',
    ].filter(Boolean);
    return [...extra, ...ids.sort((a, b) => a.localeCompare(b, 'sv'))].join(', ');
  };
  const reqText = (req: Partial<Record<Attribute, number>>) =>
    (Object.entries(req) as [Attribute, number][]).map(([a, v]) => (
      <span key={a} className={d.race && d.attrs.creation[a] < v ? 'req-miss' : 'req-ok'}>
        {a} {v}{' '}
      </span>
    ));
  return (
    <>
      <p>
        The profession decides the profession skills (12, magicians 9), the profession ability and the attribute requirements <Ref>I 700–760</Ref>. The
        handbooks add new professions; the TL professions keep their parent’s ability and add one.
      </p>
      {FAMILIES.filter((f) => f !== 'eastern' || s.eastern).map((f) => (
        <Section key={f} title={FAMILY_NAMES[f]}>
          <div className="choice-grid compact">
            {CPROFESSIONS.filter((q) => q.family === f).map((q) => (
              <label key={q.id} className={`choice ${s.profession === q.id ? 'chosen' : ''}`}>
                <input
                  type="radio"
                  name="profession"
                  checked={s.profession === q.id}
                  onChange={() =>
                    change((x) => {
                      x.profession = q.id;
                      if (q.id === 'arkemagiker') x.level = 'hero';
                    })
                  }
                />
                <strong>
                  {q.name}
                  {q.name !== q.sv && ` (${q.sv})`}
                </strong>{' '}
                <span className="muted small">{q.source}</span>
                <p className="small">{reqText(q.requires)}</p>
                <p className="small muted prof-ability" title={q.ability}>
                  {q.ability}
                </p>
              </label>
            ))}
          </div>
        </Section>
      ))}
      {p && (
        <Section title={`${p.name} – details`} aside={<Ref>{p.ref}</Ref>}>
          <p>
            <strong>Ability:</strong> {p.ability}
          </p>
          <p>
            <strong>Requirements:</strong> {reqText(p.requires)} <span className="muted small">(checked against bought value + race modifier on the attributes page)</span>
          </p>
          <p className="small">
            <strong>Possible profession skills ({p.maxSkills}):</strong> {list(p.id)}
          </p>
          <p className="small muted">Special-ability table: {d.abilityTableName}.</p>
          {p.notes?.map((n, i) => (
            <p key={i} className="small warn">
              {n}
            </p>
          ))}
          {p.id === 'soldat' && (
            <label>
              Rank (KH 289):{' '}
              <select value={s.soldierRank} onChange={(e) => change((x) => void (x.soldierRank = e.target.value))}>
                {SOLDIER_RANKS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.sv}) – {r.bp} BP
                  </option>
                ))}
              </select>{' '}
              <span className="muted small">half the rank BP count towards the starting capital roll (CC-11)</span>
            </label>
          )}
          {p.id === 'bastardmagiker' && (
            <label>
              Second profession:{' '}
              <select value={s.secondProfession ?? ''} onChange={(e) => change((x) => void (x.secondProfession = e.target.value || null))}>
                <option value="">– choose –</option>
                <GroupedOptions
                  options={CPROFESSIONS.filter((q) => q.id !== 'bastardmagiker' && (q.family !== 'eastern' || s.eastern)).map((q) => ({
                    value: q.id,
                    label: q.name === q.sv ? q.name : `${q.name} (${q.sv})`,
                    group: FAMILY_NAMES[q.family],
                  }))}
                  order={FAMILIES.map((f) => FAMILY_NAMES[f])}
                />
              </select>
            </label>
          )}
          {d.second && (
            <p className="small">
              <strong>{d.second.sv}:</strong> {d.second.ability} Requirements: {reqText(d.second.requires)}
            </p>
          )}
          {(p.id === 'artefaktmagiker' || d.second?.id === 'artefaktmagiker') && (
            <label>
              Free craft at FV 12:{' '}
              <input value={s.freeCraft} placeholder="e.g. Smide" onChange={(e) => change((x) => void (x.freeCraft = e.target.value))} />
            </label>
          )}
        </Section>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// 4. Attributes
// ---------------------------------------------------------------------------

export function AttributesPage({ s, d, change }: PageProps) {
  const race = d.race;
  const stoMin = race ? race.sto.min - race.sto.normal : -5;
  const stoMax = race ? race.sto.max - race.sto.normal : 5;
  // "Meet the requirements": the lowest bought value that reaches each requirement after the race modifier.
  const raise: Partial<Record<(typeof BUY_ATTRS)[number], number>> = {};
  const impossible: string[] = [];
  for (const a of BUY_ATTRS) {
    const req = d.requirements[a];
    if (!req || d.attrs.creation[a] >= req) continue;
    const need = req - (race?.mods[a] ?? 0);
    if (need > ATTR_MAX) impossible.push(`${a} ${req} (needs ${need} bought)`);
    else raise[a] = need;
  }
  const raiseCost = (Object.entries(raise) as [(typeof BUY_ATTRS)[number], number][]).reduce((sum, [a, v]) => sum + attributeCost(v) - attributeCost(s.bought[a]), 0);
  return (
    <>
      <p>
        Buy each attribute from 3 to 18, then add the race modifier <Ref>I 1193–1256</Ref>. STO starts at the race’s normal value: larger costs BP,
        smaller gives BP.
      </p>
      {d.prof && (
        <div className="row">
          <button
            className="primary small"
            disabled={!Object.keys(raise).length}
            onClick={() => change((x) => void Object.assign(x.bought, raise))}
            title="Raise every attribute below the profession's requirement just enough to meet it; nothing is lowered"
          >
            Meet the {d.prof.sv} requirements
          </button>
          <span className="muted small">
            {Object.keys(raise).length
              ? `raises ${Object.entries(raise)
                  .map(([a, v]) => `${a} ${s.bought[a as (typeof BUY_ATTRS)[number]]}→${v}`)
                  .join(', ')} for ${raiseCost} BP`
              : impossible.length
                ? ''
                : 'all requirements are met'}
          </span>
          {impossible.length > 0 && <span className="bad small">Can’t be reached with this race: {impossible.join(', ')}.</span>}
        </div>
      )}
      <table className="cw-table">
        <thead>
          <tr>
            <th>Attribute</th>
            <th>Bought</th>
            <th>BP</th>
            <th>Race</th>
            <th>Value</th>
            <th>Requirement</th>
          </tr>
        </thead>
        <tbody>
          {BUY_ATTRS.map((a) => {
            const req = d.requirements[a];
            const v = d.attrs.creation[a];
            return (
              <tr key={a}>
                <td>
                  <strong>{a}</strong> <span className="muted small">{ATTRIBUTE_NAMES[a]}</span>
                </td>
                <td>
                  <Stepper value={s.bought[a]} min={ATTR_MIN} max={ATTR_MAX} onChange={(n) => change((x) => void (x.bought[a] = n))} />
                </td>
                <td>{attributeCost(s.bought[a])}</td>
                <td>{race?.mods[a] ? signed(race.mods[a]!) : ''}</td>
                <td>
                  <strong>{v}</strong>
                </td>
                <td className={req ? (v >= req ? 'req-ok' : 'req-miss') : ''}>{req ?? ''}</td>
              </tr>
            );
          })}
          <tr>
            <td>
              <strong>STO</strong> <span className="muted small">{ATTRIBUTE_NAMES.STO}</span>
            </td>
            <td>
              <Stepper value={s.stoDelta} min={stoMin} max={stoMax} onChange={(n) => change((x) => void (x.stoDelta = n))} title="relative to the race's normal STO" />
            </td>
            <td>{stoCost(s.stoDelta)}</td>
            <td className="muted small">normal {race?.sto.normal ?? '–'}</td>
            <td>
              <strong>{d.attrs.creation.STO}</strong>
            </td>
            <td>{d.requirements.STO ?? ''}</td>
          </tr>
        </tbody>
      </table>
      <p className="muted small">BP cost per value: 3→0, 4→1, 5→2, 6→3, 7→5, 8→7, 9→9, 10→10, 11→11, 12→12, 13→14, 14→17, 15→20, 16→25, 17→30, 18→40.</p>
      <Stats d={d} />
      <DerivedTables s={s} d={d} />
    </>
  );
}

interface DerivedTable {
  title: string;
  ref: string;
  /** The sum the table is read with, as text. */
  formula: string;
  attrs: Attribute[];
  sum: (a: Record<Attribute, number>) => number;
  rows: { min: number; max: number; result: string }[];
  note?: string;
}

/** Cheapest set of bought-attribute increases (in BP) that takes `sum` to at least `target`. */
function cheapestRaise(s: CreationState, d: PageProps['d'], t: DerivedTable, target: number): { deltas: Partial<Record<Attribute, number>>; bp: number } | null {
  const base = d.attrs.final;
  const race = d.race;
  const maxUp = (a: Attribute) => (a === 'STO' ? (race ? race.sto.max - race.sto.normal : 5) - s.stoDelta : ATTR_MAX - s.bought[a as (typeof BUY_ATTRS)[number]]);
  const costOf = (a: Attribute, n: number) =>
    a === 'STO' ? stoCost(s.stoDelta + n) - stoCost(s.stoDelta) : attributeCost(s.bought[a as (typeof BUY_ATTRS)[number]] + n) - attributeCost(s.bought[a as (typeof BUY_ATTRS)[number]]);
  let best: { deltas: Partial<Record<Attribute, number>>; bp: number } | null = null;
  const walk = (i: number, deltas: Partial<Record<Attribute, number>>, bp: number) => {
    if (best && bp >= best.bp) return;
    const a2 = { ...base };
    for (const [k, v] of Object.entries(deltas) as [Attribute, number][]) a2[k] += v;
    if (t.sum(a2) >= target) {
      best = { deltas: { ...deltas }, bp };
      return;
    }
    if (i >= t.attrs.length) return;
    const a = t.attrs[i];
    for (let n = 0; n <= Math.min(10, maxUp(a)); n++) walk(i + 1, n ? { ...deltas, [a]: n } : deltas, bp + (n ? costOf(a, n) : 0));
  };
  walk(0, {}, 0);
  return best;
}

const BODY_BANDS = [
  [5, 7], [8, 11], [12, 15], [16, 20], [21, 25], [26, 30], [31, 35], [36, 40], [41, 45], [46, 50],
] as const;
const bodyRow = (i: number) => `chest ${4 + i}, head/abdomen/legs ${3 + i}, arms ${2 + i}`;

/** The tables behind the derived values, with the current line and the cheapest way to the next one. */
function DerivedTables({ s, d }: { s: CreationState; d: PageProps['d'] }) {
  const barb = d.prof?.id === 'barbar' || d.second?.id === 'barbar';
  const kpx = d.effects.kpx ? 1.5 : 1;
  const spx = d.effects.spx ? 1.5 : 1;
  const raceFf = s.race ? (RACE_MOVEMENT[s.race] ?? 0) : 0;
  const tables: DerivedTable[] = [
    {
      title: 'Hit points (KP)',
      ref: 'I 1258–1285',
      formula: `KP = ⌈(FYS + STO${barb ? ' + 6' : ''}) / 2⌉${kpx > 1 ? ' × 1.5' : ''}`,
      attrs: ['FYS', 'STO'],
      sum: (a) => Math.floor(Math.ceil((a.FYS + a.STO + (barb ? 6 : 0)) / 2) * kpx),
      rows: BODY_BANDS.map(([lo, hi], i) => ({ min: lo, max: hi, result: bodyRow(i) })),
      note: 'Every point of KP counts; the table shows the KP of each location.',
    },
    {
      title: 'Pain points (SP)',
      ref: 'KH 396–413',
      formula: `SP = (FYS${barb ? ' + 7' : ''}) × 2${spx > 1 ? ' × 1.5' : ''}`,
      attrs: ['FYS'],
      sum: (a) => Math.floor((a.FYS + (barb ? 7 : 0)) * 2 * spx),
      rows: BODY_BANDS.map(([lo, hi], i) => ({ min: lo, max: hi, result: bodyRow(i) })),
    },
    {
      title: 'Damage bonus (SB)',
      ref: 'I 1287–1310',
      formula: 'STY + STO',
      attrs: ['STY', 'STO'],
      sum: (a) => a.STY + a.STO,
      rows: [
        [1, 26, 'none'], [27, 29, '+1'], [30, 32, '+1T2'], [33, 40, '+1T4'], [41, 50, '+1T6'], [51, 60, '+1T10'], [61, 80, '+2T6'], [81, 100, '+3T6'], [101, 140, '+4T6'], [141, 180, '+5T6'],
      ].map(([min, max, result]) => ({ min: min as number, max: max as number, result: result as string })),
    },
    {
      title: 'Movement (FF)',
      ref: 'I 1312–1342',
      formula: `STO + FYS + SMI${raceFf ? ` (race ${raceFf > 0 ? '+' : ''}${raceFf} squares)` : ''}`,
      attrs: ['STO', 'FYS', 'SMI'],
      sum: (a) => a.STO + a.FYS + a.SMI,
      rows: [[0, 11], [12, 20], [21, 29], [30, 38], [39, 47], [48, 56], [57, 65], [66, 74], [75, 83], [84, 92]].map(([min, max], i) => ({
        min,
        max,
        result: `${7 + i + raceFf} squares/SR`,
      })),
    },
    {
      title: 'Actions per round',
      ref: 'KH 415–426',
      formula: 'SMI',
      attrs: ['SMI'],
      sum: (a) => a.SMI,
      rows: [
        { min: 1, max: 18, result: '2 actions' },
        { min: 19, max: 99, result: '3 actions' },
      ],
    },
  ];
  return (
    <Section title="Tables for the derived values" aside={<span className="muted small">current line highlighted · next step = cheapest BP to reach the next line</span>}>
      <div className="derived-grid">
        {tables.map((t) => {
          const v = t.sum(d.attrs.final);
          const cur = t.rows.findIndex((r) => v >= r.min && v <= r.max);
          const nextRow = t.rows[cur + 1];
          const plan = nextRow ? cheapestRaise(s, d, t, nextRow.min) : null;
          return (
            <div key={t.title} className="derived-table">
              <h5>
                {t.title} <Ref>{t.ref}</Ref>
              </h5>
              <p className="small">
                {t.formula} = <strong>{v}</strong>
              </p>
              <table className="mini">
                <tbody>
                  {t.rows.map((r, i) => (
                    <tr key={i} className={i === cur ? 'chosen' : ''}>
                      <td className="nowrap">{i === t.rows.length - 1 ? `${r.min}+` : `${r.min}–${r.max}`}</td>
                      <td>{r.result}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="small">
                {!nextRow ? (
                  <span className="muted">Top of the table.</span>
                ) : plan ? (
                  <>
                    <strong>Next step:</strong> {nextRow.result} at {nextRow.min} (+{nextRow.min - v}) –{' '}
                    {(Object.entries(plan.deltas) as [Attribute, number][]).map(([a, n]) => `${a} +${n}`).join(', ')} for <strong>{plan.bp} BP</strong>
                  </>
                ) : (
                  <span className="muted">Next line ({nextRow.result} at {nextRow.min}) can’t be reached by buying attributes.</span>
                )}
              </p>
              {t.note && <p className="muted small">{t.note}</p>}
            </div>
          );
        })}
      </div>
      <p className="muted small">Age changes STY, FYS, SMI and PSY later (age page); the values here are the current ones.</p>
    </Section>
  );
}

export function Stats({ d }: { d: PageProps['d'] }) {
  const st = d.stats;
  return (
    <Section title="Derived values (with the values so far)">
      <div className="stat-row">
        <span>
          <strong>KP</strong> {st.kp}
        </span>
        <span>
          <strong>SP</strong> {st.sp}
        </span>
        <span>
          <strong>SB</strong> {st.sb}
        </span>
        <span>
          <strong>Movement</strong> {st.ff}
        </span>
        <span>
          <strong>Actions</strong> {st.actions}
        </span>
      </div>
      <table className="mini">
        <thead>
          <tr>
            <th></th>
            {LOCATIONS.map((l) => (
              <th key={l}>{LOCATION_NAMES[l]}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>KP</td>
            {LOCATIONS.map((l) => (
              <td key={l}>{st.kpLoc[l]}</td>
            ))}
          </tr>
          <tr>
            <td>SP</td>
            {LOCATIONS.map((l) => (
              <td key={l}>{st.spLoc[l]}</td>
            ))}
          </tr>
        </tbody>
      </table>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Rolls bought with BP
// ---------------------------------------------------------------------------

interface RollProps {
  label: string;
  roll: BpRoll;
  dice: { count: number; sides: number; add?: number };
  manual: boolean;
  bpAllowed?: boolean;
  maxBp?: number;
  minBp?: number;
  result: React.ReactNode;
  onChange: (r: BpRoll, confirm?: string) => void;
  /** The table the roll is made on; shown under the roll with the chance of each line for the current BP. */
  table?: { rows: RangeRow[]; title: string; rowFor?: (total: number) => number };
}

/** A roll of dice + BP. The BP are locked once rolled; discarding a roll asks first (CC-6). */
export function RollControl({ label, roll, dice, manual, bpAllowed = true, maxBp = 99, minBp = 0, result, onChange, table }: RollProps) {
  const rolled = roll.dice !== null;
  const diceText = `${dice.count}T${dice.sides}${dice.add ? ` + ${dice.add}` : ''}`;
  const row = (
    <div className="roll-row">
      <span className="roll-label">{label}</span>
      {bpAllowed ? (
        <label className="small">
          BP <NumberField value={roll.bp} min={0} max={maxBp} disabled={rolled} onChange={(bp) => onChange({ ...roll, bp })} />
        </label>
      ) : (
        <span className="muted small">no BP</span>
      )}
      {!rolled &&
        (manual ? (
          <label className="small">
            {diceText} result{' '}
            <input
              type="number"
              className="num"
              style={{ width: '4em' }}
              min={dice.count}
              max={dice.count * dice.sides}
              placeholder="–"
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                const v = Number((e.target as HTMLInputElement).value);
                if (v >= dice.count && v <= dice.count * dice.sides) onChange({ ...roll, dice: v });
              }}
              onBlur={(e) => {
                const v = Number(e.target.value);
                if (e.target.value && v >= dice.count && v <= dice.count * dice.sides) onChange({ ...roll, dice: v });
              }}
            />
          </label>
        ) : (
          <button className="primary small" disabled={roll.bp < minBp} onClick={() => onChange({ ...roll, dice: rollT(dice.count, dice.sides) })}>
            Roll {diceText}
            {bpAllowed && roll.bp ? ` + ${roll.bp}` : ''}
          </button>
        ))}
      {rolled && (
        <>
          <span className="roll-dice">
            {diceText}: <strong>{roll.dice}</strong>
            {(dice.add ?? 0) + (bpAllowed ? roll.bp : 0) ? ` + ${(dice.add ?? 0) + (bpAllowed ? roll.bp : 0)} = ${roll.dice! + (dice.add ?? 0) + (bpAllowed ? roll.bp : 0)}` : ''}
          </span>
          <span className="roll-result">→ {result}</span>
          <button className="small" onClick={() => onChange({ ...roll, dice: null }, `Discard the ${label.toLowerCase()} roll? You will have to roll again.`)}>
            Discard roll
          </button>
        </>
      )}
    </div>
  );
  if (!table) return row;
  const mod = (dice.add ?? 0) + (bpAllowed ? roll.bp : 0);
  const at = (t: number) => (table.rowFor ? table.rowFor(t) : rangeIndex(table.rows, t));
  return (
    <>
      {row}
      <details className="roll-table" open>
        <summary>
          {table.title} – {dice.count}T{dice.sides}
          {mod ? ` + ${mod}` : ''}
        </summary>
        <ProbTable rows={table.rows} columns={[{ title: 'Chance', dice, mod, rowFor: table.rowFor }]} highlight={rolled ? [at(roll.dice! + mod)] : []} />
      </details>
    </>
  );
}

// ---------------------------------------------------------------------------
// 5. Special abilities
// ---------------------------------------------------------------------------

export function AbilitiesPage({ s, d, change }: PageProps) {
  const n = LEVELS[d.level].abilityRolls;
  /** Lines of the profession's table that are new or changed compared with the basic table. */
  const special = d.abilityTable.flatMap((r, i) => (isProfessionSpecial(r) ? [i] : []));
  const rolls = Array.from({ length: n }, (_, i) => s.abilityRolls[i] ?? { bp: 0, dice: null, choices: {} });
  const setRoll = (i: number, r: BpRoll, confirm?: string) =>
    change(
      (x) => {
        while (x.abilityRolls.length < n) x.abilityRolls.push({ bp: 0, dice: null, choices: {} });
        x.abilityRolls[i] = { ...x.abilityRolls[i], ...r, ...(r.dice === null ? { choices: {}, choicesFor: undefined } : {}) };
      },
      confirm ? { confirm } : undefined,
    );
  return (
    <>
      <p>
        Spend at least 1 BP (at most 40) to roll <strong>2T20 + BP</strong> on the table – {n} roll{n === 1 ? '' : 's'} at your level{' '}
        <Ref>I 1345, KH 464</Ref>. You may skip a roll. The same result twice gives the next higher result. Table: <strong>{d.abilityTableName}</strong>.
      </p>
      {rolls.map((r, i) => {
        const o = d.abilities[i];
        return (
          <div key={i} className="ability-roll">
            <RollControl
              label={`Roll ${i + 1}`}
              roll={r}
              dice={{ count: 2, sides: 20 }}
              manual={s.manualDice}
              maxBp={40}
              minBp={1}
              result={
                o ? (
                  <>
                    {isProfessionSpecial(o.result) && (
                      <span className="mark" title="Special to this profession's table">
                        ★{' '}
                      </span>
                    )}
                    <strong>{`${o.result.name} (${o.result.sv})`}</strong>
                  </>
                ) : (
                  '–'
                )
              }
              onChange={(nr, c) => setRoll(i, nr, c)}
            />
            {o && (
              <div className="ability-detail">
                <p className="small">{o.result.text}</p>
                {o.result.effects.map((e, ei) => (
                  <EffectChoiceUI key={ei} s={s} d={d} effect={e} roll={i} index={ei} resultSv={o.result.sv} change={change} />
                ))}
              </div>
            )}
          </div>
        );
      })}
      <Section title={`The table – ${d.abilityTableName}`} aside={<span className="muted small">chance of each result with the BP set on each roll</span>}>
        <ProbTable
          rows={d.abilityTable.map((r) => ({ min: r.min, max: r.max, label: r.sv, text: `${r.name} – ${r.text}` }))}
          columns={rolls.map((r, i) => {
            const taken = d.abilities.slice(0, i).flatMap((o) => (o ? [o.index] : []));
            return { title: `Roll ${i + 1}${r.bp < 1 ? ' (no BP)' : ` (+${Math.min(40, r.bp)})`}`, dice: { count: 2, sides: 20 }, mod: Math.min(40, r.bp), rowFor: (t: number) => abilityIndexFor(d.abilityTable, t, taken) };
          })}
          picks={d.abilities.flatMap((o, i) =>
            o
              ? [
                  {
                    row: o.index,
                    col: i,
                    label: `Roll ${i + 1} · ${o.total}${o.total < o.result.min || o.total > o.result.max ? ' – already taken, moved down' : ''}`,
                  },
                ]
              : [],
          )}
          marked={special}
          markTitle={`Special to the ${d.abilityTableName} table – new or changed compared with the basic rules`}
        />
        {special.length > 0 && (
          <p className="small">
            <span className="mark">★</span> = {special.length} result{special.length === 1 ? '' : 's'} special to {d.prof ? `the ${d.prof.sv} profession’s` : 'this'} table ({d.abilityTableName}),
            new or changed compared with the basic rules.
          </p>
        )}
        <p className="muted small">A result already taken by an earlier roll moves to the next line, so a later roll’s chances skip the lines taken before it.</p>
      </Section>
    </>
  );
}

function EffectChoiceUI({ s, d, effect, roll, index, resultSv, change }: { s: CreationState; d: PageProps['d']; effect: AbilityEffect; roll: number; index: number; resultSv: string; change: PageProps['change'] }) {
  const r = s.abilityRolls[roll];
  const c: EffectChoice = r?.choicesFor === resultSv ? (r.choices[index] ?? {}) : {};
  const set = (patch: EffectChoice) =>
    change((x) => {
      const rr = x.abilityRolls[roll];
      if (rr.choicesFor !== resultSv) {
        rr.choices = {};
        rr.choicesFor = resultSv;
      }
      rr.choices[index] = { ...(rr.choices[index] ?? {}), ...patch };
    });
  const options = skillOptions(effect, d);
  switch (effect.t) {
    case 'choose':
      if (effect.count)
        return (
          <div className="effect-choice">
            Choose {effect.count} ({signed(effect.fv)} each):{' '}
            {Array.from({ length: effect.count }, (_, k) => (
              <select
                key={k}
                value={c.skills?.[k] ?? ''}
                onChange={(e) => {
                  const list = [...(c.skills ?? [])];
                  list[k] = e.target.value;
                  set({ skills: list.filter(Boolean) });
                }}
              >
                <option value="">–</option>
                <GroupedOptions options={options} order={SKILL_GROUP_ORDER} />
              </select>
            ))}
          </div>
        );
      return (
        <div className="effect-choice">
          {signed(effect.fv)} FV in:{' '}
          <SkillPicker value={c.skill ?? ''} options={options} onChange={(k) => set({ skill: k })} free={effect.filter === 'any' || effect.filter === 'instrumentOrSing'} />
        </div>
      );
    case 'hobbyist':
      return (
        <div className="effect-choice">
          FV 3 (learnable) in: <SkillPicker value={c.skill ?? ''} options={options} onChange={(k) => set({ skill: k })} free />
        </div>
      );
    case 'attrChoice':
      return (
        <div className="effect-choice">
          +1 on three different attributes, or +2 on one:{' '}
          {ALL_ATTRS.map((a) => (
            <label key={a} className="check inline">
              <input
                type="checkbox"
                checked={(c.attrs ?? []).includes(a)}
                onChange={(e) => set({ attrs: e.target.checked ? [...(c.attrs ?? []), a].slice(-3) : (c.attrs ?? []).filter((x) => x !== a) })}
              />{' '}
              {a}
            </label>
          ))}
        </div>
      );
    case 'language':
      return (
        <div className="effect-choice">
          Language: <LanguagePicker value={c.text ?? ''} onChange={(v) => set({ text: v })} filter={{ read: true }} />
        </div>
      );
    case 'note':
      return (
        <div className="effect-choice">
          {effect.prompt}: <input value={c.text ?? ''} onChange={(e) => set({ text: e.target.value })} />
        </div>
      );
    case 'shapechanger':
      return (
        <div className="effect-choice">
          <ProbTable rows={effect.animals.map((a, i) => ({ min: i + 1, max: i + 1, label: a }))} columns={[{ title: 'Chance', dice: { count: 1, sides: 6 }, mod: 0 }]} highlight={c.animal ? [c.animal - 1] : []} compact />
          Animal (1T6):{' '}
          {c.animal ? (
            <strong>
              {c.animal} – {effect.animals[c.animal - 1]}
            </strong>
          ) : s.manualDice ? (
            <NumberField value={0} min={0} max={6} onChange={(v) => v > 0 && set({ animal: v })} />
          ) : (
            <button className="small" onClick={() => set({ animal: rollT(1, 6) })}>
              Roll 1T6
            </button>
          )}
        </div>
      );
    default:
      return null;
  }
}

function SkillPicker({ value, options, onChange, free }: { value: string; options: Opt[]; onChange: (k: string) => void; free?: boolean }) {
  const known = options.some((o) => o.value === value);
  return (
    <>
      <select value={known ? value : value ? '__free' : ''} onChange={(e) => onChange(e.target.value === '__free' ? 'craft:' : e.target.value)}>
        <option value="">– choose –</option>
        {free && <option value="__free">Other: a craft, instrument or language…</option>}
        <GroupedOptions options={options} order={SKILL_GROUP_ORDER} />
      </select>
      {free && (!known || value.startsWith('craft:')) && value !== '' && (
        <>
          {' '}
          <select value={value.slice(0, value.indexOf(':') + 1)} onChange={(e) => onChange(e.target.value + value.slice(value.indexOf(':') + 1))}>
            <option value="craft:">Craft</option>
            <option value="instrument:">Instrument</option>
            <option value="speak:">Speak language</option>
            <option value="read:">Read/write language</option>
          </select>{' '}
          <input value={value.slice(value.indexOf(':') + 1)} onChange={(e) => onChange(value.slice(0, value.indexOf(':') + 1) + e.target.value)} placeholder="name" />
        </>
      )}
    </>
  );
}

/** Skill keys an ability choice can target, grouped for the dropdown. */
function skillOptions(e: AbilityEffect, d: PageProps['d']): Opt[] {
  const weapons = Object.values(ITEMS)
    .filter((w) => w.group !== 'unarmed')
    .map((w) => weaponOpt(w, `${w.name} (${w.sv})`, `weapon:${w.id}`));
  const sec = CSKILLS.filter((x) => x.kind === 'secondary').map(skillOpt);
  const prim = CSKILLS.filter((x) => x.kind === 'primary').map(skillOpt);
  const schools = SCHOOLS.map((x) => ({ value: `school:${x.id}`, label: `${x.name} (${x.sv})`, group: 'Magic schools' }));
  const mine = d.skills.map((r) => ({ value: r.key, label: skillLabel(r.key), group: 'Your skills' }));
  /** One entry per key – the first list wins (so "Your skills" keeps the character's own). */
  const uniq = (l: Opt[]) => [...new Map(l.reverse().map((o) => [o.value, o])).values()];
  if (e.t === 'hobbyist') return uniq([...sec, ...weapons]);
  if (e.t !== 'choose') return [];
  switch (e.filter) {
    case 'secondary':
      return uniq([...sec, ...weapons]);
    case 'weapon':
      return uniq(weapons);
    case 'knowledge':
      return uniq(CSKILLS.filter((x) => x.group === 'knowledge').map(skillOpt));
    case 'mageSkill':
      return uniq(CSKILLS.filter((x) => x.kind === 'secondary' && (x.group === 'magic' || (x.alsoFor ?? []).includes('@mage'))).map(skillOpt));
    case 'school':
      return uniq(schools);
    case 'spell':
      return uniq(CSPELLS.map((sp) => spellOpt(sp)));
    case 'instrumentOrSing':
      return [{ value: 'sjunga', label: 'Sing (Sjunga)', group: 'Primary skills' }];
    default:
      return uniq([...mine, ...prim, ...sec, ...weapons]);
  }
}

// ---------------------------------------------------------------------------
// 6. Background
// ---------------------------------------------------------------------------

export function BackgroundPage({ s, d, change }: PageProps) {
  const set = (key: 'handedness' | 'sight' | 'hearing' | 'social' | 'capital') => (r: BpRoll, confirm?: string) =>
    change((x) => void (x[key] = r), confirm ? { confirm } : undefined);
  const sd = d.socialDice;
  return (
    <>
      <p>
        Each of these is a roll; every BP you add gives +1 <Ref>I 1420–1501, KH 432</Ref>.
      </p>
      <Section title="Handedness (Svärdshand)" aside={<Ref>I 1420</Ref>}>
        {d.effects.handed ? (
          <p>
            <strong>{HANDED_NAMES[d.effects.handed]}</strong> – from a special ability, no roll.
          </p>
        ) : (
          <RollControl label="Handedness" roll={s.handedness} dice={{ count: 2, sides: 6 }} manual={s.manualDice} result={d.handed ? HANDED_NAMES[d.handed.value] : ''} onChange={set('handedness')} table={{ rows: HANDEDNESS_ROWS, title: 'Handedness table (I 1428)' }} />
        )}
      </Section>
      <Section title="Sight and hearing (Syn och hörsel)" aside={<Ref>KH 432–462</Ref>}>
        <RollControl label="Sight" roll={s.sight} dice={{ count: 1, sides: 6 }} manual={s.manualDice} result={d.sight ? `${d.sight.name}, ${signed(d.sight.mod)} Upptäcka fara and Finna dolda ting` : ''} onChange={set('sight')} table={{ rows: SENSE_ROWS('Upptäcka fara and Finna dolda ting'), title: 'Sight table (KH 441)' }} />
        <RollControl
          label="Hearing"
          roll={s.hearing}
          dice={{ count: 1, sides: 6 }}
          manual={s.manualDice}
          result={d.hearing ? `${d.hearing.name}, ${signed(d.hearing.mod)} Upptäcka fara${d.hearingAffectsListen ? ' and Lyssna' : ''}` : ''}
          onChange={set('hearing')}
          table={{ rows: SENSE_ROWS(d.hearingAffectsListen ? 'Upptäcka fara and Lyssna' : 'Upptäcka fara'), title: 'Hearing table (KH 452)' }}
        />
      </Section>
      <Section title="Social class (Socialt stånd)" aside={<Ref>{sd.sides === 6 && sd.count === 2 ? 'I 1454' : 'KH 6955'}</Ref>}>
        {sd.fixed ? (
          <p>
            <strong>{sd.fixed}</strong> – fixed by the profession.
          </p>
        ) : (
          <RollControl label="Social class" roll={s.social} dice={sd} manual={s.manualDice} bpAllowed={sd.bpAllowed} result={d.social ? `${d.social.cls.sv} – ${d.social.cls.name}` : ''} onChange={set('social')} table={sd.count === 2 && sd.sides === 6 ? { rows: SOCIAL_ROWS, title: 'Social class table (I 1466)' } : { rows: EASTERN_SOCIAL_ROWS, title: 'Eastern social background (KH 6964)' }} />
        )}
      </Section>
      <Section title="Starting capital (Startkapital)" aside={<Ref>I 1480</Ref>}>
        {d.prof?.id === 'tiggare' ? (
          <p>A beggar owns nothing but rags, a walking staff and a begging bowl (TL 966).</p>
        ) : (
          <>
            <RollControl
              label="Capital"
              roll={s.capital}
              dice={{ count: 2, sides: 6, add: Math.ceil((sd.bpAllowed ? s.social.bp : 0) / 2) + Math.floor(d.rankBp / 2) }}
              manual={s.manualDice}
              result={d.capital ? `${d.capital.base} sm${d.capital.capped ? ' (capped at social class + 10)' : ''} × age = ${d.capital.amount} sm` : ''}
              onChange={set('capital')}
              table={{
                rows: CAPITAL_ROWS,
                title: `Starting capital table (I 1489)${d.social?.total != null ? `, capped at ${d.social.total + 10}` : ''} – before the age multiplier`,
                rowFor: (t) => rangeIndex(CAPITAL_ROWS, d.social?.total != null ? Math.min(t, d.social.total + 10) : t),
              }}
            />
            <p className="muted small">
              2T6 + BP + half the BP spent on social class{d.rankBp ? ' + half the rank BP' : ''}; never more than 10 above the social-class total. The
              age multiplier (×1–×2.5) is applied when you choose the age.
            </p>
          </>
        )}
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------
// 7. Magic talents (MH)
// ---------------------------------------------------------------------------

export function MagicPage({ s, d, change }: PageProps) {
  const pay = (key: 'improvised' | 'wild' | 'familiar', label: string, bp: number, ep: number, extra?: string) => (
    <div className="roll-row">
      <span className="roll-label">{label}</span>
      <select value={s.magic[key]} onChange={(e) => change((x) => void (x.magic[key] = e.target.value as PayWith))}>
        <option value="no">No</option>
        <option value="bp">Yes – pay {bp} BP</option>
        <option value="ep">Yes – pay {ep} EP</option>
      </select>
      {extra && <span className="muted small">{extra}</span>}
    </div>
  );
  const free = d.effects.minimagi;
  return (
    <>
      <p>
        <em>Magikerns Handbok</em> lets magicians buy extra talents with BP or with EP <Ref>MH 1158–1182</Ref>.
      </p>
      <Section title="Minimagic (Minimagi)" aside={<Ref>MH 1926</Ref>}>
        <p className="small">
          Each minimagic spell costs 1 BP or 2 EP{free ? ` – ${free} are free from your special ability` : ''}. Casting them needs the skill <em>Minimagi</em>.
          Pay with{' '}
          <select value={s.magic.minimagiPay} onChange={(e) => change((x) => void (x.magic.minimagiPay = e.target.value as 'bp' | 'ep'))}>
            <option value="bp">BP</option>
            <option value="ep">EP</option>
          </select>
        </p>
        <div className="check-grid">
          {MINIMAGI.map((m) => (
            <label key={m} className="check">
              <input
                type="checkbox"
                checked={s.magic.minimagi.includes(m)}
                onChange={(e) => change((x) => void (x.magic.minimagi = e.target.checked ? [...x.magic.minimagi, m] : x.magic.minimagi.filter((y) => y !== m)))}
              />{' '}
              {m}
            </label>
          ))}
        </div>
      </Section>
      <Section title="Other talents">
        {pay('improvised', 'Improvised magic', 15, 30, 'uses the skill Improviserad magi')}
        {d.effects.wildMagic ? <p>Wild magic: from your special ability (1T3 abilities, MH 3930).</p> : pay('wild', 'Wild magic', 15, 30, 'born with 1T3 wild abilities (MH 3930)')}
        {pay('familiar', 'Familiar', 7, 14, 'and 1 PSY permanently to bind it')}
        {s.magic.familiar !== 'no' && (
          <label>
            Familiar: <input value={s.magic.familiarKind} onChange={(e) => change((x) => void (x.magic.familiarKind = e.target.value))} placeholder="cat, owl, falcon…" />
          </label>
        )}
      </Section>
      {d.prof?.id === 'fingerkonstnar' && <p className="small muted">Conjurer’s minimagic (TL 244): {CONJURER_MINIMAGI.join(', ')}.</p>}
    </>
  );
}

// ---------------------------------------------------------------------------
// 8. Age
// ---------------------------------------------------------------------------

/** A random age in years within the race's range for the age group (I 1565–1575); null when there is none (elves). */
export function randomYears(race: CreationState['race'], age: AgeGroup): number | null {
  const m = race ? RACE_CREATION[race].ages[age].match(/(\d+)\D+(\d+)/) : null;
  if (!m) return null;
  const [lo, hi] = [Number(m[1]), Number(m[2])];
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

export function AgePage({ s, d, change }: PageProps) {
  const L = LEVELS[d.level];
  const rc = s.race ? RACE_CREATION[s.race] : null;
  return (
    <>
      <p>
        Age changes some attributes and gives the experience points (EP) for your starting skills, the starting-capital multiplier and the highest FV
        you may buy <Ref>I 1503–1575, KH 49</Ref>. Requirements no longer matter.
      </p>
      {s.race === 'elf' ? (
        <p>
          <strong>Elves don’t age:</strong> they count as young for EP and capital and as mature for attributes and max FV.
        </p>
      ) : (
        <div className="choice-grid">
          {AGE_GROUPS.map((a) => (
            <label key={a} className={`choice ${s.age === a ? 'chosen' : ''}`}>
              <input
                type="radio"
                name="age"
                checked={s.age === a}
                onChange={() =>
                  change((x) => {
                    x.age = a;
                    const y = randomYears(x.race, a);
                    if (y !== null) x.years = String(y);
                  })
                }
              />
              <strong>
                {AGE_NAMES[a].name} ({AGE_NAMES[a].sv})
              </strong>
              {rc && <span className="muted"> – {rc.ages[a]} years</span>}
              <p className="small">
                {Object.entries(AGE_MODS[a])
                  .map(([k, v]) => `${k} ${signed(v as number)}`)
                  .join(', ') || 'No changes'}
              </p>
              <p className="small">
                {L.ep[a]} EP · max FV {L.maxFv[a]} · capital ×{({ young: 1, mature: 1.5, middle: 2, old: 2.5 } as const)[a]}
              </p>
            </label>
          ))}
        </div>
      )}
      <label>
        Age in years: <input value={s.years} onChange={(e) => change((x) => void (x.years = e.target.value))} style={{ width: '5em' }} />{' '}
        {s.age && randomYears(s.race, s.age) !== null && (
          <button className="small" onClick={() => change((x) => void (x.years = String(randomYears(x.race, x.age!))))} title="Pick another random age in the range">
            Random age
          </button>
        )}
      </label>
      {d.age && (
        <Section title="Result">
          <p>
            EP for skills: <strong>{d.ep.total}</strong> ({d.ep.items.map((i) => `${i.label}: ${i.bp}`).join(', ')}). Max FV from start: <strong>{d.age.maxFv}</strong>.
          </p>
          <p>
            Final attributes:{' '}
            {ALL_ATTRS.map((a) => (
              <span key={a} className="attr-chip">
                {a} {d.attrs.final[a]}
              </span>
            ))}
          </p>
          {d.bp.remaining > 0 && <p className="small muted">You still have {d.bp.remaining} BP – go back and use them, or keep them as {d.bp.remaining * 5} EP.</p>}
        </Section>
      )}
    </>
  );
}
