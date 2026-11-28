/**
 * A printable character sheet for table-top play (A4, fantasy styling). Hidden on screen; `window.print()`
 * shows only this sheet, so the browser's "Save as PDF" produces the PDF.
 *
 * Values that change in play (load, armour, money, skill progress) are left as write-in fields.
 */
import { ITEMS } from '../../data/items';
import { ARMOUR } from '../../data/armour';
import { SCHOOLS } from '../../data/creation/skills';
import { AGE_NAMES, HANDED_NAMES, LEVELS, bLevel } from '../../data/creation/tables';
import { ATTRIBUTE_NAMES, type Attribute, type Location } from '../../engine/types';
import type { Derived, SkillRow } from '../../creation/derive';
import type { CreationState } from '../../creation/model';

const ATTRS: Attribute[] = ['STY', 'FYS', 'SMI', 'INT', 'PSY', 'KAR', 'STO'];
const BODY_SV: Record<Location, string> = { head: 'Huvud', rightArm: 'Höger arm', leftArm: 'Vänster arm', chest: 'Bröstkorg', abdomen: 'Mage', rightLeg: 'Höger ben', leftLeg: 'Vänster ben' };
/** "Good (God)" → "God". */
const svPart = (name?: string) => name?.match(/\(([^)]*)\)$/)?.[1] ?? name ?? '';
/** Body parts in reading order (head to feet). */
const BODY: Location[] = ['head', 'rightArm', 'leftArm', 'chest', 'abdomen', 'rightLeg', 'leftLeg'];

const Box = ({ wide }: { wide?: boolean }) => <span className={`ps-box ${wide ? 'wide' : ''}`} />;

const Lines = ({ n }: { n: number }) => (
  <div className="ps-lines">
    {Array.from({ length: n }, (_, i) => (
      <div key={i} className="ps-line" />
    ))}
  </div>
);

/** Lines kept on the same page as a panel heading – the rest of the panel may continue on the next page. */
const KEEP_LINES = 6;

function Panel({ title, sv, children, className = '', head }: { title: string; sv?: string; children?: React.ReactNode; className?: string; /** Kept on the same page as the heading (for panels that may split across pages). */ head?: React.ReactNode }) {
  const heading = (
    <h3>
      <span className="ps-orn">❧</span> {title}
      {sv && <span className="ps-sv"> · {sv}</span>}
    </h3>
  );
  return (
    <section className={`ps-panel ${className}`}>
      {head !== undefined ? (
        <div className="ps-keep">
          {heading}
          {head}
        </div>
      ) : (
        heading
      )}
      {children}
    </section>
  );
}

/** Two columns of lines, row by row, so a page break falls between whole rows. */
const PairedLines = ({ left, right, from, to }: { left: string[]; right: string[]; from: number; to: number }) => (
  <div className="ps-lines">
    {Array.from({ length: Math.max(0, to - from) }, (_, k) => {
      const i = from + k;
      return (
        <div key={i} className="ps-pair">
          <div className="ps-line filled">{left[i] ?? ''}</div>
          <div className="ps-line filled">{right[i] ?? ''}</div>
        </div>
      );
    })}
  </div>
);

/** Skills with write-in columns for experience gained in play and the new FV. */
function SkillTable({ rows, blank = 0 }: { rows: SkillRow[]; blank?: number }) {
  return (
    <table className="ps-table ps-skills">
      <thead>
        <tr>
          <th>Färdighet</th>
          <th></th>
          <th className="ps-r">FV</th>
          <th className="ps-c">EP</th>
          <th className="ps-c">Nytt FV</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key}>
            <td className="ps-sk">
              {r.sv.replace('Human language', 'människospråk')}
              {r.halfCost && <span className="ps-tag">½</span>}
            </td>
            <td className="ps-attr">{r.attr ?? ''}</td>
            <td className="ps-fv">
              {r.fv}
              {r.b && <span className="ps-b"> B{bLevel(r.fv)}</span>}
            </td>
            <td className="ps-write" />
            <td className="ps-write" />
          </tr>
        ))}
        {Array.from({ length: blank }, (_, i) => (
          <tr key={`b${i}`} className="ps-empty">
            <td className="ps-sk">&nbsp;</td>
            <td />
            <td />
            <td className="ps-write" />
            <td className="ps-write" />
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Load bands in kg for the character's STY (III 3372): worn armour counts half, clothes not at all. */
function LoadTable({ sty }: { sty: number }) {
  const bands: [string, string][] = [
    [`0–${sty}`, '±0'],
    [`${sty + 1}–${2 * sty}`, '−1'],
    [`${2 * sty + 1}–${3 * sty}`, '−2'],
    [`${3 * sty + 1}–${4 * sty}`, '−4'],
    [`${4 * sty + 1}–${5 * sty}`, '−6'],
    [`${5 * sty + 1}–${6 * sty}`, '−8'],
  ];
  return (
    <table className="ps-table ps-load">
      <thead>
        <tr>
          <th>Last (kg)</th>
          {bands.map(([kg]) => (
            <th key={kg} className="ps-c">
              {kg}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr>
          <th>Avdrag</th>
          {bands.map(([kg, mod]) => (
            <td key={kg} className="ps-c">
              {mod}
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}

export function PrintSheet({ s, d, preview }: { s: CreationState; d: Derived; /** Show on screen instead of only when printing. */ preview?: boolean }) {
  if (!d.prof || !s.race) return null;
  const sb = d.stats.sb === '0' ? '–' : d.stats.sb.startsWith('+') ? d.stats.sb : `+${d.stats.sb}`;
  const det = s.details;
  const primary = d.skills.filter((r) => r.category === 'primary' && (d.isMage || !r.key.startsWith('senseMagic:')));
  const profession = d.skills.filter((r) => r.category === 'profession' && !r.key.startsWith('weapon:') && !r.key.startsWith('sub:'));
  const secondary = d.skills.filter((r) => r.category === 'secondary');
  const weapons = d.skills.filter((r) => r.key.startsWith('weapon:'));
  const carried = s.equipment.weapons.filter((id) => ITEMS[id]);
  const fvOf = (id: string) => {
    const r = d.skills.find((x) => x.key === `weapon:${id}`);
    if (r) return r.fv;
    const g = ITEMS[id].group;
    return Math.floor(Math.max(0, ...weapons.filter((x) => ITEMS[x.key.slice(7)]?.group === g).map((x) => x.fv)) / 2);
  };
  const magic = d.schools.length > 0;
  const age = d.age ? `${AGE_NAMES[d.age.group].sv}${s.years ? `, ${s.years} år` : ''}` : s.years;
  const abilities = d.abilities.filter(Boolean).map((a) => a!.result);
  const sty = d.attrs.final.STY;
  const gear = [
    ...s.equipment.armour.map((a) => ARMOUR[a]?.sv ?? a),
    ...carried.map((w) => ITEMS[w].sv),
    ...s.equipment.other
      .split(/[,;\n]/)
      .map((x) => x.trim())
      .filter(Boolean),
  ];
  const gearRows = Math.max(11, Math.ceil(gear.length / 2) + 4);
  const gearLeft = gear.slice(0, Math.ceil(gear.length / 2));
  const gearRight = gear.slice(Math.ceil(gear.length / 2));

  return (
    <div className={`print-sheet ${preview ? 'ps-preview' : ''}`} aria-hidden={!preview}>
      {/* ------------------------------------------------------------ identity */}
      <header className="ps-head">
        <div className="ps-title">
          <div className="ps-game">Drakar och Demoner</div>
          <h1>{det.name || ' '}</h1>
          <div className="ps-sub">
            {d.race?.sv} · {d.prof.sv}
            {d.second ? ` / ${d.second.sv}` : ''}
            {det.archetype ? ` · ${det.archetype}` : ''}
          </div>
        </div>
        <table className="ps-facts">
          <tbody>
            <tr>
              <th>Kön</th>
              <td>{det.gender === 'man' ? 'Man' : det.gender === 'woman' ? 'Kvinna' : ''}</td>
              <th>Ålder</th>
              <td>{age}</td>
            </tr>
            <tr>
              <th>Socialt stånd</th>
              <td>{d.social?.cls.sv}</td>
              <th>Svärdshand</th>
              <td>{d.handed ? HANDED_NAMES[d.handed.value].replace(/^.*\((.*)\)$/, '$1') : ''}</td>
            </tr>
            <tr>
              <th>Syn / Hörsel</th>
              <td>
                {svPart(d.sight?.name)} / {svPart(d.hearing?.name)}
              </td>
              <th>Nivå</th>
              <td>{LEVELS[d.level].sv}</td>
            </tr>
          </tbody>
        </table>
      </header>

      {/* ------------------------------------------------------------ attributes and combat */}
      <div className="ps-row">
        <Panel title="Grundegenskaper" sv="Attributes" className="ps-attrs">
          <table className="ps-table">
            <thead>
              <tr>
                <th></th>
                <th></th>
                <th className="ps-c">Värde</th>
                <th className="ps-c">Tillfälligt</th>
              </tr>
            </thead>
            <tbody>
              {ATTRS.map((a) => (
                <tr key={a}>
                  <th>{a}</th>
                  <td className="ps-small">{ATTRIBUTE_NAMES[a]}</td>
                  <td className="ps-big">{d.attrs.final[a]}</td>
                  <td className="ps-c">
                    <Box wide />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel title="Strid" sv="Combat values" className="ps-combat">
          <div className="ps-stats">
            <div>
              <span>Skadebonus</span>
              <strong>{sb}</strong>
              <em>närstrid</em>
            </div>
            <div>
              <span>Förflyttning</span>
              <strong>{d.stats.ff}</strong>
              <em>rutor/SR</em>
            </div>
            <div>
              <span>Handlingar</span>
              <strong>{d.stats.actions}</strong>
              <em>per SR</em>
            </div>
            <div>
              <span>PSY-poäng</span>
              <strong>{d.attrs.final.PSY}</strong>
              <Box wide />
            </div>
            <div>
              <span>Bärförmåga</span>
              <strong>{sty}</strong>
              <em>kg</em>
            </div>
            <div>
              <span>Last nu</span>
              <Box wide />
              <em>kg</em>
            </div>
          </div>
          <LoadTable sty={sty} />
          <div className="ps-caption">
            Avdraget gäller FF, SMI och SMI-baserade färdigheter. Buren rustning räknas till halva vikten; kläder räknas inte. Över {6 * sty} kg: inga
            SMI-färdigheter alls.
          </div>
        </Panel>
      </div>

      {/* ------------------------------------------------------------ body */}
      <Panel title="Kroppspoäng & smärtpoäng" sv="Hit and pain points by body part" className="ps-body">
        <table className="ps-table ps-bodytable">
          <thead>
            <tr>
              <th>Kroppsdel</th>
              <th className="ps-c">KP</th>
              <th className="ps-c">KP kvar</th>
              <th className="ps-c">SP</th>
              <th className="ps-c">SP kvar</th>
              <th>Rustning</th>
              <th className="ps-c">Abs KP</th>
              <th className="ps-c">Abs SP</th>
            </tr>
          </thead>
          <tbody>
            {BODY.map((l) => (
              <tr key={l}>
                <th>{BODY_SV[l]}</th>
                <td className="ps-big">{d.stats.kpLoc[l]}</td>
                <td className="ps-write" />
                <td className="ps-big">{d.stats.spLoc[l]}</td>
                <td className="ps-write" />
                <td className="ps-write ps-armour" />
                <td className="ps-write" />
                <td className="ps-write" />
              </tr>
            ))}
            <tr className="ps-total">
              <th>Totalt</th>
              <td className="ps-big">{d.stats.kp}</td>
              <td className="ps-write" />
              <td className="ps-big">{d.stats.sp}</td>
              <td className="ps-write" />
              <th className="ps-right">Rustningsvikt (kg)</th>
              <td className="ps-write" colSpan={2} />
            </tr>
          </tbody>
        </table>
        <div className="ps-sublabel">Kritiska skador & infektioner</div>
        <Lines n={2} />
      </Panel>

      {/* ------------------------------------------------------------ weapons */}
      <Panel title="Vapen" sv="Weapons" className="ps-weapons">
        <table className="ps-table">
          <thead>
            <tr>
              <th>Vapen</th>
              <th className="ps-c">FV</th>
              <th>Skada KP</th>
              <th>Skada SP</th>
              <th className="ps-c">STY</th>
              <th className="ps-c">Längd</th>
              <th className="ps-c">BV</th>
              <th>Räckvidd</th>
              <th className="ps-c">Vikt (kg)</th>
            </tr>
          </thead>
          <tbody>
            {carried.map((id, i) => {
              const w = ITEMS[id];
              const melee = w.kind === 'melee' || w.kind === 'shield';
              return (
                <tr key={`${id}${i}`}>
                  <td>{w.sv}</td>
                  <td className="ps-big">{fvOf(id)}</td>
                  <td>
                    {w.kp}
                    {melee && sb !== '–' ? ` ${sb}` : ''}
                  </td>
                  <td>
                    {w.sp}
                    {melee && sb !== '–' ? ` ${sb}` : ''}
                  </td>
                  <td className="ps-c">{w.sty}</td>
                  <td className="ps-c">{w.length}</td>
                  <td className="ps-c">{w.bv ?? '–'}</td>
                  <td>{w.range ? `${w.range} m` : w.rangeIsSty ? `${sty} rutor` : '–'}</td>
                  <td className="ps-c">{w.weight}</td>
                </tr>
              );
            })}
            {Array.from({ length: Math.max(2, 4 - carried.length) }, (_, i) => (
              <tr key={`e${i}`} className="ps-empty">
                <td colSpan={9}>&nbsp;</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="ps-caption">Skadebonusen ({sb}) är medräknad för närstridsvapen. Obeväpnad: Slagsmål {d.skills.find((r) => r.key === 'slagsmal')?.fv ?? 0}.</div>
      </Panel>

      <div className="ps-row">
        <Panel title="Förmågor" sv="Abilities" className="ps-col">
          <p className="ps-small">
            <strong>Yrkesförmåga ({d.prof.sv}):</strong> {d.prof.ability}
          </p>
          {d.second && (
            <p className="ps-small">
              <strong>{d.second.sv}:</strong> {d.second.ability}
            </p>
          )}
          {abilities.map((a, i) => (
            <p key={i} className="ps-small">
              <strong>{a.sv}:</strong> {a.text}
            </p>
          ))}
          {d.effects.notes
            .filter((n) => !abilities.some((a) => n.startsWith(`${a.sv}: ${a.text}`)))
            .map((n, i) => (
              <p key={`n${i}`} className="ps-small">
                {n}
              </p>
            ))}
        </Panel>
        <Panel title="Pengar & värdesaker" sv="Money and valuables" className="ps-col">
          <table className="ps-table ps-money">
            <tbody>
              {['Guldmynt (gm)', 'Silvermynt (sm)', 'Kopparmynt (km)'].map((m) => (
                <tr key={m}>
                  <th>{m}</th>
                  <td className="ps-write" />
                </tr>
              ))}
            </tbody>
          </table>
          <div className="ps-sublabel">Värdesaker</div>
          <Lines n={3} />
        </Panel>
      </div>

      {/* ------------------------------------------------------------ skills */}
      <div className="ps-row ps-skillrow">
        <Panel title="Primära färdigheter" sv="Primary skills" className="ps-col">
          <SkillTable rows={primary} />
        </Panel>
        <div className="ps-col">
          <Panel title="Yrkesfärdigheter" sv="Profession skills">
            <SkillTable rows={[...weapons, ...profession]} />
          </Panel>
          {secondary.length > 0 && (
            <Panel title="Sekundära färdigheter" sv="Secondary skills">
              <SkillTable rows={secondary} />
            </Panel>
          )}
          <Panel title="Nya färdigheter" sv="Learned in play">
            <SkillTable rows={[]} blank={6} />
          </Panel>
        </div>
      </div>

      {magic && (
        <Panel title="Magi" sv="Magic" className="ps-magic">
          <p className="ps-small">
            {d.schools.map((sc) => `${SCHOOLS.find((x) => x.id === sc.id)?.sv} ${sc.fv}`).join(' · ')}
            {d.skills.filter((r) => r.key.startsWith('sub:')).map((r) => ` · ${r.sv} ${r.fv} (specialisering)`)}
            {s.magic.minimagi.length > 0 && ` · Minimagi: ${s.magic.minimagi.join(', ')}`}
            {s.magic.familiar !== 'no' && ` · Familiar: ${s.magic.familiarKind || 'ja'}`}
          </p>
          <table className="ps-table">
            <thead>
              <tr>
                <th>Besvärjelse</th>
                <th>Skola</th>
                <th className="ps-c">SV</th>
                <th className="ps-r">S</th>
                <th className="ps-c">EP</th>
                <th className="ps-c">Nytt S</th>
              </tr>
            </thead>
            <tbody>
              {d.spells.map((sp) => (
                <tr key={sp.spell.id}>
                  <td>
                    {sp.spell.sv}
                    {sp.spell.ritual ? ' (R)' : ''}
                  </td>
                  <td className="ps-small">
                    {sp.spell.sub ? SCHOOLS.flatMap((x) => x.subs).find((x) => x.id === sp.spell.sub)?.sv : sp.spell.school === 'general' ? 'Allmän' : SCHOOLS.find((x) => x.id === sp.spell.school)?.sv}
                  </td>
                  <td className="ps-c">{sp.spell.sv_}</td>
                  <td className="ps-fv">{sp.s + sp.bonus}</td>
                  <td className="ps-write" />
                  <td className="ps-write" />
                </tr>
              ))}
              {Array.from({ length: 4 }, (_, i) => (
                <tr key={`e${i}`} className="ps-empty">
                  <td>&nbsp;</td>
                  <td />
                  <td />
                  <td />
                  <td className="ps-write" />
                  <td className="ps-write" />
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      {/* ------------------------------------------------------------ equipment */}
      <Panel
        title="Utrustning"
        sv="Equipment and inventory"
        className="ps-gear"
        head={<PairedLines left={gearLeft} right={gearRight} from={0} to={KEEP_LINES} />}
      >
        <PairedLines left={gearLeft} right={gearRight} from={KEEP_LINES} to={gearRows} />
      </Panel>

      {/* ------------------------------------------------------------ experience and heroism */}
      <Panel title="Erfarenhet & hjältemod" sv="Experience and heroism" className="ps-exp">
        <div className="ps-expgrid">
          <div>
            <table className="ps-table ps-money">
              <tbody>
                <tr>
                  <th>Erfarenhetspoäng (EP)</th>
                  <td className="ps-write" />
                </tr>
                <tr>
                  <th>Hjältepoäng</th>
                  <td className="ps-write" />
                </tr>
              </tbody>
            </table>
            <div className="ps-sublabel">Hjälteförmågor</div>
            <Lines n={5} />
          </div>
          <div>
            <table className="ps-table ps-deeds">
              <thead>
                <tr>
                  <th>Hjältedåd</th>
                  <th className="ps-c">Hjältepoäng</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 8 }, (_, i) => (
                  <tr key={i} className="ps-empty">
                    <td className="ps-write" />
                    <td className="ps-write" />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Panel>

      {/* ------------------------------------------------------------ notes and background */}
      <Panel title="Anteckningar" sv="Notes" className="ps-notes" head={<Lines n={KEEP_LINES} />}>
        <Lines n={22 - KEEP_LINES} />
      </Panel>
      <Panel title="Bakgrund" sv="Appearance and background" className="ps-bg">
        {det.appearance && <p className="ps-small">{det.appearance}</p>}
        {det.background && <p className="ps-small">{det.background}</p>}
        <Lines n={det.appearance || det.background ? 3 : 6} />
        <footer className="ps-foot">Stridsrundan · {det.name || 'rollperson'} · skapad med Drakar och Demoner-reglerna (grundregler, Krigarens, Magikerns, Tjuvar och Lönnmördare)</footer>
      </Panel>
    </div>
  );
}
