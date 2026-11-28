#!/usr/bin/env node
// Headless-Chromium driver for Stridsrundan (see SKILL.md next to this file).
//
//   node .claude/skills/run-stridsrundan/driver.mjs <flow> [url]
//
// Flows:
//   front   – front page screenshot
//   create  – walk the whole character-creation wizard (manual dice, human warrior), open the
//             "change an earlier choice" warning, then send the character to the simulator
//   fight   – create + start the fight with the AI letting both sides act; screenshots the result
//
// Needs playwright-core installed in $PW_DIR (default /tmp/pw-driver) and a cached Chromium
// headless shell under ~/.cache/ms-playwright (any version). Screenshots: $SHOTS (default /tmp/stridsrundan-shots).
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const PW_DIR = process.env.PW_DIR ?? '/tmp/pw-driver';
const SHOTS = process.env.SHOTS ?? '/tmp/stridsrundan-shots';
const flow = process.argv[2] ?? 'front';
const url = process.argv[3] ?? 'http://localhost:5199';

const { chromium } = createRequire(join(PW_DIR, 'x.js'))('playwright-core');

// playwright-core wants the browser build matching its own version; use whatever is cached instead.
function findChrome() {
  const root = join(homedir(), '.cache/ms-playwright');
  for (const d of existsSync(root) ? readdirSync(root).sort().reverse() : []) {
    const p = join(root, d, 'chrome-headless-shell-linux64/chrome-headless-shell');
    if (d.startsWith('chromium_headless_shell-') && existsSync(p)) return p;
  }
  return undefined; // let Playwright try its own
}

mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox'], executablePath: findChrome() });
const page = await (await browser.newContext({ viewport: { width: 1400, height: 1000 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
let n = 0;
const shot = async (name) => {
  const p = join(SHOTS, `${String(++n).padStart(2, '0')}-${name}.png`);
  await page.screenshot({ path: p, fullPage: true });
  console.log('screenshot', p);
};
const next = () => page.click('button:has-text("Next →")');
const inc = async (row, times) => {
  for (let i = 0; i < times; i++) await page.locator(row).locator('button[aria-label=increase]').first().click();
};
/** Type a dice result into a roll row (manual-dice mode). */
const roll = async (label, v) => {
  const row = page.locator('.roll-row', { has: page.locator(`.roll-label:text-is("${label}")`) });
  await row.locator('input[placeholder="–"]').fill(String(v));
  await row.locator('input[placeholder="–"]').press('Enter');
};

await page.goto(url);
await page.evaluate(() => localStorage.clear()); // drops the wizard draft and saved custom characters
await page.reload();
await shot('front');

if (flow === 'create' || flow === 'fight') {
  await page.click('text=Character creation');
  await page.click('text=I roll my own dice'); // deterministic: type dice results instead of rolling
  await next();
  await page.click('label:has-text("Human (Människa)")');
  await next();
  await page.click('label.choice:has-text("Warrior (Krigare)")');
  await next();
  await inc('tr:has(td strong:text-is("STY"))', 6);
  await inc('tr:has(td strong:text-is("FYS"))', 4);
  await inc('tr:has(td strong:text-is("SMI"))', 3);
  await shot('attributes');
  await next();
  const r1 = page.locator('.ability-roll').first();
  await r1.locator('input.num').first().fill('10'); // BP on the roll
  await roll('Roll 1', 23); // 23 + 10 = 33 → Dra snabbt on the KH table (no choice needed)
  await shot('abilities');
  await next();
  for (const [label, v] of [['Handedness', 7], ['Sight', 3], ['Hearing', 5], ['Social class', 8], ['Capital', 9]]) await roll(label, v);
  await next();
  await page.click('label.choice:has-text("Mature (Mogen)")');
  await next();
  const sel = page.locator('select').filter({ hasText: '– weapon or shield –' });
  for (const w of ['broadsword', 'heaterShield']) {
    await sel.selectOption(w);
    await page.click('.cw-section:has-text("Weapon skills") button:has-text("Add")');
  }
  await page.locator('label.check:has-text("Dolk")').first().locator('input').check();
  await page.locator('label.check:has-text("Fall technique")').locator('input').check();
  await next();
  await inc('tr:has-text("Broadsword")', 10);
  await inc('tr:has-text("Heater shield")', 8);
  await shot('skills');
  await next();
  const ws = page.locator('select').filter({ hasText: '– weapon –' });
  await ws.selectOption('broadsword');
  await page.click('.cw-section:has-text("Weapons and shields") button:has-text("Buy")');
  await next();
  await page.locator('.form-grid label:has-text("Name") input').fill('Ragnfast');
  await shot('details');
  // Changing an earlier choice must warn about the later pages it breaks.
  await page.click('.cw-nav button:has-text("Profession")');
  await page.click('label.choice:has-text("Healer (Helare)")');
  await page.waitForSelector('.cw-dialog');
  await shot('warning-dialog');
  await page.click('.cw-dialog button:has-text("Cancel")');
  await page.click('.cw-nav button:has-text("Details & export")');
  await page.click('button:has-text("Send to the combat simulator")');
  await page.waitForSelector('text=has been added');
  await shot('simulator-setup');
}

if (flow === 'fight') {
  await page.click('button:has-text("To battle")');
  await page.waitForSelector('.combat');
  // The built character is human-controlled: keep handing its decisions to the AI until the fight ends.
  for (let i = 0; i < 400 && !(await page.locator('.result').count()); i++) {
    const ai = page.locator('button:has-text("Let the AI decide")');
    const cont = page.locator('button:has-text("Continue ▶")');
    if (await ai.count()) await ai.click();
    else if (await cont.count()) await cont.click();
    else await page.waitForTimeout(50);
  }
  await shot('fight-end');
}

console.log(errors.length ? `PAGE ERRORS:\n${errors.join('\n')}` : 'no page errors');
await browser.close();
process.exit(errors.length ? 1 : 0);
