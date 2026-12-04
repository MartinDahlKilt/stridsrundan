import type { Section } from './App';

interface Props {
  onPick: (s: Section) => void;
  /** Number of saved custom characters. */
  customs: number;
}

/** The front page: build a character, explore the world, or simulate a fight. */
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
        <button className="home-card sheet" onClick={() => onPick('overworld')}>
          <span className="home-glyph" aria-hidden="true">⚑</span>
          <h2>The Wide Lands</h2>
          <p>
            Lead a company of heroes across a procedurally generated world of realms, elder forests, dwarf-holds, ruins and orc-haunted
            wastes. Explore through the fog of war, trade and hire in towns, take contracts – and fight every encounter in the combat
            simulator.
          </p>
          <p className="muted small">The journey is saved in the browser; export it as a file to keep it.</p>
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
