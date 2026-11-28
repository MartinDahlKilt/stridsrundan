/**
 * The wizard's pages: which apply, what blocks "Next", and how later choices are cleaned up when an earlier
 * change invalidates them.
 */
import { ITEMS } from '../data/items';
import { CSKILL_BY_ID } from '../data/creation/skills';
import { cspell } from '../data/creation/spells';
import { languageDef } from '../data/creation/languages';
import { LEVELS, RACE_CREATION } from '../data/creation/tables';
import { derive, type Derived } from './derive';
import type { CreationState } from './model';

export type StepId = 'level' | 'race' | 'profession' | 'attributes' | 'abilities' | 'background' | 'magic' | 'age' | 'profSkills' | 'skills' | 'spells' | 'equipment' | 'details';

export interface StepDef {
  id: StepId;
  title: string;
  sv: string;
  /** Does the page apply to this character? */
  applies: (d: Derived) => boolean;
}

export const STEPS: StepDef[] = [
  { id: 'level', title: 'Campaign level', sv: 'Nivå', applies: () => true },
  { id: 'race', title: 'Race', sv: 'Ras', applies: () => true },
  { id: 'profession', title: 'Profession', sv: 'Yrke', applies: () => true },
  { id: 'attributes', title: 'Attributes', sv: 'Grundegenskaper', applies: () => true },
  { id: 'abilities', title: 'Special abilities', sv: 'Särskilda förmågor', applies: () => true },
  { id: 'background', title: 'Background', sv: 'Bakgrund', applies: () => true },
  { id: 'magic', title: 'Magic talents', sv: 'Magiska förmågor', applies: (d) => d.isMage },
  { id: 'age', title: 'Age', sv: 'Ålder', applies: () => true },
  { id: 'profSkills', title: 'Profession skills', sv: 'Yrkesfärdigheter', applies: () => true },
  { id: 'skills', title: 'Skills', sv: 'Färdigheter', applies: () => true },
  { id: 'spells', title: 'Spells', sv: 'Besvärjelser', applies: (d) => d.canLearnSpells },
  { id: 'equipment', title: 'Equipment', sv: 'Utrustning', applies: () => true },
  { id: 'details', title: 'Details & export', sv: 'Detaljer', applies: () => true },
];

export const stepIndex = (id: StepId) => STEPS.findIndex((s) => s.id === id);

export interface Issue {
  step: StepId;
  /** error blocks Next; warning is advice. */
  level: 'error' | 'warning';
  text: string;
}

const BP_STEPS: StepId[] = ['race', 'profession', 'attributes', 'abilities', 'background', 'magic'];

/** Profession-skill pick counts by kind. */
export function pickCounts(s: CreationState, d: Derived) {
  const p = d.prof;
  const named = new Set([...(p?.named ?? []), ...(d.second?.named ?? []), ...(p?.inherits && p.source === 'MH' ? ['quarterstaff'] : [])]);
  const isNamed = (id: string) => named.has(id) || (named.has('@bow') && ITEMS[id]?.group === 'bow');
  let weapons = 0;
  const c = { weapons: 0, speak: 0, read: 0, craft: 0, instrument: 0, outside: 0, total: 0 };
  for (const k of s.profSkills) {
    c.total++;
    if (k.startsWith('weapon:')) {
      if (!isNamed(k.slice(7))) weapons++;
    } else if (k.startsWith('speak:')) c.speak++;
    else if (k.startsWith('read:')) c.read++;
    else if (k.startsWith('craft:')) c.craft++;
    else if (k.startsWith('instrument:')) c.instrument++;
    else if (!k.includes(':') && k !== 'tech' && k !== 'stridskonster' && !d.allowedProfSkills.has(k)) c.outside++;
  }
  c.weapons = weapons;
  return { ...c, isNamed };
}

const limitOf = (a: number | 'any', b: number | 'any' | undefined) => (a === 'any' || b === 'any' ? Infinity : Math.max(a, b ?? 0));

export function validate(s: CreationState, d: Derived = derive(s)): Issue[] {
  const out: Issue[] = [];
  const err = (step: StepId, text: string) => out.push({ step, level: 'error', text });
  const warn = (step: StepId, text: string) => out.push({ step, level: 'warning', text });
  const p = d.prof;

  // Race / profession
  if (!s.race) err('race', 'Choose a race.');
  if (!p) err('profession', 'Choose a profession.');
  if (p && p.family === 'eastern' && !s.eastern) err('profession', `${p.sv} needs the Eastern warriors option (campaign level page).`);
  if (p?.id === 'bastardmagiker') {
    if (!d.second) err('profession', 'Choose the bastard magician’s second profession.');
    else if (d.second.id === 'bastardmagiker') err('profession', 'The second profession can’t be another bastard magician.');
  }
  if (p?.id === 'artefaktmagiker' && !s.freeCraft.trim()) warn('profession', 'Name the artificer’s free craft (FV 12).');

  // Attributes
  if (s.race && p) for (const u of d.unmet) err('attributes', `Requirement not met: ${u}.`);
  if (d.race && (d.attrs.creation.STO < d.race.sto.min || d.attrs.creation.STO > d.race.sto.max)) err('attributes', `STO must be ${d.race.sto.min}–${d.race.sto.max} for ${d.race.sv}.`);

  // BP overspent: blocks every page from the age (where BP turn into EP).
  if (d.bp.remaining < 0) {
    const last = BP_STEPS.filter((id) => d.bp.items.length && STEPS.find((x) => x.id === id)!.applies(d)).pop() ?? 'attributes';
    err(last, `${-d.bp.remaining} BP too many spent – lower something on an earlier page.`);
    err('age', `BP overspent by ${-d.bp.remaining}.`);
  }

  // Special abilities
  const rolls = LEVELS[d.level].abilityRolls;
  for (let i = 0; i < rolls; i++) {
    const r = s.abilityRolls[i];
    if (!r || r.bp < 1) continue;
    if (r.bp > 40) err('abilities', `Roll ${i + 1}: at most 40 BP per roll.`);
    if (r.dice === null) {
      err('abilities', `Roll ${i + 1}: ${r.bp} BP set aside but not rolled yet.`);
      continue;
    }
    const o = d.abilities[i];
    if (!o) continue;
    const valid = r.choicesFor === o.result.sv;
    o.result.effects.forEach((e, ei) => {
      const c = valid ? (r.choices[ei] ?? {}) : {};
      const need = (text: string) => err('abilities', `Roll ${i + 1} – ${o.result.sv}: ${text}`);
      if (e.t === 'choose') {
        if (e.count ? (c.skills ?? []).length !== e.count : !c.skill) need(e.count ? `choose ${e.count}.` : 'choose a skill.');
        if (!e.count && c.skill?.startsWith('school:') && e.filter !== 'school') need('magic schools are forbidden skills.');
      }
      if (e.t === 'hobbyist') {
        if (!c.skill) need('choose the secondary skill.');
        else if (c.skill.startsWith('school:') || CSKILL_BY_ID.get(c.skill)?.kind === 'primary') need('choose a secondary skill (not a magic school).');
      }
      if (e.t === 'attrChoice') {
        const a = c.attrs ?? [];
        if (!(a.length === 1 || (a.length === 3 && new Set(a).size === 3))) need('choose three different attributes (+1 each) or one (+2).');
      }
      if (e.t === 'language' && !c.text?.trim()) need('name the language.');
      if (e.t === 'shapechanger' && !c.animal) need('roll the animal (1T6).');
      if (e.t === 'note' && !c.text?.trim()) warn('abilities', `Roll ${i + 1} – ${o.result.sv}: ${e.prompt}.`);
    });
  }
  if (d.effects.halfCost === 'one' && !s.halfCost) warn('skills', 'God känsla för yrket: choose the skill or spell you learn at half cost.');

  // Background
  if (!d.handed) err('background', 'Roll for handedness.');
  if (!d.sight) err('background', 'Roll for sight.');
  if (!d.hearing) err('background', 'Roll for hearing.');
  if (!d.social) err('background', 'Roll for social class.');
  if (!d.capital) err('background', 'Roll for starting capital.');
  if (!d.socialDice.bpAllowed && s.social.bp) warn('background', 'This profession can’t spend BP on social class – those BP are not counted.');

  // Magic talents
  if (d.isMage) {
    if (s.magic.minimagi.length && !s.profSkills.includes('minimagi') && !d.skills.some((r) => r.key === 'minimagi')) warn('profSkills', 'Minimagic spells need the skill Minimagi (MH 1158).');
    if (s.magic.improvised !== 'no' && !s.profSkills.includes('improviseradMagi')) warn('profSkills', 'Improvised magic is used through the skill Improviserad magi.');
  }

  // Age
  if (s.race && s.race !== 'elf' && !s.age) err('age', 'Choose an age group.');
  if (s.race && s.age && /^\d+$/.test(s.years.trim())) {
    const m = RACE_CREATION[s.race].ages[s.age].match(/(\d+)\D+(\d+)/);
    const y = Number(s.years);
    if (m && (y < Number(m[1]) || y > Number(m[2]))) warn('age', `${y} years is outside the ${s.age} range for this race (${m[1]}–${m[2]}).`);
  }
  if (p?.id === 'arkemagiker' && s.age && s.age !== 'middle' && s.age !== 'old') err('age', 'An archmage is always middle-aged or older (MH 371).');

  // Profession skills
  if (p) {
    const c = pickCounts(s, d);
    const max = p.maxSkills + d.effects.extraProfSkills;
    if (c.total > max) err('profSkills', `${c.total} profession skills chosen – at most ${max}.`);
    const wLimit = limitOf(p.weapons, d.second?.weapons);
    if (c.weapons > wLimit) err('profSkills', `At most ${wLimit} weapon skills as profession skills (${c.weapons} chosen).`);
    const checks: [keyof typeof c, number | 'any', string][] = [
      ['speak', p.speak, 'foreign languages (speak)'],
      ['read', p.read, 'foreign languages (read/write)'],
      ['craft', p.craft, 'crafts'],
      ['instrument', p.instrument, 'instruments'],
    ];
    for (const [k, lim, label] of checks) {
      const l = limitOf(lim, d.second?.[k as 'speak'] as number | 'any' | undefined);
      if ((c[k] as number) > l) err('profSkills', `At most ${l} ${label} (${c[k]} chosen).`);
    }
    if (c.outside > d.effects.extraProfSkills * 1) {
      const outside = s.profSkills.filter((k) => !k.includes(':') && k !== 'tech' && k !== 'stridskonster' && !d.allowedProfSkills.has(k));
      if (c.outside > d.effects.extraProfSkills) err('profSkills', `Not on the ${p.sv} list: ${outside.map((k) => CSKILL_BY_ID.get(k)?.sv ?? k).join(', ')}.`);
    }
    const allowsSchool = (id: string) => p.schools === 'any' || p.schools === 'many' || (Array.isArray(p.schools) && p.schools.includes(id as never));
    const schoolPicks = s.profSkills.filter((k) => k.startsWith('school:'));
    for (const k of schoolPicks) if (!allowsSchool(k.slice(7))) err('profSkills', `${p.sv} can’t take ${k.slice(7)} as a profession skill.`);
    if (p.schools && p.schools !== 'many' && schoolPicks.length > 1) err('profSkills', 'Only one magic school can be a profession skill.');
    if (d.isMage && schoolPicks.length === 0) err('profSkills', 'A magician must choose a magic school as a profession skill.');
    if (s.profSkills.includes('tech') && !p.techniques && !d.second?.techniques) err('profSkills', 'Vapentekniker is not on this profession’s list.');
    if (s.profSkills.includes('stridskonster') && !p.martialArts && !d.second?.martialArts) err('profSkills', 'Stridskonster is not on this profession’s list.');
    for (const k of s.profSkills.filter((x) => x.startsWith('twoWeapons:'))) {
      if (!p.twoWeapons && !d.second?.twoWeapons) err('profSkills', 'Två vapen is not on this profession’s list.');
      const [a, b] = k.slice(11).split('+');
      if (!s.profSkills.includes(`weapon:${a}`) && !d.skills.some((r) => r.key === `weapon:${a}`)) warn('profSkills', `Two weapons: you have no skill in ${ITEMS[a]?.sv ?? a}.`);
      if (!s.profSkills.includes(`weapon:${b}`) && !d.skills.some((r) => r.key === `weapon:${b}`)) warn('profSkills', `Two weapons: you have no skill in ${ITEMS[b]?.sv ?? b}.`);
    }
    for (const k of s.profSkills.filter((x) => x.startsWith('weapon:'))) {
      const id = k.slice(7);
      const def = ITEMS[id];
      if (!def) err('profSkills', `Unknown weapon ${id}.`);
      else if (!c.isNamed(id)) {
        if (wLimit === 0) err('profSkills', `${p.sv} has no weapon skills among the profession skills (${def.sv}).`);
        if (p.weaponFilter === 'noSwords' && (def.group === 'sword1h' || /svärd|katana/i.test(def.sv))) err('profSkills', `Budoka: no swords (${def.sv}).`);
        if (def.eastern && !s.eastern) err('profSkills', `${def.sv} is an eastern weapon (option off).`);
      }
    }
    for (const k of s.profSkills.filter((x) => x.startsWith('speak:') || x.startsWith('read:'))) {
      const lang = languageDef(k.slice(k.indexOf(':') + 1));
      if (!lang) continue;
      if (!lang.profession) err('profSkills', `${lang.sv} can never be a profession skill (I 3645–3655).`);
      if (k.startsWith('read:') && !lang.written) err('profSkills', `${lang.sv} has no written form (I 3642).`);
      if (lang.sv === 'Dvärgiska' && s.race !== 'dwarf') warn('profSkills', 'Dvärgiska is kept secret by the dwarves – very few outsiders may learn it (I 3638). Check with your GM.');
    }
    if (p.id === 'vapenmastare' && c.weapons === 2) warn('profSkills', 'Weapon master: two weapon skills only for weapon + shield, two one-handed weapons with Två vapen, or a two-handed weapon (KH 386).');
  }

  // Skills
  for (const r of d.skills) {
    if (r.learnable && r.base > r.start && r.base > r.max) err('skills', `${r.name}: FV ${r.base} is above the maximum ${r.max}.`);
    if (r.key === 'stridskonster' && r.base > r.start && s.martialTechniques.length === 0) err('skills', 'Martial arts: choose the techniques of your school first.');
  }
  if (d.age || s.race === 'elf') {
    if (d.ep.remaining < 0) err('skills', `${-d.ep.remaining} EP too many spent.`);
    if (p?.id === 'arkemagiker' && d.ep.nonMagic > d.ep.total / 4) err('skills', `Archmage: at most ¼ of the EP (${Math.floor(d.ep.total / 4)}) on non-magical skills – ${d.ep.nonMagic} spent.`);
  }

  // Spells
  for (const sp of d.spells) for (const pr of sp.problems) err('spells', `${sp.spell.sv}: ${pr}.`);
  const lim = p?.spells;
  if (lim?.maxCount && d.spells.length > lim.maxCount) err('spells', `${p!.sv}: at most ${lim.maxCount} spells.`);
  if (lim?.maxEpShare && d.ep.spells > Math.floor(d.ep.total * lim.maxEpShare)) err('spells', `${p!.sv}: at most ${Math.floor(d.ep.total * lim.maxEpShare)} EP on spells (${d.ep.spells} spent).`);

  // Equipment
  if (d.capital && d.equipment.cost > d.capital.amount)
    warn('equipment', `The equipment costs ${d.equipment.cost} sm – the starting capital is ${d.capital.amount} sm. Only if your GM hands out the rest (I 1731).`);
  if (s.equipment.weapons.some((w) => ITEMS[w]?.eastern) && !s.eastern) err('equipment', 'Eastern weapons need the Eastern warriors option.');

  // Details
  if (!s.details.name.trim()) err('details', 'Give the character a name.');
  return out;
}

export function issuesFor(issues: Issue[], step: StepId) {
  return issues.filter((i) => i.step === step);
}

/**
 * Remove choices made invalid by an earlier change: profession skills no longer on the list, FVs above the
 * maximum, spells that can no longer be learned, stray EP purchases. Returns the cleaned state.
 */
export function cleanup(s: CreationState): CreationState {
  let n: CreationState = structuredClone(s);
  let d = derive(n);
  const p = d.prof;
  if (d.race) n.stoDelta = Math.max(d.race.sto.min - d.race.sto.normal, Math.min(d.race.sto.max - d.race.sto.normal, n.stoDelta));
  if (p?.id !== 'bastardmagiker') n.secondProfession = null;
  if (p?.id !== 'soldat') n.soldierRank = 'private';
  if (!d.isMage) n.magic = { ...n.magic, minimagi: [], improvised: 'no', wild: 'no', familiar: 'no' };
  n.abilityRolls = n.abilityRolls.slice(0, LEVELS[d.level].abilityRolls);
  // Profession skills that no longer fit.
  if (p) {
    const issues = validate(n, d).filter((i) => i.step === 'profSkills' && i.level === 'error');
    if (issues.length) {
      const allowsSchool = (id: string) => p.schools === 'any' || p.schools === 'many' || (Array.isArray(p.schools) && p.schools.includes(id as never));
      const c = pickCounts(n, d);
      const keep: string[] = [];
      let weapons = 0;
      let extra = d.effects.extraProfSkills;
      const wLimit = limitOf(p.weapons, d.second?.weapons);
      for (const k of n.profSkills) {
        if (keep.length >= p.maxSkills + d.effects.extraProfSkills) break;
        if (k.startsWith('weapon:')) {
          const id = k.slice(7);
          if (!ITEMS[id] || (ITEMS[id].eastern && !n.eastern)) continue;
          if (!c.isNamed(id)) {
            if (weapons >= wLimit || (p.weaponFilter === 'noSwords' && ITEMS[id].group === 'sword1h')) continue;
            weapons++;
          }
        } else if (k.startsWith('school:')) {
          if (!allowsSchool(k.slice(7))) continue;
        } else if (k === 'tech') {
          if (!p.techniques && !d.second?.techniques) continue;
        } else if (k === 'stridskonster') {
          if (!p.martialArts && !d.second?.martialArts) continue;
        } else if (k.startsWith('twoWeapons:')) {
          if (!p.twoWeapons && !d.second?.twoWeapons) continue;
        } else if (!k.includes(':') && !d.allowedProfSkills.has(k)) {
          if (extra <= 0) continue;
          extra--;
        }
        keep.push(k);
      }
      n.profSkills = keep;
    }
  } else n.profSkills = [];
  if (!n.profSkills.includes('stridskonster')) n.martialTechniques = [];
  d = derive(n);
  // Bought FVs: only for skills the character still has, within the maximum.
  const rows = new Map(d.skills.map((r) => [r.key, r]));
  const fv: Record<string, number> = {};
  for (const [k, v] of Object.entries(n.fv)) {
    const r = rows.get(k);
    if (k.startsWith('tech:') && n.profSkills.includes('tech')) {
      fv[k] = r ? Math.min(v, Math.max(r.start, r.max)) : v;
      continue;
    }
    if (k.startsWith('sub:') && r) {
      fv[k] = Math.min(v, r.max);
      continue;
    }
    if (!r || !r.learnable) continue;
    fv[k] = Math.max(r.start, Math.min(v, r.max));
  }
  n.fv = fv;
  // Spells that can't be learned any more.
  d = derive(n);
  const spells: Record<string, number> = {};
  if (d.canLearnSpells) for (const sp of d.spells) if (!sp.problems.some((x) => !x.startsWith('skill value'))) spells[sp.spell.id] = Math.min(sp.s, Math.min(d.age?.maxFv ?? 20, p?.spells?.maxS ?? 99));
  n.spells = spells;
  if (n.halfCost && !rows.has(n.halfCost) && !(n.halfCost.startsWith('spell:') && cspell(n.halfCost.slice(6)) && spells[n.halfCost.slice(6)] !== undefined)) n.halfCost = null;
  if (d.effects.halfCost !== 'one') n.halfCost = null;
  return n;
}

/** Errors that appear in later pages because of a change (for the warning dialog). */
export function newLaterIssues(before: CreationState, after: CreationState, fromStep: number): Issue[] {
  const old = new Set(validate(before).map((i) => `${i.step}|${i.text}`));
  const reached = Math.max(before.reached, fromStep);
  return validate(after).filter((i) => {
    const idx = stepIndex(i.step);
    return idx > fromStep && idx <= reached && i.level === 'error' && !old.has(`${i.step}|${i.text}`);
  });
}
