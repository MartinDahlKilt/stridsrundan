import { useState } from 'react';
import type { QualityId } from '../../data/quality';
import type { OverworldGame } from '../simulation/game';
import { BURDEN_LABEL, absAt, armourSwap, burden, layeringCostsAction, coinKg, itemName, itemValue, itemWeight, listPrice, marketShare } from '../simulation/gear';
import { LOCATION_NAMES, LOCATIONS, type CharacterSheet } from '../../engine/types';
import { forgeDays, isSized, qualityName, stock, variantId, wareStats } from '../simulation/smithy';
import { TYPE_CODE, armourDef } from '../../data/armour';
import { itemDef } from '../../data/items';
import { deriveStats, weaponFV } from '../../engine/character';
import type { InvItem, PartyMember } from '../world/types';

const where = (def: string) => {
  const c = armourDef(def).covers;
  return LOCATIONS.filter((l) => c.includes(l))
    .map((l) => LOCATION_NAMES[l].toLowerCase())
    .join(', ')
    .replace('left arm, right arm', 'arms')
    .replace('left leg, right leg', 'legs');
};
const PENALTY_RANK = (p: number | null) => (p === null ? -99 : p);

/** The chosen hero's armour now: each piece, what it covers and absorbs, and the bare places. */
function WornArmour({ sheet }: { sheet: CharacterSheet }) {
  const worn = sheet.equipment.armour;
  const bare = LOCATIONS.filter((l) => !worn.some((a) => armourDef(a).covers.includes(l)));
  return (
    <ul className="small ow-list">
      {worn.map((a, k) => {
        const d = armourDef(a);
        return (
          <li key={`${a}${k}`}>
            <b>{d.sv}</b> – {where(a)} · abs {d.absKP}/{d.absSP} · {d.complete ? 'complete' : `type ${TYPE_CODE[d.type]}`} · {d.weight} kg
          </li>
        );
      })}
      {!worn.length && <li className="muted">No armour.</li>}
      {bare.length > 0 && worn.length > 0 && <li className="muted">Bare: {bare.map((l) => LOCATION_NAMES[l].toLowerCase()).join(', ')}</li>}
      {layeringCostsAction(worn) && <li className="warn">Type III armour layered on chest or arms: one action less each round.</li>}
    </ul>
  );
}

/** What buying an armour piece would do to this hero: what it replaces, the absorption change, and the new burden. */
function armourEffect(game: OverworldGame, m: PartyMember, sheet: CharacterSheet, it: InvItem, cost: number, equipNow: boolean) {
  const gold = game.state.party.gold;
  const coins = coinKg(Math.max(0, gold - cost)) - coinKg(gold);
  const { gear, replaces } = armourSwap(game, m, it.def);
  const sized = (def: string): InvItem => ({ uid: '', kind: 'armour', def, size: sheet.attributes.STO });
  const extra = equipNow ? replaces.reduce((n, d) => n + itemWeight(sized(d)), 0) : itemWeight(it);
  const after = burden(game, { memberId: m.id, gear: equipNow ? gear : sheet.equipment, extraPackKg: extra + coins }).members.find((x) => x.member.id === m.id);
  const d = armourDef(it.def);
  // Absorption with layering, at the covered part that gains least.
  const at = d.covers
    .map((l) => ({ before: absAt(sheet.equipment.armour, l), after: absAt(gear.armour, l) }))
    .sort((a, b) => a.after.kp - a.before.kp - (b.after.kp - b.before.kp))[0];
  const loseAction = layeringCostsAction(gear.armour) && !layeringCostsAction(sheet.equipment.armour);
  const iron = !!sheet.magic && !!d.iron && !sheet.equipment.armour.some((a) => armourDef(a).iron);
  return { replaces, at, after, iron, loseAction };
}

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
  const [showIron, setShowIron] = useState(false);
  const member = members.find((m) => m.id === forWho);
  const sheet = member && game.sheetOf(member);
  const all = stock(game, smith);
  // Weapons: by default only those the chosen hero has a skill in.
  const skilled = (def: string) => (sheet?.skills[def] ?? 0) > 0;
  // Spellcasters can't cast in iron (III 507): by default their armourer hides it.
  const caster = !!sheet?.magic && Object.keys(sheet.magic.spells ?? {}).length + Object.keys(sheet.magic.schools ?? {}).length > 0;
  const wares =
    smith.craft === 'weapons'
      ? showAll
        ? all
        : all.filter((w) => skilled(w.def))
      : caster && !showIron
        ? all.filter((w) => !armourDef(w.def).iron)
        : all;
  const hidden = all.length - wares.length;
  const now = member ? burden(game).members.find((x) => x.member.id === member.id) : undefined;
  const armourKg = sheet ? deriveStats(sheet).armourWeightAdjusted : 0;
  const gold = game.state.party.gold;
  const share = marketShare(site);
  const sellable = (game.state.inventory ?? []).filter((it) => (smith.craft === 'weapons' ? it.kind === 'weapon' : it.kind === 'armour'));
  return (
    <div className="ow-modal-back">
      <div className="ow-modal sheet ow-train ow-smith" role="dialog" aria-label={smith.name}>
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
          {smith.craft === 'armour' && caster && (
            <label className="small" style={{ flexDirection: 'row', alignItems: 'center', gap: '0.3em' }}>
              <input type="checkbox" checked={showIron} onChange={(e) => setShowIron(e.target.checked)} /> Show iron armour
            </label>
          )}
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
        {smith.craft === 'armour' && caster && !showIron && hidden > 0 && (
          <p className="small muted">
            {member?.name} casts spells, and nobody can cast in iron (III 507): {hidden} pieces of iron armour are hidden.
          </p>
        )}
        {smith.craft === 'armour' && (
          <p className="small muted">
            Pieces with different type codes (I, II, III) can be worn on top of each other: KP absorption adds up, SP is the best layer. Complete
            armour can’t be combined (KH).
          </p>
        )}
        {smith.craft === 'armour' && sheet && member && now && (
          <div className="ow-smith-worn">
            <h4>{member.name} wears</h4>
            <WornArmour sheet={sheet} />
            <p className="small">
              Armour {armourKg} kg at {member.name}'s size (counts half, {Math.round(armourKg * 5) / 10} kg, when worn) · own load {now.own} kg + pack share {now.pack} kg ={' '}
              <b>{now.total} kg</b> of STY {now.STY} –{' '}
              <span className={now.penalty === null || now.penalty < -1 ? 'bad' : now.penalty ? 'warn' : ''}>{BURDEN_LABEL(now.penalty)}</span>
            </p>
          </div>
        )}
        <div className="ow-train-table">
          <table className="ow-watch">
            <thead>
              <tr>
                <th>Ware</th>
                <th>Quality</th>
                <th>Stats</th>
                <th>Price</th>
                {smith.craft === 'armour' && <th>On {member?.name ?? '–'}</th>}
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
                    {w.kind === 'armour' && (
                      <td className="small">
                        {member && sheet && now
                          ? (() => {
                              const e = armourEffect(game, member, sheet, { uid: '', kind: 'armour', def: id, ...(isSized(w.def) ? { size: sheet.attributes.STO } : {}) }, price + upkeep, equipNow);
                              const gain = e.at.after.kp - e.at.before.kp;
                              const layered = !e.replaces.length && e.at.before.kp > 0;
                              const worse = e.after && PENALTY_RANK(e.after.penalty) < PENALTY_RANK(now.penalty);
                              return (
                                <>
                                  <span className={gain > 0 ? 'good' : gain < 0 ? 'bad' : 'muted'}>
                                    {gain > 0 ? '▲' : gain < 0 ? '▼' : '='} abs {e.at.before.kp ? `${e.at.before.kp}/${e.at.before.sp}` : 'bare'} → {e.at.after.kp}/{e.at.after.sp}
                                  </span>
                                  {layered && <span className="muted"> · worn as a layer</span>}
                                  {e.replaces.length > 0 && <span className="muted"> · replaces {e.replaces.map((r) => armourDef(r).sv).join(', ')}</span>}
                                  <br />
                                  {e.after && (
                                    <span className={worse ? (e.after.penalty === null || e.after.penalty < -1 ? 'bad' : 'warn') : 'muted'}>
                                      {e.after.total} kg – {BURDEN_LABEL(e.after.penalty)}
                                      {!equipNow ? ' (in the pack)' : ''}
                                    </span>
                                  )}
                                  {e.loseAction && <span className="warn"> · type III layered: −1 action</span>}
                                  {e.iron && <span className="bad"> · iron: no spells</span>}
                                </>
                              );
                            })()
                          : '–'}
                      </td>
                    )}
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
