import { useEffect, useMemo, useState } from 'react';
import { derive } from '../../creation/derive';
import { toCustom } from '../../creation/export';
import { initialState, loadDraft, saveDraft, type CreationState } from '../../creation/model';
import { STEPS, cleanup, issuesFor, newLaterIssues, stepIndex, validate, type Issue, type StepId } from '../../creation/steps';
import type { CustomCharacter } from '../customCharacters';
import { AbilitiesPage, AgePage, AttributesPage, BackgroundPage, LevelPage, MagicPage, ProfessionPage, RacePage } from './pagesA';
import { DetailsPage, EquipmentPage, ProfSkillsPage, SkillsPage, SpellsPage } from './pagesB';
import { Issues, type Change, type PageProps } from './widgets';

interface Props {
  onHome: () => void;
  onSendToSimulator: (c: CustomCharacter) => void;
}

const PAGES: Record<StepId, (p: PageProps & { onSend?: () => void; onReset?: () => void; onLoad?: (s: CreationState) => void }) => React.ReactElement> = {
  level: LevelPage,
  race: RacePage,
  profession: ProfessionPage,
  attributes: AttributesPage,
  abilities: AbilitiesPage,
  background: BackgroundPage,
  magic: MagicPage,
  age: AgePage,
  profSkills: ProfSkillsPage,
  skills: SkillsPage,
  spells: SpellsPage,
  equipment: EquipmentPage,
  details: DetailsPage,
};

interface Pending {
  next: CreationState;
  title: string;
  lines: Issue[];
  /** A plain confirmation (no cleanup choice). */
  simple?: boolean;
  /** Custom heading and button texts for a plain confirmation. */
  heading?: string;
  yes?: string;
  no?: string;
}

/** The guided character builder: one page per step, BP always in view, warnings when a change breaks later pages. */
export function CreationWizard({ onHome, onSendToSimulator }: Props) {
  const [s, setS] = useState<CreationState>(() => loadDraft() ?? initialState());
  const d = useMemo(() => derive(s), [s]);
  const issues = useMemo(() => validate(s, d), [s, d]);
  const [pending, setPending] = useState<Pending | null>(null);
  useEffect(() => saveDraft(s), [s]);

  const applicable = STEPS.filter((st) => st.applies(d));
  let cur = STEPS[Math.min(s.step, STEPS.length - 1)];
  if (!cur.applies(d)) cur = applicable.find((x) => stepIndex(x.id) > stepIndex(cur.id)) ?? applicable[applicable.length - 1];
  const curIdx = stepIndex(cur.id);
  const pos = applicable.indexOf(cur);
  const here = issuesFor(issues, cur.id);
  const blocked = here.some((i) => i.level === 'error');

  const change: Change = (mutate, opts) => {
    const next = structuredClone(s);
    mutate(next);
    if (opts?.confirm) {
      setPending({ next, title: opts.confirm, lines: [], simple: true });
      return;
    }
    const fresh = newLaterIssues(s, next, curIdx);
    if (fresh.length) setPending({ next, title: 'This change affects choices you have already made on later pages:', lines: fresh });
    else setS(next);
  };

  const moved = (id: StepId) => ({ ...s, step: stepIndex(id), reached: Math.max(s.reached, stepIndex(id)) });
  const go = (id: StepId) => setS(moved(id));
  const next = () => {
    if (pos >= applicable.length - 1) return;
    const to = applicable[pos + 1].id;
    // House rule: a duck must be confirmed before leaving the race page.
    if (cur.id === 'race' && s.race === 'duck') {
      setPending({
        next: moved(to),
        heading: 'A duck? Really?',
        title: 'You have chosen to play a duck (Anka) – a big duck with arms instead of wings. Is this really the race you want to play?',
        lines: [],
        simple: true,
        yes: 'Yes, I want to be a duck',
        no: 'No, let me choose again',
      });
      return;
    }
    go(to);
  };
  const back = () => pos > 0 && go(applicable[pos - 1].id);
  const errorsAnywhere = issues.filter((i) => i.level === 'error');

  const startOver = () => change((x) => Object.assign(x, initialState()), { confirm: 'Start over? Every choice and roll is thrown away.' });
  const Page = PAGES[cur.id];
  return (
    <div className="creation">
      <header className="cw-top topbar">
        <button className="small" onClick={onHome}>
          ← Front page
        </button>
        <button className="small" onClick={startOver} title="Throw away every choice and roll and begin again">
          ↺ Start over
        </button>
        <h2>Character creation</h2>
        <Budget s={s} d={d} />
      </header>
      <div className="cw-body">
        <nav className="cw-nav sheet" aria-label="Steps">
          <ol>
            {STEPS.map((st) => {
              const idx = stepIndex(st.id);
              const ok = st.applies(d);
              const errs = issuesFor(issues, st.id).filter((i) => i.level === 'error').length;
              const reachable = ok && idx <= s.reached;
              return (
                <li key={st.id} className={`${st.id === cur.id ? 'current' : ''} ${ok ? '' : 'na'}`}>
                  <button className="link" disabled={!reachable} onClick={() => go(st.id)} title={ok ? st.sv : 'Not used for this character'}>
                    {st.title}
                  </button>
                  {ok && idx <= s.reached && <span className={errs ? 'bad' : 'ok'}>{errs ? ` ✗${errs}` : idx < curIdx ? ' ✓' : ''}</span>}
                </li>
              );
            })}
          </ol>
        </nav>
        <main className="cw-page sheet">
          <h2>
            {cur.title} <span className="muted small">({cur.sv})</span>
          </h2>
          <Page
            s={s}
            d={d}
            change={change}
            issues={here}
            onSend={() => onSendToSimulator(toCustom(s))}
            onReset={startOver}
            onLoad={(loaded) => setS(loaded)}
          />
          <Issues issues={here} />
          <div className="cw-foot">
            <button onClick={back} disabled={pos === 0}>
              ← Back
            </button>
            <span className="muted small">
              Step {pos + 1} of {applicable.length}
              {cur.id === 'details' && errorsAnywhere.length > 0 && ` · ${errorsAnywhere.length} problem${errorsAnywhere.length === 1 ? '' : 's'} left on other pages`}
            </span>
            {pos < applicable.length - 1 && (
              <button className="primary" onClick={next} disabled={blocked} title={blocked ? 'Fix the problems on this page first' : ''}>
                Next →
              </button>
            )}
          </div>
        </main>
      </div>
      {pending && (
        <div className="editor-backdrop">
          <div className="cw-dialog sheet" role="dialog" aria-modal="true">
            <h3>{pending.heading ?? (pending.simple ? 'Are you sure?' : 'Changing an earlier choice')}</h3>
            <p>{pending.title}</p>
            {pending.lines.length > 0 && (
              <ul className="issues">
                {pending.lines.map((i, n) => (
                  <li key={n} className="error">
                    <strong>{STEPS.find((x) => x.id === i.step)?.title}:</strong> {i.text}
                  </li>
                ))}
              </ul>
            )}
            <div className="row cw-dialog-buttons">
              {pending.simple ? (
                <button className="primary" onClick={() => (setS(pending.next), setPending(null))}>
                  {pending.yes ?? 'Yes'}
                </button>
              ) : (
                <>
                  <button className="primary" onClick={() => (setS(cleanup(pending.next)), setPending(null))} title="Remove the choices that no longer fit">
                    Change and remove what no longer fits
                  </button>
                  <button onClick={() => (setS(pending.next), setPending(null))} title="Keep the later choices; the pages are marked until you fix them">
                    Change, I’ll fix the later pages
                  </button>
                </>
              )}
              <button onClick={() => setPending(null)}>{pending.no ?? 'Cancel'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


function Budget({ s, d }: { s: CreationState; d: ReturnType<typeof derive> }) {
  const showEp = s.reached >= stepIndex('age');
  return (
    <div className="cw-budget">
      <details className="budget-item">
        <summary className={d.bp.remaining < 0 ? 'bad' : ''} title="Background Points">
          <span className="budget-label">BP</span> <strong>{d.bp.remaining}</strong> <span className="muted">/ {d.bp.total}</span>
        </summary>
        <table className="budget-table">
          <tbody>
            {d.bp.items.map((i, n) => (
              <tr key={n}>
                <td>{i.label}</td>
                <td>{i.bp}</td>
              </tr>
            ))}
            <tr className="total">
              <td>Remaining</td>
              <td>{d.bp.remaining}</td>
            </tr>
          </tbody>
        </table>
        <p className="muted small">Unspent BP become 5 EP each at the age page.</p>
      </details>
      {showEp && (
        <details className="budget-item">
          <summary className={d.ep.remaining < 0 ? 'bad' : ''} title="Experience points for skills">
            <span className="budget-label">EP</span> <strong>{d.ep.remaining}</strong> <span className="muted">/ {d.ep.total}</span>
          </summary>
          <table className="budget-table">
            <tbody>
              {d.ep.items.map((i, n) => (
                <tr key={n}>
                  <td>{i.label}</td>
                  <td>{i.bp}</td>
                </tr>
              ))}
              <tr>
                <td>Skills and spells</td>
                <td>−{d.ep.spent}</td>
              </tr>
            </tbody>
          </table>
        </details>
      )}
      {d.capital && (
        <span className="budget-item" title="Starting capital left after equipment">
          <span className="budget-label">sm</span> <strong>{d.capital.amount - d.equipment.cost}</strong>
        </span>
      )}
    </div>
  );
}
