import { hasSavedGame } from '../overworld/ui/session';
import type { Section } from './App';

interface Props {
  onPick: (s: Section) => void;
  /** Number of saved custom characters. */
  customs: number;
}

/** The front page: The Wide Lands first; the character builder and combat simulator as tools below. */
export function HomeScreen({ onPick, customs }: Props) {
  const saved = hasSavedGame();
  return (
    <div className="home">
      <header className="setup-header">
        <h1>Stridsrundan</h1>
        <p className="subtitle">adventures in Drakar och Demoner</p>
        <div className="ornament" aria-hidden="true">❦</div>
      </header>
      <button className="home-card home-hero sheet" onClick={() => onPick('overworld')}>
        <span className="home-glyph" aria-hidden="true">⚑</span>
        <h2>The Wide Lands</h2>
        <p className="home-lead">
          Lead a company of heroes across a procedurally generated world of realms, elder forests, dwarf-holds, ruins and orc-haunted wastes.
        </p>
        <p>
          Explore through the fog of war; hunt, camp and keep watch; hire companions, train with masters, buy horses and master-forged gear in
          the towns; take contracts – and fight every encounter by the detailed combat rules.
        </p>
        <span className="home-cta">{saved ? 'Continue the journey →' : 'Set out →'}</span>
        <p className="muted small">The journey is saved in the browser; export it as a file to keep it.</p>
      </button>

      <h3 className="home-tools-title">Tools</h3>
      <div className="home-tools">
        <button className="home-card home-tool sheet" onClick={() => onPick('creation')}>
          <span className="home-glyph" aria-hidden="true">✒</span>
          <h2>Character creation</h2>
          <p>
            A guided walk through the rules for making a character, with the advanced rules of <em>Krigarens</em>, <em>Magikerns</em> and{' '}
            <em>Tjuvar och Lönnmördares</em> handböcker. Export as JSON, or send to the simulator.
          </p>
        </button>
        <button className="home-card home-tool sheet" onClick={() => onPick('combat')}>
          <span className="home-glyph" aria-hidden="true">⚔</span>
          <h2>Combat simulation</h2>
          <p>
            Turn-based fights by <em>Krigarens Handbok</em>: hit locations, KP and SP, magic, terrain and light – against the computer or
            watching it fight itself.{' '}
            <span className="muted">{customs ? `${customs} custom character${customs === 1 ? '' : 's'} saved.` : 'Pregenerated fighters, or your own.'}</span>
          </p>
        </button>
      </div>
    </div>
  );
}
