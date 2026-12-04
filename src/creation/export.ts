/**
 * Export a built character: the full JSON (choices + derived sheet) and a simulator CharacterSheet
 * (docs/character-creation-rules.md §16).
 */
import { ITEMS } from '../data/items';
import { WEAPON_TECHNIQUES } from '../data/creation/skills';
import { HANDED_NAMES, bLevel } from '../data/creation/tables';
import type { CharacterSheet, MagicSchool, SpecialAbility } from '../engine/types';
import { buildEquipment, type CustomCharacter, type WeaponPick } from '../ui/customCharacters';
import { derive, type Derived } from './derive';
import { initialState, type CreationState } from './model';

/** Builder skill keys → simulator sheet keys. */
const SIM_SKILL: Record<string, string> = {
  slagsmal: 'brawling',
  smyga: 'sneak',
  upptackaFara: 'spotDanger',
  gommaSig: 'hide',
  finnaDoldaTing: 'findHidden',
  stridIMorker: 'fightInDarkness',
  anfallBakifran: 'backstab',
  stridskonster: 'martialArt',
  fallteknik: 'fallTechnique',
  draVapen: 'drawWeapon',
  // Wilderness skills used by the overworld (hunting, fishing, snares).
  spara: 'track',
  overlevnad: 'survival',
  hanteraFallor: 'traps',
  rida: 'ride',
};

const SIM_MARTIAL: Record<string, string> = {
  krosslag: 'crushingPunch',
  rundspark: 'roundKick',
  hoppspark: 'jumpKick',
  fint: 'feint',
  initiativbonus: 'initiativeBonus',
  obevapnadParering: 'unarmedWeaponParry',
};

/** Weapon configurations for the simulator: the chosen weapons, a one-handed weapon with a shield where possible. */
export function weaponPicksFor(s: CreationState): WeaponPick[] {
  const weapons = s.equipment.weapons.filter((w) => ITEMS[w]);
  const shield = weapons.find((w) => ITEMS[w].kind === 'shield') ?? null;
  const others = weapons.filter((w) => ITEMS[w].kind !== 'shield');
  const picks: WeaponPick[] = others.map((w) => {
    const d = ITEMS[w];
    const twoHanded = d.twoHandedOnly || d.kind === 'projectile';
    return { main: w, off: twoHanded ? null : shield };
  });
  if (!picks.length) picks.push({ main: null, off: shield });
  return picks.slice(0, 3);
}

export function toSimSheet(s: CreationState, d: Derived = derive(s), id = `custom-${Date.now().toString(36)}`): CharacterSheet {
  const skills: Record<string, number> = {};
  const techniques: Record<string, number> = {};
  for (const r of d.skills) {
    if (r.key.startsWith('weapon:')) skills[r.key.slice(7)] = r.fv;
    else if (r.key.startsWith('twoWeapons:')) skills.twoWeapons = Math.max(skills.twoWeapons ?? 0, r.fv);
    else if (r.key.startsWith('tech:')) {
      const t = WEAPON_TECHNIQUES.find((x) => `tech:${x.id}` === r.key);
      if (t?.sim) techniques[t.sim] = r.fv;
    } else if (SIM_SKILL[r.key]) skills[SIM_SKILL[r.key]] = r.fv;
  }
  const schools: Partial<Record<MagicSchool, number>> = {};
  for (const sc of d.schools) schools[sc.id] = sc.fv;
  const spells: Record<string, number> = {};
  for (const sp of d.spells) if (sp.spell.sim) spells[sp.spell.sim] = sp.s + sp.bonus;
  const prof = d.prof!;
  const picks = weaponPicksFor(s);
  return {
    id,
    name: s.details.name.trim() || 'Unnamed',
    profession: prof.sim,
    professionName: d.second ? `${prof.name} / ${d.second.name} (${prof.sv})` : prof.name === prof.sv ? prof.name : `${prof.name} (${prof.sv})`,
    race: s.race!,
    description: [s.details.archetype, s.details.appearance].filter(Boolean).join(' – ') || `Built with the character builder (${d.level}).`,
    attributes: d.attrs.final,
    handedness: d.handed?.value ?? 'right',
    skills,
    ...(Object.keys(techniques).length ? { techniques } : {}),
    ...(s.martialTechniques.length ? { martialArtTechniques: s.martialTechniques.map((t) => SIM_MARTIAL[t]).filter(Boolean) } : {}),
    ...(d.effects.sim.length ? { abilities: d.effects.sim as SpecialAbility[] } : {}),
    ...(Object.keys(schools).length && d.canLearnSpells ? { magic: { schools, spells } } : {}),
    ...(prof.family === 'eastern' || s.equipment.weapons.some((w) => ITEMS[w]?.eastern) ? { eastern: true } : {}),
    equipment: buildEquipment(picks, s.equipment.armour),
  };
}

export function toCustom(s: CreationState, d: Derived = derive(s)): CustomCharacter {
  const sheet = toSimSheet(s, d);
  return { id: sheet.id, sheet, weapons: weaponPicksFor(s) };
}

/** A readable character sheet plus the builder state, for saving and re-importing. */
export function toJson(s: CreationState, d: Derived = derive(s)) {
  const { step: _step, reached: _reached, ...choices } = s;
  void _step;
  void _reached;
  return {
    format: 'stridsrundan-character',
    version: 1,
    character: {
      name: s.details.name,
      gender: s.details.gender,
      race: d.race?.sv,
      profession: d.prof?.sv,
      secondProfession: d.second?.sv,
      level: d.level,
      age: d.age?.group,
      years: s.years,
      archetype: s.details.archetype,
      appearance: s.details.appearance,
      background: s.details.background,
      attributes: d.attrs.final,
      kp: d.stats.kp,
      sp: d.stats.sp,
      kpByLocation: d.stats.kpLoc,
      spByLocation: d.stats.spLoc,
      damageBonus: d.stats.sb,
      movement: d.stats.ff,
      actions: d.stats.actions,
      handedness: d.handed ? HANDED_NAMES[d.handed.value] : null,
      sight: d.sight?.name,
      hearing: d.hearing?.name,
      socialClass: d.social?.cls.sv,
      capital: d.capital?.amount ?? 0,
      capitalLeft: (d.capital?.amount ?? 0) - d.equipment.cost,
      professionAbility: d.prof?.ability,
      specialAbilities: d.abilities.filter(Boolean).map((a) => ({ name: a!.result.sv, roll: a!.total, text: a!.result.text })),
      notes: d.effects.notes,
      skills: d.skills
        .filter((r) => r.fv > 0 || r.category !== 'primary')
        .map((r) => ({ skill: r.sv, english: r.name, type: r.category, attribute: r.attr, fv: r.fv, ...(r.b ? { b: `B${bLevel(r.fv)}` } : {}) })),
      martialArtTechniques: s.martialTechniques,
      schools: d.schools,
      spells: d.spells.map((sp) => ({ spell: sp.spell.sv, school: sp.spell.school, sub: sp.spell.sub, schoolValue: sp.spell.sv_, s: sp.s + sp.bonus })),
      minimagi: s.magic.minimagi,
      equipment: { weapons: s.equipment.weapons.map((w) => ITEMS[w]?.sv ?? w), armour: s.equipment.armour, other: s.equipment.other },
      bp: d.bp,
      ep: d.ep,
    },
    choices,
  };
}

/** Read a builder JSON file back into a state. */
export function fromJson(text: string): CreationState {
  const j = JSON.parse(text);
  if (j?.format !== 'stridsrundan-character' || !j.choices) throw new Error('Not a Stridsrundan character file.');
  return { ...initialState(), ...j.choices, step: 0, reached: 12 } as CreationState;
}
