// Run against the production build with Playwright or Playwright Core installed.
// PLAYWRIGHT=playwright-core CHROMIUM=/usr/bin/chromium node tools/test-prop-travel.mjs [url]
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
const key = (page, code, type) => page.keyboard[type === 'keydown' ? 'down' : 'up'](code);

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
    page.on('console', (message) => { if (message.type() === 'error') console.error(message.text()); });
    page.on('pageerror', (error) => { errors.push(error.message); console.error(error.message); });
    const advance = (time) => page.evaluate((time) => window.__keatland.advance(time), time);
    const enter = async () => {
      await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400_000 });
      await page.evaluate(() => { const K = window.__keatland; K.pause(); K.enter(); });
    };
    const tap = async (selector) => {
      const { x, y, width, height } = await page.locator(selector).boundingBox();
      await page.touchscreen.tap(x + width / 2, y + height / 2);
    };
    const act = async () => {
      if (mobile) {
        await page.waitForFunction(() => performance.now() - window.__keatland.touchUI.lastFire >= 250);
        await tap('#touch-ui .t-act');
      }
      else { await key(page, 'KeyE', 'keydown'); await key(page, 'KeyE', 'keyup'); }
    };
    const grab = async () => {
      if (mobile) await act();
      else { await key(page, 'KeyE', 'keydown'); await advance(0.28); await key(page, 'KeyE', 'keyup'); }
      await advance(0.5);
    };
    const snapshot = (id) => page.evaluate((id) => {
      const K = window.__keatland, W = K.fun.physics.world;
      const matches = W.bodies.filter((b) => b.id === id);
      const b = matches[0];
      return {
        realm: K.realm, held: W.holding?.id ?? null, grip: K.fp.grip,
        n: matches.length, location: b?.realm, visible: b?.object.visible,
        pos: b?.object.position.toArray(), rotation: b?.object.quaternion.toArray(),
        nearPlayer: b?.center.distanceTo(K.player.position) < 5,
        collider: W.colliders.some((c) => c.id === id), state: b?.state,
      };
    }, id);

    await page.goto(url.href);
    await enter();
    assert.equal(await page.evaluate(() => !!window.__keatland.touchUI), mobile);
    console.log(`${mobile ? 'Mobile' : 'Desktop'}: world loaded`);
    const id = 'reception-bucket';
    await page.evaluate(() => { const K = window.__keatland; K.storyIn(); K.advance(12); });
    const liftable = (id) => page.evaluate((id) => {
      const W = window.__keatland.fun.physics.world;
      return W.canLift(W.bodies.find((b) => b.id === id));
    }, id);
    assert.equal(await liftable('reception-chair-0'), false);
    const origin = await snapshot(id);
    assert.equal(origin.n, 1);
    assert.equal(origin.location, 'story');
    assert.equal(origin.visible, true);

    const aimed = await page.evaluate((id) => {
      const K = window.__keatland, W = K.fun.physics.world;
      const b = W.bodies.find((b) => b.id === id), p = b.center;
      K.teleport(p.x, p.y, p.z + 1.15);
      K.look(0, Math.atan2(p.y - K.camera.position.y, 1.15));
      K.advance(0.12);
      return K.fun.physics.canGrab();
    }, id);
    assert.equal(aimed, true);
    await grab();
    const pickup = await snapshot(id);
    assert.equal(pickup.held, id);
    assert.equal(pickup.grip, 1);

    // Carry the bucket across the lot using the movement controller.
    await page.evaluate(() => {
      const K = window.__keatland;
      const player = K.player;
      player.position.copy(K.story.root.position).z += 8;
      K.look(Math.PI, 0);
      if (K.touchUI) player.touch.mv.y = -1;
      else player.keys.add('KeyW');
      K.advance(7);
      player.touch.mv.set(0, 0);
      player.keys.delete('KeyW');
    });
    assert.equal(await liftable('reception-chair-0'), true);
    assert.equal(await liftable('motors-dumpster'), false);

    // Stage beside the lectern, then use the normal action control to go through the car portal.
    const action = await page.evaluate(() => {
      const K = window.__keatland;
      K.player.position.copy(K.story.lectern).z += 1.35;
      K.look(0, 0);
      K.advance(0.12);
      return K.action;
    });
    assert.equal(action, 'valet');
    await act();
    await advance(12);
    const hub = await snapshot(id);
    assert.equal(hub.realm, 'hub');
    assert.equal(hub.location, 'hub');
    assert.equal(hub.held, id);
    assert.equal(hub.visible && hub.nearPlayer, true);

    // Interact with the photo cube from its normal approach, then drop a turned prop inside.
    const cubeAction = await page.evaluate(() => {
      const K = window.__keatland, p = K.cubeStand, [x, , z] = K.cubeCenter();
      K.player.position.copy(p);
      K.look(Math.atan2(p.x - x, p.z - z), 0);
      K.advance(0.15);
      return K.action;
    });
    assert.equal(cubeAction, 'enter');
    await act();
    await advance(12);
    const gallery = await snapshot(id);
    assert.equal(gallery.location, 'gallery');
    assert.equal(gallery.held, id);
    assert.equal(gallery.visible && gallery.nearPlayer, true);
    await page.evaluate(() => {
      const K = window.__keatland;
      K.look(K.player.yaw + Math.PI, 0);
      K.advance(0.5);
    });
    const beforeTurn = await snapshot(id);
    if (mobile) await tap('#touch-ui .t-turn');
    else { await key(page, 'KeyR', 'keydown'); await key(page, 'KeyR', 'keyup'); }
    await advance(0.6);
    await act();
    await advance(4);
    const dropped = await snapshot(id);
    assert.equal(dropped.held, null);
    assert.equal(dropped.state, 'sleep');
    assert.equal(dropped.collider, true);
    assert.notDeepEqual(dropped.rotation, beforeTurn.rotation);
    assert.notDeepEqual(dropped.pos, origin.pos);

    // Revisit both realms, including visiting the destination first after a fresh boot.
    for (const reload of [false, true]) {
      if (reload) {
        await page.reload();
        await enter();
        assert.equal(await page.evaluate(() => window.__keatland.built.story), false);
        await page.evaluate(() => { const K = window.__keatland; K.toadGo('gallery'); K.advance(2); });
        const destinationFirst = await snapshot(id);
        assert.equal(destinationFirst.visible && destinationFirst.collider, true);
        assert.deepEqual(destinationFirst.pos, dropped.pos);
        await page.evaluate(() => { const K = window.__keatland; K.portalBack(); K.advance(12); });
      }
      else await page.evaluate(() => { const K = window.__keatland; K.portalBack(); K.advance(12); });
      await page.evaluate(() => { const K = window.__keatland; K.storyIn(); K.advance(12); });
      assert.equal(await liftable('reception-chair-0'), true);
      const oldRoom = await snapshot(id);
      assert.equal(oldRoom.n, 1);
      assert.equal(oldRoom.location, 'gallery');
      assert.equal(oldRoom.visible || oldRoom.collider, false);
      await page.evaluate(() => { const K = window.__keatland; K.storyOut(); K.advance(12); K.portal(); K.advance(12); });
      const restored = await snapshot(id);
      assert.equal(restored.visible && restored.collider, true);
      assert.deepEqual(restored.pos, dropped.pos);
      restored.rotation.forEach((value, i) => assert.ok(Math.abs(value - dropped.rotation[i]) < 1e-9));
    }

    const count = await page.evaluate(() => {
      const K = window.__keatland;
      K.ensureZones();
      const originals = /^(motors-(barrel-[012]|dumpster)|reception-(bucket|plant|stool|chair-[012])|woods-rock-[013])$/;
      return K.fun.physics.world.bodies.filter((b) => b.opts.persist && originals.test(b.id)).length;
    });
    assert.equal(count, 13);
    assert.deepEqual(errors, []);
    console.log(`${mobile ? 'iPhone 13 touch emulation' : 'Desktop Chromium'}: pickup, hidden strength, two portals, turn/drop, absence, revisit and reload passed`);
    await context.close();
  }
} finally {
  await browser.close();
}
