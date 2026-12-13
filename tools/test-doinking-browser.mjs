// PLAYWRIGHT=playwright-core CHROMIUM=/usr/bin/chromium node tools/test-doinking-browser.mjs [url] [controls|graphics]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(process.env.PW_DIR ? process.env.PW_DIR + '/package.json' : import.meta.url);
const { chromium, devices } = require(process.env.PLAYWRIGHT ?? 'playwright');
const url = new URL(process.argv[2] ?? 'http://localhost:4173/');
const graphics = process.argv[3] === 'graphics';
url.searchParams.set('intro', '0');
url.searchParams.set('q', 'mobile');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-accelerated-2d-canvas', '--disable-gpu-compositing'],
});
const { defaultBrowserType, ...phone } = devices['iPhone 13'];

try {
  for (const mobile of [false, true]) {
    const label = mobile ? 'iPhone 13 touch emulation' : 'Desktop Chromium';
    const context = await browser.newContext(mobile ? phone : { viewport: { width: 832, height: 520 } });
    if (!mobile) await context.addInitScript(() => {
      Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8 });
      Object.defineProperty(navigator, 'deviceMemory', { value: 8 });
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => { errors.push(e.message); console.error(e.message); });
    page.on('console', (m) => { if (m.type() === 'error' && m.text().includes('Shader Error')) errors.push(m.text()); });

    // The dev-server controls mode exercises the full simulation and real input
    // with manually stepped frames. The graphics mode uses the untouched page.
    if (!graphics && url.port === '4174') {
      await page.route(/\/src\/(main|story\/sky|zones\/works\/works|ui\/toadNav)\.js(?:\?.*)?$/, async (route) => {
        const response = await route.fetch();
        const body = (await response.text())
          .replaceAll('renderer.compile(scene, camera);', '')
          .replace('this.renderer.compile(this.scene, this.camera);', '')
          .replace('this.renderer.render(this.scene, this.camera);', '')
          .replace('pm.fromScene(env, 0.04).texture', 'null')
          .replace('pm.fromScene(env, 0.02).texture', 'null')
          .replace('pmrem.fromScene(new RoomEnvironment(), 0.04).texture', 'null')
          .replace('\n  frame();', '');
        await route.fulfill({ response, body });
      });
    }
    const game = (fn, arg) => page.evaluate(fn, arg);
    const advance = (seconds) => game((s) => window.__keatland.advance(s, 1 / 60), seconds);
    const ready = async () => {
      await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400_000 });
      await game(() => { const K = window.__keatland; K.pause(); K.enter(); K.advance(.04); });
    };
    await page.goto(url.href, { timeout: 90_000 });
    await ready();
    assert.equal(await game(() => !!window.__keatland.touchUI), mobile);
    console.log(label + ': game ready');

    const stage = (id, pitch = 0) => game(([id, pitch]) => {
      const K = window.__keatland, W = K.fun.physics.world;
      K.teleport(0, 0, 25.1, 0, pitch);
      const b = W.bodies.find((b) => b.id === id);
      b.vel.set(0, 0, 0);
      b.center.copy(K.camera.position); b.center.z -= 1;
      b.syncToObject();
      W.grab(b);
      K.fp.setHold({ grip: 1, spread: .3 });
      K.advance(.28);
    }, [id, pitch]);
    if (graphics) {
      await stage('plank');
      const stats = await game(() => {
        const K = window.__keatland;
        const W = K.fun.physics.world;
        for (const id of ['crate-a', 'crate-b', 'jar']) {
          const b = W.bodies.find((o) => o.id === id);
          W.wake(b); b.vel.z -= 2.8;
        }
        K.fun.physics.useHeld('swing');
        K.advance(.19);
        const start = performance.now();
        K.renderOnce();
        const gl = K.renderer.getContext();
        gl.finish();
        const firstMs = Math.round(performance.now() - start);
        const elapsed = performance.now();
        for (let i = 0; i < 3; i++) { K.advance(.04); K.renderOnce(); gl.finish(); }
        return { calls: K.renderer.info.render.calls, triangles: K.renderer.info.render.triangles,
          firstMs, frameMs: Math.round((performance.now() - elapsed) / 3), webgl: !gl.isContextLost() };
      });
      assert.ok(stats.webgl && stats.calls > 0);
      assert.deepEqual(errors, []);
      console.log(label + ' rendered hub with held plank + moving props: ' + JSON.stringify(stats));
      if (process.env.KEATLAND_SHOTS) await page.screenshot({ path: process.env.KEATLAND_SHOTS + (mobile ? '-mobile.png' : '-desktop.png'), timeout: 150_000 });
      await context.close();
      continue;
    }

    const throwButton = mobile ? '#touch-ui .t-throw' : '.desktop-throw';
    const touch = mobile ? await context.newCDPSession(page) : null;
    let finger;
    const begin = async () => {
      if (!touch) { await page.keyboard.down('g'); return; }
      const r = await page.locator(throwButton).boundingBox();
      finger = { x: r.x + r.width / 2, y: r.y + r.height / 2, id: 1 };
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger] });
    };
    const finish = () => touch ? touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : page.keyboard.up('g');
    const shot = (id) => game((id) => {
      const K = window.__keatland, physics = K.fun.physics;
      const b = physics.world.bodies.find((b) => b.id === id);
      return { id: physics.world.holding?.id, progress: physics.chargeProgress(), velocity: b.vel.toArray(), realm: b.realm,
        condition: b.condition ?? 0, packed: !!b.packed, visible: b.object.visible };
    }, id);

    await stage('pebble');
    await begin();
    await finish();
    const quick = await shot('pebble');
    assert.equal(quick.id, undefined);
    assert.ok(quick.velocity[2] < -2 && quick.velocity[2] > -6, JSON.stringify(quick));

    await stage('pebble');
    await begin();
    await advance(.57);
    const partial = await shot('pebble');
    assert.ok(partial.progress > .38 && partial.progress < 1);
    assert.equal(partial.id, 'pebble');
    assert.equal(await page.locator(throwButton).evaluate((el) => el.classList.contains('charging')), true);
    if (mobile) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...finger, x: finger.x - 76 }] });
      await advance(.12);
      assert.ok(Math.abs(await game(() => window.__keatland.player.yaw)) > .01);
    }
    await game(() => window.__keatland.look(Math.PI / 2, 0));
    await finish();
    const aimed = await shot('pebble');
    assert.ok(aimed.velocity[0] < quick.velocity[2] * 1.7 && Math.abs(aimed.velocity[2]) < .01, JSON.stringify(aimed));

    await stage('pebble');
    await begin();
    // Movement must remain available while the charge is held at its ceiling.
    const start = await game(() => window.__keatland.player.position.z);
    if (mobile) await game(() => window.__keatland.player.touch.mv.set(0, -.55));
    else await page.keyboard.down('w');
    await advance(1.7);
    if (mobile) await game(() => window.__keatland.player.touch.mv.set(0, 0));
    else await page.keyboard.up('w');
    assert.ok(await game(() => window.__keatland.player.position.z) < start - .25);
    assert.equal((await shot('pebble')).id, 'pebble');
    assert.equal((await shot('pebble')).progress, 1);
    await finish();
    const full = await shot('pebble');
    assert.equal(full.id, undefined);
    assert.ok(full.velocity[2] < -12, JSON.stringify(full));

    await stage('plank');
    if (mobile) await page.locator('.t-strike').tap({ force: true });
    else await page.keyboard.press('f');
    assert.equal(await game(() => { const w = window.__keatland.fun.physics.world; return w.doinking.striking(w.holding); }), true);
    await advance(.95);
    if (mobile) {
      const r = await page.locator('.t-strike').boundingBox();
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x + r.width / 2, y: r.y + r.height / 2, id: 1 }] });
      await page.waitForTimeout(285);
      await finish();
    } else await page.keyboard.press('Shift+f');
    assert.equal(await game(() => { const w = window.__keatland.fun.physics.world; return w.doinking.striking(w.holding); }), true);
    await game(() => window.__keatland.fun.physics.world.release(0));

    await stage('jar', -.62);
    await begin();
    await advance(1.4);
    await finish();
    await advance(1.4);
    const chipped = await shot('jar');
    assert.ok(chipped.condition > 0, JSON.stringify(chipped));

    const pack = () => mobile ? page.getByRole('button', { name: 'Backpack', exact: true }).tap() : page.keyboard.press('i');
    const dialog = page.getByRole('dialog');
    const act = (name) => {
      const button = dialog.getByRole('button', { name, exact: true });
      return mobile ? button.tap() : button.click();
    };
    await game(() => {
      const K = window.__keatland, w = K.fun.physics.world;
      K.notes.acquire('backpack');
      w.grab(w.bodies.find((b) => b.id === 'jar'));
      K.advance(.08);
    });
    await pack();
    await act('Stow clay jar');
    await act('Close');
    assert.equal((await shot('jar')).visible, false);
    await game(() => { const K = window.__keatland; K.portal(); K.advance(8); });
    await pack();
    await act('Take out clay jar');
    await dialog.waitFor({ state: 'hidden' });
    assert.deepEqual(await shot('jar').then(({ id, realm, condition }) => ({ id, realm, condition })), {
      id: 'jar', realm: 'gallery', condition: chipped.condition,
    });
    await game(() => { const K = window.__keatland; K.fun.physics.letGo(); K.advance(2); K.ensureZones(); });
    const settled = await shot('jar');
    assert.ok(settled.condition >= chipped.condition);
    const inventory = await game(() => {
      const K = window.__keatland;
      const w = K.fun.physics.world;
      const bodies = w.bodies.filter((b) => b.opts.persist || b.opts.fixture);
      return { total: bodies.length, distinct: new Set(bodies.map((b) => b.id)).size };
    });
    assert.equal(inventory.total, inventory.distinct);
    assert.ok(inventory.total - 21 >= 20 && inventory.total - 21 <= 30, JSON.stringify(inventory));

    await page.reload({ timeout: 120_000 });
    await ready();
    const restored = await shot('jar');
    assert.equal(restored.condition, settled.condition);
    assert.equal(restored.realm, 'gallery');
    assert.equal(restored.visible, false);
    await game(() => { const K = window.__keatland; K.storyGo(0, 8); });
    const locked = await game(() => {
      const W = window.__keatland.fun.physics.world;
      const b = W.bodies.find((b) => b.id === 'reception-vending-machine');
      W.strength = 95.99;
      const before = W.canLift(b);
      W.strength = 96;
      return !before && W.canLift(b);
    });
    assert.equal(locked, true);
    const tool = await game(() => {
      const K = window.__keatland;
      K.smithyGo(-.8, -.9);
      const f = K.fun.physics, hammer = f.world.bodies.find((b) => b.id === 'smithy:hammer');
      return f.world.grab(hammer) && f.holdingTool() && !f.beginThrow()
        && f.useHeld() && !f.world.doinking.striking(hammer);
    });
    assert.equal(tool, true);
    assert.deepEqual(errors, []);
    console.log(label + ': swing, thrust, quick/partial/full throws, live aim and movement, packed wear, portal, reload, lift gates and Smithy tool dispatch passed. ' + (inventory.total - 21) + ' added objects');
    await context.close();
  }
} finally {
  await browser.close();
}
