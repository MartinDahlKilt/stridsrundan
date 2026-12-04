import type { Rng } from '../world/rng';
import type { Site, Smith } from '../world/types';
import { personName, uniqueName, word } from './names';
import type { GenCtx, RealmResult } from './realms';

/**
 * Smiths in the settlements (I ≈3240–3260). Every city has a weaponsmith and an armourer; towns a smith; villages
 * a village smith with simple wares. Masters (Mästare) are found in some cities and the Elven havens; eminent
 * masters (Framstående mästare) are rare; Dwarf-holds always have master smiths, and their eminent masters alone
 * work mithril (III ≈3079).
 */
export function placeSmiths(ctx: GenCtx, r: RealmResult, sites: Site[], rng: Rng): Smith[] {
  const out: Smith[] = [];
  const add = (s: Site, o: Omit<Smith, 'id' | 'siteId' | 'name'>) => {
    const tongue = o.race === 'dwarf' ? 'dwarves' : o.race === 'elf' ? 'elves' : 'men';
    out.push({ id: `smith-${out.length + 1}`, siteId: s.id, name: uniqueName(rng, ctx.usedNames, () => (tongue === 'men' ? personName(rng, 'men') : word(rng, tongue))), ...o });
  };
  const tierTitle = (craft: Smith['craft'], tier: Smith['tier']) =>
    `${tier === 'grand' ? 'Eminent master ' : tier === 'master' ? 'Master ' : ''}${craft === 'weapons' ? 'weaponsmith' : 'armourer'}`;
  for (const s of sites) {
    if (s.hostile) continue;
    const culture = s.realm >= 0 ? r.realms[s.realm].culture : s.culture;
    if (s.kind === 'dwarfHold') {
      for (const craft of ['weapons', 'armour'] as const) {
        const grand = rng.chance(0.6);
        add(s, { race: 'dwarf', craft, tier: grand ? 'grand' : 'master', mithril: grand, style: 'dwarves', title: `${tierTitle(craft, grand ? 'grand' : 'master')} of the deep forges` });
      }
    } else if (s.kind === 'elvenHaven') {
      const grand = rng.chance(0.3);
      add(s, { race: 'elf', craft: 'weapons', tier: grand ? 'grand' : 'master', mithril: false, style: 'elves', title: `${tierTitle('weapons', grand ? 'grand' : 'master')} (bows and blades)` });
      add(s, { race: 'elf', craft: 'armour', tier: 'common', mithril: false, style: 'elves', title: 'Elven armourer' });
    } else if (s.kind === 'city') {
      const w = rng.chance(0.15) ? 'grand' : rng.chance(0.45) ? 'master' : 'common';
      const a = rng.chance(0.15) ? 'grand' : 'common';
      const race = rng.chance(0.15) ? 'dwarf' : 'human';
      add(s, { race, craft: 'weapons', tier: w, mithril: false, style: race === 'dwarf' ? 'dwarves' : 'men', title: tierTitle('weapons', w) });
      add(s, { race: 'human', craft: 'armour', tier: a, mithril: false, style: 'men', title: tierTitle('armour', a) });
    } else if (s.kind === 'town' || s.kind === 'port') {
      const dwarf = culture === 'dwarves';
      const w = rng.chance(0.1) ? 'master' : 'common';
      add(s, { race: dwarf ? 'dwarf' : 'human', craft: 'weapons', tier: w, mithril: false, style: dwarf ? 'dwarves' : 'men', title: tierTitle('weapons', w) });
      add(s, { race: dwarf ? 'dwarf' : 'human', craft: 'armour', tier: 'common', mithril: false, style: dwarf ? 'dwarves' : 'men', title: 'Armourer' });
    } else if (s.kind === 'village' || s.kind === 'mine') {
      const dwarf = culture === 'dwarves' || s.kind === 'mine';
      const elf = culture === 'elves';
      add(s, { race: dwarf ? 'dwarf' : elf ? 'elf' : 'human', craft: 'weapons', tier: 'common', mithril: false, style: dwarf ? 'dwarves' : elf ? 'elves' : 'village', title: 'Village smith' });
    }
  }
  return out;
}
