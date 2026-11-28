import { Fragment, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PrintSheet } from './PrintSheet';
import { ARMOUR } from '../../data/armour';
import { ITEMS } from '../../data/items';
import { ARCHETYPES } from '../../data/creation/archetypes';
import { CSPELLS } from '../../data/creation/spells';
const CSPELLS_BY_ID = new Map(CSPELLS.map((sp) => [sp.id, sp]));
import { ARMOUR_PRICES, WEAPON_PRICES } from '../../data/creation/prices';
import { CSKILLS, CSKILL_BY_ID, MARTIAL_TECHNIQUES, SCHOOLS, WEAPON_TECHNIQUES } from '../../data/creation/skills';
import { HANDED_NAMES, bLevel, cumulative, spellBaseCost } from '../../data/creation/tables';
import { ALL_ATTRS, type CreationState } from '../../creation/model';
import { skillLabel, spellChoices, type SkillRow } from '../../creation/derive';
import { fromJson, toJson } from '../../creation/export';
import { pickCounts, validate } from '../../creation/steps';
import { Stats } from './pagesA';
import { ARMOUR_GROUP_ORDER, GroupedOptions, LanguagePicker, SKILL_GROUP_ORDER, SPELL_GROUP_ORDER, WEAPON_GROUP_ORDER, armourGroup, skillOpt, spellOpt, weaponOpt } from './options';
import { Ref, Section, Stepper, signed, type PageProps } from './widgets';

const weaponOptions = (eastern: boolean, filter?: (id: string) => boolean) =>
  Object.values(ITEMS)
    .filter((w) => w.group !== 'unarmed' && (eastern || !w.eastern) && (!filter || filter(w.id)))
    .sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));

// ---------------------------------------------------------------------------
// 9. Profession skills
// ---------------------------------------------------------------------------

export function ProfSkillsPage({ s, d, change }: PageProps) {
  const p = d.prof;
  const [weapon, setWeapon] = useState('');
  const [pair, setPair] = useState<[string, string]>(['', '']);
  const [text, setText] = useState({ speak: '', read: '', craft: '', instrument: '' });
  const [extra, setExtra] = useState('');
  if (!p) return <p>Choose a profession first.</p>;
  const c = pickCounts(s, d);
  const max = p.maxSkills + d.effects.extraProfSkills;
  const has = (k: string) => s.profSkills.includes(k);
  const toggle = (k: string, on: boolean) => change((x) => void (x.profSkills = on ? [...x.profSkills, k] : x.profSkills.filter((y) => y !== k)));
  const add = (k: string) => k && !has(k) && toggle(k, true);
  const lim = (v: number | 'any') => (v === 'any' ? 'any number' : `at most ${v}`);
  const allowsSchool = (id: string) => p.schools === 'any' || p.schools === 'many' || (Array.isArray(p.schools) && p.schools.includes(id as never));
  const named = [...p.named, ...(d.second?.named ?? []), ...(p.source === 'MH' ? ['quarterstaff'] : [])];
  const namedItems = [...new Set(named.flatMap((n) => (n === '@bow' ? Object.values(ITEMS).filter((w) => w.group === 'bow' && (s.eastern || !w.eastern)).map((w) => w.id) : [n])))];
  const others = [...d.allowedProfSkills].map((k) => CSKILL_BY_ID.get(k)!).filter(Boolean).sort((a, b) => a.sv.localeCompare(b.sv, 'sv'));
  const weaponsAllowed = p.weapons !== 0 || (d.second && d.second.weapons !== 0);
  const noSwords = p.weaponFilter === 'noSwords';
  return (
    <>
      <p>
        Choose up to <strong>{max}</strong> profession skills from the {p.sv} list <Ref>I 739</Ref>
        {d.effects.extraProfSkills ? ` (${p.maxSkills} + ${d.effects.extraProfSkills} from Stort kunskapsområde)` : ''}. Only these and the primary skills can
        be bought with EP at the start. You have chosen <strong className={c.total > max ? 'bad' : ''}>{c.total}</strong>.
      </p>
      {s.profSkills.length > 0 && (
        <div className="picked">
          {s.profSkills.map((k) => (
            <span key={k} className="chip">
              {k === 'tech' ? 'Weapon techniques (Vapentekniker)' : skillLabel(k)}{' '}
              <button className="small link" onClick={() => toggle(k, false)} aria-label="remove">
                ✕
              </button>
            </span>
          ))}
        </div>
      )}
      {(weaponsAllowed || namedItems.length > 0) && (
        <Section title={`Weapon skills – ${weaponsAllowed ? lim(p.weapons === 'any' || d.second?.weapons === 'any' ? 'any' : Math.max(Number(p.weapons), Number(d.second?.weapons ?? 0))) : 'none'} (${c.weapons} chosen)`} aside={<Ref>I 4326</Ref>}>
          {namedItems.length > 0 && (
            <p className="small">
              Named on the list (don’t count against the limit):{' '}
              {namedItems.map((id) => (
                <label key={id} className="check inline">
                  <input type="checkbox" checked={has(`weapon:${id}`)} onChange={(e) => toggle(`weapon:${id}`, e.target.checked)} /> {ITEMS[id]?.sv ?? id}
                </label>
              ))}
            </p>
          )}
          {weaponsAllowed && (
            <div className="row">
              <select value={weapon} onChange={(e) => setWeapon(e.target.value)}>
                <option value="">– weapon or shield –</option>
                <GroupedOptions
                  options={weaponOptions(s.eastern, (id) => !namedItems.includes(id) && !(noSwords && ITEMS[id].group === 'sword1h')).map((w) => weaponOpt(w))}
                  order={WEAPON_GROUP_ORDER}
                />
              </select>
              <button className="small" disabled={!weapon} onClick={() => (add(`weapon:${weapon}`), setWeapon(''))}>
                Add
              </button>
            </div>
          )}
        </Section>
      )}
      {(p.twoWeapons || d.second?.twoWeapons) && (
        <Section title="Two weapons (Två vapen) – one skill per weapon pair" aside={<Ref>I 4270</Ref>}>
          <div className="row">
            {[0, 1].map((i) => (
              <select key={i} value={pair[i]} onChange={(e) => setPair(i ? [pair[0], e.target.value] : [e.target.value, pair[1]])}>
                <option value="">{i ? 'shield hand' : 'sword hand'}</option>
                <GroupedOptions options={weaponOptions(s.eastern, (id) => !ITEMS[id].twoHandedOnly && ITEMS[id].kind === 'melee').map((w) => weaponOpt(w))} order={WEAPON_GROUP_ORDER} />
              </select>
            ))}
            <button className="small" disabled={!pair[0] || !pair[1]} onClick={() => (add(`twoWeapons:${pair[0]}+${pair[1]}`), setPair(['', '']))}>
              Add
            </button>
          </div>
          <p className="muted small">FV can never exceed the lower of the two weapon FVs; BC is half of it.</p>
        </Section>
      )}
      {p.schools && (
        <Section title="Magic school (Magiskola)" aside={<Ref>III 42</Ref>}>
          {SCHOOLS.filter((sc) => allowsSchool(sc.id)).map((sc) => (
            <label key={sc.id} className="check inline">
              <input
                type={p.schools === 'many' ? 'checkbox' : 'radio'}
                name="school"
                checked={has(`school:${sc.id}`)}
                onChange={(e) =>
                  change((x) => {
                    if (p.schools !== 'many') x.profSkills = x.profSkills.filter((k) => !k.startsWith('school:'));
                    x.profSkills = e.target.checked ? [...x.profSkills.filter((k) => k !== `school:${sc.id}`), `school:${sc.id}`] : x.profSkills.filter((k) => k !== `school:${sc.id}`);
                  })
                }
              />{' '}
              {sc.name} ({sc.sv})
            </label>
          ))}
          {d.prof?.id === 'utbygdsjagare' && <p className="muted small">A ranger can learn Animism but no spells at the start.</p>}
        </Section>
      )}
      {([
        ['speak', 'Foreign languages – speak (Tala främmande språk)', p.speak],
        ['read', 'Foreign languages – read/write (Läsa/Skriva främmande språk)', p.read],
        ['craft', 'Crafts (Hantverk)', p.craft],
        ['instrument', 'Instruments (Spela instrument)', p.instrument],
      ] as const)
        .filter(([, , n]) => n !== 0)
        .map(([kind, title, n]) => (
          <Section key={kind} title={`${title} – ${lim(n)}`}>
            <div className="row">
              {kind === 'speak' || kind === 'read' ? (
                <LanguagePicker value={text[kind]} onChange={(v) => setText({ ...text, [kind]: v })} filter={{ read: kind === 'read', profession: true }} />
              ) : (
                <input value={text[kind]} placeholder="name" onChange={(e) => setText({ ...text, [kind]: e.target.value })} />
              )}
              <button className="small" disabled={!text[kind].trim()} onClick={() => (add(`${kind}:${text[kind].trim()}`), setText({ ...text, [kind]: '' }))}>
                Add
              </button>
            </div>
          </Section>
        ))}
      <Section title="Other skills on the list">
        <div className="check-grid">
          {(p.martialArts || d.second?.martialArts) && (
            <label className="check">
              <input type="checkbox" checked={has('stridskonster')} onChange={(e) => toggle('stridskonster', e.target.checked)} /> Martial arts (Stridskonster)
            </label>
          )}
          {(p.techniques || d.second?.techniques) && (
            <label className="check">
              <input type="checkbox" checked={has('tech')} onChange={(e) => toggle('tech', e.target.checked)} /> Weapon techniques (Vapentekniker)
            </label>
          )}
          {others.map((sk) => (
            <label key={sk.id} className="check" title={sk.note}>
              <input type="checkbox" checked={has(sk.id)} onChange={(e) => toggle(sk.id, e.target.checked)} /> {sk.name}{' '}
              <span className="muted small">
                ({sk.sv}, {sk.attr}
                {sk.b ? ', B' : ''})
              </span>
            </label>
          ))}
        </div>
      </Section>
      {d.effects.extraProfSkills > 0 && (
        <Section title={`Stort kunskapsområde – ${d.effects.extraProfSkills} secondary skills of your choice`}>
          <div className="row">
            <select value={extra} onChange={(e) => setExtra(e.target.value)}>
              <option value="">– any secondary skill –</option>
              <GroupedOptions options={CSKILLS.filter((x) => x.kind === 'secondary' && !d.allowedProfSkills.has(x.id) && x.id !== 'stridskonster').map(skillOpt)} order={SKILL_GROUP_ORDER} />
            </select>
            <button className="small" disabled={!extra} onClick={() => (add(extra), setExtra(''))}>
              Add
            </button>
          </div>
        </Section>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// 10. Skills
// ---------------------------------------------------------------------------

const CATEGORY_TITLES: Record<SkillRow['category'], string> = {
  primary: 'Primary skills (base cost 2)',
  profession: 'Profession skills (base cost 3)',
  secondary: 'Secondary skills from special abilities',
};

export function SkillsPage({ s, d, change }: PageProps) {
  const [tech, setTech] = useState('');
  const setFv = (key: string, v: number) => change((x) => void (x.fv[key] = v));
  const rows = d.skills;
  return (
    <>
      <p>
        Every primary and profession skill starts at its base chance (BC). Raise them with EP: the cost is the base cost × the table multiplier{' '}
        <Ref>I 1608–1663</Ref>. Max FV from start: <strong>{d.age?.maxFv ?? '–'}</strong>. EP left: <strong className={d.ep.remaining < 0 ? 'bad' : ''}>{d.ep.remaining}</strong>{' '}
        of {d.ep.total}.
      </p>
      {d.effects.halfCost === 'one' && (
        <p>
          <em>God känsla för yrket</em> – half cost for:{' '}
          <select value={s.halfCost ?? ''} onChange={(e) => change((x) => void (x.halfCost = e.target.value || null))}>
            <option value="">– choose –</option>
            <GroupedOptions
              options={[
                ...rows.filter((r) => r.category === 'profession').map((r) => ({ value: r.key, label: skillLabel(r.key), group: 'Profession skills' })),
                ...d.spells.map((sp) => spellOpt(sp.spell)),
              ]}
              order={['Profession skills', ...SPELL_GROUP_ORDER]}
            />
          </select>
        </p>
      )}
      {(['profession', 'primary', 'secondary'] as const).map((cat) => {
        const list = rows.filter((r) => r.category === cat);
        if (!list.length) return null;
        return (
          <Section key={cat} title={CATEGORY_TITLES[cat]}>
            <table className="cw-table skills">
              <thead>
                <tr>
                  <th>Skill</th>
                  <th>Attr</th>
                  <th>Start</th>
                  <th>Bought</th>
                  <th>Bonus</th>
                  <th>FV</th>
                  <th>EP</th>
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.key}>
                    <td>
                      {r.name} {r.sv !== r.name && <span className="muted small">{r.sv}</span>}
                      {r.halfCost && <span className="skill-tag">½ cost</span>}
                    </td>
                    <td>{r.attr ?? '–'}</td>
                    <td title={r.startNote}>{r.start}</td>
                    <td>
                      {r.learnable ? (
                        <Stepper value={r.base} min={r.start} max={Math.max(r.start, r.max)} onChange={(v) => setFv(r.key, v)} title={`max ${r.max}`} />
                      ) : (
                        <span className="muted small">–</span>
                      )}
                    </td>
                    <td title={r.bonusNotes.join(', ')}>{r.bonus ? signed(r.bonus) : ''}</td>
                    <td>
                      <strong>{r.fv}</strong>
                      {r.b && <span className="muted small"> B{bLevel(r.fv)}</span>}
                      {r.groupMin !== undefined && r.groupMin > r.fv && <span className="muted small" title="weapon-group rule"> (≥{r.groupMin})</span>}
                    </td>
                    <td>{r.cost || ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        );
      })}
      {s.profSkills.includes('stridskonster') && (
        <Section title={`Martial-art techniques – base cost ${d.martialBase}`} aside={<Ref>I 4005</Ref>}>
          <p className="small">
            Your school’s techniques make up the base cost (sum, rounded up{d.prof?.id === 'krigarmunk' ? '; warrior monks pay half' : ''}). One FV covers them all.
          </p>
          <div className="check-grid">
            {MARTIAL_TECHNIQUES.map((t) => (
              <label key={t.id} className="check">
                <input
                  type="checkbox"
                  checked={s.martialTechniques.includes(t.id)}
                  onChange={(e) => change((x) => void (x.martialTechniques = e.target.checked ? [...x.martialTechniques, t.id] : x.martialTechniques.filter((y) => y !== t.id)))}
                />{' '}
                {t.name} <span className="muted small">({t.sv}, {t.cost})</span>
              </label>
            ))}
          </div>
        </Section>
      )}
      {s.profSkills.includes('tech') && (
        <Section title="Weapon techniques (Vapentekniker)" aside={<Ref>KH 2921</Ref>}>
          <p className="small">Each technique is its own skill; FV never above your best weapon FV.{d.prof?.id === 'vapenmastare' ? ' Weapon masters pay half.' : ''}</p>
          <div className="row">
            <select value={tech} onChange={(e) => setTech(e.target.value)}>
              <option value="">– technique –</option>
              {WEAPON_TECHNIQUES.filter((t) => s.fv[`tech:${t.id}`] === undefined)
                .sort((a, b) => a.name.localeCompare(b.name, 'sv'))
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.sv}, {t.attr}, base {t.cost})
                  </option>
                ))}
            </select>
            <button className="small" disabled={!tech} onClick={() => (change((x) => void (x.fv[`tech:${tech}`] = 0)), setTech(''))}>
              Add
            </button>
          </div>
        </Section>
      )}
      {d.isMage && d.schools.length > 0 && <SubSchools s={s} d={d} change={change} issues={[]} />}
    </>
  );
}

/**
 * The character's schools and their MH sub-schools: FV, specialisation and its half-cost raises (MH 4786–4792).
 * Shared by the skills and spells pages.
 */
export function SubSchools({ s, d, change }: PageProps) {
  const spellsIn = (sub: string) => Object.keys(s.spells).filter((id) => CSPELLS_BY_ID.get(id)?.sub === sub).length;
  return (
    <Section title="Schools and sub-schools" aside={<Ref>MH 4786–4792</Ref>}>
      <p className="small">
        Every sub-school has your school FV for free, up to 7. You may <strong>specialise</strong> in one sub-school per school: above 7 its FV then costs{' '}
        <strong>half</strong> the normal EP. Spells keep their normal cost – a higher sub-school FV lets you learn its spells with higher school values.
      </p>
      <table className="cw-table skills">
        <thead>
          <tr>
            <th>School / sub-school</th>
            <th>FV</th>
            <th>Specialisation</th>
            <th>EP</th>
            <th>Spells</th>
          </tr>
        </thead>
        <tbody>
          {d.schools.map((sc) => {
            const def = SCHOOLS.find((x) => x.id === sc.id)!;
            const spec = def.subs.find((x) => s.fv[`sub:${x.id}`] !== undefined);
            return (
              <Fragment key={sc.id}>
                <tr className="school-row">
                  <td>
                    <strong>{def.name}</strong> <span className="muted small">{def.sv}</span>
                  </td>
                  <td>
                    <strong>{sc.fv}</strong>
                  </td>
                  <td className="small muted">{sc.fv < 7 ? `raise ${def.sv} to 7 to specialise` : spec ? '' : 'no specialisation yet'}</td>
                  <td></td>
                  <td>{Object.keys(s.spells).filter((id) => CSPELLS_BY_ID.get(id)?.school === sc.id && !CSPELLS_BY_ID.get(id)?.sub).length || ''}</td>
                </tr>
                {def.subs.map((x) => {
                  const row = d.skills.find((r) => r.key === `sub:${x.id}`);
                  const mine = spec?.id === x.id;
                  return (
                    <tr key={x.id} className={mine ? 'chosen' : ''}>
                      <td className="indent">
                        {x.name} <span className="muted small">{x.sv}</span>
                      </td>
                      <td>{row ? row.fv : Math.min(sc.fv, 7)}</td>
                      <td>
                        {mine && row ? (
                          <>
                            <Stepper value={row.base} min={row.start} max={Math.max(row.start, row.max)} onChange={(v) => change((y) => void (y.fv[`sub:${x.id}`] = v))} title={`max ${row.max}`} />{' '}
                            <span className="skill-tag">specialised · ½ cost</span>{' '}
                            <button
                              className="small link"
                              title="Drop the specialisation"
                              onClick={() => change((y) => void delete y.fv[`sub:${x.id}`], { confirm: `Drop the ${x.sv} specialisation? Its EP are refunded; spells that need the higher FV become invalid.` })}
                            >
                              ✕
                            </button>
                          </>
                        ) : !spec && sc.fv >= 7 ? (
                          <button className="small" onClick={() => change((y) => void (y.fv[`sub:${x.id}`] = 7))}>
                            Specialise
                          </button>
                        ) : (
                          <span className="muted small">–</span>
                        )}
                      </td>
                      <td>{row?.cost || ''}</td>
                      <td>{spellsIn(x.id) || ''}</td>
                    </tr>
                  );
                })}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// 11. Spells
// ---------------------------------------------------------------------------

export function SpellsPage({ s, d, change }: PageProps) {
  const [all, setAll] = useState(false);
  const chosen = new Map(d.spells.map((x) => [x.spell.id, x]));
  const options = spellChoices(d).filter((sp) => all || chosen.has(sp.id) || sp.sv_ <= schoolFvOf(d, sp));
  const groups = ['general', 'animism', 'elemental', 'mentalism'] as const;
  const lim = d.prof?.spells ?? {};
  const maxS = Math.min(d.age?.maxFv ?? 15, lim.maxS ?? 99);
  return (
    <>
      <p>
        Spells have no BC. A spell can be learned when your FV in its school (or MH sub-school) is at least its school value (SV); the base cost
        depends on the SV <Ref>I 1664, III 67</Ref>. EP left: <strong className={d.ep.remaining < 0 ? 'bad' : ''}>{d.ep.remaining}</strong>.
        {lim.maxSv ? ` ${d.prof!.sv}: SV at most ${lim.maxSv}.` : ''}
        {lim.maxCount ? ` At most ${lim.maxCount} spells.` : ''}
        {lim.maxEpShare ? ` At most ${Math.floor(d.ep.total * lim.maxEpShare)} EP on spells (${d.ep.spells} spent).` : ''}
      </p>
      <p className="small">
        Schools:{' '}
        {d.schools.map((sc) => (
          <span key={sc.id} className="attr-chip">
            {SCHOOLS.find((x) => x.id === sc.id)?.sv} {sc.fv}
          </span>
        ))}{' '}
        <label className="check inline">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> show spells above my school FV
        </label>
      </p>
      {d.isMage && <SubSchools s={s} d={d} change={change} issues={[]} />}
      {groups.map((g) => {
        const list = options.filter((sp) => sp.school === g).sort((a, b) => a.sv_ - b.sv_ || a.sv.localeCompare(b.sv));
        if (!list.length) return null;
        return (
          <Section key={g} title={g === 'general' ? 'General spells (Allmänna)' : (SCHOOLS.find((x) => x.id === g)?.name ?? g)}>
            <table className="cw-table skills">
              <thead>
                <tr>
                  <th>SV</th>
                  <th>Spell</th>
                  <th>Sub-school</th>
                  <th>S</th>
                  <th>EP</th>
                </tr>
              </thead>
              <tbody>
                {list.map((sp) => {
                  const row = chosen.get(sp.id);
                  const v = s.spells[sp.id] ?? 0;
                  return (
                    <tr key={sp.id} className={row?.problems.length ? 'bad' : row ? 'chosen' : ''} title={row?.problems.join('; ')}>
                      <td>{sp.sv_}</td>
                      <td>
                        {sp.sv}
                        {sp.ritual && <span className="skill-tag">ritual</span>}
                        {sp.sim && <span className="skill-tag" title="Usable in the combat simulator">⚔</span>} <span className="muted small">{sp.ref}</span>
                      </td>
                      <td className="small">{sp.sub ? `${SCHOOLS.flatMap((x) => x.subs).find((x) => x.id === sp.sub)?.sv} (${schoolFvOf(d, sp)})` : ''}</td>
                      <td>
                        <Stepper
                          value={v}
                          min={0}
                          max={maxS}
                          onChange={(n) =>
                            change((x) => {
                              if (n === 0) delete x.spells[sp.id];
                              else x.spells[sp.id] = n;
                            })
                          }
                        />
                        {row?.bonus ? <span className="muted small"> {signed(row.bonus)}</span> : ''}
                      </td>
                      <td>{row ? row.cost : <span className="muted small">{spellBaseCost(sp.sv_) * cumulative(1)}/1</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Section>
        );
      })}
    </>
  );
}

function schoolFvOf(d: PageProps['d'], sp: { school: string; sub?: string }): number {
  if (sp.school === 'general') return Math.max(0, ...d.schools.map((x) => x.fv));
  const main = d.schools.find((x) => x.id === sp.school)?.fv ?? 0;
  if (!sp.sub) return main;
  const spec = d.skills.find((r) => r.key === `sub:${sp.sub}`);
  return spec ? spec.fv : Math.min(main, 7);
}

// ---------------------------------------------------------------------------
// 12. Equipment
// ---------------------------------------------------------------------------

export function EquipmentPage({ s, d, change }: PageProps) {
  const [weapon, setWeapon] = useState('');
  const [armour, setArmour] = useState('');
  const known = new Set(d.skills.filter((r) => r.key.startsWith('weapon:')).map((r) => r.key.slice(7)));
  const capital = d.capital?.amount ?? 0;
  const armourList = Object.values(ARMOUR)
    .filter((a) => s.eastern || !a.eastern)
    .sort((a, b) => a.covers.length - b.covers.length || a.name.localeCompare(b.name));
  return (
    <>
      <p>
        Spend the starting capital (<strong>{capital} sm</strong>) on equipment <Ref>I 1724</Ref>. Prices are from <em>Krigarens Handbok</em>. The weapons
        and armour chosen here go with the character to the combat simulator (up to three weapon sets).
      </p>
      <Section title="Weapons and shields">
        <div className="row">
          <select value={weapon} onChange={(e) => setWeapon(e.target.value)}>
            <option value="">– weapon –</option>
            <GroupedOptions
              options={weaponOptions(s.eastern).map((w) => weaponOpt(w, `${w.name} (${w.sv}) – ${WEAPON_PRICES[w.id] ?? '?'} sm${known.has(w.id) ? ' ★' : ''}`))}
              order={WEAPON_GROUP_ORDER}
            />
          </select>
          <button className="small" disabled={!weapon} onClick={() => (change((x) => void x.equipment.weapons.push(weapon)), setWeapon(''))}>
            Buy
          </button>
          <span className="muted small">★ = you have the skill</span>
        </div>
        <ul className="plain">
          {s.equipment.weapons.map((w, i) => (
            <li key={i}>
              {ITEMS[w]?.name ?? w} <span className="muted small">{WEAPON_PRICES[w] ?? 0} sm</span>{' '}
              <button className="small link" onClick={() => change((x) => void x.equipment.weapons.splice(i, 1))}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Armour">
        <div className="row">
          <select value={armour} onChange={(e) => setArmour(e.target.value)}>
            <option value="">– armour –</option>
            <GroupedOptions
              options={armourList.map((a) => ({
                value: a.id,
                label: `${a.name} (${a.sv}) – abs ${a.absKP}/${a.absSP}, ${a.weight} kg – ${ARMOUR_PRICES[a.id] ?? '?'} sm`,
                group: armourGroup(a),
              }))}
              order={ARMOUR_GROUP_ORDER}
            />
          </select>
          <button className="small" disabled={!armour} onClick={() => (change((x) => void x.equipment.armour.push(armour)), setArmour(''))}>
            Buy
          </button>
        </div>
        <ul className="plain">
          {s.equipment.armour.map((a, i) => (
            <li key={i}>
              {ARMOUR[a]?.name ?? a} <span className="muted small">{ARMOUR_PRICES[a] ?? 0} sm</span>{' '}
              <button className="small link" onClick={() => change((x) => void x.equipment.armour.splice(i, 1))}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Other gear">
        <textarea rows={3} value={s.equipment.other} onChange={(e) => change((x) => void (x.equipment.other = e.target.value))} placeholder="Backpack, rope, clothes… (III 3400)" />
      </Section>
      <p>
        Total: <strong>{d.equipment.cost} sm</strong> – left: <strong className={capital - d.equipment.cost < 0 ? 'bad' : ''}>{capital - d.equipment.cost} sm</strong>
      </p>
    </>
  );
}

// ---------------------------------------------------------------------------
// 13. Details & export
// ---------------------------------------------------------------------------

export function DetailsPage({ s, d, change, onSend, onReset, onLoad }: PageProps & { onSend?: () => void; onReset?: () => void; onLoad?: (s: CreationState) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const errors = validate(s, d).filter((i) => i.level === 'error' && i.step !== 'details');
  const det = s.details;
  const set = (patch: Partial<CreationState['details']>) => change((x) => void (x.details = { ...x.details, ...patch }));
  const fits = ARCHETYPES.filter((a) => a.fits === 'all' || a.fits.some((f) => f === d.prof?.id || f === `@${d.prof?.family}`));
  const download = () => {
    const blob = new Blob([JSON.stringify(toJson(s, d), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(det.name.trim() || 'character').replace(/[^\p{L}\p{N}_-]+/gu, '_')}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <>
      <div className="form-grid">
        <label>
          Name <input value={det.name} onChange={(e) => set({ name: e.target.value })} />
        </label>
        <label>
          Gender{' '}
          <select value={det.gender} onChange={(e) => set({ gender: e.target.value })}>
            <option value="">–</option>
            <option value="man">Man</option>
            <option value="woman">Woman</option>
          </select>
        </label>
        <label>
          Human mother tongue <LanguagePicker value={det.languages.native} onChange={(v) => set({ languages: { ...det.languages, native: v } })} filter={{ human: true }} />
        </label>
        <label>
          Archetype (optional){' '}
          <select value={det.archetype} onChange={(e) => set({ archetype: e.target.value })}>
            <option value="">–</option>
            <GroupedOptions
              options={fits.map((a) => ({ value: a.sv, label: `${a.name} (${a.sv}, ${a.ref})`, group: { KH: 'Krigarens Handbok', MH: 'Magikerns Handbok', TL: 'Tjuvar och Lönnmördare' }[a.book] }))}
              order={['Krigarens Handbok', 'Magikerns Handbok', 'Tjuvar och Lönnmördare']}
            />
          </select>
        </label>
      </div>
      <label className="block">
        Appearance <textarea rows={2} value={det.appearance} onChange={(e) => set({ appearance: e.target.value })} />
      </label>
      <label className="block">
        Background <textarea rows={4} value={det.background} onChange={(e) => set({ background: e.target.value })} placeholder="Where do you come from? Why do you adventure? (I 1683)" />
      </label>

      <Section title="Character sheet">
        <p>
          <strong>{det.name || 'Unnamed'}</strong> – {d.race?.name} {d.prof?.name}
          {d.second ? ` / ${d.second.name}` : ''}, {d.age?.group ?? ''} {s.years && `(${s.years} years)`}, {d.social?.cls.sv}. {d.handed && HANDED_NAMES[d.handed.value]}.
        </p>
        <p>
          {ALL_ATTRS.map((a) => (
            <span key={a} className="attr-chip">
              {a} {d.attrs.final[a]}
            </span>
          ))}
        </p>
        <Stats d={d} />
        <p className="small">
          <strong>Profession ability:</strong> {d.prof?.ability}
        </p>
        {d.abilities.some(Boolean) && (
          <p className="small">
            <strong>Special abilities:</strong> {d.abilities.filter(Boolean).map((a) => a!.result.sv).join(', ')}
          </p>
        )}
        {d.effects.notes.length > 0 && <p className="small muted">{d.effects.notes.join(' · ')}</p>}
        <p className="small">
          <strong>Skills:</strong>{' '}
          {d.skills
            .filter((r) => r.fv > 0 && (r.category !== 'primary' || r.base > r.start || r.bonus))
            .map((r) => `${r.sv} ${r.fv}`)
            .join(', ')}
        </p>
        {d.spells.length > 0 && (
          <p className="small">
            <strong>Spells:</strong> {d.spells.map((x) => `${x.spell.sv} S${x.s + x.bonus}`).join(', ')}
          </p>
        )}
        <p className="small">
          <strong>Equipment:</strong> {[...s.equipment.weapons.map((w) => ITEMS[w]?.name ?? w), ...s.equipment.armour.map((a) => ARMOUR[a]?.name ?? a), s.equipment.other].filter(Boolean).join(', ') || '–'} ·{' '}
          {(d.capital?.amount ?? 0) - d.equipment.cost} sm left
        </p>
      </Section>

      <Section title="Export">
        {errors.length > 0 && (
          <p className="warn">
            {errors.length} problem{errors.length === 1 ? '' : 's'} on earlier pages – the character doesn’t follow the rules yet. You can still save it as JSON.
          </p>
        )}
        <div className="row">
          <button className="primary" onClick={() => window.print()} disabled={!d.prof || !s.race} title="Opens the print dialog – choose “Save as PDF” to get the PDF">
            Export PDF (character sheet)
          </button>
          <button className="small" onClick={() => setPreview(!preview)} disabled={!d.prof || !s.race}>
            {preview ? 'Hide' : 'Preview'} sheet
          </button>
          <button className="primary" onClick={download}>
            Download JSON
          </button>
          <button
            className="seal"
            disabled={errors.length > 0 || !det.name.trim() || !d.prof || !s.race}
            onClick={onSend}
            title={errors.length ? 'Fix the problems first' : 'Add to the combat simulator’s characters'}
          >
            Send to the combat simulator
          </button>
        </div>
        <div className="row">
          <button className="small" onClick={() => file.current?.click()}>
            Load a character JSON…
          </button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                onLoad?.(fromJson(await f.text()));
                setLoadError(null);
              } catch (err) {
                setLoadError((err as Error).message);
              }
              e.target.value = '';
            }}
          />
          <button className="small" onClick={onReset}>
            Start over
          </button>
        </div>
        {loadError && <p className="bad small">{loadError}</p>}
        <p className="muted small">The PDF is made by your browser: in the print dialog choose “Save as PDF” (A4). Turn on “Background graphics” for the parchment tint.</p>
      </Section>
      {preview && (
        <div className="ps-preview-wrap">
          <PrintSheet s={s} d={d} preview />
        </div>
      )}
      {createPortal(<PrintSheet s={s} d={d} />, document.body)}
    </>
  );
}
