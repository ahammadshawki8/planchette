// Live acceptance run for Possession: a scripted single-switch user drives the real Kiro agent.
// It only ever holds Space, and only when the option it wants is in the highlighted group, the
// way a switch user does. Needs the backend (npm run dev, POSSESSION_ROOTS including the demo
// project) and the UI (npm run dev:ui) running. Run: node scripts/live-switch-demo.mjs
import { chromium } from '@playwright/test';

const UI = process.env['POSSESSION_UI'] ?? 'http://localhost:4601';
const PROJECT = process.env['DEMO_PROJECT'] ?? 'possession-demo';
const TASK = process.env['DEMO_TASK'] ?? 'TASK-G-1';
const t0 = Date.now();
const log = (msg) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${msg}`);

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto(UI);

/** Holds the switch whenever the wanted option is highlighted, until `done()` is true. */
async function chooseBySwitch(label, done, timeoutMs = 60000) {
  const end = Date.now() + timeoutMs;
  let presses = 0;
  while (Date.now() < end) {
    if (await done()) return presses;
    const focused = await page
      .locator('button[data-focus="in"]')
      .allTextContents()
      .catch(() => []);
    if (focused.some((t) => t.includes(label))) {
      await page.keyboard.down(' ');
      await page.waitForTimeout(450);
      await page.keyboard.up(' ');
      presses++;
      await page.waitForTimeout(700); // refractory period and the next highlight
    } else {
      await page.waitForTimeout(150);
    }
  }
  throw new Error(`timed out choosing "${label}"`);
}

const visible = (text) => () => page.getByText(text).first().isVisible();

log('choosing the project by switch');
let presses = await chooseBySwitch(PROJECT, visible(TASK));
log(`project chosen with ${presses} switch presses; open tasks are listed`);

log(`choosing ${TASK} by switch`);
presses = await chooseBySwitch(TASK, async () => !(await page.getByText(TASK).first().isVisible()));
log(`task sent with ${presses} switch presses; Kiro is working`);

// Kiro either asks for permission to write the file, or finishes. Answer YES by switch.
const end = Date.now() + 240000;
let approved = 0;
while (Date.now() < end) {
  const yes = page.getByRole('button', { name: /^(YES|Yes|Allow)/ });
  if (
    await yes
      .first()
      .isVisible()
      .catch(() => false)
  ) {
    const label = (await yes.first().textContent()) ?? 'YES';
    log(`permission request on the board: answering "${label.trim()}" by switch`);
    presses = await chooseBySwitch(label.trim(), async () => !(await yes.first().isVisible()));
    approved++;
    log(`permission approved with ${presses} switch presses`);
  }
  // The turn has ended when the task picker or the turn summary is back on the board.
  const status =
    (await page
      .locator('header')
      .textContent()
      .catch(() => '')) ?? '';
  if (approved > 0 && !status.includes('working') && !status.includes('Waiting')) break;
  await page.waitForTimeout(500);
}
log(`finished: ${approved} permission request(s) approved by switch`);
await page.screenshot({ path: 'live-switch-demo.png', fullPage: true });
await browser.close();
