import { useState } from 'react';
import { armourDef } from '../../data/armour';
import { itemDef } from '../../data/items';
import type { OverworldGame } from '../simulation/game';
import { ANIMALS, BURDEN_LABEL, RATION_KG, coinKg, burden, cannotEquip, gearOf, isSized, itemName, itemValue, itemWeight, marketShare, mounted } from '../simulation/gear';

/**
 * The company's pack and gear: what everyone carries and how it slows them (III 3368–3390), the animals that
 * carry for them, loot to equip, sell or drop, and each hero's own weapons and armour.
 */
export function InventoryDialog({ game, onClose }: { game: OverworldGame; onClose: () => void }) {
  const st = game.state;
  const [target, setTarget] = useState<Record<string, string>>({});
  const b = burden(game);
  const share = marketShare(game.currentSite());
  const inv = st.inventory ?? [];
  const animals = st.animals ?? [];
  const items = inv.reduce((s, it) => s + itemWeight(it), 0);
  return (
    <div className="ow-modal-back">
      <div className="ow-modal sheet ow-inventory" role="dialog" aria-label="Pack and gear">
        <h2>Pack and gear</h2>
        <p className="small muted">
          Everyone carries their STY in kg freely; above that the march slows and SMI suffers (−1 up to 2×STY, −2, −4, −6, −8 up to 6×STY; III 3376). Worn
          armour counts at half its weight. The pack – loot {Math.round(items)} kg, {st.party.rations} rations ({Math.round(st.party.rations * RATION_KG)} kg) and{' '}
          {st.party.gold} sm in coin, carried as gold coins ({Math.round(coinKg(st.party.gold) * 10) / 10} kg) – goes on the animals first, the rest is shared by strength.
        </p>
        <p className="small">
          <b>Pack {b.packKg} kg</b>, animals carry {b.animalKg} kg.{' '}
          {b.factor === null ? <span className="bad">The company cannot move!</span> : b.factor > 1 ? <span className="warn">Travel takes ×{b.factor.toFixed(2)} as long.</span> : 'No slowing.'}{' '}
          {mounted(game) ? 'Everyone is mounted: a fifth faster on open ground.' : animals.some((a) => ANIMALS[a.kind].mount) ? 'Not everyone has a mount, so the company walks.' : ''}
        </p>
        <table className="ow-watch">
          <thead>
            <tr>
              <th>Hero</th>
              <th>STY</th>
              <th title="Worn armour at half weight, weapons">Own</th>
              <th>Pack share</th>
              <th>Total</th>
              <th>Burden</th>
            </tr>
          </thead>
          <tbody>
            {b.members.map((x) => (
              <tr key={x.member.id} className={x.penalty ? 'on' : ''}>
                <td>{x.member.name}</td>
                <td>{x.STY}</td>
                <td>{x.own} kg</td>
                <td>{x.pack} kg</td>
                <td>{x.total} kg</td>
                <td className={x.penalty === null || (x.penalty ?? 0) < -1 ? 'bad' : ''}>{BURDEN_LABEL(x.penalty)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h4>Animals</h4>
        {animals.length ? (
          <ul className="small ow-list">
            {animals.map((a) => (
              <li key={a.id}>
                <b>{a.name}</b> – {ANIMALS[a.kind].name.toLowerCase()} ({ANIMALS[a.kind].sv}), carries {ANIMALS[a.kind].packKg} kg{ANIMALS[a.kind].mount ? ' and a rider' : ''}
                {share > 0 && (
                  <button className="small" onClick={() => game.sellAnimal(a.id)}>
                    Sell ({Math.round(ANIMALS[a.kind].price * share)} sm)
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">None. Horses and pack animals are sold in towns and cities.</p>
        )}

        <h4>The pack</h4>
        {inv.length ? (
          <table className="ow-watch">
            <thead>
              <tr>
                <th>Item</th>
                <th>Weight</th>
                <th>Worth</th>
                <th>Give to</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {inv.map((it) => {
                const who = target[it.uid] ?? st.party.members[0]?.id;
                const m = st.party.members.find((x) => x.id === who);
                const why = m ? cannotEquip(game, m, it) : 'Nobody';
                return (
                  <tr key={it.uid}>
                    <td>
                      {itemName(it)}
                      {it.kind === 'armour' && isSized(it.def) && <span className="muted small"> · fits STO {it.size! - 2}–{it.size! + 2}</span>}
                    </td>
                    <td>{itemWeight(it)} kg</td>
                    <td>{itemValue(it)} sm</td>
                    <td>
                      <select value={who} onChange={(e) => setTarget({ ...target, [it.uid]: e.target.value })}>
                        {st.party.members.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>{' '}
                      <button className="small" disabled={!!why} title={why ?? undefined} onClick={() => who && game.equipItem(who, it.uid)}>
                        Equip
                      </button>
                    </td>
                    <td className="ow-nowrap">
                      {share > 0 && (
                        <button className="small" onClick={() => game.sellItem(it.uid)}>
                          Sell {Math.round(itemValue(it) * share)} sm
                        </button>
                      )}{' '}
                      <button className="small" onClick={() => game.dropItem(it.uid)}>
                        Drop
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="small muted">Empty. Defeated enemies leave their gear; cleared camps and ruins hold hoards.</p>
        )}
        {share === 0 && inv.length > 0 && <p className="small muted">Loot can be sold at markets in towns, cities and holds (half its price; a third in villages).</p>}

        <h4>What everyone wears</h4>
        {st.party.members.map((m) => {
          const gear = gearOf(game, m);
          if (!gear) return null;
          return (
            <div key={m.id} className="small ow-gear">
              <b>{m.name}</b>:{' '}
              {Object.entries(gear.items).map(([key, it]) => (
                <span key={key} className="ow-chip">
                  {itemDef(it.def).sv}
                  {it.count && it.count > 1 ? ` ×${it.count}` : ''}
                  <button className="small" title="Put it in the pack" onClick={() => game.unequipItem(m.id, { itemKey: key })}>
                    ↓
                  </button>
                </span>
              ))}
              {gear.armour.map((a, k) => (
                <span key={`${a}${k}`} className="ow-chip">
                  {armourDef(a).sv}
                  <button className="small" title="Take it off and put it in the pack" onClick={() => game.unequipItem(m.id, { armour: a })}>
                    ↓
                  </button>
                </span>
              ))}
            </div>
          );
        })}
        <div className="ow-modal-actions">
          <button className="primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
