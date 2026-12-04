# The Wide Lands – the overworld

A persistent, procedurally generated fantasy world in which a company of heroes travels, explores through the fog of
war, visits settlements and fights encounters in the existing combat simulator. It is the third section on the front
page, next to character creation and the combat simulator.

## Layout

All code lives under `src/overworld/`:

| Folder | Contents |
| --- | --- |
| `world/` | Types (`types.ts`), hex geometry (`hex.ts`, the same odd-r pointy-top layout as `engine/grid.ts`), biomes, seeded RNG |
| `generation/` | World generation: noise, terrain and rivers, realms, sites, roads, named regions, culture-specific names |
| `simulation/` | The overworld game (`game.ts`): movement and routes, fog of war, time and weather, roaming bands, encounters, settlement services and contracts |
| `persistence/` | Save, load, export and import of the play state |
| `rendering/` | Canvas renderer: camera, painted ground, LOD chunks, features, sprites, fog, atmosphere |
| `ui/` | React components: `OverworldScreen` and its panels and dialogs, plus `overworld.css` |
| `adapters/` | Integration with the existing code: characters, combat, and the enemy roster |

`src/overworld/index.ts` re-exports the public pieces. Everything outside `rendering/` and `ui/` is plain TypeScript
with no DOM, so it runs in Node and is covered by `tests/overworld.test.ts`.

## Two kinds of data

- **`WorldData`** is everything generated from the seed: terrain, rivers, realms, sites, roads and region names. It is
  never saved. The same seed and size always produce the same world.
- **`WorldState`** is everything that changes in play: explored tiles, the party (position, members, health, money,
  rations, herbs, ship), cleared and looted sites, roaming bands, contracts, time, the play RNG, a pending encounter,
  the log, the fallen and the camera. This is what gets saved.

A save is therefore small. The explored bitmap is packed into base64, about 8 KB for the large world.

## World generation (`generation/`)

1. **Terrain.** Continents from warped ellipses plus fractal noise. Mountain ranges come from ridged noise inside a
   slow "tectonic" mask, and archipelagos from high-frequency bumps in some stretches of sea. Sea level is set by
   percentile, so every world is about 46% land. Hills, mountains and peaks are also set by percentile of land
   height.
2. **Climate.** The north is cold and the south hot and dry. Moisture comes from noise and from distance to the sea
   and to rivers.
3. **Drainage.** A priority flood over a slightly perturbed surface, so every river reaches the sea and meanders.
   Lakes form in basins. Flow accumulation decides minor and great rivers.
4. **Biomes.** Ocean, coastal sea, lake, strand, grassland, steppe, forest, taiga, marsh, hills, mountains, peaks,
   tundra, ice, desert and badlands.
5. **Realms.** Men (several kingdoms), Elves, Dwarves and Orcs. Capitals are placed by culture (Elves in deep forest,
   Dwarves among mountains, Orcs in the east), then territory grows by a Dijkstra search with culture-specific
   costs. Unclaimed land stays wild.
6. **Regional identity.** Forests in Elven realms become elder woods, forests near the Orc lands become dark woods,
   and the heart of an Orc realm becomes a blighted ash waste.
7. **Sites.** Each realm gets a capital (a city, an Elven haven, a Dwarf-hold or an Orc stronghold). Then come towns,
   villages, Elven refuges, mines, border outposts and Orc camps. The wilds get ruins, barrows, wizard towers,
   outlaw camps and more Orc camps. Islands get a fishing village or a ruin. Coastal settlements become ports, and
   ferries cross narrow straits to islands.
8. **Roads.** A* routes along a minimum spanning tree inside each realm, plus trade roads between neighbouring
   capitals. Bridges are placed where roads cross great rivers, and fords elsewhere along them.
9. **Names.** Syllable generators per tongue (Elvish, Dwarvish, Mannish, Orkish and an old tongue for ruins).
   Generated names that match well-known published place names are rejected and re-rolled, so each world is
   original.

Generating the large world (256 × 192 hexes) takes about 0.6 s, and the first map paint about 0.5 s more.

## Fog of war and sight (`simulation/visibility.ts`, `rendering/fog.ts`)

- **Unexplored** ground is blank parchment: no terrain, sites or bands are drawn there. A site only appears early
  if a rumour, a wizard or the start of the game has revealed it, and then only as a faint dashed sketch.
- **Explored but out of sight** ground is remembered: terrain and sites stay visible under a sepia wash, but roaming
  bands are not shown.
- **In sight** ground is clear. The base sight radius is 3 hexes, with these adjustments:
  - +1 with a scout in the party (ranger, thief, assassin, ninja, bounty hunter, or Upptäcka fara 14+)
  - +1 with an Elf, and Elves also see through forest canopy
  - +1 at sea
  - +1 on hills, +2 on mountains
  - −1 inside a forest
  - −1 at dusk and −2 at night, unless a Dwarf is along (dark vision)
  - −1 in heavy mist, snow, storm or dust

  Forests, hills and mountains taller than where the party stands block the line of sight.
- The fog mask samples each hex through the same domain warp as the painted ground, so the edge of the known world
  follows the land rather than hex outlines. The blur only softens edges towards explored ground, so nothing
  unexplored ever shows through.

## Zoom and rendering (`rendering/`)

- **Camera.** Zoom is smooth, anchored to the cursor and eased in log space. It responds to the mouse wheel,
  ctrl+wheel or trackpad pinch, two-finger pinch on touch screens, the +/− keys and buttons, and the
  Realm / Region / Party presets. Two-finger trackpad scrolling pans.
- **Level of detail.**
  - LOD 0 is the whole world painted once at 4 px per hex. It serves the strategic view and the minimap, and sits
    under everything else.
  - LOD 1 is 20 × 20-hex chunks at 12 px per hex, for the regional view.
  - LOD 2 is 10 × 10-hex chunks at 56 px per hex with full illustrations, for the tactical view.

  Chunks are painted on demand, nearest first, within a per-frame time budget, and kept in an LRU cache. Painted
  layers survive switching to another section of the app.
- **Ground.** Painted pixel by pixel through a domain warp, so biome edges and coasts are organic. It has hill-shading
  lit from the north-west, sea colour by depth, grain, and inked coastlines.
- **Features.** Deciduous, elder, dark and pine trees, mountains with lit and shadow sides and snow, hills, dunes,
  mesas, reeds, ash cracks and waves. Rivers are drawn as curves whose width follows their flow, along with roads,
  bridges, fords and realm borders.
- **Semantic zoom.**
  - Strategic: realm names, the political colour wash, capitals and great regions.
  - Regional: towns, holds, camps and named forests and ranges.
  - Tactical: every site and name, the hex grid, small figures for the party, and route markers.
- **Atmosphere.** The time of day sets the light: warm dawns and dusks, and blue nights with a pool of firelight
  around the company. On top of that come drifting cloud shadows, weather (rain, snow, mist, dust storms, falling ash
  over the blighted lands) and a vignette. All art is procedural, with no image assets.

## Travel and play (`simulation/`)

- **Moving.**
  - Click a hex to plan a route (shown with its time and camp markers) and double-click to travel.
  - Shift-click adds a waypoint.
  - The keys Q E A D Z C step one hex, R makes camp, H finds the company, and Space goes or halts.
  - Routes run only over explored ground. The destination may be an unexplored hex at the edge.
- **Time.** Each step costs hours by terrain: roads halve the cost, wading a great river costs +4 h away from fords
  and bridges, and Elves cross elder woods quickly. Weariness after 16 hours on the move slows travel.
  - Each hero eats one ration a day. Going hungry hurts.
  - Making camp (8 h) heals a little and restores PSY.
  - **Night watch** (`simulation/camp.ts`). Making camp opens a dialog where you choose who keeps watch; the
    roster is remembered and used for automatic camps too. The table shows each hero's Upptäcka fara, health and
    PSY, and what the choice costs them.
    - The night is split into up to three watches, with two watchers each when there are more than three. A camp
      made in the evening lasts until dawn; one made by day lasts 8 hours.
    - PSY comes back 1 point per hour of rest, but only 1 per 3 hours on watch (III 218–223). Healing follows the
      hours slept. Under 6 hours of sleep (HH 764; 4 for Elves, TL ≈200) leaves the company tired sooner the next
      day.
    - **Suggest a watch** picks the sharpest eyes among those who can spare the sleep, sparing the wounded and
      casters low on PSY. It uses enough watches that everyone still sleeps 6 hours.
    - **Raids.** The night passes hour by hour, so a band that finds the camp, or a night attack, strikes at a real
      hour in the dark.
      1. The raiders sneak in with the Smyga of their clumsiest member. Metal armour halves it (III 2971–2974), and
         darkness gives +5 (house rule).
      2. The watcher on duty rolls Upptäcka fara (I 2680), minus the raiders' margin of success. The great helm's
         −5 doesn't apply in camp.
      3. If the watch sees them, the company lies in wait: the heroes start the fight hidden and slipping away is
         70% (90% on a perfect roll).
      4. If the watch misses them, the sleepers roll at half their Upptäcka fara, as the monster tables give for
         sleepers (II ≈2633). If one wakes, it's a plain fight; if no one does, it's an ambush and the raiders start
         hidden.
  - **Automatic camps** (on by default, a checkbox under the march buttons). On a route, the company stops at
    nightfall (from 20:00, after at least 6 hours on the move) or when worn out (16 hours), camps until dawn
    (at least 8 hours), and then carries on along the route. It doesn't camp at sea, where the crew sails on, or
    when the destination is under 3 hours away. A night attack on the camp ends the march.
- **Hunting and fishing** (`simulation/foraging.ts`). These let the company stretch its rations or survive
  without them.
  - **Hunt** (about 4 h, not in settlements or at sea). Each hunter rolls **Spåra** to find game, with the modifiers
    from the Spåra tables (I ≈2562–2610): ground and vegetation per biome, rain −2, snowfall −5, and a house-rule
    −5 at night. Spåra is a primary skill, so everyone has at least the base chance from INT (I 1586–1603). That is
    why a fighter who only carries a bow seldom finds anything. A fumble means a false trail for 1T6 extra hours.
  - **Bringing the game down** uses the hunter's best ranged weapon (with ammunition). Without one, snares:
    **Hantera fällor** (I 3177) or **Överlevnad** (I 4447). Anyone with Överlevnad also gathers plants. Characters
    with no ranged weapon and neither skill can't hunt.
  - **How much you get** is shot game 1T4+2 rations or snared game 1T3, scaled by how much game the land holds
    (house rule). Perfect rolls give more.
  - **Fish** (3 h, by a river, lake or shore, or from the ship). This is a house rule, since the rules have no
    fishing skill. It rolls Överlevnad, or BC(INT) without it, with +2/+3 for good water. A catch is 1T3 rations.
  - **Live off the land** is an option on the march: travel is a quarter slower and the hunters roll every
    8 hours.
  - The builder now exports Spåra, Överlevnad and Hantera fällor to the sheet (`track`, `survival`, `traps`).
    Överlevnad and Hantera fällor are Utbygdsjägare profession skills; Överlevnad also for Helare, Hantera fällor
    also for Tjuv and Lönnmördare. The Ranger and Barbarian presets have them.
- **Water.** Charter a ship at a port (400 sm), sail anywhere on the water, step ashore anywhere, and board again at the
  anchored ship. Ferries cross straits.
- **Experience** (`simulation/experience.ts`, I 4477–4598, "Hur man blir bättre").
  - **Earning.** The first successful use of a skill after a sleep of at least 6 hours (2 for Elves) gives
    1 EP in that skill. A perfect roll gives 1T3+1. These count: every skill roll in a fight (the simulator
    records them in `CombatState.skillUses`: weapon and unarmed attacks, parries, techniques, spells, Smyga,
    Upptäcka fara, Gömma sig, Finna dolda ting, Fallteknik, Strid i mörker), hunting (Spåra, the ranged weapon,
    Hantera fällor, Överlevnad), fishing (Överlevnad only) and the night watch (Upptäcka fara).
  - **Sleep.** A camp, or a night at an inn, lets skills earn again.
  - **Spending.** EP become FV only after a week's rest (I 4576–4580), through the "Rest a week and train"
    service. It costs seven nights' beds plus 2 sm of meals a day per person, and the company's rations are
    spared. Raising one FV costs the base cost (primary 2, profession 3, secondary 5; spells by school value,
    2 for 1–3, 4 for 4–6 …) times the multiplier for the FV the skill already has (I 1608–1680; the builder's
    `cumulative()` and `spellBaseCost()`). Secondary skills can't exceed their attribute. Primary skills a
    character never learned start at the base chance.
  - **Bonus points.** Contracts give bonus points (I 4582: letters 1, ruins 2, camps 3, strongholds 4), which
    are placed on any skill in the training dialog.
  - **Applying raises.** Raises are kept per member (`improved`) and applied on top of the provider's sheet
    (`OverworldGame.sheetOf`). The `onExperience` and `onSkillImproved` hooks let the builder record them too.
- **Masters** (`generation/masters.ts`, `simulation/training.ts`). Masters are rare, and their race and trade
  follow the land:
  - about half the cities of Men have one: fencing masters in port and river cities, knightly sword masters
    inland, rangers in border towns
  - a few towns have one
  - most Dwarf-holds have one (axe, hammer or crossbow masters)
  - most Elven havens have one (master archers, wood wardens)
  - magic masters (elementalists) live only in about half the wizards' towers, at least one per world
  - 1–2 weapon academies stand on remote heights at least 8 hexes from anything (KH 2802), teaching weapon
    techniques

  "Ask after masters of the art" (30 sm, in towns and cities) names the nearest master you don't know about yet.
  - **Rules** (I 4532–4561):
    - A master has FV 17+ and INT 13+. They teach only students more than 3 below them.
    - Each week of training (8 h × 6 days) the student makes 2 attribute rolls. There is +1 per master FV over
      18 and +5 for a lone student. This reads the book's "−1/−5 på slaget" as lowering the roll. Each success is
      1 EP.
    - Training EP become FV at once, but never above the attribute (I 4495).
    - Fee: 150 sm a week, 300 for magic; ×1.5 if the student is of another race; ×3 for a lone student.
      Academies charge 10 000 sm a year (about 200 a week), −5 % per KAR over 12 and +5 % per KAR under 8
      (KH 2820).
    - Board is 84 sm a week for everyone in the company.
  - **Magic** (III 446, 487): magic schools (`school:<id>`) are raised only by a teacher. A spell can be learnt
    only once the student's school FV is at least the spell's school value, and only by those with the gift.
  - **Starting values:** new secondary skills start at 0; an unlearned weapon starts at half the best FV in its
    group (§2.7).
  - **After training:** the stay counts as a week's rest, so EP from the road are converted too.
- **Loot, gear and the pack** (`simulation/gear.ts`).
  - **Loot.** Defeated enemies leave weapons and armour. Leaders and veterans (warlord, black orc brute, outlaw
    captain, sorcerer) almost always leave theirs. Cleared camps and ruins hold hoards of old gear. Everything
    goes into a shared pack, and can be equipped, sold at markets (half the list price, a third in villages) or
    dropped.
  - **Sizes.** Body armour keeps the STO of its owner, or 3T6+1 when found in a hoard (TL 4723). It fits within
    ±2 STO, a house rule. Equipped gear replaces the sheet's equipment (`PartyMember.gear`), so it counts in
    fights, including armour weight by size and the load penalty.
  - **Burden** (III 3368–3390). Everyone carries STY kg freely, and worn armour counts at half its weight. The
    pack holds loot, rations (0.5 kg each) and coin (200 coins per kg, reckoned as gold coins). Animals carry it
    first and the rest is shared by STY. The rules' bands (−1, −2, −4, −6, −8) slow the march to the most loaded
    hero's movement. Over 6×STY the company can't move.
- **Horses and pack animals.**
  - **Prices** (III 3610–3640, with tack): donkey 1 930, pony 2 560, riding horse 3 060, mule 3 780, draught
    horse 5 030, warhorse 7 060 sm. Stabling is 6–15 sm a night, paid at inns, during a week's rest and in
    training.
  - **Loads.** An animal carries 2×STY without slowing (KH 1999; STY from II 2001). Pack animals carry 40–64 kg.
    A riding animal carries its rider plus saddlebags.
  - **Speed.** A fully mounted company travels a fifth faster on roads and open ground: 25 km instead of 20 km a
    day (II 370). Small folk (STO 9 or less) ride ponies. Every rider makes a daily Rida roll at +10, and a
    failure is a fall.
  - **Routs.** A rout loses about half the animals and the pack.
- **Smiths and quality** (`generation/smiths.ts`, `simulation/smithy.ts`, `data/quality.ts`). Smiths are placed
  with their own RNG stream, so older worlds keep their terrain and sites.
  - **Where.** Every city has a weaponsmith and an armourer. Towns and ports have a smith and an armourer, and
    villages and mines a village smith. Dwarf-holds have master or eminent master smiths, and only dwarven eminent
    masters work mithril. Elven havens have master weaponsmiths.
  - **Stock** follows the smith's people (Men, Dwarves, Elves, village). Full plate, laminated armour and double
    mail are only made in cities and holds.
  - **Quality** (I ≈3240–3260, *Hantverk*): a *Mästare*'s weapons get BV +2 at twice the price. A *Framstående
    mästare*'s weapons get damage +1 and BV +4, and their armour absorption +1, at ten times the price. Mithril
    (III ≈3065–3081) weighs half as much, gives +1 damage to edged and thrusting weapons, BV +2 and absorption +1,
    and costs twenty times the price.
  - **Found gear** (TL ≈4678, 4786, 4837) can be of good (+1) or extremely good (+2) quality. That adds CL in the
    fight, damage, BV and absorption, at 1.5× or 2× the price.
  - **Ids.** A quality item is written `<id>~<quality>` (e.g. `broadsword~grand`). `itemDef`/`armourDef` build it
    on demand, so it works in the simulator too. It uses and trains the base weapon's skill.
  - **Buying.** Standard work is ready at once. House rule: master work takes a week and eminent or mithril work
    two weeks, and the company pays board and stabling while it waits. Body armour is made to fit the buyer's STO.
    Smiths also buy weapons or armour from the pack at the market share (half; a third in villages).
  - **Choosing.** A weaponsmith lists only the weapons the chosen hero has a skill in, with their FV. Tick "Show all
    weapons" to see the whole stock. An armourer shows what the hero wears and their load. For each piece it
    shows the absorption change, what the piece replaces, and the load and penalty afterwards. Iron armour is
    hidden from spellcasters (III 507) unless they tick "Show iron armour".
  - **Layering** (KH ≈3940–3965, `displacedBy` in `data/armour.ts`). A body part can carry one piece of each type
    code I, II and III. Complete armours and eastern armour can't be combined with anything. Layers add their KP
    absorption, and SP is the best single layer. Type III layered on the chest or arms costs an action, which the
    simulator already applies. Equipping follows the same rule.
- **Money and prices.** Money is counted in silver coins (sm; 10 sm = 1 gm), like the rest of the app. Prices come
  from the price list in the basic rules (III, *Utrustning*), in `PRICES` in `simulation/settlements.ts`: a day's
  ration (*skeppsskorpor*) 2 sm, a bed in the common room (*sovsal*) 10 sm per person (8 sm in villages and mines),
  the ferry 5 sm per person. Herbs, rumours, counsel and ship charter are not in the list and are set to fit.
  Saves from before the switch are converted (gold × 10).
- **Settlements.** What is on offer depends on the place:
  - inns for a full heal, and food and healing herbs to buy
  - rumours, which reveal a site
  - a contract board with three kinds of job: destroy a camp, explore a ruin, or deliver letters
  - companions to hire: any preset or any character from the builder
  - ships to charter
  - counsel at wizard towers, which reveals the surrounding lands
  - at hostile places: scouting and assault, then searching the ruins or camp for loot
- **Threats.**
  - Hostile sites muster roaming bands: Orc war-bands, goblin raiders, outlaws and cultists. Hill trolls roam the
    highlands.
  - Bands patrol around their home. Once they spot the party they hunt it.
  - Wandering encounters depend on biome, danger (nearness to the Orc lands), night, and whether you are on a road
    or in friendly land.
  - A band that was not in sight before it struck, in woods, marsh or at night, may spring an ambush. The enemies
    then start the fight hidden.
- **Determinism.** All dice in play come from a saved RNG stream, so reloading never re-rolls an encounter.

## Persistence (`persistence/save.ts`, `ui/session.ts`)

- Saves go to the localStorage key `stridsrundan.overworld.save`, versioned (`format`, `version`) and validated on
  load.
- Autosave runs about 0.4 s after every change, and also when leaving the section, hiding the tab and unloading the
  page. Camera moves are saved too.
- The **World** menu offers New world, Restart this world (same seed), Export save, Import save and Delete save.
- The game object stays in memory while you visit other sections, so switching sections loses nothing.

## Integration with the character builder and the combat simulator

The overworld treats both as the source of truth and talks to them only through two interfaces in `adapters/`.

### Characters: `CharacterProvider` (`adapters/character.ts`)

```ts
interface CharacterProvider {
  list(): CharacterRef[];                       // who can join (new-game picker, hiring)
  sheet(id: string): CharacterSheet | null;     // the full sheet (combat, details)
  onExperience?(characterId: string, skill: string, gained: number, unspent: number): void;
  onSkillImproved?(characterId: string, skill: string, from: number, to: number): void;
  onFallen?(characterId: string, cause: string): void;
}
```

A party member is only a `characterId` plus travel state: health and PSY as fractions, XP and injuries. Attributes,
skills, gear and spells are always read from the provider. The default, `defaultCharacterProvider(customs)`, offers
the builder's custom characters (the `CustomCharacter` list `App` already keeps in localStorage) and the simulator
presets, leaving out the eastern-warrior presets.

**What it assumes about your character types:**

- A character is the engine's `CharacterSheet`. These fields are read:
  - `id`, `name`, `professionName` and `race` (shown via `data/races`)
  - `profession`, to recognise scouts
  - `skills.spotDanger`, `sneak` and `hide`, for sight and stealth
  - `attributes`
  - `magic`, to recognise casters
  - `hero`, which affects the hiring price
  - `equipment.loadouts`, for display only
- Elves (and half-elves) see further. Races with `darkVision` in `data/races.ts` (Dwarves) see at night.
- Experience follows the rules per skill (see Travel and play). Raised FVs live in the overworld save and are
  applied on top of your sheet. Implement `onSkillImproved` to write them back into the builder.

**To plug in another store**, pass your own provider:

```tsx
<OverworldScreen customs={customs} onHome={home} characters={myProvider} />
```

### Combat: `CombatAdapter` (`adapters/combat.ts`)

```ts
interface CombatAdapter {
  autoResolve(req: EncounterRequest): CombatOutcome;           // AI vs AI, headless
  startInteractive(req: EncounterRequest): InteractiveCombat;  // the player commands the heroes
}
```

- `EncounterRequest` carries:
  - the heroes (sheet, plus health and PSY from the road)
  - the enemies (sheets from `adapters/enemies.ts`)
  - a battlefield preset (the biome sets it: forest, field, dungeon for ruins and barrows, town for strongholds,
    cave for mines)
  - the light (from the time of day)
  - whether it is an ambush (the enemies start hidden)
  - a seed
- `CombatOutcome` reports victory, defeat or draw, the rounds fought, and for each hero their fate (standing,
  unconscious, dying or dead), health, PSY and badly wounded locations. It also lists the enemies defeated and a
  few log highlights.
- The default adapter runs the existing simulator:
  - `CombatSession` with `generateMap` for the battlefield.
  - Wounds carry into the fight: total KP is scaled to the hero's health, location KP a little less, and PSY to the
    remaining fraction.
  - `startInteractive` hands the session to the existing `CombatScreen`. `CombatScreen` gained an optional
    `embedded` prop that replaces Rematch and New fight with **Auto-resolve the rest** and **Return to the map**.
- Consequences are applied by `OverworldGame.resolve()`:
  - Wounds and PSY carry over.
  - Heroes who die (and, after a defeat, those left dying) join the roll of the fallen.
  - A victory brings XP and silver from each enemy template, removes the band, and clears the site, which also stops
    its bands and fulfils contracts.
  - A defeat routs the survivors to the nearest friendly settlement with half their money.
  - If the whole company falls, the chronicle ends.

**What it assumes about your combat types:**
- `CombatSession(setups, seed, rules, map)`. Combatants are created in setup order, so heroes come first, and the
  generator has not started when the constructor returns, which lets the KP and PSY pools be adjusted.
- After a fight these are read: `state.over`, `state.winner` (team 0 is the heroes), `combatant.status`, `outKind`,
  `kpTotal`, `kp[location]`, `psy` and `psyMax`, `state.round`, and `state.log`.
- Each side has at most six fighters, which is the simulator's limit.

To route fights elsewhere, for example to another rules engine or a server, implement `CombatAdapter` and pass it:
`<OverworldScreen combat={myAdapter} … />`. Use `createSimulatorCombatAdapter(rules)` to run the simulator with
different rule options.

### Enemies (`adapters/enemies.ts`)

The rules have no orc race, so enemies are ordinary `CharacterSheet`s:

- Orc warriors, archers, black-orc brutes and warlords, built on the half-orc race.
- Goblins.
- Outlaws: bandits, bowmen and a deserter captain.
- Hill trolls: very large humans with a great club.
- Barrow thralls.
- Shadow cultists, and a renegade sorcerer (the pyromancer preset).

Each template has XP, silver carried and a rough power value used for the odds shown before a fight. `bandMembers()` and
`garrisonFor()` decide group make-up by danger level. Add or replace templates freely; any valid sheet works.

## Development

- `npm test` runs the overworld tests in `tests/overworld.test.ts`. They cover generation determinism, sites, name
  filtering, enemy sheets, travel, services, contracts, ships, camping, hunting bands, evasion, rumours, the combat
  hand-off and wound carry-over, routs and game over, and the save round-trip.
- In the dev server, `window.__overworld` is the running game and `window.__owRenderer` the renderer. For example:

  ```js
  __overworld.state.explored.fill(1); __overworld.fogVersion++; __overworld.changed()
  ```

  reveals the map.

## Known limitations and possible next steps

- Raised skills are not written back to the builder's characters unless `onSkillImproved` is implemented.
  Training (alone or with a teacher, I 4501–4561) is not modelled; only experience from adventure and bonus
  points are. Equipment does not change on the road. Silver and herbs are the only loot.
- Map painting runs on the main thread inside a time budget. A Web Worker with `OffscreenCanvas` would remove the
  short hitches when large unexplored-to-explored areas first come into view.
- A fight is not saved half-way. Reloading during a battle brings back the pending encounter, not the battle in
  progress.
