/**
 * Item quality: a variant of a weapon or armour piece, written `<item id>~<quality>` (e.g. `broadsword~grand`,
 * `chain-hauberk~mithril`). Item and armour lookups build the variant on demand from the base item, so a
 * quality item works everywhere a normal one does.
 *
 * Rules:
 * - Smiths (I ≈3240–3260, Hantverk): a Mästare's weapons get BV +2 and sell for up to twice the price; a
 *   Framstående mästare's weapons get damage +1 and BV +4, his armour absorption +1, and collectors pay up to ten
 *   times the price.
 * - Found treasure (TL ≈4678, 4786, 4837): God kvalitet (+1) – CL, damage and BV +1, ×1.5; Extremt god kvalitet
 *   (+2) – +2, ×2; for armour, absorption +X.
 * - Mithril (III ≈3065–3081): half the weight; edged and thrusting weapons damage +1, BV +2; armour absorption +1;
 *   at least twenty times the price. Only dwarven master smiths work it.
 * Damage bonuses are added to the KP part of the damage.
 */
export type QualityId = 'fine' | 'superb' | 'master' | 'grand' | 'mithril';

export interface Quality {
  id: QualityId;
  /** Swedish label, as on a character sheet. */
  label: string;
  /** CL bonus with the weapon (attack and parry). */
  cl: number;
  /** Damage bonus (KP). Mithril: edged and thrusting weapons only. */
  damage: number;
  bv: number;
  /** Armour absorption bonus (KP and SP). */
  absorption: number;
  weight: number;
  price: number;
}

export const QUALITIES: Record<QualityId, Quality> = {
  fine: { id: 'fine', label: 'god kvalitet (+1)', cl: 1, damage: 1, bv: 1, absorption: 1, weight: 1, price: 1.5 },
  superb: { id: 'superb', label: 'extremt god kvalitet (+2)', cl: 2, damage: 2, bv: 2, absorption: 2, weight: 1, price: 2 },
  master: { id: 'master', label: 'mästarsmide', cl: 0, damage: 0, bv: 2, absorption: 0, weight: 1, price: 2 },
  grand: { id: 'grand', label: 'framstående mästarsmide', cl: 0, damage: 1, bv: 4, absorption: 1, weight: 1, price: 10 },
  mithril: { id: 'mithril', label: 'mithril', cl: 0, damage: 1, bv: 2, absorption: 1, weight: 0.5, price: 20 },
};

/** Split a (possibly) quality id into base id and quality. */
export function parseQuality(id: string): { base: string; quality: Quality | null } {
  const i = id.indexOf('~');
  if (i < 0) return { base: id, quality: null };
  return { base: id.slice(0, i), quality: QUALITIES[id.slice(i + 1) as QualityId] ?? null };
}

export const baseItemId = (id: string) => parseQuality(id).base;

/** Add to the flat part of a dice expression: "1T8+1" + 1 → "1T8+2", "2T4" + 1 → "2T4+1". */
export function addToDice(expr: string, n: number): string {
  if (!n) return expr;
  const m = /^(.*?)([+-]\d+)?$/.exec(expr.trim());
  const dice = m?.[1] ?? expr;
  const flat = Number(m?.[2] ?? 0) + n;
  if (dice === '' || dice === '0') return String(Math.max(0, flat));
  return flat === 0 ? dice : `${dice}${flat > 0 ? '+' : ''}${flat}`;
}
