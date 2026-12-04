---
name: run-stridsrundan
description: Run, start, launch, drive or screenshot the Stridsrundan web app (Drakar och Demoner character builder + combat simulator) headlessly – walk the character-creation wizard, send a character to the simulator, run a fight, take screenshots, run the tests.
---

# Run Stridsrundan

A Vite + React single-page app with no backend. The front page leads to **Character creation** (a 13-page wizard) and
**Combat simulation**. The agent path is the Vite dev server plus `driver.mjs` next to this file: a Playwright
script (headless Chromium) that clicks through real flows and saves screenshots. Paths below are relative to the
repo root.

## Prerequisites

- Node 20+ (verified on Node 24) and `npm install` in the repo.
- `playwright-core` in a scratch directory **outside the repo** (the project doesn't depend on Playwright):

```bash
mkdir -p /tmp/pw-driver && (cd /tmp/pw-driver && npm init -y >/dev/null && npm i playwright-core >/dev/null 2>&1)
```

- A Chromium headless shell in `~/.cache/ms-playwright/chromium_headless_shell-*` (this machine had build 1248
  cached). The driver uses whichever build is there – see Gotchas.

## Run (agent path)

Start the dev server on a fixed port and wait until it answers:

```bash
(npm run dev -- --port 5199 --strictPort > /tmp/stridsrundan-vite.log 2>&1 &) ; timeout 30 bash -c 'until curl -sf http://localhost:5199 >/dev/null; do sleep 1; done' && echo up
```

Run one of the three flows (exit code 0 = no page or console errors):

```bash
node .claude/skills/run-stridsrundan/driver.mjs front    # front page only
node .claude/skills/run-stridsrundan/driver.mjs create   # whole wizard → warning dialog → send to simulator
node .claude/skills/run-stridsrundan/driver.mjs fight    # create, then fight it out (AI answers for the human side)
```

Screenshots go to `/tmp/stridsrundan-shots/NN-<step>.png` (change with `SHOTS=`). **Look at them.** The `create` flow
gives, in order: attributes, abilities, skills, details, warning-dialog, simulator-setup. `fight` adds fight-end.
`PW_DIR=` points at another playwright-core install. A second argument overrides the URL.

To drive something new, copy a block from `driver.mjs`. Locators that work: `button:has-text("Next →")`,
`label.choice:has-text("Warrior (Krigare)")`, `.roll-row` + `.roll-label`, `button[aria-label=increase]` inside a
table row, `.cw-nav button:has-text("<page title>")`, `.cw-dialog`.

Stop the server:

```bash
lsof -ti:5199 -sTCP:LISTEN | xargs -r kill
```

## The overworld (The Wide Lands)

The third front-page card. The driver has no overworld flow; drive it with a small Playwright script: click
`button:has-text("The Wide Lands")`, fill `.ow-seed input`, click `button:has-text("Set out")`, then wait for
`.ow-busy` to detach (about 1.3 s for the large world). In the dev server `window.__overworld` is the game and
`window.__owRenderer` the renderer, so a script can reveal the map
(`__overworld.state.explored.fill(1); __overworld.fogVersion++; __overworld.changed()`), move the camera
(`__owRenderer.camera.centerOn(x, y, zoom, false)`) or raise an encounter (set `__overworld.state.encounter`, call
`changed()`). Don't edit the save in localStorage and reload: the page's `beforeunload` autosave overwrites it.
Headless Chromium renders the canvas in software (~20 fps); that is not representative of a real browser.

## Run (human path)

`npm run dev` and open http://localhost:5173. Nothing to see headless.

## Test, typecheck, build, headless fights

```bash
npm test                 # vitest – includes tests/creation.test.ts (builder engine + export → simulate)
npm run typecheck
npm run build            # a "chunks larger than 500 kB" warning is expected
npm run sim -- knight barbarian --n 100
```

Most changes touch engine code (`src/engine/`, `src/creation/`). Those are plain TypeScript, so the fastest check is
a vitest test that imports them, e.g. `derive()` / `validate()` / `toSimSheet()` in `tests/creation.test.ts`.

## Gotchas

- **Browser build mismatch.** `playwright-core` (1.65 here) wants `chromium_headless_shell-1255`, but only 1248 was
  cached, and `chromium.launch()` fails with "Executable doesn't exist … npx playwright install". The driver globs
  `~/.cache/ms-playwright/chromium_headless_shell-*` and passes `executablePath`. 1248 works fine with 1.65.
- **localStorage carries state between runs.** The wizard autosaves a draft (`stridsrundan.creationDraft`) and the
  simulator keeps custom characters. The driver clears localStorage first. Without that, the wizard reopens mid-way
  and the selectors miss.
- **Dice are random.** The driver ticks *I roll my own dice* on page 1 and types the results (special-ability roll 23
  + 10 BP = 33). If you roll in the app instead, the special-ability result may need choices (a skill picker,
  attributes) and **Next** stays disabled.
- **Krigare uses the KH special-ability table, not the basic one.** 33 is *Dra snabbt* there (it is *Magikänsla* in
  the basic table). Warrior, magician and thief-family professions each have their own table.
- **Next is disabled while the page has errors.** If a click on Next seems to do nothing, read the red `✗` list at
  the bottom of the page in the screenshot.
- **Changing an earlier choice can open a modal** (`.cw-dialog`) listing what breaks on later pages. Click Cancel,
  "Change, I'll fix…" or "Change and remove…" before anything else is clickable.
- **The built character is human-controlled in the simulator.** A fight stops at every one of its decisions. The
  `fight` flow clicks "Let the AI decide" or "Continue ▶" until `.result` appears.
- **Full-page screenshots draw the sticky top bar and the modal mid-page.** That is how `fullPage` stitches fixed
  elements, not a layout bug.
- **Vite can serve a stale transform after quick back-to-back edits.** Code was appended to `widgets.tsx` and its
  import added a moment later; the dev server kept the version without the import and the page went blank with
  `ReferenceError: diceDistribution is not defined`. A blank page in a screenshot means a render error, so log
  `pageerror`. Check what is served with `curl -s localhost:<port>/src/ui/creation/widgets.tsx | head`, and
  `touch` the file to re-transform it.
