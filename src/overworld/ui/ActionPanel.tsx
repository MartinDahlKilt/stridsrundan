import { hexDistance } from '../world/hex';
import type { Site } from '../world/types';
import type { OverworldGame } from '../simulation/game';
import { compass, perform, servicesAt, siteKindName, type Service, type ServiceGroup } from '../simulation/settlements';
import { ENEMIES } from '../adapters/enemies';
import { FISH_HOURS, HUNT_HOURS, fishBlocked, fishingWater, huntBlocked, huntRoles } from '../simulation/foraging';

const GROUPS: [ServiceGroup, string][] = [
  ['danger', 'Battle'],
  ['loot', 'Spoils'],
  ['rest', 'Rest'],
  ['market', 'Market'],
  ['smiths', 'Smiths'],
  ['animals', 'Horses and pack animals'],
  ['contracts', 'Contracts'],
  ['masters', 'Masters'],
  ['hire', 'Hire companions'],
  ['travel', 'Passage'],
  ['lore', 'Lore'],
];

const fmtHours = (h: number) => (h < 24 ? `${Math.round(h)} hours` : `${(h / 24).toFixed(1)} days`);

interface Props {
  game: OverworldGame;
  selected: number;
  travelling: boolean;
  onTravel: (tile: number) => void;
  onHalt: () => void;
  onContinue: () => void;
  onNewChronicle: () => void;
  /** Open the camp dialog (choose the night watch, then camp) or just edit the watch. */
  onCamp: (mode: 'camp' | 'roster') => void;
  /** Open the week-of-rest dialog (turn experience into skill values) at a site. */
  onTrain: (site: Site) => void;
  /** Open the training dialog for a master. */
  onMaster: (masterId: string) => void;
  /** Open a smith's shop. */
  onSmith: (smithId: string) => void;
}

/** Context: where the company stands, what can be done here, and the selected place on the map. */
export function ActionPanel({ game, selected, travelling, onTravel, onHalt, onContinue, onNewChronicle, onCamp, onTrain, onMaster, onSmith }: Props) {
  const st = game.state;
  const p = st.party;
  if (st.gameOver) {
    return (
      <div className="ow-actions sheet">
        <h3>The tale is ended</h3>
        <p>None of the company survived. Their names are remembered:</p>
        <ul className="small">
          {st.fallen.map((f, i) => (
            <li key={i}>
              <b>{f.name}</b>, {f.professionName.toLowerCase()} – {f.cause} on day {f.day}.
            </li>
          ))}
        </ul>
        <button className="primary" onClick={onNewChronicle}>
          Begin a new chronicle…
        </button>
      </div>
    );
  }
  const site = game.currentSite();
  const here = game.tileInfo(p.tile);
  const sel = selected >= 0 && selected !== p.tile ? game.tileInfo(selected) : null;
  const route = sel ? game.plan(selected) : null;
  const services = site ? servicesAt(game, site) : [];
  const hunters = huntRoles(game)
    .filter((r) => r.canHunt)
    .map(
      (r) =>
        `${r.member.name} (Spåra ${r.trackLearned ? r.track : `BC ${r.track}`}, ${r.ranged && r.ranged.fv >= Math.max(r.traps, r.survival) ? `${r.ranged.name} ${r.ranged.fv}` : r.traps >= r.survival ? `Hantera fällor ${r.traps}` : `Överlevnad ${r.survival}`})`,
    )
    .join(', ');
  const shipNear = p.vessel && !p.aboard && hexDistance(game.world, p.vessel.tile, p.tile) <= 1;

  const run = (sv: Service) => {
    if (!site) return;
    if (sv.id === 'train') return onTrain(site);
    if (sv.id.startsWith('master:')) return onMaster(sv.id.slice(7));
    if (sv.id.startsWith('smith:')) return onSmith(sv.id.slice(6));
    perform(game, site, sv.id);
  };

  return (
    <div className="ow-actions sheet">
      {site ? (
        <section>
          <div className="ow-site-head">
            <h3>{site.name}</h3>
            <span className="muted small">
              {siteKindName(site)}
              {site.realm >= 0 ? ` · ${game.world.realms[site.realm].name}` : ' · the wilds'}
              {site.port ? ' · harbour' : ''}
            </span>
          </div>
          <p className="small ow-desc">{site.description}</p>
          {here.siteState.cleared && site.hostile && <p className="small good">Cleared by your company.</p>}
          {GROUPS.map(([g, label]) => {
            const list = services.filter((s) => s.group === g);
            if (!list.length) return null;
            return (
              <div key={g} className="ow-service-group">
                <h4>{label}</h4>
                {list.map((s) => (
                  <button key={s.id} className={`ow-service${g === 'danger' ? ' seal' : ''}`} disabled={!!s.disabled || !!st.encounter} onClick={() => run(s)} title={s.disabled ?? s.detail}>
                    <span>{s.label}</span>
                    {s.cost !== undefined && s.cost > 0 && <span className="ow-cost">{s.cost} sm</span>}
                    {s.detail && <span className="ow-service-detail">{s.disabled ?? s.detail}</span>}
                  </button>
                ))}
              </div>
            );
          })}
        </section>
      ) : (
        <section>
          <div className="ow-site-head">
            <h3>{p.aboard ? `Aboard the ${p.vessel?.name}` : here.biome.name}</h3>
            <span className="muted small">
              {here.region ? `${here.region.name} · ` : ''}
              {here.realm ? here.realm.name : 'The wilds'}
              {here.river ? ` · ${here.river}` : ''}
              {here.road ? ' · on the road' : ''}
            </span>
          </div>
          <p className="small ow-desc">{here.biome.flavour}</p>
        </section>
      )}

      {game.guardedNearby().map((n) => (
        <section key={n.id} className="ow-nearby">
          <h4>Nearby: {n.name}</h4>
          <p className="small muted">
            {siteKindName(n)}, {compass(game, p.tile, n.tile)} of you. {n.description}
          </p>
          {servicesAt(game, n)
            .filter((sv) => sv.group === 'danger')
            .map((sv) => (
              <button key={sv.id} className="ow-service seal" disabled={!!sv.disabled || !!st.encounter} onClick={() => perform(game, n, sv.id)} title={sv.detail}>
                <span>{sv.label}</span>
                {sv.detail && <span className="ow-service-detail">{sv.detail}</span>}
              </button>
            ))}
        </section>
      ))}

      <div className="ow-march">
        {p.route.length > 0 || travelling ? (
          <button onClick={onHalt}>Halt</button>
        ) : (
          <button disabled={!p.waypoints.length} onClick={onContinue} title="Walk on to the next waypoint (Space)">
            Continue
          </button>
        )}
        <button onClick={() => onCamp('camp')} disabled={p.aboard || !!st.encounter} title="Camp for 8 hours and choose the night watch: heal a little, regain PSY. Bands may find you. (R)">
          Make camp
        </button>
        <button
          onClick={() => game.hunt()}
          disabled={!!huntBlocked(game)}
          title={huntBlocked(game) ?? `About ${HUNT_HOURS} hours. Hunters: ${hunters || '—'}. Finding game is a Spåra roll; bringing it down uses a ranged weapon, or snares (Hantera fällor / Överlevnad).`}
        >
          Hunt
        </button>
        <button
          onClick={() => game.fish()}
          disabled={!!fishBlocked(game)}
          title={fishBlocked(game) ?? `${FISH_HOURS} hours fishing ${fishingWater(game)?.label}. Everyone fishes: Överlevnad, or the base chance from INT without it.`}
        >
          Fish
        </button>
        {shipNear && <button onClick={() => game.boardShip()}>Board the {p.vessel!.name}</button>}
        {p.vessel && !p.aboard && (
          <button className="small" onClick={() => game.releaseShip()} title="Send the chartered ship away">
            Release ship
          </button>
        )}
      </div>
      <label className="small ow-forage" title="On a route, stop for the night at nightfall (after 6 hours on the move) or when worn out (16 hours), and march on at dawn. Not at sea, and not when the destination is under 3 hours away.">
        <input type="checkbox" checked={p.autoCamp !== false} onChange={(e) => game.setAutoCamp(e.target.checked)} /> Make camp automatically at nightfall
      </label>
      <div className="small ow-forage">
        Night watch:{' '}
        {game
          .watchRoster()
          .map((id) => p.members.find((m) => m.id === id)?.name)
          .filter(Boolean)
          .join(', ') || 'nobody'}
        {!p.watch && <span className="muted"> (suggested)</span>}
        <button className="small" onClick={() => onCamp('roster')}>
          Change…
        </button>
      </div>
      <label
        className={`small ow-forage${game.canForageOnMarch() ? '' : ' muted'}`}
        title="Travel a quarter slower while the hunters range out; they roll for game every 8 hours on the march."
      >
        <input type="checkbox" checked={!!p.forage} disabled={!game.canForageOnMarch()} onChange={(e) => game.setForaging(e.target.checked)} /> Live off the land on the march
        {p.forage && game.canForageOnMarch() ? ' (travel ×1.25)' : ''}
      </label>

      {sel && (
        <section className="ow-selected">
          <h4>Selected</h4>
          {!sel.explored ? (
            <p className="small muted">{route ? 'Unknown country at the edge of your map.' : 'Unexplored. Travel closer to see what lies there.'}</p>
          ) : (
            <p className="small">
              <b>{sel.site && game.siteKnown(sel.site) ? sel.site.name : sel.biome.name}</b>
              {sel.site && game.siteKnown(sel.site) ? ` – ${siteKindName(sel.site).toLowerCase()}` : ''}
              <br />
              <span className="muted">
                {sel.region ? `${sel.region.name} · ` : ''}
                {sel.realm ? sel.realm.name : 'the wilds'}
                {sel.river ? ` · ${sel.river}${sel.crossing ? ` (${sel.crossing})` : ''}` : ''}
                {sel.road ? ' · road' : ''}
              </span>
              <br />
              <span className="muted">
                {hexDistance(game.world, p.tile, selected)} leagues to the {compass(game, p.tile, selected)}
              </span>
              {sel.threats.map((t) => (
                <span key={t.id} className="bad">
                  <br />
                  {t.name}: {t.members.length} ({[...new Set(t.members.map((m) => ENEMIES[m].name))].join(', ')})
                </span>
              ))}
            </p>
          )}
          {route ? (
            <div className="ow-route">
              <span className="small">
                {route.tiles.length} leagues · {fmtHours(route.hours)}
              </span>
              <button className="primary" disabled={!!st.encounter} onClick={() => onTravel(selected)} title="Double-click a tile to travel at once">
                Travel here
              </button>
            </div>
          ) : (
            sel.explored && <p className="small warn">No known way there{p.aboard ? ' by sea' : ''}.</p>
          )}
        </section>
      )}

      {st.quests.some((q) => q.status !== 'claimed') && (
        <section className="ow-quests">
          <h4>Contracts</h4>
          <ul className="small">
            {st.quests
              .filter((q) => q.status !== 'claimed')
              .map((q) => {
                const target = game.world.sites.find((s) => s.id === q.target);
                const issuer = game.world.sites.find((s) => s.id === q.issuer);
                return (
                  <li key={q.id} className={q.status === 'done' ? 'good' : ''}>
                    <b>{q.title}</b> – {q.status === 'done' ? `done; collect ${q.reward} sm in ${issuer?.name}` : `${q.reward} sm`}
                    {target && q.status === 'active' && (
                      <span className="muted">
                        {' '}
                        ({hexDistance(game.world, p.tile, target.tile)} leagues {compass(game, p.tile, target.tile)})
                      </span>
                    )}
                  </li>
                );
              })}
          </ul>
        </section>
      )}
    </div>
  );
}
