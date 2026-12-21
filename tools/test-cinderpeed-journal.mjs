// Run against Vite dev. The stage shortcut sets up a sighting; it never records one.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium, devices } = require(process.env.PLAYWRIGHT ?? 'playwright');
const { defaultBrowserType, ...phone } = devices['iPhone 13'];
const mobile = process.argv.includes('mobile');
const url = new URL(process.argv.find((arg) => /^https?:/.test(arg)) ?? 'http://localhost:4177/');
url.searchParams.set('intro', '0');
url.searchParams.set('q', 'mobile');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

try {
  const context = await browser.newContext(mobile ? phone : { viewport: { width: 720, height: 490 } });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const request = window.requestAnimationFrame;
    window.requestAnimationFrame = (fn) => fn.name === 'frame' ? 0 : request.call(window, fn);
  });
  const oldKey = 'keatland.encounters.found.v1';
  await page.addInitScript((key) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(['trail-bolete']));
  }, oldKey);
  await page.goto(url.href);
  const boot = async () => {
    await page.waitForFunction(() => window.__keatland?.ready, null, { polling: 250, timeout: 300000 });
    await page.evaluate(() => { const K = window.__keatland; K.pause(); K.enter(); });
  };
  await boot();
  const prepare = async (stage) => page.evaluate((stage) => {
    const K = window.__keatland, S = K.smithy;
    const random = Math.random;
    try {
      Math.random = () => 0.6;
      S.dev.cinderpeed.stage(stage);
      K.advance(stage === 8 ? 8 : 3);
    } finally { Math.random = random; }
    return S.sightings().length;
  }, stage);

  const enterSmithy = () => page.evaluate(() => {
    const K = window.__keatland;
    K.smithyIn();
    K.advance(5);
    return K.realm;
  });
  assert.equal(await enterSmithy(), 'smithy');
  assert.ok(await prepare(0));

  const aim = (requirePrompt = true, stage = 0) => page.evaluate(({ requirePrompt, stage }) => {
    const K = window.__keatland, S = K.smithy;
    const spots = stage === 8 ? [[0, 6.25], [-2.4, 6.5], [3.2, 6.3]]
      : [[-2.7, 0.1], [-2.55, -0.65], [-1.65, 0.1], [-2.95, -0.05], [-0.8, 0.05]];
    for (const [x, z] of spots) {
      K.smithyGo(x, z);
      const targets = S.sightings().map(({ target }) => target.clone());
      for (const target of targets) {
        const d = target.sub(K.camera.position);
        K.look(Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z)));
        const action = K.action;
        if (requirePrompt ? action === 'observe' : action !== 'observe') return true;
      }
    }
    return false;
  }, { requirePrompt, stage });

  // A visible animal does not require the journal to appear, but an observation does.
  assert.ok(await aim(false));
  await page.evaluate(() => {
    const K = window.__keatland;
    K.notes.acquire('backpack'); K.notes.acquire('observation-journal');
  });
  assert.ok(await aim());
  const interact = async () => {
    if (mobile) {
      await page.waitForTimeout(275);
      const { x, y, width, height } = await page.locator('.t-act').boundingBox();
      await page.touchscreen.tap(x + width / 2, y + height / 2);
    } else await page.keyboard.press('KeyE');
  };
  const dialog = page.getByRole('dialog');
  const card = dialog.locator('article').filter({ has: page.getByRole('heading', { name: 'Cinderpeed', exact: true }) });
  const notes = () => card.locator('.field-note');
  const close = () => dialog.getByRole('button', { name: 'Close' }).click();

  // An old crosshair hint cannot record a creature the player has looked away from.
  await page.evaluate(() => {
    const K = window.__keatland;
    K.advance(0.02);
    K.look(K.player.yaw + Math.PI, 0.3);
  });
  await interact();
  assert.equal(await dialog.count(), 0);
  await page.evaluate(() => window.__keatland.advance(1));
  assert.ok(await prepare(0));
  assert.ok(await aim());
  await interact();
  await dialog.getByRole('heading', { name: 'Field observation' }).waitFor();
  assert.match(await card.textContent(), /handspan/);
  assert.equal(await page.evaluate(() => window.__keatland.notes.hasObservation('cinderpeed')), false);
  await dialog.getByRole('button', { name: 'Record in journal' }).click();
  assert.equal(await card.count(), 1);
  assert.equal(await notes().count(), 1);
  const first = await notes().first().textContent();
  assert.match(first, /Habitat/);
  assert.match(first, /Behavior/);
  assert.doesNotMatch(await card.textContent(), /skyline|hundreds of metres|Treeline/i);
  await page.waitForFunction(() => {
    const img = document.querySelector('img[src*="cinderpeed-field-study"]');
    return img?.complete && img.naturalWidth > 0;
  }, null, { polling: 100 });
  await close();

  await page.evaluate(() => window.__keatland.advance(1));
  assert.ok(await prepare(0));
  assert.ok(await aim());
  await interact();
  await dialog.getByRole('button', { name: 'Open journal' }).click();
  assert.equal(await notes().count(), 1);
  assert.equal(await notes().first().textContent(), first);
  await close();

  await page.evaluate(() => window.__keatland.advance(1));
  assert.ok(await prepare(8));
  assert.ok(await aim(true, 8), 'the passing body can be seen from the apron');
  await interact();
  await dialog.getByRole('button', { name: 'Record in journal' }).click();
  assert.equal(await card.count(), 1);
  assert.equal(await notes().count(), 2);
  assert.equal(await notes().first().textContent(), first);
  const latest = await notes().last().textContent();
  assert.match(latest, /Open sky beyond the workshop clearing/);
  assert.doesNotMatch(await card.textContent(), /30 centimetres|one and two metres/);
  await close();

  const portals = await page.evaluate(() => {
    const K = window.__keatland;
    K.smithyOut(); K.advance(5);
    const out = K.realm;
    K.smithyIn(); K.advance(5);
    return { out, back: K.realm, notes: K.notes.observations('cinderpeed').length };
  });
  assert.deepEqual(portals, { out: 'hub', back: 'smithy', notes: 2 });
  await page.reload();
  await boot();
  if (mobile) {
    await page.evaluate(() => window.__keatland.advance(0.05));
    await page.getByRole('button', { name: 'Backpack' }).tap();
    await dialog.getByRole('button', { name: 'Observation journal' }).tap();
  } else await page.keyboard.press('KeyJ');
  await dialog.getByRole('heading', { name: 'Observation journal' }).waitFor();
  assert.equal(await card.count(), 1);
  assert.deepEqual(await notes().allTextContents(), [first, latest]);
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), oldKey), '["trail-bolete"]');
  assert.deepEqual(errors, []);
  console.log(`PASS ${mobile ? 'phone' : 'desktop'} observation gating, illustration, append, deduplication, portals and reload`);
} finally {
  await browser.close();
}
