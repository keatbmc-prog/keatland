// Run against a served production build. PLAYWRIGHT_MODULE can point to an
// installed playwright-core module and CHROMIUM_PATH to a system browser.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const url = new URL(process.argv[2] || 'http://127.0.0.1:4176/');
const key = 'keatland.player-session.v1';
const { defaultBrowserType, ...phone } = devices['iPhone 13'];
const context = await browser.newContext({ ...phone, deviceScaleFactor: 1, viewport: { width: 375, height: 667 }, reducedMotion: 'reduce' });
const errors = [];
const ready = async page => {
  await page.waitForFunction(() => window.__keatland?.ready || /went wrong/.test(document.querySelector('#enter-status').textContent),
    null, { timeout: 120_000 });
  assert.equal(await page.evaluate(() => !!window.__keatland?.ready), true, errors.join('\n'));
  await page.evaluate(() => window.__keatland.pause());
};
async function open(query = '?q=mobile') {
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') console.log(message.text()); });
  await page.goto(new URL(query, url).href);
  await ready(page);
  return page;
}
const save = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
const state = page => page.evaluate(() => window.__keatland.state);
const choose = (page, option) => page.locator(`[data-arrival="${option}"]`).tap();
function nearPose(actual, expected) {
  assert.ok(Math.hypot(...actual.pos.map((value, i) => value - expected.pos[i])) < .15, JSON.stringify(actual));
  assert.ok(Math.abs(actual.yaw - expected.yaw) < .01);
  assert.ok(Math.abs(actual.pitch - expected.pitch) < .01);
}

try {
  let page = await open();
  assert.equal((await state(page)).realm, 'cemetery');
  assert.equal(await page.locator('#arrival-options').isVisible(), false);
  await page.locator('#enter-status').tap();
  await page.evaluate(() => {
    const game = window.__keatland;
    game.player.keys.add('KeyW');
    game.advance(1);
    game.player.keys.clear();
    game.look(.38, -.19);
    game.advance(.5);
  });
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key))?.yaw === .38, key);
  const grave = await save(page);
  assert.equal(grave.realm, 'cemetery');
  assert.ok(grave.arrival.steps > 0);
  await page.reload();
  await ready(page);
  assert.equal(await page.locator('#arrival-options button').count(), 3);
  await choose(page, 'continue');
  nearPose(await state(page), grave);
  assert.ok(await page.evaluate(() => window.__keatland.cemetery.steps > 0));
  console.log('PASS original arrival, periodic save, refresh and graveyard checkpoint');

  await page.evaluate(() => {
    const game = window.__keatland;
    game.trip();
    game.advance(10);
    game.notes.acquire('observation-journal');
    game.notes.record('test-observation');
    game.portal();
    game.advance(.1);
  });
  assert.equal((await save(page)).realm, 'hub');
  await page.evaluate(() => window.__keatland.advance(15));
  assert.equal((await save(page)).realm, 'gallery');
  await page.evaluate(() => window.__keatland.look(.4, -.3));
  // The headless mobile context has no OS app switcher. Deliver the browser's
  // hidden lifecycle event before closing the actual tab.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    try { document.dispatchEvent(new Event('visibilitychange')); }
    finally { delete document.hidden; }
  });
  assert.equal((await save(page)).yaw, .4);
  await page.evaluate(() => window.__keatland.look(.47, -.28));
  await page.close({ runBeforeUnload: true });
  page = await open();
  const gallery = await save(page);
  assert.equal(gallery.yaw, .47, 'tab closure saves the latest look input');
  await choose(page, 'continue');
  assert.equal((await state(page)).realm, 'gallery');
  nearPose(await state(page), gallery);
  console.log('PASS portal traversal, background lifecycle, tab closure and reopen');

  const persistence = await page.evaluate(() => {
    const game = window.__keatland;
    game.storyIn();
    game.advance(9);
    game.worksIn();
    game.advance(1);
    return { realm: game.realm, checkpoint: game.works.director.checkpoint };
  });
  assert.deepEqual(persistence, { realm: 'works', checkpoint: 'gantry' });
  await page.evaluate(() => {
    const game = window.__keatland;
    game.works.director.seek('complete');
    game.works.director.save();
    const checkpoint = game.works.accumulationDirector;
    checkpoint.seek('swimming');
    checkpoint.save();
    game.works.start();
    const mark = game.works.checkpointArrival('accumulation');
    game.player.teleport(mark.pos, mark.yaw, .2, { grounded: true });
    const label = game.works.sceneHint(game.player);
    if (!game.works.startScene(game.player, label, game.camera)) throw new Error('Cannot start Accumulation');
    game.advance(.3);
  });
  await page.reload();
  await ready(page);
  assert.equal((await save(page)).encounter, 'accumulation');
  await choose(page, 'continue');
  assert.deepEqual(await page.evaluate(() => {
    const game = window.__keatland;
    return [game.realm, game.works.accumulationDirector.checkpoint, game.works.flood.S.running, game.works.sceneHint(game.player)];
  }), ['works', 'swimming', true, 'resume Accumulation']);
  console.log('PASS interrupted Accumulation rebuilds its current stage');

  // Inject an old pose that now intersects the factory perimeter wall.
  await page.evaluate(key => {
    const record = JSON.parse(localStorage.getItem(key));
    record.encounter = null;
    record.pos = [-519, -300, -607];
    localStorage.setItem(key, JSON.stringify(record));
    // Model old on-disk data by opening another page without a subsequent
    // save from the current session.
    window.__keatland.freeCam = true;
  }, key);
  await page.reload();
  await ready(page);
  await choose(page, 'continue');
  const adjusted = await state(page);
  assert.equal(adjusted.realm, 'works');
  assert.ok(adjusted.pos[0] > -519 && adjusted.pos[0] < -515, JSON.stringify(adjusted));
  console.log('PASS a stale position inside a wall recovers nearby');

  await page.reload();
  await ready(page);
  await choose(page, 'hub');
  assert.equal((await state(page)).realm, 'hub');
  await page.reload();
  await ready(page);
  await choose(page, 'cemetery');
  assert.equal((await state(page)).realm, 'cemetery');
  assert.ok(await page.evaluate(() => window.__keatland.notes.has('observation-journal') &&
    window.__keatland.notes.found.has('test-observation')));
  const snapshot = p => p.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
  const normalStorage = await snapshot(page);
  await page.close();
  for (const [query, realm, beat] of [
    ['realm=works', 'works', 'gantry'],
    ['realm=works&checkpoint=gantry', 'works', 'gantry'],
    ['realm=works&checkpoint=accumulation', 'works', 'complete'],
    ['realm=story&checkpoint=backrooms.building-c', 'story'],
    ['realm=smithy', 'smithy'],
    ['realm=garden', 'garden'],
    ['realm=jungle', 'jungle'],
    ['realm=encounters', 'encounters'],
  ]) {
    page = await open(`?q=mobile&${query}`);
    assert.equal((await state(page)).realm, realm);
    await page.locator('#enter-status').tap();
    if (beat) assert.equal(await page.evaluate(() => window.__keatland.works.director.checkpoint), beat);
    if (query.endsWith('=accumulation')) {
      await page.evaluate(() => window.__keatland.advance(.05));
      await page.waitForFunction(() => {
        const sound = window.__keatland.works.wAudio;
        return sound.E.ctx?.state === 'running' &&
          [...(sound.dialogueBuffers?.values() ?? [])].filter(Boolean).length >= 4;
      }, null, { polling: 100 });
      await page.evaluate(() => window.__keatland.advance(.1));
      assert.equal(await page.evaluate(() => window.__keatland.works.flood.S.running), true);
    }
    await page.evaluate(() => {
      window.__keatland.notes.record('playtest-discovery');
      if (window.__keatland.cemeteryScene) window.__keatland.trip();
      window.dispatchEvent(new PageTransitionEvent('pagehide'));
    });
    assert.equal(await snapshot(page), normalStorage, query);
    await page.close();
    console.log(`PASS isolated URL ${query}`);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
