import { useState } from 'react';
import type { QualityId } from '../../data/quality';
import type { OverworldGame } from '../simulation/game';
import { itemName, itemValue, listPrice, marketShare } from '../simulation/gear';
import { forgeDays, isSized, qualityName, stock, variantId, wareStats } from '../simulation/smithy';
import { armourDef } from '../../data/armour';
import { itemDef } from '../../data/items';
import { weaponFV } from '../../engine/character';

const RACE = { human: 'Human', elf: 'Elf', dwarf: 'Dwarf', halfelf: 'Half-elf' } as const;

/**
 * A smith's shop: standard wares at the list price, and – from masters – master, eminent and mithril work at
 * two, ten and twenty times the price (I ≈3240–3260, III ≈3065–3081). Body armour is made to the buyer's size.
 */
export function SmithDialog({ game, smithId, onClose }: { game: OverworldGame; smithId: string; onClose: () => void }) {
  const smith = game.world.smiths.find((s) => s.id === smithId)!;
  const site = game.world.sites.find((s) => s.id === smith.siteId)!;
  const members = game.state.party.members;
  const [forWho, setForWho] = useState(members[0]?.id ?? '');
  const [equipNow, setEquipNow] = useState(true);
  const [quality, setQuality] = useState<Record<string, QualityId | ''>>({});
  const [showAll, setShowAll] = useState(false);
  const member = members.find((m) => m.id === forWho);
  const sheet = member && game.sheetOf(member);
  const all = stock(game, smith);
  // Weapons: by default only those the chosen hero has a skill in.
  const skilled = (def: string) => (sheet?.skills[def] ?? 0) > 0;
  const wares = smith.craft === 'weapons' && !showAll ? all.filter((w) => skilled(w.def)) : all;
  const hidden = all.length - wares.length;
  const gold = game.state.party.gold;
  const share = marketShare(site);
  const sellable = (game.state.inventory ?? []).filter((it) => (smith.craft === 'weapons' ? it.kind === 'weapon' : it.kind === 'armour'));
  return (
    <div className="ow-modal-back">
      <div className="ow-modal sheet ow-train" role="dialog" aria-label={smith.name}>
        <h2>
          {smith.name} <span className="muted small">– {smith.title}</span>
        </h2>
        <p className="small muted">
          {RACE[smith.race]} smith at {site.name}.{' '}
          {smith.tier === 'grand'
            ? `An eminent master (Framstående mästare): ${smith.craft === 'weapons' ? 'weapons with damage +1 and BV +4' : 'armour with absorption +1'} at ten times the price${smith.mithril ? '; and mithril – half the weight, at twenty times the price' : ''}. Master work (BV +2) too.`
            : smith.tier === 'master'
              ? 'A master (Mästare): weapons with BV +2 at twice the price.'
              : 'Sound standard work at the list price.'}{' '}
          Master work takes a week, eminent and mithril work two; the company boards in town meanwhile.
        </p>
        <div className="ow-form-row">
          <label>
            For
            <select value={forWho} onChange={(e) => setForWho(e.target.value)}>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label className="small" style={{ flexDirection: 'row', alignItems: 'center', gap: '0.3em' }}>
            <input type="checkbox" checked={equipNow} onChange={(e) => setEquipNow(e.target.checked)} /> Equip it at once
          </label>
          {smith.craft === 'weapons' && (
            <label className="small" style={{ flexDirection: 'row', alignItems: 'center', gap: '0.3em' }}>
              <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show all weapons
            </label>
          )}
          <p className="small">
            {gold} sm{sheet && smith.craft === 'armour' ? ` · body armour is made for ${member!.name}'s STO ${sheet.attributes.STO}` : ''}
          </p>
        </div>
        {smith.craft === 'weapons' && !showAll && (
          <p className="small muted">
            {wares.length
              ? `Weapons ${member?.name ?? ''} is skilled with${hidden ? ` (${hidden} more under “Show all weapons”)` : ''}.`
              : `${member?.name ?? 'This hero'} has no skill in any weapon ${smith.name} makes. Tick “Show all weapons” to see the whole stock.`}
          </p>
        )}
        <div className="ow-train-table">
          <table className="ow-watch">
            <thead>
              <tr>
                <th>Ware</th>
                <th>Quality</th>
                <th>Stats</th>
                <th>Price</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {wares.map((w) => {
                const q = (quality[w.def] || null) as QualityId | null;
                const id = variantId(w.def, q);
                const price = listPrice(w.kind, id);
                const days = forgeDays(q);
                const upkeep = days * 12 * members.length + game.stabling(days);
                const name = w.kind === 'weapon' ? itemDef(w.def).sv : armourDef(w.def).sv;
                return (
                  <tr key={w.def}>
                    <td>
                      {name}
                      {w.kind === 'armour' && isSized(w.def) && <span className="muted small"> · to measure</span>}
                    </td>
                    <td>
                      {w.qualities.length > 1 ? (
                        <select value={q ?? ''} onChange={(e) => setQuality({ ...quality, [w.def]: e.target.value as QualityId | '' })}>
                          {w.qualities.map((x) => (
                            <option key={x ?? 'std'} value={x ?? ''}>
                              {qualityName(x)}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="muted">standard</span>
                      )}
                    </td>
                    <td className="small">
                      {wareStats(w.kind, id)}
                      {w.kind === 'weapon' && sheet && <span className={skilled(w.def) ? '' : 'muted'}> · FV {weaponFV(sheet, w.def)}</span>}
                    </td>
                    <td className="ow-nowrap">
                      {price} sm{days ? <span className="muted small"> +{upkeep} board</span> : ''}
                    </td>
                    <td>
                      <button className="small" disabled={gold < price + upkeep || !member} onClick={() => game.buyFromSmith(smith.id, w.kind, w.def, q, forWho, equipNow)}>
                        Buy
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {sellable.length > 0 && (
          <>
            <h4>Sell from the pack</h4>
            <ul className="small ow-list">
              {sellable.map((it) => (
                <li key={it.uid}>
                  {itemName(it)}
                  <button className="small" onClick={() => game.sellItem(it.uid)}>
                    Sell {Math.round(itemValue(it) * share)} sm
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="ow-modal-actions">
          <button className="primary" onClick={onClose}>
            Leave the forge
          </button>
        </div>
      </div>
    </div>
  );
}
