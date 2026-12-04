import { ARMOUR, TYPE_CODE, armourDef } from '../../data/armour';
import { itemDef } from '../../data/items';
import { QUALITIES, type QualityId } from '../../data/quality';
import type { Site, Smith } from '../world/types';
import type { OverworldGame } from './game';
import { isSized, listPrice } from './gear';

/**
 * What the smiths sell, and buying from them.
 *
 * - Stock follows the smith's people: Men forge swords, spears, maces and crossbows and every kind of armour (full
 *   plate only in the cities); Dwarves axes, hammers and crossbows and heavy mail and plate; Elves bows and light
 *   blades and supple leather and mail; village smiths simple tools of war and leather.
 * - Quality by the smith's tier (data/quality.ts, I ≈3240–3260): a Kunnig smith sells standard goods at the list
 *   price; a Mästare also makes master weapons (BV +2, ×2); a Framstående mästare eminent weapons (damage +1, BV +4)
 *   and armour (absorption +1) at ten times the price; a dwarven eminent master also mithril (half the weight,
 *   +1 damage for edged and thrusting weapons, BV +2, absorption +1) at twenty times (III ≈3065–3081).
 * - Body armour is made to measure for the buyer's STO. House rule: standard work is ready the same day; master
 *   work takes a week and eminent or mithril work two – the company waits in the town (board paid).
 */

const WEAPONS: Record<Smith['style'], string[]> = {
  men: ['dagger', 'shortSword', 'broadsword', 'longsword', 'bastardSword', 'sabre', 'rapier', 'mainGauche', 'handAxe', 'battleAxe', 'mace', 'warHammer', 'morningStar', 'shortSpear', 'longSpear', 'halberd', 'greatSword', 'greatAxe', 'quarterstaff', 'shortBow', 'longbow', 'lightCrossbow', 'heavyCrossbow', 'sling', 'javelin', 'throwingAxe', 'throwingKnife', 'buckler', 'smallRoundShield', 'largeRoundShield', 'heaterShield', 'kiteShield'],
  dwarves: ['handAxe', 'battleAxe', 'broadAxe', 'greatAxe', 'beardedAxe', 'warHammer', 'greatHammer', 'mace', 'shortSword', 'dagger', 'lightCrossbow', 'heavyCrossbow', 'throwingAxe', 'largeRoundShield', 'heaterShield'],
  elves: ['longbow', 'shortBow', 'compositeBow', 'shortSword', 'longsword', 'rapier', 'dagger', 'shortSpear', 'smallRoundShield'],
  village: ['dagger', 'handAxe', 'shortSpear', 'club', 'mace', 'quarterstaff', 'sling', 'shortBow', 'smallRoundShield'],
};

const MATERIALS: Record<Smith['style'], string[]> = {
  men: ['padded', 'leather', 'studded', 'hardLeather', 'brigandine', 'ringArmour', 'scale', 'chain', 'reinforcedChain', 'plate'],
  dwarves: ['leather', 'chain', 'reinforcedChain', 'doubleChain', 'scale', 'laminated', 'plate'],
  elves: ['leather', 'hardLeather', 'studded', 'chain'],
  village: ['cloth', 'padded', 'leather', 'studded'],
};
const HELMS: Record<Smith['style'], string[]> = {
  men: ['leatherCap', 'hardLeatherCap', 'mailCoif', 'openHelm', 'visorHelm', 'greatHelm'],
  dwarves: ['mailCoif', 'doubleMailCoif', 'openHelm', 'visorHelm', 'greatHelm'],
  elves: ['leatherCap', 'hardLeatherCap', 'mailCoif'],
  village: ['clothHood', 'leatherCap'],
};

export interface Ware {
  kind: 'weapon' | 'armour';
  def: string;
  /** Qualities this smith can make it in (standard first). */
  qualities: (QualityId | null)[];
}

export const smithsAt = (g: OverworldGame, s: Site): Smith[] => g.world.smiths.filter((x) => x.siteId === s.id);

/** The qualities a smith makes, for weapons or armour (the rules give a Mästare nothing extra for armour). */
export function smithQualities(smith: Smith, kind: Ware['kind']): (QualityId | null)[] {
  const out: (QualityId | null)[] = [null];
  if (smith.tier === 'master' && kind === 'weapon') out.push('master');
  if (smith.tier === 'grand') {
    if (kind === 'weapon') out.push('master');
    out.push('grand');
    if (smith.mithril) out.push('mithril');
  }
  return out;
}

export function stock(g: OverworldGame, smith: Smith): Ware[] {
  const site = g.world.sites.find((s) => s.id === smith.siteId);
  const city = site?.kind === 'city' || site?.kind === 'dwarfHold';
  if (smith.craft === 'weapons') return WEAPONS[smith.style].map((def) => ({ kind: 'weapon' as const, def, qualities: smithQualities(smith, 'weapon') }));
  const mats = MATERIALS[smith.style].filter((m) => city || !['plate', 'laminated', 'doubleChain'].includes(m));
  const pieces = Object.values(ARMOUR)
    .filter((a) => !a.eastern && !a.base && (HELMS[smith.style].includes(a.id) || mats.some((m) => a.id.startsWith(`${m}-`))))
    .filter((a) => listPrice('armour', a.id) > 0)
    .sort((a, b) => listPrice('armour', a.id) - listPrice('armour', b.id));
  return pieces.map((a) => ({ kind: 'armour' as const, def: a.id, qualities: smithQualities(smith, 'armour') }));
}

/** Days to make a piece (house rule): standard at once, master a week, eminent or mithril two. */
export const forgeDays = (q: QualityId | null) => (!q ? 0 : q === 'master' ? 7 : 14);

export const variantId = (def: string, q: QualityId | null) => (q ? `${def}~${q}` : def);

export function wareStats(kind: Ware['kind'], def: string): string {
  if (kind === 'weapon') {
    const d = itemDef(def);
    return d.kind === 'shield' ? `BV ${d.bv ?? '–'}, ${d.weight} kg` : `KP ${d.kp}, BV ${d.bv ?? '–'}${d.quality?.cl ? `, CL +${d.quality.cl}` : ''}, ${d.weight} kg`;
  }
  const a = armourDef(def);
  return `abs ${a.absKP}/${a.absSP}, ${a.complete ? 'complete' : `type ${TYPE_CODE[a.type]}`}, ${a.weight} kg`;
}

export const qualityName = (q: QualityId | null) => (q ? QUALITIES[q].label : 'standard');
export { isSized };
