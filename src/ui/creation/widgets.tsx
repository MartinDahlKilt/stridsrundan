import type { ReactNode } from 'react';
import { diceDistribution, type RangeRow } from '../../data/creation/tables';
import type { Derived } from '../../creation/derive';
import type { CreationState } from '../../creation/model';
import type { Issue } from '../../creation/steps';

/** Apply a change to a draft copy of the state (the wizard checks it for effects on later pages). */
export type Change = (mutate: (draft: CreationState) => void, opts?: { confirm?: string }) => void;

export interface PageProps {
  s: CreationState;
  d: Derived;
  change: Change;
  issues: Issue[];
}

export function Stepper({ value, min, max, onChange, disabled, title }: { value: number; min: number; max: number; onChange: (v: number) => void; disabled?: boolean; title?: string }) {
  return (
    <span className="stepper" title={title}>
      <button className="small" disabled={disabled || value <= min} onClick={() => onChange(value - 1)} aria-label="decrease">
        −
      </button>
      <span className="stepper-value">{value}</span>
      <button className="small" disabled={disabled || value >= max} onClick={() => onChange(value + 1)} aria-label="increase">
        +
      </button>
    </span>
  );
}

export function NumberField({ value, min, max, onChange, disabled, width = 4 }: { value: number; min: number; max: number; onChange: (v: number) => void; disabled?: boolean; width?: number }) {
  return (
    <input
      type="number"
      className="num"
      style={{ width: `${width}em` }}
      value={value}
      min={min}
      max={max}
      disabled={disabled}
      onChange={(e) => {
        const v = Number(e.target.value);
        if (Number.isFinite(v)) onChange(Math.max(min, Math.min(max, Math.round(v))));
      }}
    />
  );
}

export function Issues({ issues }: { issues: Issue[] }) {
  if (!issues.length) return null;
  return (
    <ul className="issues">
      {issues.map((i, n) => (
        <li key={n} className={i.level}>
          {i.level === 'error' ? '✗ ' : '⚠ '}
          {i.text}
        </li>
      ))}
    </ul>
  );
}

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="cw-section">
      <h4>
        {title}
        {aside && <span className="cw-aside">{aside}</span>}
      </h4>
      {children}
    </section>
  );
}

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');

export function Ref({ children }: { children: ReactNode }) {
  return <span className="ref">[{children}]</span>;
}

export interface ProbColumn {
  title: string;
  dice: { count: number; sides: number };
  /** Added to the dice (BP and fixed modifiers). */
  mod: number;
  /** Row index for a total, when it isn't a plain range lookup (duplicate results, caps). */
  rowFor?: (total: number) => number;
}

const pct = (p: number) => (p <= 0 ? '–' : p < 0.001 ? '<0.1%' : p > 0.999 && p < 1 ? '>99.9%' : `${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%`);

/** Clamp a total into a table: below the first line counts as the first, above the last as the last. */
export function rangeIndex(rows: RangeRow[], total: number): number {
  const i = rows.findIndex((r) => total >= r.min && total <= r.max);
  if (i >= 0) return i;
  return total < rows[0].min ? 0 : rows.length - 1;
}

const rangeText = (r: RangeRow) =>
  r.min === -Infinity ? (r.max === Infinity ? 'all' : `≤${r.max}`) : r.max === Infinity || r.max >= 999 ? `${r.min}+` : r.min === r.max ? `${r.min}` : `${r.min}–${r.max}`;

/** A roll table with the chance of each line for the current BP (one column per roll). */
export function ProbTable({
  rows,
  columns,
  highlight = [],
  picks = [],
  marked = [],
  markTitle,
  compact,
}: {
  rows: RangeRow[];
  columns: ProbColumn[];
  highlight?: number[];
  /** Rolled results: the row, the column (roll) that landed there and a badge text. */
  picks?: { row: number; col: number; label: string }[];
  /** Rows to flag (★), e.g. results special to the profession. */
  marked?: number[];
  markTitle?: string;
  compact?: boolean;
}) {
  const picked = (i: number) => picks.filter((p) => p.row === i);
  const probs = columns.map((c) => {
    const out = rows.map(() => 0);
    for (const [t, p] of diceDistribution(c.dice.count, c.dice.sides)) out[c.rowFor ? c.rowFor(t + c.mod) : rangeIndex(rows, t + c.mod)] += p;
    return out;
  });
  return (
    <table className={`mini prob-table ${compact ? 'compact' : ''}`}>
      <thead>
        <tr>
          <th>Total</th>
          <th>Result</th>
          {columns.map((c, i) => (
            <th key={i} className="prob" title={`${c.dice.count}T${c.dice.sides}${c.mod ? ` ${c.mod > 0 ? '+' : '−'} ${Math.abs(c.mod)}` : ''}`}>
              {c.title}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className={`${highlight.includes(i) || picked(i).length ? 'chosen rolled' : ''} ${marked.includes(i) ? 'marked' : ''}`}>
            <td className="nowrap">{rangeText(r)}</td>
            <td>
              {marked.includes(i) && (
                <span className="mark" title={markTitle}>
                  ★{' '}
                </span>
              )}
              <strong>{r.label}</strong>
              {picked(i).map((p) => (
                <span key={p.col} className="roll-badge">
                  ◀ {p.label}
                </span>
              ))}
              {r.text && <span className="muted small"> {r.text}</span>}
            </td>
            {probs.map((p, k) => (
              <td key={k} className={`prob ${picked(i).some((x) => x.col === k) ? 'hit' : ''}`}>
                {pct(p[i])}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
