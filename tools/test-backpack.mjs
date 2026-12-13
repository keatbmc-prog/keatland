// Run against the production build with Playwright or Playwright Core installed.
// PLAYWRIGHT=playwright-core CHROMIUM=/usr/bin/chromium node tools/test-backpack.mjs [url]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(process.env.PW_DIR ? process.env.PW_DIR + '/package.json' : import.meta.url);
const { chromium, devices } = require(process.env.PLAYWRIGHT ?? 'playwright');
const url = new URL(process.argv[2] ?? 'http://localhost:4173/');
url.searchParams.set('intro', '0');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

const { defaultBrowserType, ...phone } = devices['iPhone 13'];

try {
  for (const mobile of [false, true]) {
    url.searchParams.set('q', 'mobile');
    const context = await browser.newContext(mobile ? phone : { viewport: { width: 1024, height: 640 } });
    if (!mobile) await context.addInitScript(() => {
      Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8 });
      Object.defineProperty(navigator, 'deviceMemory', { value: 8 });
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const game = (fn, arg) => page.evaluate(fn, arg);
    const enter = async () => {
      await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400_000 });
      await game(() => { const K = window.__keatland; K.pause(); K.enter(); K.advance(0.05); });
    };
    const button = (name) => page.getByRole('button', { name, exact: true });
    const press = (locator) => mobile ? locator.tap() : locator.click();
    const dialog = page.getByRole('dialog');
    const open = async () => {
      if (mobile) await press(button('Backpack'));
      else await page.keyboard.press('i');
      await dialog.waitFor({ state: 'visible' });
    };
    const close = () => press(button('Close'));
    const grab = (id) => game((id) => {
      const W = window.__keatland.fun.physics.world;
      return W.grab(W.bodies.find((b) => b.id === id));
    }, id);
    const stow = async (id, label, issue) => {
      assert.equal(await grab(id), true);
      await open();
      const control = button('Stow ' + label);
      assert.equal(await control.isEnabled(), !issue);
      if (issue) assert.equal(await page.getByRole('status').textContent(), issue);
      else await press(control);
      await close();
    };
    const state = (id) => game((id) => {
      const K = window.__keatland, W = K.fun.physics.world;
      const matches = W.bodies.filter((b) => b.id === id);
      const b = matches[0];
      return {
        count: matches.length, packed: !!b?.packed, visible: b?.object.visible,
        collider: W.colliders.some((c) => c.id === id), grip: K.fp.grip,
        held: W.holding?.id ?? null, realm: b?.realm, current: K.realm, mass: b?.mass,
      };
    }, id);

    await page.goto(url.href);
    await enter();
    assert.equal(await button('Backpack').isVisible(), false);

    // Use the existing pickup actions at the stump.
    for (const [prop, action, id] of [
      ['backpack', 'take backpack', 'backpack'],
      ['stumpBook', 'take journal', 'observation-journal'],
    ]) {
      const result = await game(([prop, action, id]) => {
        const K = window.__keatland, p = K.enc[prop].position;
        K.encGo(p.x - 900, p.z + 1.3, 0);
        K.advance(0.8);
        if (K.action !== action) return K.action;
        K.interact();
        K.advance(0.8);
        return K.notes.has(id);
      }, [prop, action, id]);
      assert.equal(result, true);
    }
    await game(() => { const K = window.__keatland; K.storyIn(); K.advance(12); });
    await stow('reception-bucket', 'mop bucket');
    await game(() => { const K = window.__keatland; K.storyOut(); K.advance(12); });
    await stow('pebble', 'pebble');
    await stow('crate-a', 'wooden crate');
    assert.deepEqual(await state('crate-a'), {
      count: 1, packed: true, visible: false, collider: false, grip: 0, held: null,
      realm: 'hub', current: 'hub', mass: 1,
    });

    await stow('crate-b', 'wooden crate', 'The backpack is too full for this object.');
    assert.equal((await state('crate-b')).held, 'crate-b');
    await game(() => window.__keatland.fun.physics.world.release(0));
    await stow('plank', 'wooden plank', 'Too large for the backpack.');
    assert.equal((await state('plank')).held, 'plank');
    await game(() => {
      const K = window.__keatland;
      K.fun.physics.world.release(0);
      K.portal();
      K.advance(10);
    });
    await open();
    assert.equal(await dialog.locator('.pack-object img').count(), 3);
    assert.equal(await button('Observation journal').isVisible(), true);
    await press(button('Observation journal'));
    assert.equal(await dialog.getByRole('heading', { name: 'Observation journal' }).isVisible(), true);
    await close();

    await page.reload();
    await enter();
    const before = await state('reception-bucket');
    assert.equal(before.count, 0); // the source realm is still lazy
    await game(() => { const K = window.__keatland; K.portal(); K.advance(10); });
    await open();
    assert.equal(await dialog.locator('.pack-object img').count(), 3);
    assert.equal(await dialog.locator('.pack-object img').evaluateAll((images) => images.every((im) => im.src.startsWith('data:image/png'))), true);
    assert.equal((await state('reception-bucket')).visible, false);
    await press(button('Take out mop bucket'));
    await dialog.waitFor({ state: 'hidden' });
    assert.deepEqual(await state('reception-bucket'), {
      count: 1, packed: false, visible: true, collider: false, grip: 1, held: 'reception-bucket',
      realm: 'gallery', current: 'gallery', mass: 0.7,
    });
    await open();
    assert.equal(await button('Take out pebble').isEnabled(), false);
    assert.equal(await button('Stow mop bucket').isEnabled(), true);

    // A failed write leaves the object in the player's hand.
    await game(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key.endsWith('.prop.reception-bucket')) throw new Error('storage unavailable');
        return set.call(this, key, value);
      };
    });
    await press(button('Stow mop bucket'));
    assert.equal(await page.getByRole('status').textContent(), 'The backpack could not save that move.');
    assert.equal((await state('reception-bucket')).held, 'reception-bucket');
    await close();

    await game(() => {
      const K = window.__keatland;
      K.fun.physics.world.release(0);
      K.advance(4);
      K.portalBack();
      K.advance(12);
      K.storyIn();
      K.advance(12);
    });
    const after = await state('reception-bucket');
    assert.equal(after.count, 1);
    assert.equal(after.packed, false);
    assert.equal(after.realm, 'gallery');
    assert.equal(after.visible || after.collider, false);
    assert.deepEqual(errors, []);
    console.log(`${mobile ? 'iPhone 13 touch emulation' : 'Desktop Chromium'}: acquisition, journal, capacity, portal, reload, retrieval and failed-write recovery passed`);
    await context.close();
  }
} finally {
  await browser.close();
}
