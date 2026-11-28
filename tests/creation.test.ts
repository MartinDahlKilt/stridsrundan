import { describe, expect, it } from 'vitest';
import { ABILITY_TABLES, abilityIndexFor } from '../src/data/creation/abilities';
import { CPROFESSIONS, UNRESOLVED, cprofession, professionSkillIds } from '../src/data/creation/professions';
import { CSPELLS } from '../src/data/creation/spells';
import { attributeCost, costMultiplier, cumulative, spellBaseCost, stoCost } from '../src/data/creation/tables';
import { presetById } from '../src/data/presets';
import { derive } from '../src/creation/derive';
import { fromJson, toJson, toSimSheet } from '../src/creation/export';
import { initialState, type CreationState } from '../src/creation/model';
import { cleanup, newLaterIssues, validate } from '../src/creation/steps';
import { simulate } from '../src/engine/session';

/** A human warrior, rolled with fixed dice. */
function warrior(): CreationState {
  const s = initialState();
  s.race = 'human';
  s.profession = 'krigare';
  s.bought = { STY: 16, FYS: 14, SMI: 13, INT: 10, PSY: 10, KAR: 8 };
  s.abilityRolls = [{ bp: 10, dice: 23, choices: {} }]; // 33 → Dra snabbt (KH table for warriors)
  s.handedness = { bp: 0, dice: 7 };
  s.sight = { bp: 0, dice: 3 };
  s.hearing = { bp: 0, dice: 5 };
  s.social = { bp: 0, dice: 8 };
  s.capital = { bp: 0, dice: 9 };
  s.age = 'mature';
  s.profSkills = ['weapon:broadsword', 'weapon:heaterShield', 'weapon:dagger', 'fallteknik'];
  s.fv = { 'weapon:broadsword': 13, 'weapon:heaterShield': 11, upptackaFara: 8 };
  s.equipment.weapons = ['broadsword', 'heaterShield'];
  s.equipment.armour = ['leather-complete'];
  s.details.name = 'Test';
  return s;
}

describe('creation tables', () => {
  it('attribute, STO and skill costs follow the basic tables', () => {
    expect(attributeCost(3)).toBe(0);
    expect(attributeCost(14)).toBe(17);
    expect(attributeCost(18)).toBe(40);
    expect(stoCost(2)).toBe(4);
    expect(stoCost(-4)).toBe(-5);
    // The printed table's rows are differences of row 0 (I 1640): 10 → 12 = 4, 14 → 15 = 3, 20 → 21 = 5.
    expect(costMultiplier(10, 12)).toBe(4);
    expect(costMultiplier(14, 15)).toBe(3);
    expect(costMultiplier(20, 21)).toBe(5);
    expect(cumulative(22)).toBe(49);
    expect([3, 4, 6, 7, 9, 10, 12, 13, 21, 22].map(spellBaseCost)).toEqual([2, 4, 4, 6, 6, 8, 8, 10, 14, 16]);
  });

  it('every ability table covers 3–81+ without gaps, and duplicates move up', () => {
    for (const t of Object.values(ABILITY_TABLES)) {
      let prev = 2;
      for (const r of t.results) {
        expect(r.min).toBe(prev + 1);
        prev = r.max;
      }
      expect(prev).toBe(999);
    }
    const basic = ABILITY_TABLES.basic.results;
    const i = abilityIndexFor(basic, 44, []);
    expect(basic[i].sv).toBe('Precisionssinne');
    expect(basic[abilityIndexFor(basic, 43, [i])].sv).toBe('Dubbelhänt');
    expect(ABILITY_TABLES.tlThief.results.find((r) => r.min === 21)?.sv).toBe('Flinka fingrar');
    expect(ABILITY_TABLES.kh.results.find((r) => r.min === 80)?.sv).toBe('Extremt snabb');
  });

  it('all profession lists resolve and skill descriptions add professions', () => {
    expect(UNRESOLVED).toEqual([]);
    expect(CPROFESSIONS.length).toBe(50);
    // Fallteknik lists Munk (KH 1192); Fly lists Krigare (TL 1478).
    expect(professionSkillIds(cprofession('munk')).has('fallteknik')).toBe(true);
    expect(professionSkillIds(cprofession('krigare')).has('fly')).toBe(true);
    // MH professions have the magician's list plus their own.
    const n = professionSkillIds(cprofession('nekromantiker'));
    expect(n.has('alkemi') && n.has('kOmAnimalMagnetism') && n.has('minimagi')).toBe(true);
    expect(CSPELLS.length).toBeGreaterThan(200);
    expect(CSPELLS.find((s) => s.sv === 'BLIXT')?.sim).toBe('lightning');
  });
});

describe('character derivation', () => {
  it('counts BP, converts the rest into EP and prices the skills', () => {
    const s = warrior();
    const d = derive(s);
    // Race 10 + attributes 25+17+14+10+10+7 + ability 10 = 103.
    expect(d.bp.spent).toBe(103);
    expect(d.bp.remaining).toBe(22);
    expect(d.ep.total).toBe(200 + 22 * 5);
    const sword = d.skills.find((r) => r.key === 'weapon:broadsword')!;
    expect(sword.start).toBe(3); // STY 16 → BC 3
    expect(sword.cost).toBe(3 * (cumulative(13) - cumulative(3)));
    expect(sword.category).toBe('profession');
    // Hearing 5 → +1 on Upptäcka fara.
    const spot = d.skills.find((r) => r.key === 'upptackaFara')!;
    expect(spot.bonus).toBe(1);
    expect(spot.fv).toBe(9);
    expect(d.abilities[0]?.result.sv).toBe('Dra snabbt');
    expect(d.skills.find((r) => r.key === 'draVapen')).toMatchObject({ fv: 3, category: 'secondary', learnable: false });
    expect(d.capital?.amount).toBe(1500); // 9 → 1 000 × 1.5
    expect(validate(s, d).filter((i) => i.level === 'error')).toEqual([]);
    expect(validate(s, d).some((i) => i.step === 'equipment' && i.level === 'warning')).toBe(true);
  });

  it('flags unmet requirements and too many weapon skills', () => {
    const s = warrior();
    s.profession = 'lonnmordare';
    const issues = validate(s).filter((i) => i.level === 'error').map((i) => i.text);
    expect(issues.some((t) => t.includes('SMI 13 (needs 14)'))).toBe(true);
    expect(issues.some((t) => t.includes('At most 1 weapon skills'))).toBe(true);
  });

  it('warns about later pages and cleans up invalid choices after a profession change', () => {
    const s = warrior();
    s.reached = 12;
    const after = { ...s, profession: 'helare' };
    const fresh = newLaterIssues(s, after, 2);
    expect(fresh.some((i) => i.step === 'profSkills')).toBe(true);
    const clean = cleanup(after);
    expect(clean.profSkills).toEqual(['weapon:dagger']);
    expect(clean.fv['weapon:broadsword']).toBeUndefined();
  });

  it('a magician needs a school; spells check the school value', () => {
    const s = warrior();
    s.profession = 'magiker';
    s.bought = { STY: 8, FYS: 10, SMI: 10, INT: 14, PSY: 16, KAR: 10 };
    s.profSkills = ['school:elemental'];
    s.fv = { 'school:elemental': 6 };
    s.spells = { eld: 8, explosion: 5 };
    const d = derive(s);
    const spells = Object.fromEntries(d.spells.map((x) => [x.spell.id, x]));
    expect(spells.eld.problems).toEqual([]);
    expect(spells.eld.cost).toBe(4 * cumulative(8));
    expect(spells.explosion.problems[0]).toMatch(/FV 11/);
    expect(d.skills.find((r) => r.key === 'senseMagic:elemental')?.fv).toBe(d.skills.find((r) => r.key === 'school:elemental')?.fv);
  });

  it('exports JSON that reads back, and a sheet the simulator can fight with', () => {
    const s = warrior();
    const back = fromJson(JSON.stringify(toJson(s)));
    expect(derive(back).bp.spent).toBe(derive(s).bp.spent);
    const sheet = toSimSheet(s);
    expect(sheet.profession).toBe('warrior');
    expect(sheet.skills.broadsword).toBe(13);
    expect(sheet.equipment.loadouts[0].main).toBe('broadsword');
    const r = simulate([
      { sheet, team: 0, controller: 'ai' },
      { sheet: presetById('barbarian'), team: 1, controller: 'ai' },
    ], 3);
    expect(r.state.log.length).toBeGreaterThan(5);
  });
});

describe('roll probabilities', () => {
  it('dice distributions sum to 1 and match known values', async () => {
    const { diceDistribution, HANDEDNESS_ROWS } = await import('../src/data/creation/tables');
    const d = diceDistribution(2, 6);
    expect([...d.values()].reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
    expect(d.get(7)).toBeCloseTo(6 / 36, 10);
    // Handedness with 0 BP: 12 (left) is the only non-right result – 1/36.
    const left = [...d].filter(([t]) => t >= HANDEDNESS_ROWS[1].min && t <= HANDEDNESS_ROWS[1].max).reduce((a, [, p]) => a + p, 0);
    expect(left).toBeCloseTo(1 / 36, 10);
    expect(diceDistribution(2, 20).get(21)).toBeCloseTo(20 / 400, 10);
  });
});

describe('MH sub-school specialisation', () => {
  it('halves the cost of raising the sub-school, not of its spells', () => {
    const s = initialState();
    s.race = 'human';
    s.profession = 'magiker';
    s.bought = { STY: 8, FYS: 10, SMI: 10, INT: 15, PSY: 16, KAR: 10 };
    s.age = 'mature';
    s.profSkills = ['school:elemental'];
    s.fv = { 'school:elemental': 10, 'sub:eld': 12 };
    s.spells = { eldklot: 2 };
    const d = derive(s);
    const sub = d.skills.find((r) => r.key === 'sub:eld')!;
    expect(sub.start).toBe(7);
    expect(sub.cost).toBe(Math.ceil((3 * (cumulative(12) - cumulative(7))) / 2)); // 21 → 11
    const sp = d.spells.find((x) => x.spell.id === 'eldklot')!;
    expect(sp.problems).toEqual([]); // SV 12 needs Eldmagi 12
    expect(sp.cost).toBe(spellBaseCost(12) * cumulative(2)); // full price
    delete s.fv['sub:eld'];
    expect(derive(s).spells.find((x) => x.spell.id === 'eldklot')!.problems[0]).toMatch(/Eldmagi FV 12 \(has 7\)/);
  });
});

describe('languages', () => {
  it('rare languages are never profession skills, Svartiska has no written form', () => {
    const s = initialState();
    s.race = 'human';
    s.profession = 'lardMan';
    s.bought = { STY: 10, FYS: 10, SMI: 10, INT: 16, PSY: 10, KAR: 10 };
    s.profSkills = ['speak:Drakspråk', 'read:Svartiska', 'speak:Kardiska', 'speak:Dvärgiska'];
    const t = validate(s).filter((i) => i.step === 'profSkills');
    expect(t.some((i) => i.level === 'error' && /Drakspråk can never be a profession skill/.test(i.text))).toBe(true);
    expect(t.some((i) => i.level === 'error' && /Svartiska has no written form/.test(i.text))).toBe(true);
    expect(t.some((i) => i.level === 'warning' && /Dvärgiska is kept secret/.test(i.text))).toBe(true);
    expect(t.some((i) => /Kardiska/.test(i.text))).toBe(false);
  });
});

describe('profession-specific special abilities', () => {
  it('marks new and changed results, not moved or renamed ones', async () => {
    const { ABILITY_TABLES, isProfessionSpecial } = await import('../src/data/creation/abilities');
    const names = (k: keyof typeof ABILITY_TABLES) => ABILITY_TABLES[k].results.filter(isProfessionSpecial).map((r) => r.sv);
    expect(names('basic')).toEqual([]);
    expect(names('kh')).toContain('Extremt snabb');
    expect(names('kh')).toContain('Hamnbytare'); // other animals
    expect(names('kh')).not.toContain('Precisionssinne'); // only moved
    expect(names('kh')).not.toContain('Stryktålig'); // renamed Extremt smärttålig
    expect(names('tlBard')).toContain('God kroppskontroll'); // same name, new effect
  });
});

describe('fixed-target special abilities', () => {
  it('Smedsson gives +3 in the craft Smide with no input needed', () => {
    const s = initialState();
    s.race = 'human';
    s.profession = 'krigare';
    s.bought = { STY: 14, FYS: 12, SMI: 10, INT: 10, PSY: 10, KAR: 10 };
    s.abilityRolls = [{ bp: 1, dice: 10, choices: {} }]; // 11 → Smedsson (KH 11–12)
    const d = derive(s);
    expect(d.abilities[0]?.result.sv).toBe('Smedsson');
    expect(d.skills.find((r) => r.key === 'craft:Smide')).toMatchObject({ fv: 3, bonus: 3 });
    expect(validate(s, d).filter((i) => i.step === 'abilities')).toEqual([]);
    // Taken as a profession skill (Krigare: 1 craft), the bonus is added to the bought FV.
    s.profSkills = ['craft:Smide'];
    expect(derive(s).skills.find((r) => r.key === 'craft:Smide')).toMatchObject({ category: 'profession', bonus: 3 });
  });
});
