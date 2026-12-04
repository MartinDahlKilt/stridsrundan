import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { CustomCharacter } from '../../ui/customCharacters';
import { defaultCharacterProvider, type CharacterProvider } from '../adapters/character';
import { defaultCombatAdapter, type CombatAdapter, type CombatOutcome, type InteractiveCombat } from '../adapters/combat';
import { deserialise, downloadSave } from '../persistence/save';
import type { WorldRenderer, RenderOptions } from '../rendering/renderer';
import type { NewGameOptions, OverworldGame } from '../simulation/game';
import { ActionPanel } from './ActionPanel';
import { BattleView } from './BattleView';
import { CampDialog } from './CampDialog';
import { TrainingDialog } from './TrainingDialog';
import { MasterDialog } from './MasterDialog';
import { InventoryDialog } from './InventoryDialog';
import { SmithDialog } from './SmithDialog';
import { EncounterDialog, OutcomeDialog } from './Dialogs';
import { MapView } from './MapView';
import { Minimap } from './Minimap';
import { NewWorldDialog } from './NewWorldDialog';
import { PartyPanel } from './PartyPanel';
import { currentGame, flushSave, forgetGame, gameInMemory, hasSavedGame, loadGameState, startNewGame, touchSave } from './session';
import { TravelLog } from './TravelLog';
import type { Site, WorldState } from '../world/types';
import './overworld.css';

interface Props {
  /** Characters from the builder (App keeps them); used by the default character provider. */
  customs: CustomCharacter[];
  onHome: () => void;
  /** Integration points – leave out to use the builder/presets and the existing combat simulator. */
  characters?: CharacterProvider;
  combat?: CombatAdapter;
}

const VIEW_KEY = 'stridsrundan.overworld.view';
const DEFAULT_VIEW: RenderOptions = { political: true, grid: true, weather: true, follow: true };
const loadView = (): RenderOptions => {
  try {
    return { ...DEFAULT_VIEW, ...JSON.parse(localStorage.getItem(VIEW_KEY) ?? '{}') };
  } catch {
    return DEFAULT_VIEW;
  }
};

/** Hex directions for the keyboard: D east, C south-east, Z south-west, A west, Q north-west, E north-east. */
const KEY_DIRS: Record<string, number> = { d: 0, c: 1, z: 2, a: 3, q: 4, e: 5, '6': 0, '3': 1, '1': 2, '4': 3, '7': 4, '9': 5 };

const PHASE_GLYPH = { night: '☾', dawn: '☀', day: '☀', dusk: '☀' } as const;

type Names = Record<string, string>;

export function OverworldScreen({ customs, onHome, characters, combat }: Props) {
  const deps = useMemo(() => ({ characters: characters ?? defaultCharacterProvider(customs), combat: combat ?? defaultCombatAdapter }), [characters, customs, combat]);
  const [game, setGame] = useState<OverworldGame | null>(() => gameInMemory(deps));
  // A saved journey not yet in memory: regenerate its world behind the loading card.
  const [loading] = useState(() => !game && hasSavedGame());
  useEffect(() => {
    if (!game) return;
    game.characters = deps.characters;
    game.combat = deps.combat;
  }, [deps, game]);
  const subscribe = useCallback((cb: () => void) => (game ? game.subscribe(cb) : () => undefined), [game]);
  const version = useSyncExternalStore(subscribe, () => game?.version ?? 0);

  const [renderer, setRenderer] = useState<WorldRenderer | null>(null);
  const [selected, setSelected] = useState(-1);
  const [travelling, setTravelling] = useState(false);
  const [battle, setBattle] = useState<{ fight: InteractiveCombat; title: string; names: Names } | null>(null);
  const [outcome, setOutcome] = useState<{ outcome: CombatOutcome; title: string; names: Names } | null>(null);
  const [newWorld, setNewWorld] = useState(!game && !loading);
  const [busy, setBusy] = useState<string | null>(loading ? 'Unrolling the map…' : null);
  useEffect(() => {
    if (!loading) return;
    const t = setTimeout(() => {
      const g = currentGame(deps);
      if (g) setGame(g);
      else {
        setBusy(null);
        setNewWorld(true);
      }
    }, 40);
    return () => clearTimeout(t);
    // Only on mount.
  }, []);
  const [options, setOptions] = useState<RenderOptions>(loadView);
  const [menu, setMenu] = useState(false);
  const [campDialog, setCampDialog] = useState<'camp' | 'roster' | null>(null);
  const [training, setTraining] = useState<Site | null>(null);
  const [masterDialog, setMasterDialog] = useState<string | null>(null);
  const [inventory, setInventory] = useState(false);
  const [smithDialog, setSmithDialog] = useState<string | null>(null);
  const [fast, setFast] = useState(false);
  const [help, setHelp] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);
  const stepMs = fast ? 70 : 170;

  useEffect(() => () => flushSave(), []);
  useEffect(() => localStorage.setItem(VIEW_KEY, JSON.stringify(options)), [options]);
  useEffect(() => {
    if (renderer) renderer.stepMs = stepMs;
  }, [renderer, stepMs]);

  // Persist the camera (without re-rendering the UI).
  useEffect(() => {
    if (!renderer || !game) return;
    return renderer.onCamera(() => {
      const c = renderer.camera;
      game.state.camera = { x: c.x, y: c.y, zoom: c.zoom };
      touchSave();
    });
  }, [renderer, game]);

  // The march: one hex per tick until the route ends or something happens.
  useEffect(() => {
    if (!game || !travelling) return;
    const st = game.state;
    if (st.encounter || battle || st.gameOver || (!st.party.route.length && !st.party.waypoints.length)) {
      setTravelling(false);
      return;
    }
    const t = setTimeout(() => {
      const r = game.step();
      if (r.stopped || (!r.moved && !r.camped)) setTravelling(false);
    }, stepMs);
    return () => clearTimeout(t);
  }, [game, travelling, version, battle, stepMs]);

  const travelTo = useCallback(
    (tile: number) => {
      if (!game || game.state.encounter) return;
      if (tile === game.state.party.tile) return;
      if (game.setDestination(tile)) setTravelling(true);
    },
    [game],
  );

  const onPick = useCallback(
    (tile: number, how: { shift: boolean; double: boolean }) => {
      if (!game || game.state.gameOver) return;
      if (how.shift) {
        if (game.state.party.route.length) game.setDestination(tile, true);
        else travelTo(tile);
        return;
      }
      if (how.double) travelTo(tile);
      setSelected(tile);
    },
    [game, travelTo],
  );

  // Hover: preview the route (coalesced to one A* per frame).
  const hoverReq = useRef(-1);
  const onHover = useCallback(
    (tile: number) => {
      hoverReq.current = tile;
      requestAnimationFrame(() => {
        if (!renderer || !game || hoverReq.current !== tile) return;
        renderer.preview = tile >= 0 && !game.state.party.route.length && tile !== game.state.party.tile ? (game.plan(tile)?.tiles ?? null) : null;
        renderer.previewFrom = game.state.party.tile;
      });
    },
    [renderer, game],
  );

  // Keyboard.
  useEffect(() => {
    if (!game) return;
    const key = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || battle || newWorld || campDialog || training || masterDialog || inventory || smithDialog || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      const cam = renderer?.camera;
      if (k in KEY_DIRS && !game.state.encounter) {
        e.preventDefault();
        setTravelling(false);
        game.stepDirection(KEY_DIRS[k]);
      } else if (k === ' ') {
        e.preventDefault();
        if (travelling) {
          setTravelling(false);
          game.clearRoute();
        } else if (game.state.party.route.length || game.state.party.waypoints.length) setTravelling(true);
        else if (selected >= 0) travelTo(selected);
      } else if (k === 'r') {
        if (!game.state.party.aboard && !game.state.encounter) {
          setTravelling(false);
          setCampDialog('camp');
        }
      }
      else if (k === 'h' || k === 'home') renderer?.centerOnParty();
      else if ((k === '+' || k === '=') && cam) cam.zoomAt(1.5, cam.view.width / 2, cam.view.height / 2);
      else if (k === '-' && cam) cam.zoomAt(1 / 1.5, cam.view.width / 2, cam.view.height / 2);
      else if (k.startsWith('arrow') && cam) {
        e.preventDefault();
        const d = 120;
        cam.panBy(k === 'arrowleft' ? d : k === 'arrowright' ? -d : 0, k === 'arrowup' ? d : k === 'arrowdown' ? -d : 0);
      } else if (k === 'escape') setSelected(-1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [game, renderer, battle, newWorld, campDialog, training, masterDialog, inventory, smithDialog, travelling, selected, travelTo]);

  const memberNames = (): Names => Object.fromEntries((game?.state.party.members ?? []).map((m) => [m.id, m.name]));

  const begin = (make: () => OverworldGame) => {
    setBusy('Charting the world…');
    setNewWorld(false);
    setTimeout(() => {
      const g = make();
      setRenderer(null);
      setGame(g);
      setSelected(-1);
      setTravelling(false);
      setOutcome(null);
    }, 40);
  };
  const onStart = (o: NewGameOptions) => begin(() => startNewGame(o, deps));
  const onImport = (s: WorldState) => begin(() => loadGameState(s, deps));
  const onRenderer = useCallback((r: WorldRenderer | null) => {
    setRenderer(r);
    if (r) setBusy(null);
  }, []);

  const fight = () => {
    if (!game) return;
    const req = game.encounterRequest();
    if (!req) return;
    setTravelling(false);
    setBattle({ fight: game.combat.startInteractive(req), title: game.state.encounter!.title, names: memberNames() });
  };
  const auto = () => {
    if (!game) return;
    const title = game.state.encounter?.title ?? '';
    const names = memberNames();
    const o = game.autoResolve();
    if (o) setOutcome({ outcome: o, title, names });
  };

  const tod = game?.timeOfDay();
  const weather = game?.weather();
  const st = game?.state;
  void version;

  return (
    <div className="ow">
      {battle && game && (
        <BattleView
          fight={battle.fight}
          title={battle.title}
          onDone={(o) => {
            game.resolve(o);
            setOutcome({ outcome: o, title: battle.title, names: battle.names });
            setBattle(null);
          }}
        />
      )}
      <div className="ow-shell" style={battle ? { display: 'none' } : undefined}>
        <header className="topbar ow-top">
          <div className="title">
            <button className="small" onClick={onHome} title="Back to the front page">
              ← Home
            </button>
            <span className="brand">The Wide Lands</span>
            {tod && st && (
              <strong className="ow-clock" title={`${weather?.label}`}>
                <span className={`ow-phase ${tod.phase}`}>{PHASE_GLYPH[tod.phase]}</span> Day {tod.day} · {String(Math.floor(tod.hour)).padStart(2, '0')}:00 · {weather?.label}
              </strong>
            )}
          </div>
          <div className="controls">
            {game && (
              <>
                <label className="small" title="Travel animation speed">
                  <input type="checkbox" checked={fast} onChange={(e) => setFast(e.target.checked)} /> Fast travel
                </label>
                <label className="small" title="Colour the realms when zoomed out">
                  <input type="checkbox" checked={options.political} onChange={(e) => setOptions({ ...options, political: e.target.checked })} /> Realms
                </label>
                <label className="small" title="Hex grid when zoomed in">
                  <input type="checkbox" checked={options.grid} onChange={(e) => setOptions({ ...options, grid: e.target.checked })} /> Grid
                </label>
                <label className="small" title="Clouds, mist, rain and snow">
                  <input type="checkbox" checked={options.weather} onChange={(e) => setOptions({ ...options, weather: e.target.checked })} /> Weather
                </label>
                <label className="small" title="Keep the company in view while travelling">
                  <input type="checkbox" checked={options.follow} onChange={(e) => setOptions({ ...options, follow: e.target.checked })} /> Follow
                </label>
              </>
            )}
            <div className="ow-menu-wrap">
              <button onClick={() => setMenu(!menu)} aria-expanded={menu}>
                World ▾
              </button>
              {menu && (
                <div className="ow-menu sheet" onClick={() => setMenu(false)}>
                  {st && (
                    <div className="muted small ow-menu-info">
                      Seed <b>{st.seed}</b> · {st.size}
                      <br />
                      {st.stats.hexesTravelled} leagues travelled · {st.stats.battlesWon} battles won · {st.stats.sitesCleared} places cleared
                    </div>
                  )}
                  <button onClick={() => setNewWorld(true)}>New world…</button>
                  {st && (
                    <button
                      onClick={() =>
                        confirm('Start over in this same world (same seed) with the same heroes? Your progress will be lost.') &&
                        onStart({ seed: st.seed, size: st.size, heroes: st.party.members.map((m) => m.characterId), partyName: st.party.name })
                      }
                    >
                      Restart this world
                    </button>
                  )}
                  {st && <button onClick={() => downloadSave(st)}>Export save…</button>}
                  <button onClick={() => fileRef.current?.click()}>Import save…</button>
                  {st && (
                    <button
                      className="danger"
                      onClick={() => {
                        if (!confirm('Delete this journey for good?')) return;
                        forgetGame();
                        setGame(null);
                        setRenderer(null);
                        setNewWorld(true);
                      }}
                    >
                      Delete save
                    </button>
                  )}
                </div>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  try {
                    onImport(deserialise(await f.text()));
                  } catch (err) {
                    alert(err instanceof Error ? err.message : 'The file could not be read.');
                  }
                }}
              />
            </div>
          </div>
        </header>
        <div className="ow-stage">
          {game && <MapView game={game} active={!battle} options={options} onRenderer={onRenderer} onPick={onPick} onHover={onHover} />}
          {game && (
            <div className="ow-hud-left">
              <PartyPanel game={game} onInventory={() => setInventory(true)} />
              <Minimap game={game} renderer={renderer} version={version} />
            </div>
          )}
          {game && (
            <div className="ow-hud-right">
              <ActionPanel
                game={game}
                selected={selected}
                travelling={travelling}
                onTravel={travelTo}
                onHalt={() => {
                  setTravelling(false);
                  game.clearRoute();
                }}
                onContinue={() => setTravelling(true)}
                onNewChronicle={() => setNewWorld(true)}
                onTrain={setTraining}
                onMaster={setMasterDialog}
                onSmith={setSmithDialog}
                onCamp={(mode) => {
                  if (mode === 'camp') setTravelling(false);
                  setCampDialog(mode);
                }}
              />
              <TravelLog log={game.state.log} />
            </div>
          )}
          {game && help && (
            <div className="ow-help small" onClick={() => setHelp(false)} title="Click to hide">
              Click a place to plan · double-click to travel · shift-click adds a waypoint · drag to pan · wheel or pinch to zoom · Q E A D Z C step · R camp · H find the company · Space go/halt
            </div>
          )}
          {game && !battle && game.state.encounter && <EncounterDialog game={game} onFight={fight} onAuto={auto} onEvade={() => game.evade()} />}
          {game && smithDialog && <SmithDialog game={game} smithId={smithDialog} onClose={() => setSmithDialog(null)} />}
          {game && inventory && <InventoryDialog game={game} onClose={() => setInventory(false)} />}
          {game && masterDialog && <MasterDialog game={game} masterId={masterDialog} onClose={() => setMasterDialog(null)} />}
          {game && training && <TrainingDialog game={game} site={training} onClose={() => setTraining(null)} />}
          {game && campDialog && <CampDialog game={game} mode={campDialog} onClose={() => setCampDialog(null)} />}
          {outcome && <OutcomeDialog outcome={outcome.outcome} title={outcome.title} names={outcome.names} onClose={() => setOutcome(null)} />}
          {newWorld && (
            <NewWorldDialog characters={deps.characters} onStart={onStart} onImport={onImport} onCancel={game ? () => setNewWorld(false) : undefined} />
          )}
          {busy && (
            <div className="ow-busy">
              <div className="sheet">
                <h3>{busy}</h3>
                <p className="muted small">Raising mountains, carving rivers, founding realms…</p>
              </div>
            </div>
          )}
          {!game && !newWorld && !busy && (
            <div className="ow-busy">
              <div className="sheet">
                <button className="primary" onClick={() => setNewWorld(true)}>
                  Begin a chronicle…
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
