// Run against a served production build with Playwright and Chromium installed.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const url = new URL('?q=mobile', process.argv[2] || 'http://127.0.0.1:4176/');
const key = 'keatland.player-session.v1';
const errors = [];
const { defaultBrowserType, ...phone } = devices['iPhone 13'];
const gallery = { realm: 'gallery', pos: [400, -400, 404.2], yaw: .39, pitch: -.15 };
const history = { ...gallery, visited: ['hub', 'gallery'] };
const scene = id => `keatland:scene:${id}`;
const completed = { checkpoint: 'complete', completed: true };

async function ready(page, href = url.href) {
  await page.goto(href);
  await page.waitForFunction(() => window.__keatland?.ready || /went wrong/.test(document.getElementById('enter-status').textContent),
    null, { timeout: 120_000 });
  assert.equal(await page.evaluate(() => !!window.__keatland?.ready), true, errors.join('\n'));
  await page.evaluate(() => window.__keatland.pause());
}
async function open(options, seed) {
  const context = await browser.newContext({ ...options, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  if (seed) await context.addInitScript(({ key, seed }) => {
    if (localStorage.getItem(key)) return;
    for (const [name, value] of Object.entries(seed)) localStorage.setItem(name, JSON.stringify(value));
  }, { key, seed });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await ready(page);
  return page;
}

const card = (page, name) => page.locator(`#arrival-options [data-arrival="${name}"]`);
const stored = (page, name = key) => page.evaluate(name => JSON.parse(localStorage.getItem(name)), name);
const realm = page => page.evaluate(() => window.__keatland.realm);

async function mobile() {
  const page = await open(phone, {
    [key]: gallery,
    'keatland.inventory.v1': ['backpack', 'observation-journal'],
    'keatland.encounters.found.v1': ['test-discovery'],
    [scene('motors-works-opening-v1')]: { checkpoint: 'line', completed: true },
    [scene('motors-works-accumulation-v1')]: completed,
  });
  const cards = page.locator('#arrival-options .arrival-card');
  assert.equal(await cards.count(), 4);
  assert.match(await card(page, 'continue').innerText(), /Gallery/);
  const boxes = await Promise.all((await cards.all()).map(card => card.boundingBox()));
  assert.ok(boxes.every((box, i) => box.height >= 64 && (!i || boxes[i-1].y + boxes[i-1].height < box.y)));
  await page.waitForFunction(() => [...document.querySelectorAll('#arrival-options img')].every(img => img.complete && img.naturalWidth > 0));
  await card(page, 'revisit').tap();
  const archive = page.locator('#arrival-archive');
  assert.deepEqual(await archive.locator('.arrival-card strong').allTextContents(),
    ['Gallery', 'Catecholamine Works', 'Gantry Introduction', 'Accumulation']);
  assert.equal(await card(page, 'continue').isVisible(), false);
  await page.locator('#arrival-back').tap();
  await card(page, 'continue').tap();
  assert.equal(await realm(page), 'gallery');
  assert.equal(await page.evaluate(() => window.__keatland.state.yaw), gallery.yaw);
  await page.evaluate(() => { const game = window.__keatland; game.portalBack(); game.advance(10); });
  assert.ok((await stored(page)).visited.includes('gallery'));
  assert.ok((await stored(page)).visited.includes('hub'));

  await ready(page);
  await card(page, 'revisit').tap();
  await archive.getByRole('button', { name: /^Accumulation/ }).tap();
  assert.equal(await realm(page), 'works');
  assert.equal(await page.evaluate(() => {
    const game = window.__keatland;
    return game.works.sceneHint(game.player);
  }), 'replay Accumulation');
  assert.deepEqual(await stored(page, scene('motors-works-opening-v1')), { checkpoint: 'line', completed: true });
  assert.deepEqual(await stored(page, scene('motors-works-accumulation-v1')), completed);
  assert.deepEqual(await stored(page, 'keatland.inventory.v1'), ['backpack', 'observation-journal']);
  assert.deepEqual(await stored(page, 'keatland.encounters.found.v1'), ['test-discovery']);
  await page.context().close();
  console.log('PASS mobile cards, touch navigation, legacy realm discovery, Continue and Accumulation revisit');
}

async function desktop() {
  const page = await open({ viewport: { width: 1280, height: 760 } }, {
    [key]: history,
    [scene('motors-reception-v1')]: completed,
    [scene('motors-risk-management-v1')]: completed,
  });
  await card(page, 'revisit').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#arrival-back').evaluate(button => document.activeElement === button), true);
  await page.keyboard.press('Escape');
  assert.equal(await card(page, 'revisit').evaluate(button => document.activeElement === button), true);
  await card(page, 'revisit').click();
  assert.deepEqual(await page.locator('#arrival-archive .arrival-card strong').allTextContents(),
    ['Hub', 'Gallery', 'Keatland Motors', 'Reception', 'Risk Management']);
  await page.locator('#arrival-archive').getByRole('button', { name: /^Reception/ }).click();
  assert.equal(await realm(page), 'story');
  await page.evaluate(() => window.__keatland.advance(.15));
  assert.equal(await page.evaluate(() => window.__keatland.action), 'replay reception');
  assert.deepEqual(await stored(page, scene('motors-reception-v1')), completed);
  await ready(page);
  await card(page, 'hub').click();
  assert.equal(await realm(page), 'hub');
  await ready(page);
  await card(page, 'cemetery').click();
  assert.equal(await realm(page), 'cemetery');
  assert.equal(await page.evaluate(() => window.__keatland.cemetery.state), 'waiting');
  await page.context().close();
  console.log('PASS desktop keyboard, story replay point, Hub, and original Graveyard');
}

async function newAndPlaytest() {
  const page = await open({ viewport: { width: 720, height: 640 } });
  assert.equal(await realm(page), 'cemetery');
  assert.equal(await page.locator('#arrival-options').isVisible(), false);
  await page.locator('#enter-status').click();
  assert.equal((await stored(page)).realm, 'cemetery');
  const playtest = new URL(url);
  playtest.searchParams.set('realm', 'works');
  playtest.searchParams.set('checkpoint', 'gantry');
  await ready(page, playtest.href);
  assert.equal(await realm(page), 'works');
  assert.equal(await page.locator('#arrival-options').isVisible(), false);
  await page.locator('#enter-status').click();
  assert.equal((await stored(page)).realm, 'cemetery');
  await page.context().close();
  console.log('PASS first visit and isolated direct playtest URL');
}

try {
  // Keep one browser renderer active at a time for software WebGL.
  await mobile();
  await desktop();
  await newAndPlaytest();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
