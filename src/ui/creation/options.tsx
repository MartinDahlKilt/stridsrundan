import { useState } from 'react';
import { LANGUAGES, LANGUAGE_GROUPS, languageDef } from '../../data/creation/languages';
import type { ArmourPieceDef, ItemDef } from '../../engine/types';
import { WEAPON_GROUP_NAMES } from '../../data/skills';
import { SCHOOLS, type CSkillDef } from '../../data/creation/skills';
import type { CSpell } from '../../data/creation/spells';

/** One entry of a grouped dropdown. */
export interface Opt {
  value: string;
  label: string;
  group: string;
}

const sv = (a: string, b: string) => a.localeCompare(b, 'sv');

/**
 * <option>s in <optgroup>s: groups in `order` (others after, alphabetically), entries alphabetically
 * within each group. Use inside a <select>.
 */
export function GroupedOptions({ options, order = [] }: { options: Opt[]; order?: string[] }) {
  const groups = new Map<string, Opt[]>();
  for (const o of options) (groups.get(o.group) ?? groups.set(o.group, []).get(o.group)!).push(o);
  const rank = (g: string) => (order.includes(g) ? order.indexOf(g) : order.length);
  const names = [...groups.keys()].sort((a, b) => rank(a) - rank(b) || sv(a, b));
  return (
    <>
      {names.map((g) => (
        <optgroup key={g} label={g}>
          {groups
            .get(g)!
            .sort((a, b) => sv(a.label, b.label))
            .map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
        </optgroup>
      ))}
    </>
  );
}

// --- Weapons: by weapon group, in the order of the basic rules' table (I 4348).
export const WEAPON_GROUP_ORDER = Object.values(WEAPON_GROUP_NAMES);
export const weaponOpt = (w: ItemDef, label = `${w.name} (${w.sv})`, value = w.id): Opt => ({ value, label, group: WEAPON_GROUP_NAMES[w.group] });

// --- Spells: by magic school.
const SCHOOL_GROUP: Record<CSpell['school'], string> = {
  general: 'General spells (Allmänna)',
  animism: 'Animism',
  elemental: 'Elemental magic (Elementarmagi)',
  mentalism: 'Mentalism',
};
export const SPELL_GROUP_ORDER = Object.values(SCHOOL_GROUP);
const subName = (id?: string) => (id ? SCHOOLS.flatMap((x) => x.subs).find((x) => x.id === id)?.sv : undefined);
export const spellOpt = (sp: CSpell, value = `spell:${sp.id}`): Opt => ({
  value,
  label: `${sp.sv} (SV ${sp.sv_}${sp.sub ? `, ${subName(sp.sub)}` : ''})`,
  group: SCHOOL_GROUP[sp.school],
});

// --- Skills: by kind.
const SKILL_GROUP: Record<CSkillDef['group'], string> = {
  primary: 'Primary skills',
  combat: 'Combat skills',
  physical: 'Physical skills',
  social: 'Social skills',
  knowledge: 'Knowledge skills',
  craft: 'Crafts and trades',
  magic: 'Magic skills',
};
export const SKILL_GROUP_ORDER = ['Your skills', ...Object.values(SKILL_GROUP), 'Magic schools', ...WEAPON_GROUP_ORDER, ...SPELL_GROUP_ORDER];
export const skillOpt = (s: CSkillDef): Opt => ({ value: s.id, label: `${s.name} (${s.sv})`, group: SKILL_GROUP[s.group] });

// --- Armour: by part of the body.
export const ARMOUR_GROUP_ORDER = ['Complete armour', 'Helmets', 'Cuirasses (chest + abdomen)', 'Mail shirts (torso + arms)', 'Hauberks (all but the head)', 'Arm guards', 'Leg guards', 'Eastern armour'];
export function armourGroup(a: ArmourPieceDef): string {
  if (a.eastern) return 'Eastern armour';
  if (a.id.endsWith('-complete')) return 'Complete armour';
  if (a.id.endsWith('-harness')) return 'Cuirasses (chest + abdomen)';
  if (a.id.endsWith('-mailShirt')) return 'Mail shirts (torso + arms)';
  if (a.id.endsWith('-hauberk')) return 'Hauberks (all but the head)';
  if (a.id.endsWith('-arms')) return 'Arm guards';
  if (a.id.endsWith('-legs')) return 'Leg guards';
  return 'Helmets';
}

/**
 * Choose a language from the common ones (grouped), or type another. `read` only offers written languages,
 * `profession` hides those that can't be profession skills, `human` offers only the human languages.
 */
export function LanguagePicker({ value, onChange, filter }: { value: string; onChange: (v: string) => void; filter: { read?: boolean; profession?: boolean; human?: boolean } }) {
  const list = LANGUAGES.filter((l) => (!filter.read || l.written) && (!filter.profession || l.profession) && (!filter.human || l.group === LANGUAGE_GROUPS[0]));
  const known = list.some((l) => l.sv === value);
  const [other, setOther] = useState(!!value && !known);
  const def = languageDef(value);
  return (
    <span className="lang-picker">
      <select
        value={other ? '__other' : value}
        onChange={(e) => {
          if (e.target.value === '__other') {
            setOther(true);
            onChange('');
          } else {
            setOther(false);
            onChange(e.target.value);
          }
        }}
      >
        <option value="">– language –</option>
        <GroupedOptions options={list.map((l) => ({ value: l.sv, label: `${l.sv} (${l.name})`, group: l.group }))} order={LANGUAGE_GROUPS} />
        <option value="__other">Other…</option>
      </select>
      {other && <input value={value} placeholder="language name" onChange={(e) => onChange(e.target.value)} />}
      {def && <span className="muted small"> {def.note}</span>}
    </span>
  );
}
