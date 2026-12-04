import { useMemo, useRef, useState } from 'react';
import type { CharacterProvider } from '../adapters/character';
import { deserialise, SaveError } from '../persistence/save';
import type { NewGameOptions } from '../simulation/game';
import { randomSeed, seedFromText } from '../world/rng';
import { WORLD_SIZES, type WorldSizeId, type WorldState } from '../world/types';

interface Props {
  characters: CharacterProvider;
  onStart: (o: NewGameOptions) => void;
  onImport: (s: WorldState) => void;
  onCancel?: () => void;
  initialSeed?: number;
}

const DEFAULT_HEROES = ['ranger', 'knight', 'pyromancer'];

/** Seed and size for a new world, and the company that sets out. */
export function NewWorldDialog({ characters, onStart, onImport, onCancel, initialSeed }: Props) {
  const all = useMemo(() => characters.list(), [characters]);
  const [seedText, setSeedText] = useState(String(initialSeed ?? randomSeed()));
  const [size, setSize] = useState<WorldSizeId>('large');
  const [name, setName] = useState('The Company');
  const [picked, setPicked] = useState<string[]>(() => {
    const customs = all.filter((c) => c.custom).slice(0, 2).map((c) => c.id);
    return [...customs, ...DEFAULT_HEROES.filter((id) => all.some((c) => c.id === id))].slice(0, 3);
  });
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 6 ? p : [...p, id]));

  const importFile = async (f: File) => {
    try {
      onImport(deserialise(await f.text()));
    } catch (e) {
      setError(e instanceof SaveError ? e.message : 'The file could not be read.');
    }
  };

  return (
    <div className="ow-modal-back">
      <div className="ow-modal sheet ow-newworld" role="dialog" aria-label="A new chronicle">
        <h2>A New Chronicle</h2>
        <p className="muted small">Every seed raises its own world – the same seed always gives the same lands, realms and ruins.</p>
        <div className="ow-form-row">
          <label>
            World seed
            <span className="ow-seed">
              <input value={seedText} onChange={(e) => setSeedText(e.target.value)} spellCheck={false} />
              <button className="small" onClick={() => setSeedText(String(randomSeed()))} title="Random seed">
                🎲
              </button>
            </span>
          </label>
          <label>
            Size
            <select value={size} onChange={(e) => setSize(e.target.value as WorldSizeId)}>
              {Object.entries(WORLD_SIZES).map(([id, s]) => (
                <option key={id} value={id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Company name
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        </div>
        <h4>
          The company <span className="muted small">({picked.length}/6 – choose 1 to 6)</span>
        </h4>
        <div className="ow-roster">
          {all.map((c) => (
            <label key={c.id} className={`ow-roster-item${picked.includes(c.id) ? ' on' : ''}`} title={c.description}>
              <input type="checkbox" checked={picked.includes(c.id)} onChange={() => toggle(c.id)} />
              <span>
                <b>{c.name}</b>
                {c.custom && <em className="ow-tag">yours</em>}
                {c.hero && <em className="ow-tag hero">hero</em>}
                <br />
                <span className="muted small">
                  {c.race} {c.professionName.replace(/\s*\(.*\)/, '')}
                </span>
              </span>
            </label>
          ))}
        </div>
        {error && <p className="warn">{error}</p>}
        <div className="ow-modal-actions">
          <button className="primary" disabled={!picked.length} onClick={() => onStart({ seed: seedFromText(seedText), size, heroes: picked, partyName: name })}>
            Set out
          </button>
          <button onClick={() => file.current?.click()}>Load a saved journey…</button>
          {onCancel && <button onClick={onCancel}>Cancel</button>}
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} />
        </div>
      </div>
    </div>
  );
}
