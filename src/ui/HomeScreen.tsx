import type { Section } from './App';

interface Props {
  onPick: (s: Section) => void;
  /** Number of saved custom characters. */
  customs: number;
}

/** The front page: choose between building a character and simulating a fight. */
export function HomeScreen({ onPick, customs }: Props) {
  return (
    <div className="home">
      <header className="setup-header">
        <h1>Stridsrundan</h1>
        <p className="subtitle">tools for Drakar och Demoner</p>
        <div className="ornament" aria-hidden="true">❦</div>
      </header>
      <div className="home-cards">
        <button className="home-card sheet" onClick={() => onPick('creation')}>
          <span className="home-glyph" aria-hidden="true">✒</span>
          <h2>Character creation</h2>
          <p>
            A guided walk through the rules for making a character – race, profession, attributes, special abilities, background, age, every
            skill and spell – with Background Points always in view. Uses the advanced rules of <em>Krigarens</em>, <em>Magikerns</em> and{' '}
            <em>Tjuvar och Lönnmördares</em> handböcker on top of the basic rules.
          </p>
          <p className="muted small">Export the result as JSON, or send it straight to the combat simulator.</p>
        </button>
        <button className="home-card sheet" onClick={() => onPick('combat')}>
          <span className="home-glyph" aria-hidden="true">⚔</span>
          <h2>Combat simulation</h2>
          <p>
            Turn-based fights with the detailed combat rules of <em>Krigarens Handbok</em>: hit locations, KP and SP, three action
            opportunities, magic, terrain and light. Play against the computer or watch it fight itself.
          </p>
          <p className="muted small">{customs ? `${customs} custom character${customs === 1 ? '' : 's'} saved.` : 'Pregenerated fighters, or your own.'}</p>
        </button>
      </div>
    </div>
  );
}
