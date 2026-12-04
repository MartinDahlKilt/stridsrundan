import { describe, expect, it } from 'vitest';
import { createCombatant } from '../src/engine/character';
import { presetById } from '../src/data/presets';
import { skillDef } from '../src/data/skills';
import { fishBlocked, huntBlocked, rollHunt } from '../src/overworld/simulation/foraging';
import { checkRaid, planWatch, suggestWatch } from '../src/overworld/simulation/camp';
import { skillInfo, stepCost } from '../src/overworld/simulation/experience';
import { BOARD, lesson, weeklyFee } from '../src/overworld/simulation/training';
import { localCompanions, makeCompanion } from '../src/overworld/simulation/companions';
import { ANIMALS, absAt, armourSwap, burden, layeringCostsAction, listPrice, mounted, ridingFactor } from '../src/overworld/simulation/gear';
import { stock } from '../src/overworld/simulation/smithy';
import { itemDef } from '../src/data/items';
import { armourDef, displacedBy } from '../src/data/armour';
import { addToDice } from '../src/data/quality';
import { weaponFV } from '../src/engine/character';
import type { Smith } from '../src/overworld/world/types';
import { Rng } from '../src/overworld/world/rng';
import { simulate } from '../src/engine/session';
import type { Master } from '../src/overworld/world/types';
import { defaultCharacterProvider } from '../src/overworld/adapters/character';
import { createSimulatorCombatAdapter } from '../src/overworld/adapters/combat';
import { ENEMIES } from '../src/overworld/adapters/enemies';
import { generateWorld } from '../src/overworld/generation';
import { allowed } from '../src/overworld/generation/names';
import { deserialise, loadSave, serialise, writeSave, type StorageLike } from '../src/overworld/persistence/save';
import { siteEncounter } from '../src/overworld/simulation/encounters';
import { OverworldGame } from '../src/overworld/simulation/game';
import { PRICES, garrisonOf, perform, servicesAt } from '../src/overworld/simulation/settlements';
import { biomeDef } from '../src/overworld/world/biomes';
import { hexDistance, tilesInRadius } from '../src/overworld/world/hex';

const deps = () => ({ characters: defaultCharacterProvider([]), combat: createSimulatorCombatAdapter() });
const world = generateWorld(4242, 'small');
const newGame = () => OverworldGame.create({ seed: 4242, size: 'small', heroes: ['knight', 'ranger', 'pyromancer'] }, deps(), world);

describe('world generation', () => {
  it('is deterministic for a seed and differs between seeds', () => {
    const again = generateWorld(4242, 'small');
    expect(Array.from(again.biome)).toEqual(Array.from(world.biome));
    expect(again.sites.map((s) => `${s.id}:${s.name}:${s.tile}`)).toEqual(world.sites.map((s) => `${s.id}:${s.name}:${s.tile}`));
    expect(Array.from(again.roads)).toEqual(Array.from(world.roads));
    const other = generateWorld(4243, 'small');
    expect(Array.from(other.biome)).not.toEqual(Array.from(world.biome));
  });

  it('has realms of every culture, each with a capital', () => {
    const cultures = new Set(world.realms.map((r) => r.culture));
    expect([...cultures].sort()).toEqual(['dwarves', 'elves', 'men', 'orcs']);
    for (const r of world.realms) expect(world.sites.find((s) => s.id === r.capital)?.realm).toBe(r.id);
  });

  it('places settlements, holds, ruins, camps and harbours on passable land', () => {
    const kinds = new Set(world.sites.map((s) => s.kind));
    for (const k of ['city', 'town', 'village', 'ruin', 'orcCamp', 'stronghold', 'dwarfHold', 'elvenHaven', 'wizardTower']) expect(kinds).toContain(k);
    expect(world.sites.some((s) => s.port)).toBe(true);
    for (const s of world.sites) expect(biomeDef(world.biome[s.tile]).cost).not.toBeNull();
    expect(world.roads.some((r) => r !== 0)).toBe(true);
  });

  it('has a varied map: water, forests, mountains, rivers', () => {
    const biomes = new Set(Array.from(world.biome).map((b) => biomeDef(b).id));
    for (const b of ['ocean', 'grassland', 'mountains', 'hills']) expect(biomes).toContain(b);
    expect([...biomes].some((b) => b === 'forest' || b === 'elderwood' || b === 'darkwood' || b === 'taiga')).toBe(true);
    expect(world.riverFlow.some((f) => f > 0)).toBe(true);
  });

  it('never produces well-known published place names', () => {
    expect(allowed('Gondor')).toBe(false);
    expect(allowed('The Misty Mountains')).toBe(false);
    expect(allowed('Elmdale')).toBe(true);
    for (const n of [...world.sites.map((s) => s.name), ...world.realms.map((r) => r.name), ...world.regions.map((r) => r.name)]) expect(allowed(n)).toBe(true);
  });
});

describe('enemies', () => {
  it('every enemy template is a valid character sheet for the simulator', () => {
    for (const t of Object.values(ENEMIES)) expect(() => createCombatant(t.sheet(), 'x', 1, 'ai', { x: 0, y: 0 })).not.toThrow();
  });
});

describe('overworld play', () => {
  it('starts in a city of Men with the homeland revealed and the rest hidden', () => {
    const g = newGame();
    const site = g.currentSite();
    expect(site?.kind).toBe('city');
    expect(g.state.party.members.map((m) => m.characterId)).toEqual(['knight', 'ranger', 'pyromancer']);
    const explored = g.state.explored.reduce((s, x) => s + x, 0);
    expect(explored).toBeGreaterThan(20);
    expect(explored).toBeLessThan(world.width * world.height * 0.1);
  });

  it('travels along a planned route, spending time and exploring', () => {
    const g = newGame();
    const start = g.state.party.tile;
    // Any explored, passable tile a few hexes off.
    const dest = g.visibleList.find((i) => hexDistance(world, i, start) >= 2 && g.plan(i));
    expect(dest).toBeDefined();
    expect(g.setDestination(dest!)).toBe(true);
    const before = g.state.explored.reduce((s, x) => s + x, 0);
    for (let k = 0; k < 10 && g.state.party.route.length && !g.state.encounter; k++) g.step();
    expect(g.state.time).toBeGreaterThan(0);
    expect(g.state.party.tile).not.toBe(start);
    expect(g.state.explored.reduce((s, x) => s + x, 0)).toBeGreaterThanOrEqual(before);
  });

  it('offers inn, market and contracts in a city, and buying costs gold', () => {
    const g = newGame();
    const site = g.currentSite()!;
    const services = servicesAt(g, site);
    expect(services.map((s) => s.id)).toContain('rest');
    expect(services.some((s) => s.id.startsWith('contract:'))).toBe(true);
    const gold = g.state.party.gold;
    const rations = g.state.party.rations;
    perform(g, site, 'rations');
    expect(g.state.party.rations).toBe(rations + 5);
    expect(g.state.party.gold).toBeLessThan(gold);
  });

  it('hands a fight to the combat simulator and applies the outcome', () => {
    const g = newGame();
    const camp = world.sites.find((s) => s.kind === 'orcCamp')!;
    g.state.encounter = siteEncounter(g.state, camp, garrisonOf(g, camp), g.rng);
    const req = g.encounterRequest()!;
    expect(req.heroes).toHaveLength(3);
    expect(req.enemies.length).toBeGreaterThan(0);
    const o = g.autoResolve()!;
    expect(['victory', 'defeat', 'draw']).toContain(o.result);
    expect(g.state.encounter).toBeNull();
    expect(g.state.stats.battlesWon + g.state.stats.battlesLost).toBeLessThanOrEqual(1);
    if (o.result === 'victory') expect(g.state.sites[camp.id]?.cleared).toBe(true);
    for (const m of g.state.party.members) expect(m.health).toBeGreaterThan(0);
  }, 60000);

  it('carries wounds into the next fight', () => {
    const g = newGame();
    g.state.party.members[0].health = 0.4;
    const camp = world.sites.find((s) => s.kind === 'banditCamp' || s.kind === 'orcCamp')!;
    g.state.encounter = siteEncounter(g.state, camp, ['bandit'], g.rng);
    const req = g.encounterRequest()!;
    const fight = deps().combat.startInteractive(req);
    const c = fight.session.state.combatants[0];
    expect(c.kpTotal.cur).toBeLessThan(c.kpTotal.max * 0.5);
  });
});

describe('persistence', () => {
  it('round-trips the play state through storage', () => {
    const g = newGame();
    g.state.party.gold = 77;
    g.state.sites[world.sites[3].id] = { cleared: true };
    const mem = new Map<string, string>();
    const storage: StorageLike = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) };
    expect(writeSave(g.state, storage)).toBe(true);
    const back = loadSave(storage)!;
    expect(back.party.gold).toBe(77);
    expect(back.sites[world.sites[3].id]).toEqual({ cleared: true });
    expect(Array.from(back.explored)).toEqual(Array.from(g.state.explored));
    expect(back.party.members).toEqual(g.state.party.members);
    // And the regenerated world is the same, so the saved tile still means the same place.
    const g2 = new OverworldGame(generateWorld(back.seed, back.size), back, deps());
    expect(g2.currentSite()?.id).toBe(g.currentSite()?.id);
  });

  it('rejects files that are not overworld saves', () => {
    expect(() => deserialise('{"hello":1}')).toThrow(/not a Stridsrundan/);
    expect(() => deserialise('nope')).toThrow(/JSON/);
    const good = JSON.stringify(serialise(newGame().state));
    expect(() => deserialise(good)).not.toThrow();
  });
});

describe('overworld mechanics', () => {
  const portGame = () => {
    // A friendly port town, with the party moved there.
    for (const seed of [4242, 77, 1234, 99]) {
      const w = seed === 4242 ? world : generateWorld(seed, 'small');
      const port = w.sites.find((s) => s.port && !s.hostile && w.neighbours.slice(s.tile * 6, s.tile * 6 + 6).some((j) => j >= 0 && biomeDef(w.biome[j]).water && biomeDef(w.biome[j]).id !== 'lake'));
      if (!port) continue;
      const g = OverworldGame.create({ seed, size: 'small', heroes: ['knight', 'ranger'] }, deps(), w);
      g.teleport(port.tile);
      return { g, port };
    }
    throw new Error('no port found');
  };

  it('charters a ship at a port and sails, then steps ashore', () => {
    const { g, port } = portGame();
    const gold = g.state.party.gold;
    perform(g, port, 'charter');
    expect(g.state.party.gold).toBe(gold - PRICES.charter);
    expect(g.state.party.aboard).toBe(true);
    // Sail to any visible water tile.
    const sea = g.visibleList.find((i) => biomeDef(g.world.biome[i]).water && i !== g.state.party.tile && g.plan(i));
    expect(sea).toBeDefined();
    expect(g.setDestination(sea!)).toBe(true);
    while (g.state.party.route.length && !g.state.encounter) g.step();
    expect(g.state.party.tile).toBe(sea);
    expect(g.state.party.vessel?.tile).toBe(sea);
    // Back to the port: the last step goes ashore.
    expect(g.setDestination(port.tile)).toBe(true);
    while (g.state.party.route.length && !g.state.encounter) g.step();
    expect(g.state.party.aboard).toBe(false);
    expect(g.state.party.tile).toBe(port.tile);
  });

  it('takes a contract, completes it by visiting, and collects the reward', () => {
    const g = newGame();
    const home = g.currentSite()!;
    const offer = servicesAt(g, home).find((s) => s.id.startsWith('contract:') && s.id.includes('-deliver-'));
    expect(offer).toBeDefined();
    perform(g, home, offer!.id);
    const q = g.state.quests[0];
    expect(q.status).toBe('active');
    const target = world.sites.find((s) => s.id === q.target)!;
    g.teleport(target.tile);
    g.step(); // no route: nothing happens, but visiting via teleport does not count…
    expect(q.status).toBe('active');
    // …walking in does.
    const next = world.neighbours.slice(target.tile * 6, target.tile * 6 + 6).find((j) => j >= 0 && biomeDef(world.biome[j]).cost !== null)!;
    g.teleport(next);
    g.state.party.route = [target.tile];
    g.step();
    expect(q.status).toBe('done');
    g.teleport(home.tile);
    const gold = g.state.party.gold;
    perform(g, home, `claim:${q.id}`);
    expect(q.status).toBe('claimed');
    expect(g.state.party.gold).toBe(gold + q.reward);
  });

  it('camping passes time, eats rations and heals', () => {
    const g = newGame();
    g.teleport(world.neighbours[g.state.party.tile * 6]);
    g.state.party.members[0].health = 0.5;
    g.state.threats = [];
    const rations = g.state.party.rations;
    const t = g.state.time;
    g.makeCamp();
    expect(g.state.time).toBe(t + 8);
    expect(g.state.party.rations).toBeLessThan(rations);
    expect(g.state.party.members[0].health).toBeGreaterThan(0.5);
  });

  it('a band that sees the party hunts it down and forces an encounter', () => {
    const g = newGame();
    g.teleport(world.neighbours[g.state.party.tile * 6]);
    const p = g.state.party.tile;
    const near = g.visibleList.find((i) => hexDistance(world, i, p) === 3 && biomeDef(world.biome[i]).cost !== null && !world.siteAt.has(i));
    expect(near).toBeDefined();
    g.state.threats = [{ id: 'tx', kind: 'orcWarband', name: 'Orc war-band', tile: near!, home: null, members: ['orcWarrior', 'orcWarrior'], budget: 0, hunting: true }];
    g.passTime(24, false);
    expect(g.state.encounter?.threatId).toBe('tx');
    expect(g.encounterRequest()!.enemies.map((e) => e.templateId)).toEqual(['orcWarrior', 'orcWarrior']);
  });

  it('evading either ends the encounter or makes escape impossible', () => {
    const g = newGame();
    const camp = world.sites.find((s) => s.kind === 'orcCamp')!;
    g.state.encounter = siteEncounter(g.state, camp, ['goblin'], g.rng);
    g.state.encounter.evadeChance = 0.5;
    const ok = g.evade();
    if (ok) expect(g.state.encounter).toBeNull();
    else expect(g.state.encounter?.evadeChance).toBe(0);
  });

  it('rumours reveal a site on the map', () => {
    const g = newGame();
    const known = () => world.sites.filter((s) => g.siteKnown(s)).length;
    const before = known();
    g.rumour(g.state.party.tile);
    expect(known()).toBe(before + 1);
  });

  it('a total defeat ends the chronicle; a partial one routs the survivors', () => {
    const g = newGame();
    const camp = world.sites.find((s) => s.kind === 'orcCamp')!;
    g.state.encounter = siteEncounter(g.state, camp, ['orcWarrior'], g.rng);
    const [a, b, c] = g.state.party.members;
    g.resolve({
      result: 'defeat',
      rounds: 3,
      heroes: [
        { memberId: a.id, health: 0, psy: 0, fate: 'dead', injuries: [] },
        { memberId: b.id, health: 0.2, psy: 0.5, fate: 'unconscious', injuries: [] },
        { memberId: c.id, health: 0.4, psy: 0.5, fate: 'standing', injuries: [] },
      ],
      enemiesDefeated: [],
      summary: [],
    });
    expect(g.state.party.members).toHaveLength(2);
    expect(g.state.fallen).toHaveLength(1);
    expect(g.state.gameOver).toBe(false);
    g.state.encounter = siteEncounter(g.state, camp, ['orcWarrior'], g.rng);
    g.resolve({ result: 'defeat', rounds: 1, heroes: g.state.party.members.map((m) => ({ memberId: m.id, health: 0, psy: 0, fate: 'dead' as const, injuries: [] })), enemiesDefeated: [], summary: [] });
    expect(g.state.gameOver).toBe(true);
  });
});

describe('hostile sites', () => {
  it('a known camp next to the company can be scouted and attacked from outside; withdrawing stays put', () => {
    const g = newGame();
    const camp = world.sites.find((s) => s.kind === 'orcCamp')!;
    const next = world.neighbours.slice(camp.tile * 6, camp.tile * 6 + 6).find((j) => j >= 0 && biomeDef(world.biome[j]).cost !== null && !world.siteAt.has(j))!;
    g.teleport(next);
    (g.state.sites[camp.id] ??= {}).rumoured = true;
    expect(g.guardedNearby().map((s) => s.id)).toContain(camp.id);
    const ids = servicesAt(g, camp).map((s) => s.id);
    expect(ids).toEqual(expect.arrayContaining(['assault', 'scout']));
    perform(g, camp, 'assault');
    expect(g.state.encounter?.siteId).toBe(camp.id);
    expect(g.state.encounter?.evadeChance).toBe(1);
    expect(g.evade()).toBe(true);
    expect(g.state.party.tile).toBe(next);
  });

  it('walking into an uncleared camp raises its garrison; falling back returns the way you came', () => {
    const g = newGame();
    const camp = world.sites.find((s) => s.kind === 'orcCamp')!;
    const next = world.neighbours.slice(camp.tile * 6, camp.tile * 6 + 6).find((j) => j >= 0 && biomeDef(world.biome[j]).cost !== null && !world.siteAt.has(j))!;
    g.teleport(next);
    g.state.threats = [];
    g.state.party.route = [camp.tile];
    g.step();
    expect(g.state.encounter?.siteId).toBe(camp.id);
    g.state.encounter!.evadeChance = 1;
    g.evade();
    expect(g.state.party.tile).toBe(next);
  });
});

describe('prices (III Utrustning, in silver coins)', () => {
  it('rations and a bed at the inn cost what the rules list', () => {
    const g = newGame();
    const city = g.currentSite()!;
    const svc = servicesAt(g, city);
    expect(svc.find((s) => s.id === 'rations')!.cost).toBe(5 * 2); // skeppsskorpor, 2 sm a day
    expect(svc.find((s) => s.id === 'rest')!.cost).toBe(10 * g.state.party.members.length); // sovsal, 10 sm a day
  });

  it('converts gold from version-1 saves into silver', () => {
    const file = serialise(newGame().state);
    file.version = 1;
    file.state.party.gold = 150;
    const back = deserialise(JSON.stringify(file));
    expect(back.party.gold).toBe(1500);
    expect(back.version).toBe(2);
  });
});

describe('hunting and fishing', () => {
  const forestTile = () => {
    for (let i = 0; i < world.biome.length; i++) {
      if (biomeDef(world.biome[i]).id !== 'forest' || world.siteAt.has(i)) continue;
      if (world.neighbours.slice(i * 6, i * 6 + 6).every((j) => j >= 0 && biomeDef(world.biome[j]).id === 'forest')) return i;
    }
    throw new Error('no forest');
  };
  /** A game whose only member is the given sheet, standing in a forest at noon. */
  const soloHunter = (sheet: ReturnType<typeof presetById>) => {
    const custom = { id: sheet.id, sheet, weapons: [] };
    const g = OverworldGame.create({ seed: 4242, size: 'small', heroes: [sheet.id] }, { characters: defaultCharacterProvider([custom]), combat: createSimulatorCombatAdapter() }, world);
    g.teleport(forestTile());
    g.state.time = 4;
    g.state.threats = [];
    return g;
  };

  it('a trained hunter brings in far more than someone who only carries a bow', () => {
    const ranger = presetById('ranger');
    const archer = { ...ranger, id: 'custom-archer', skills: { ...ranger.skills } };
    delete archer.skills.track;
    delete archer.skills.survival;
    delete archer.skills.traps;
    const total = (sheet: typeof ranger) => {
      const g = soloHunter(sheet);
      let n = 0;
      for (let k = 0; k < 300; k++) n += rollHunt(g).rations;
      return n / 300;
    };
    const skilled = total(ranger);
    const untrained = total(archer);
    expect(untrained).toBeGreaterThan(0);
    expect(skilled).toBeGreaterThan(untrained * 3);
  });

  it('hunting takes hours, adds rations, and is not offered in town', () => {
    const g = soloHunter(presetById('ranger'));
    const t = g.state.time;
    const before = g.state.party.rations;
    const res = g.hunt()!;
    expect(g.state.time).toBeGreaterThanOrEqual(t + 4);
    expect(g.state.party.rations).toBeGreaterThanOrEqual(before + res.rations - 1); // minus what was eaten meanwhile
    expect(res.lines.some((l) => l.includes('Spåra'))).toBe(true);
    const town = newGame();
    expect(huntBlocked(town)).toMatch(/settlement/);
  });

  it('a party with no ranged weapon or snaring skill cannot hunt', () => {
    expect(huntBlocked(soloHunter(presetById('knight')))).toMatch(/Nobody/);
  });

  it('fishing needs water', () => {
    const g = soloHunter(presetById('knight'));
    expect(fishBlocked(g)).toMatch(/No river/);
    const river = world.riverFlow.findIndex((f, i) => f > 0 && !world.siteAt.has(i));
    g.teleport(river);
    expect(fishBlocked(g)).toBeNull();
    expect(g.fish()).not.toBeNull();
  });

  it('living off the land slows the march and feeds the company', () => {
    const g = soloHunter(presetById('ranger'));
    g.setForaging(true);
    g.setAutoCamp(false); // measure the march alone
    g.state.party.gold = 0; // and travel light, so the pack doesn't slow the lone hunter
    g.state.party.rations = 4;
    const start = g.state.party.tile;
    g.revealAround(start, 4);
    const dest = tilesInRadius(world, start, 3).find((i) => hexDistance(world, i, start) === 3 && g.plan(i))!;
    const plain = g.plan(dest)!.hours;
    g.setDestination(dest);
    const t = g.state.time;
    while (g.state.party.route.length && !g.state.encounter) g.step();
    // A quarter slower – a little more if the game they bring in weighs the hunter down (III 3376).
    if (!g.state.encounter) expect(g.state.time - t).toBeGreaterThanOrEqual(plain * 1.25 - 1e-9);
  });

  it('the builder exports Spåra, Överlevnad and Hantera fällor to the sheet', () => {
    expect(skillDef('track')?.sv).toBe('Spåra');
    expect(skillDef('survival')?.sv).toBe('Överlevnad');
    expect(skillDef('traps')?.sv).toBe('Hantera fällor');
  });
});

describe('automatic camps', () => {
  /** A company in open country at 21:00 after 8 hours on the move, with a long route ahead. */
  const nightfall = () => {
    const g = newGame();
    g.state.threats = [];
    const start = g.state.party.tile;
    g.revealAround(start, 12);
    const far = tilesInRadius(world, start, 10).filter((i) => hexDistance(world, i, start) >= 8 && !world.siteAt.has(i) && g.plan(i))[0];
    g.setDestination(far);
    g.state.time = 13; // 21:00
    g.state.party.hoursAwake = 8;
    return g;
  };

  it('stops for the night at nightfall, keeps the route, and marches on at dawn', () => {
    const g = nightfall();
    const route = [...g.state.party.route];
    const tile = g.state.party.tile;
    const r = g.step();
    if (g.state.encounter) return; // a night attack on the camp ends the march instead
    expect(r).toEqual({ moved: false, camped: true });
    expect(g.state.party.tile).toBe(tile);
    expect(g.state.party.route).toEqual(route);
    expect(g.timeOfDay().hour).toBe(6);
    expect(g.state.party.hoursAwake).toBe(0);
    expect(g.step().moved).toBe(true);
  });

  it('camps when worn out, even by day', () => {
    const g = nightfall();
    g.state.time = 4; // noon
    g.state.party.hoursAwake = 17;
    expect(g.campDue()).toBe(true);
    g.state.party.hoursAwake = 10;
    expect(g.campDue()).toBe(false);
  });

  it('marches on when turned off, at sea, or when the destination is close', () => {
    const g = nightfall();
    g.setAutoCamp(false);
    expect(g.campDue()).toBe(false);
    g.setAutoCamp(true);
    expect(g.campDue()).toBe(true);
    g.state.party.route = g.state.party.route.slice(0, 1);
    expect(g.campDue()).toBe(false);
  });
});

describe('night watch', () => {
  const camped = () => {
    const g = newGame();
    g.teleport(world.neighbours[g.state.party.tile * 6]);
    g.state.threats = [];
    g.state.time = 12; // 20:00
    return g;
  };

  it('splits the night into watches and shows what each costs in sleep and PSY', () => {
    const g = camped();
    const [a, b, c] = g.state.party.members;
    c.psy = 0.5;
    const hours = g.campHours(false);
    expect(hours).toBe(10); // until dawn
    const two = planWatch(g, [a.id, b.id], hours);
    expect(two.shifts).toBe(2);
    const ea = two.entries.find((e) => e.member.id === a.id)!;
    expect(ea.watchHours).toBe(5);
    expect(ea.restHours).toBe(5);
    expect(ea.shortOfSleep).toBe(true); // under the 6 hours of a night's sleep (HH 764)
    const ec = two.entries.find((e) => e.member.id === c.id)!;
    expect(ec.restHours).toBe(10);
    expect(ec.psyGain).toBe(Math.min(ec.psyMissing, 10)); // 1 PSY per hour of rest (III 218–223)
    const three = planWatch(g, [a.id, b.id, c.id], hours);
    expect(three.entries.every((e) => !e.shortOfSleep)).toBe(true);
  });

  it('the suggested watch spares a caster who needs PSY', () => {
    const g = camped();
    const caster = g.state.party.members.find((m) => g.sheetOf(m)!.magic)!;
    caster.psy = 0.3;
    expect(suggestWatch(g)).not.toContain(caster.id);
  });

  it('a watch spots raiders far more often than a sleeping camp', () => {
    const g = camped();
    const ranger = g.state.party.members.find((m) => m.characterId === 'ranger')!;
    const raiders = ['orcWarrior', 'orcWarrior', 'orcBrute'];
    const count = (watch: string[]) => {
      const plan = planWatch(g, watch, 10);
      let spotted = 0;
      let surprised = 0;
      for (let k = 0; k < 400; k++) {
        const r = checkRaid(g, plan, raiders);
        if (r.outcome === 'spotted') spotted++;
        if (r.outcome === 'surprised') surprised++;
      }
      return { spotted, surprised };
    };
    const watched = count([ranger.id]);
    const asleep = count([]);
    expect(asleep.spotted).toBe(0);
    expect(watched.spotted).toBeGreaterThan(200);
    expect(asleep.surprised).toBeGreaterThan(watched.surprised * 2);
  });

  it('a band reaching the camp is checked against the watch; a spotted raid lets the heroes lie in wait', () => {
    let defended = false;
    for (let attempt = 0; attempt < 30 && !defended; attempt++) {
      const g = camped();
      g.rng.s = 1000 + attempt;
      const p = g.state.party.tile;
      const next = world.neighbours.slice(p * 6, p * 6 + 6).find((j) => j >= 0 && biomeDef(world.biome[j]).cost !== null && !world.siteAt.has(j))!;
      g.state.threats = [{ id: 'tx', kind: 'orcWarband', name: 'Orc war-band', tile: next, home: null, members: ['orcWarrior', 'orcBrute'], budget: 0, hunting: true }];
      const ranger = g.state.party.members.find((m) => m.characterId === 'ranger')!;
      g.makeCamp(false, [ranger.id]);
      const e = g.state.encounter!;
      expect(e).toBeTruthy();
      expect(g.state.log.some((l) => l.text.includes('Smyga'))).toBe(true);
      expect(e.defended && e.ambush).toBeFalsy();
      if (e.defended) {
        defended = true;
        const req = g.encounterRequest()!;
        expect(req.heroesHidden).toBe(true);
        const fight = deps().combat.startInteractive(req);
        expect(fight.session.state.combatants.filter((c) => c.team === 0).every((c) => c.hidden)).toBe(true);
      }
    }
    expect(defended).toBe(true);
  });

  it('rest brings PSY back by the hour; the watcher regains less', () => {
    const g = camped();
    const [a, b] = g.state.party.members;
    a.psy = 0;
    b.psy = 0;
    g.makeCamp(false, [a.id]);
    if (g.state.encounter) return;
    expect(b.psy).toBeGreaterThan(a.psy);
    expect(g.state.party.watch).toEqual([a.id]);
  });
});

describe('experience (I 4477–4598)', () => {
  const ranger = () => {
    const g = newGame();
    return { g, m: g.state.party.members.find((x) => x.characterId === 'ranger')! };
  };

  it('costs follow the base cost times the multiplier table', () => {
    // Primary 2, profession 3, secondary 5 (I 1614); row = FV you have, column = the next FV (I 1640).
    expect(stepCost(2, 9)).toBe(2); // 9 → 10: ×1
    expect(stepCost(2, 14)).toBe(6); // 14 → 15: ×3
    expect(stepCost(3, 17)).toBe(12); // 17 → 18: ×4
    expect(stepCost(5, 10)).toBe(10); // 10 → 11: ×2
    const sheet = presetById('ranger');
    const track = skillInfo(sheet, 'track')!;
    expect(track).toMatchObject({ category: 'primary', fv: 14, costNext: 6 });
    // A skill the knight never learned: primary skills start at the base chance (I 1603).
    const knightTrack = skillInfo(presetById('knight'), 'track')!;
    expect(knightTrack.fv).toBe(2);
  });

  it('spells cost by school value (skolvärde)', () => {
    const pyro = presetById('pyromancer');
    // SKÖLD has school value 3 → base 2; S 12 → 13 is ×2.
    expect(skillInfo(pyro, 'spell:shield')).toMatchObject({ category: 'spell', base: 2, fv: 12, costNext: 4 });
    // ELD has school value 6 → base 4.
    expect(skillInfo(pyro, 'spell:fire')!.base).toBe(4);
  });

  it('secondary skills stop at their attribute', () => {
    const sheet = { ...presetById('ranger'), skills: { ...presetById('ranger').skills, survival: 12 } };
    sheet.attributes = { ...sheet.attributes, INT: 12 };
    const info = skillInfo(sheet, 'survival')!;
    expect(info.category).toBe('profession'); // Överlevnad is a ranger profession skill: no cap
    const knight = { ...presetById('knight'), skills: { ...presetById('knight').skills, survival: 11 } };
    const k = skillInfo(knight, 'survival')!;
    expect(k.category).toBe('secondary');
    expect(k.cap).toBe(knight.attributes.INT);
  });

  it('only the first success per skill after a sleep earns EP; a perfect roll gives 1T3+1', () => {
    const { g, m } = ranger();
    g.awardEp([{ memberId: m.id, skill: 'track', outcome: 'success' }]);
    expect(m.ep?.track).toBe(1);
    g.awardEp([{ memberId: m.id, skill: 'track', outcome: 'perfect' }]);
    expect(m.ep?.track).toBe(1); // not until slept
    g.awardEp([{ memberId: m.id, skill: 'longbow', outcome: 'failure' }]);
    expect(m.ep?.longbow).toBeUndefined();
    g.sleptAtInn();
    g.awardEp([{ memberId: m.id, skill: 'track', outcome: 'perfect' }]);
    expect(m.ep!.track).toBeGreaterThanOrEqual(3);
    expect(m.ep!.track).toBeLessThanOrEqual(5);
  });

  it('a night in camp lets skills earn again (6 hours; Elves 2)', () => {
    const { g, m } = ranger();
    g.teleport(world.neighbours[g.state.party.tile * 6]);
    g.state.threats = [];
    m.epUsed = ['track'];
    g.makeCamp(false, []);
    if (!g.state.encounter) expect(m.epUsed).toEqual([]);
  });

  it('fights hand out EP for the skills used successfully', () => {
    const g = newGame();
    const camp = world.sites.find((s) => s.kind === 'orcCamp')!;
    g.state.encounter = siteEncounter(g.state, camp, ['goblin', 'goblin'], g.rng);
    const o = g.autoResolve()!;
    expect(o.skillUses!.length).toBeGreaterThan(0);
    expect(o.skillUses!.every((u) => g.state.party.members.some((m) => m.id === u.memberId) || o.heroes.some((h) => h.memberId === u.memberId))).toBe(true);
    if (o.skillUses!.some((u) => u.outcome === 'success' || u.outcome === 'perfect')) expect(g.state.log.some((l) => l.text.startsWith('Experience –'))).toBe(true);
  }, 60000);

  it('a week of rest turns EP into FV, applied on top of the sheet', () => {
    const { g, m } = ranger();
    const city = g.currentSite()!;
    m.ep = { track: 6, longbow: 2 };
    const gold = g.state.party.gold;
    const rations = g.state.party.rations;
    const t = g.state.time;
    perform(g, city, 'train');
    expect(g.state.time).toBe(t + 168);
    expect(g.state.party.gold).toBeLessThan(gold);
    expect(g.state.party.rations).toBe(rations);
    expect(m.improved).toEqual({ track: 1 }); // 14 → 15 costs 6; longbow 15 → 16 costs 3×2 = 6 > 2
    expect(m.ep).toEqual({ longbow: 2 });
    expect(g.sheetOf(m)!.skills.track).toBe(15);
    expect(presetById('ranger').skills.track).toBe(14); // the builder's sheet is untouched
  });

  it('contracts give bonus points that can be placed on any skill', () => {
    const { g, m } = ranger();
    const home = g.currentSite()!;
    const offer = servicesAt(g, home).find((s) => s.id.startsWith('contract:') && s.id.includes('-deliver-'))!;
    perform(g, home, offer.id);
    g.state.quests[0].status = 'done';
    perform(g, home, `claim:${g.state.quests[0].id}`);
    expect(m.bonusEp).toBe(1);
    m.ep = { sneak: 3 };
    g.restWeek(10, { [m.id]: { sneak: 1 } }); // sneak 11 → 12: primary 2 × 2 = 4 EP
    expect(m.improved?.sneak).toBe(1);
    expect(m.bonusEp).toBe(0);
  });
});

describe('masters (I 4532–4561, KH 2791)', () => {
  const big = generateWorld(1234, 'large');

  it('are rare, qualified, and of the race of their land', () => {
    for (const w of [world, big]) {
      expect(w.masters.length).toBeGreaterThan(0);
      const settlements = w.sites.filter((s) => ['city', 'town', 'port', 'dwarfHold', 'elvenHaven'].includes(s.kind)).length;
      expect(w.masters.length).toBeLessThan(settlements);
      for (const m of w.masters) {
        expect(m.INT).toBeGreaterThanOrEqual(13);
        for (const s of m.skills) expect(s.fv).toBeGreaterThanOrEqual(17);
        const site = w.sites.find((s) => s.id === m.siteId)!;
        expect(site.hostile).toBe(false);
        if (site.kind === 'dwarfHold') expect(m.race).toBe('dwarf');
        if (site.kind === 'elvenHaven') expect(m.race).toBe('elf');
        // Magic masters only in the wizards' towers.
        expect(m.magic).toBe(site.kind === 'wizardTower');
      }
      expect(w.masters.filter((m) => m.magic).length).toBeLessThanOrEqual(w.sites.filter((s) => s.kind === 'wizardTower').length);
      for (const a of w.sites.filter((s) => s.kind === 'academy')) {
        expect(['hills', 'mountains']).toContain(biomeDef(w.biome[a.tile]).id);
        expect(w.sites.filter((s) => s !== a).every((s) => hexDistance(w, s.tile, a.tile) >= 8)).toBe(true);
      }
    }
  });

  it('a master teaches only a student more than 3 below; training stops at the attribute', () => {
    const master: Master = { id: 'mx', name: 'Test', race: 'human', title: 'Sword master', siteId: 'city-1', INT: 15, KAR: 10, magic: false, academy: false, skills: [], lore: '' };
    const knight = presetById('knight'); // longsword 15
    expect(lesson(master, knight, 'longsword', 18, false).reason).toMatch(/not more than 3/);
    expect(lesson(master, knight, 'longsword', 19, false).reason).toBeNull();
    // A new secondary skill can be taught from FV 0.
    const surv = lesson(master, knight, 'survival', 18, false);
    expect(surv.reason).toBeNull();
    expect(surv.newSkill).toBe(true);
    // The weekly roll is the attribute, +1 per master FV over 18, +5 alone.
    expect(lesson(master, knight, 'longsword', 20, true).cl).toBe(knight.attributes.STY + 2 + 5);
    const capped = { ...knight, skills: { ...knight.skills, longsword: knight.attributes.STY } };
    expect(lesson(master, capped, 'longsword', 22, false).reason).toMatch(/above STY/);
  });

  it('spells need the school value; only casters learn magic', () => {
    const wizard: Master = { id: 'mw', name: 'W', race: 'human', title: 'Wizard', siteId: 'x', INT: 17, KAR: 10, magic: true, academy: false, skills: [], lore: '' };
    const pyro = presetById('pyromancer'); // elemental 16
    expect(lesson(wizard, pyro, 'spell:freeze', 20, false).reason).toBeNull(); // FÖRFRYSA needs 15
    const weak = { ...pyro, magic: { ...pyro.magic!, schools: { elemental: 12 } } };
    expect(lesson(wizard, weak, 'spell:rockSwarm', 20, false).reason).toMatch(/Needs Elementarmagi 16 \(has 12\)/);
    expect(lesson(wizard, presetById('knight'), 'spell:fire', 20, false).reason).toMatch(/gift of magic/);
  });

  it('fees follow the rules: 150 sm a week, magic 300, ×1.5 other race, ×3 alone; academies by KAR', () => {
    const m = (o: Partial<Master>): Master => ({ id: 'm', name: 'M', race: 'human', title: '', siteId: 'x', INT: 15, KAR: 10, magic: false, academy: false, skills: [], lore: '', ...o });
    const human = presetById('knight');
    expect(weeklyFee(m({}), human, false)).toBe(150);
    expect(weeklyFee(m({ race: 'dwarf' }), human, false)).toBe(225);
    expect(weeklyFee(m({}), human, true)).toBe(450);
    expect(weeklyFee(m({ magic: true }), human, false)).toBe(300);
    expect(weeklyFee(m({ academy: true }), { ...human, attributes: { ...human.attributes, KAR: 15 } }, false)).toBe(170); // −15 %
  });

  it('training takes weeks, costs money and raises the skill – never above the attribute', () => {
    const g = newGame();
    const city = g.currentSite()!;
    const m = g.state.party.members.find((x) => x.characterId === 'ranger')!;
    const master: Master = { id: 'mt', name: 'Teacher', race: 'human', title: 'Ranger', siteId: city.id, INT: 16, KAR: 12, magic: false, academy: false, skills: [{ key: 'sneak', fv: 22 }, { key: 'track', fv: 22 }], lore: '' };
    g.world.masters.push(master);
    g.state.party.gold = 100000;
    const t = g.state.time;
    const weeks = g.trainWithMaster({ masterId: 'mt', lessons: [{ memberId: m.id, key: 'sneak' }], weeks: 8 });
    expect(weeks).toBe(8);
    expect(g.state.time).toBe(t + 8 * 168);
    expect(g.state.party.gold).toBe(100000 - 8 * (450 + BOARD * g.state.party.members.length));
    // SMI 15 + 4 (master 22) + 5 (alone) → CL 24: two EP a week; Smyga 11 → 12 → … costs 4, 4, 4, 6.
    const sneak = g.sheetOf(m)!.skills.sneak;
    expect(sneak).toBeGreaterThan(11);
    expect(sneak).toBeLessThanOrEqual(presetById('ranger').attributes.SMI);
    // Spåra 14 is already above INT 12: training can't raise it (I 4495).
    expect(lesson(master, g.sheetOf(m)!, 'track', 22, true).reason).toMatch(/above INT 12/);
    g.world.masters.pop();
  });

  it('training stops when the money runs out', () => {
    const g = newGame();
    const city = g.currentSite()!;
    const m = g.state.party.members[0];
    g.world.masters.push({ id: 'mp', name: 'P', race: 'human', title: '', siteId: city.id, INT: 16, KAR: 12, magic: false, academy: false, skills: [{ key: 'spotDanger', fv: 22 }], lore: '' });
    g.state.party.gold = 1000;
    expect(g.trainWithMaster({ masterId: 'mp', lessons: [{ memberId: m.id, key: 'spotDanger' }], weeks: 8 })).toBe(1);
    g.world.masters.pop();
  });

  it('taverns can point the way to an unknown master', () => {
    const g = OverworldGame.create({ seed: 1234, size: 'large', heroes: ['knight'] }, deps(), big);
    const city = g.currentSite()!;
    const unknown = () => big.masters.filter((m) => !g.siteKnown(big.sites.find((s) => s.id === m.siteId)!)).length;
    const before = unknown();
    perform(g, city, 'askMasters');
    expect(unknown()).toBe(before - 1);
  });
});

describe('rest a week and train – the service tells whether a raise is ready', () => {
  it('says nobody is ready, then names the raise once there is enough EP', () => {
    const g = newGame();
    const city = g.currentSite()!;
    const train = () => servicesAt(g, city).find((s) => s.id === 'train')!;
    expect(train().detail).toMatch(/Nobody has enough experience/);
    g.state.party.members.find((m) => m.characterId === 'ranger')!.ep = { track: 6 };
    expect(train().label).toMatch(/ready to improve/);
    expect(train().detail).toMatch(/Ranger: Spåra 14 → 15/);
  });
});

describe('companions for hire', () => {
  const big = generateWorld(1234, 'large');
  const game = () => OverworldGame.create({ seed: 1234, size: 'large', heroes: ['knight'] }, deps(), big);

  it('every generated companion is a valid character the simulator can fight with', () => {
    const r = new Rng(5);
    for (const race of ['human', 'elf', 'dwarf', 'halfling', 'halfelf', 'halforc', 'duck'] as const)
      for (const trade of ['warrior', 'soldier', 'barbarian', 'ranger', 'thief', 'mariner', 'knight', 'swashbuckler', 'bountyHunter', 'healer', 'bard', 'wizard']) {
        const c = makeCompanion(`t-${race}-${trade}`, race, trade, 2, r);
        expect(() => createCombatant(c, 'x', 0, 'ai', { x: 0, y: 0 })).not.toThrow();
      }
    const a = makeCompanion('a', 'dwarf', 'warrior', 2, r);
    const b = makeCompanion('b', 'human', 'ranger', 2, r);
    const ctx = simulate([{ sheet: a, team: 0, controller: 'ai' }, { sheet: b, team: 1, controller: 'ai' }], 3);
    expect(ctx.state.over).toBe(true);
  }, 60000);

  it('are of the local people: dwarves in the holds, elves in the havens, many races in the cities', () => {
    const g = game();
    const races = (kind: string) =>
      big.sites
        .filter((s) => s.kind === kind)
        .flatMap((s) => [0, 1, 2, 3].flatMap((w) => ((g.state.time = w * 168), localCompanions(g, s))))
        .map((c) => c.race);
    const holds = races('dwarfHold');
    expect(holds.filter((r) => r === 'dwarf').length).toBeGreaterThan(holds.length * 0.7);
    const havens = races('elvenHaven');
    expect(havens.every((r) => r === 'elf' || r === 'halfelf')).toBe(true);
    expect(new Set(races('city')).size).toBeGreaterThanOrEqual(4);
  });

  it('presets are not for hire; hired companions are kept in the save', () => {
    const g = game();
    const city = g.currentSite()!;
    const offers = servicesAt(g, city).filter((s) => s.id.startsWith('hire:'));
    expect(offers.length).toBeGreaterThan(0);
    expect(offers.every((s) => s.id.startsWith('hire:local-'))).toBe(true);
    g.state.party.gold = 10000;
    perform(g, city, offers[0].id);
    const hired = g.state.party.members[1];
    expect(hired.characterId).toBe(offers[0].id.slice(5));
    expect(servicesAt(g, city).some((s) => s.id === offers[0].id)).toBe(false);
    const back = deserialise(JSON.stringify(serialise(g.state)));
    const g2 = new OverworldGame(big, back, deps());
    expect(g2.sheetOf(g2.state.party.members[1])?.name).toBe(hired.name);
  });
});

describe('loot, gear, burden and animals', () => {
  const winWith = (g: OverworldGame, enemies: string[]) => {
    const camp = world.sites.find((s) => s.kind === 'orcCamp')!;
    g.state.encounter = siteEncounter(g.state, camp, enemies, g.rng);
    g.resolve({ result: 'victory', rounds: 3, heroes: g.state.party.members.map((m) => ({ memberId: m.id, health: m.health, psy: m.psy, fate: 'standing' as const, injuries: [] })), enemiesDefeated: enemies, summary: [] });
  };

  it('defeated leaders leave their gear; body armour keeps the size of its owner', () => {
    let found = false;
    for (let k = 0; k < 10 && !found; k++) {
      const g = newGame();
      g.rng.s = 100 + k;
      winWith(g, ['orcChieftain']);
      const inv = g.state.inventory ?? [];
      const hauberk = inv.find((i) => i.def === 'chain-hauberk');
      if (hauberk) {
        found = true;
        expect(hauberk.size).toBe(ENEMIES.orcChieftain.sheet().attributes.STO);
        expect(inv.some((i) => i.def === 'bastardSword')).toBe(true);
      }
    }
    expect(found).toBe(true);
  });

  it('armour fits only its size (±2 STO); equipping swaps the old piece into the pack', () => {
    const g = newGame();
    const knight = g.state.party.members.find((m) => m.characterId === 'knight')!;
    const sto = g.sheetOf(knight)!.attributes.STO;
    g.state.inventory = [
      { uid: 'big', kind: 'armour', def: 'chain-hauberk', size: sto + 5 },
      { uid: 'ok', kind: 'armour', def: 'chain-hauberk', size: sto + 1 },
      { uid: 'axe', kind: 'weapon', def: 'battleAxe' },
    ];
    expect(g.equipItem(knight.id, 'big')).toBe(false);
    expect(g.equipItem(knight.id, 'ok')).toBe(true);
    expect(g.sheetOf(knight)!.equipment.armour).toContain('chain-hauberk');
    expect(g.sheetOf(knight)!.equipment.armour).not.toContain('plate-complete');
    expect(g.state.inventory!.some((i) => i.def === 'plate-complete')).toBe(true);
    expect(g.equipItem(knight.id, 'axe')).toBe(true);
    const gear = g.sheetOf(knight)!.equipment;
    const key = Object.keys(gear.items).find((k) => gear.items[k].def === 'battleAxe')!;
    expect(gear.loadouts.some((l) => l.main === key)).toBe(true);
    // The fight uses the new gear.
    g.state.encounter = siteEncounter(g.state, world.sites.find((s) => s.kind === 'orcCamp')!, ['goblin'], g.rng);
    expect(g.encounterRequest()!.heroes.find((h) => h.memberId === knight.id)!.sheet.equipment.armour).toContain('chain-hauberk');
    g.state.encounter = null; // gear can't be changed in the middle of a fight
    g.unequipItem(knight.id, { itemKey: key });
    expect(Object.values(g.sheetOf(knight)!.equipment.items).some((i) => i.def === 'battleAxe')).toBe(false);
  });

  it('a heavy pack slows the march (III 3376); far too heavy and the company cannot move', () => {
    const g = newGame();
    // The knight in full plate (31 kg worn, STY 16) is already loaded: a plate knight walks slower.
    const start = burden(g).factor!;
    expect(start).toBeGreaterThanOrEqual(1);
    g.state.inventory = Array.from({ length: 12 }, (_, k) => ({ uid: `p${k}`, kind: 'armour' as const, def: 'plate-complete', size: 13 }));
    const heavy = burden(g);
    expect(heavy.factor === null || heavy.factor > start).toBe(true);
    g.state.inventory = Array.from({ length: 40 }, (_, k) => ({ uid: `q${k}`, kind: 'armour' as const, def: 'plate-complete', size: 13 }));
    expect(burden(g).factor).toBeNull();
    g.teleport(world.neighbours[g.state.party.tile * 6]);
    g.state.party.route = [world.neighbours[g.state.party.tile * 6]];
    expect(g.step().stopped).toBe('over-burdened');
  });

  it('pack animals carry the load; a fully mounted company rides a fifth faster on open ground', () => {
    const g = newGame();
    g.state.party.gold = 100000;
    g.state.inventory = Array.from({ length: 3 }, (_, k) => ({ uid: `m${k}`, kind: 'armour' as const, def: 'chain-hauberk', size: 13 }));
    const before = burden(g).members.reduce((s, m) => s + m.pack, 0);
    g.buyAnimal('mule');
    expect(burden(g).members.reduce((s, m) => s + m.pack, 0)).toBeLessThan(before);
    expect(mounted(g)).toBe(false);
    for (let k = 0; k < 3; k++) g.buyAnimal('ridingHorse');
    expect(mounted(g)).toBe(true);
    const grass = world.biome.findIndex((b) => biomeDef(b).id === 'grassland');
    expect(ridingFactor(g, grass, false)).toBeCloseTo(0.8);
    expect(ANIMALS.ridingHorse.price).toBe(3060); // 3 000 + saddle 40 + tack 20
    expect(g.stabling(1)).toBe(ANIMALS.mule.stable + 3 * ANIMALS.ridingHorse.stable);
  });

  it('small folk need ponies to ride', () => {
    const g = OverworldGame.create({ seed: 4242, size: 'small', heroes: ['knight'] }, deps(), world);
    g.state.party.gold = 100000;
    g.hireCompanion(makeCompanion('local-test-dwarf', 'dwarf', 'warrior', 1, new Rng(3)));
    g.buyAnimal('ridingHorse');
    g.buyAnimal('ridingHorse');
    expect(mounted(g)).toBe(false);
    g.buyAnimal('pony');
    expect(mounted(g)).toBe(true);
  });

  it('loot sells for half its price at a town market; gear survives a save', () => {
    const g = newGame();
    g.state.inventory = [{ uid: 's1', kind: 'weapon', def: 'bastardSword' }];
    const gold = g.state.party.gold;
    g.sellItem('s1');
    expect(g.state.party.gold).toBe(gold + 1250); // 2 500 / 2
    const knight = g.state.party.members.find((m) => m.characterId === 'knight')!;
    g.state.inventory = [{ uid: 'h', kind: 'armour', def: 'chain-hauberk', size: g.sheetOf(knight)!.attributes.STO }];
    g.equipItem(knight.id, 'h');
    g.state.party.gold = 10000;
    g.buyAnimal('mule');
    const back = deserialise(JSON.stringify(serialise(g.state)));
    const g2 = new OverworldGame(world, back, deps());
    expect(g2.sheetOf(g2.state.party.members.find((m) => m.characterId === 'knight')!)!.equipment.armour).toContain('chain-hauberk');
    expect(g2.state.animals).toHaveLength(1);
  });
});

describe('smiths and quality (I ≈3240–3260, TL 4786, III ≈3065)', () => {
  it('quality variants follow the rules', () => {
    const base = itemDef('broadsword');
    const grand = itemDef('broadsword~grand');
    expect(grand.kp).toBe(addToDice(base.kp, 1)); // damage +1
    expect(grand.bv).toBe(base.bv! + 4);
    expect(itemDef('broadsword~master').bv).toBe(base.bv! + 2);
    expect(itemDef('broadsword~fine').quality?.cl).toBe(1);
    expect(itemDef('warHammer~mithril').kp).toBe(itemDef('warHammer').kp); // blunt: no damage bonus from mithril
    expect(itemDef('battleAxe~mithril').weight).toBe(itemDef('battleAxe').weight / 2);
    const h = armourDef('chain-hauberk');
    expect(armourDef('chain-hauberk~grand').absKP).toBe(h.absKP + 1);
    expect(listPrice('weapon', 'broadsword~grand')).toBe(10 * listPrice('weapon', 'broadsword'));
    expect(listPrice('armour', 'chain-hauberk~mithril')).toBe(20 * listPrice('armour', 'chain-hauberk'));
    expect(addToDice('2T4', 1)).toBe('2T4+1');
  });

  it('a quality weapon uses the base weapon skill, adds its CL in a fight, and earns EP in the base skill', () => {
    const knight = presetById('knight');
    expect(weaponFV(knight, 'longsword~fine')).toBe(knight.skills.longsword);
    const fine = { ...knight, equipment: { ...knight.equipment, items: { ...knight.equipment.items, sword: { def: 'longsword~superb' } } } };
    const ctx = simulate([{ sheet: fine, team: 0, controller: 'ai' }, { sheet: presetById('barbarian'), team: 1, controller: 'ai' }], 11);
    expect(ctx.state.log.some((l) => l.text.includes('extremt god kvalitet (+2) +2'))).toBe(true);
    const uses = ctx.state.skillUses.filter((u) => u.id === 'c0').map((u) => u.skill);
    expect(uses).toContain('longsword');
    expect(uses.some((s) => s.includes('~'))).toBe(false);
  }, 60000);

  it('every city has a weaponsmith and an armourer; mithril only from dwarven eminent masters', () => {
    const big = generateWorld(1234, 'large');
    for (const c of big.sites.filter((s) => s.kind === 'city')) {
      const here = big.smiths.filter((s) => s.siteId === c.id);
      expect(here.map((s) => s.craft).sort()).toEqual(['armour', 'weapons']);
    }
    for (const s of big.smiths) if (s.mithril) expect(s.race === 'dwarf' && s.tier === 'grand').toBe(true);
    expect(big.smiths.filter((s) => s.tier === 'grand').length).toBeLessThan(big.smiths.length / 3);
  });

  it('buying: standard at once, master work takes a week; body armour is made to measure', () => {
    const g = newGame();
    const city = g.currentSite()!;
    const smith: Smith = { id: 'sx', siteId: city.id, name: 'Smith', race: 'human', craft: 'armour', tier: 'grand', mithril: false, style: 'men', title: 'Eminent master armourer' };
    const wsmith: Smith = { ...smith, id: 'sw', craft: 'weapons' };
    g.world.smiths.push(smith, wsmith);
    g.state.party.gold = 100000;
    const knight = g.state.party.members.find((m) => m.characterId === 'knight')!;
    const t = g.state.time;
    expect(g.buyFromSmith('sx', 'armour', 'chain-hauberk', 'grand', knight.id, true)).toBe(true);
    expect(g.state.time).toBe(t + 14 * 24);
    expect(g.sheetOf(knight)!.equipment.armour).toContain('chain-hauberk~grand');
    const t2 = g.state.time;
    const gold = g.state.party.gold;
    g.buyFromSmith('sw', 'weapon', 'dagger', null, knight.id, false);
    expect(g.state.time).toBe(t2);
    expect(g.state.party.gold).toBe(gold - listPrice('weapon', 'dagger'));
    expect(g.state.inventory!.some((i) => i.def === 'dagger')).toBe(true);
    expect(stock(g, smith).some((w) => w.def === 'plate-complete')).toBe(true); // a city armourer makes full plate
    g.world.smiths.splice(-2, 2);
  });
});

describe('armour preview at the armourer', () => {
  it('armourSwap replaces overlapping pieces, and burden() can weigh a what-if', () => {
    const g = newGame();
    const ranger = g.state.party.members.find((m) => m.characterId === 'ranger')!;
    const worn = g.sheetOf(ranger)!.equipment.armour;
    const body = worn.find((a) => armourDef(a).covers.includes('chest'));
    const { gear, replaces } = armourSwap(g, ranger, 'plate-complete');
    expect(replaces).toContain(body);
    expect(gear.armour).toContain('plate-complete');
    const before = burden(g).members.find((x) => x.member.id === ranger.id)!;
    const after = burden(g, { memberId: ranger.id, gear, extraPackKg: 0 }).members.find((x) => x.member.id === ranger.id)!;
    expect(after.own).toBeGreaterThan(before.own);
    expect(g.sheetOf(ranger)!.equipment.armour).toEqual(worn); // nothing changed for real
  });
});

describe('armour layering (KH ≈3940–3965)', () => {
  it('pieces of different type codes stack; same type, complete and eastern armour replace', () => {
    // padded (I) shirt under a chain (II) hauberk under a plate (III) cuirass
    expect(displacedBy(['padded-mailShirt', 'chain-hauberk'], 'plate-harness')).toEqual([]);
    expect(displacedBy(['chain-hauberk'], 'reinforcedChain-mailShirt')).toEqual(['chain-hauberk']);
    expect(displacedBy(['hardLeather-complete'], 'leather-arms')).toEqual(['hardLeather-complete']);
    expect(displacedBy(['padded-mailShirt', 'greatHelm'], 'plate-complete')).toEqual(['padded-mailShirt']);
    expect(displacedBy(['chain-arms'], 'kote')).toEqual(['chain-arms']);
    const a = ['padded-mailShirt', 'chain-hauberk', 'plate-harness'];
    expect(absAt(a, 'chest')).toEqual({ kp: 3 + 5 + 8, sp: 5 });
    expect(layeringCostsAction(a)).toBe(true);
    expect(layeringCostsAction(['padded-mailShirt', 'chain-hauberk'])).toBe(false);
  });

  it('equipping a layer keeps the other layers on', () => {
    const g = newGame();
    const m = g.state.party.members[0];
    m.gear = { ...g.sheetOf(m)!.equipment, armour: ['chain-hauberk'] };
    const it = { uid: 'x1', kind: 'armour' as const, def: 'padded-mailShirt', size: g.sheetOf(m)!.attributes.STO };
    (g.state.inventory ??= []).push(it);
    expect(g.equipItem(m.id, 'x1')).not.toBe(false);
    expect(g.sheetOf(m)!.equipment.armour.sort()).toEqual(['chain-hauberk', 'padded-mailShirt']);
  });
});
