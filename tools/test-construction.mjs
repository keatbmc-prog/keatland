// Run against the built game. Browser inputs exercise the public controls;
// the existing test hook stages reachable pieces and advances the simulation.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(process.env.PW_DIR ? process.env.PW_DIR + '/package.json' : import.meta.url);
const { chromium, devices } = require(process.env.PLAYWRIGHT ?? 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const url = new URL(process.argv[2] ?? 'http://localhost:4176/');
url.search = '?intro=0&q=mobile';
const { defaultBrowserType, ...phone } = devices['iPhone 13'];

try {
  for (const mobile of [false, true]) {
    const context = await browser.newContext(mobile ? phone : { viewport: { width: 1024, height: 640 } });
    if (process.env.DEVICE && process.env.DEVICE !== (mobile ? 'mobile' : 'desktop')) { await context.close(); continue; }
    if (!mobile) await context.addInitScript(() => {
      Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8 });
      Object.defineProperty(navigator, 'deviceMemory', { value: 8 });
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const enter = async () => {
      await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400_000 });
      await page.evaluate(() => {
        const K = window.__keatland, W = K.fun.physics.world;
        K.pause(); K.enter(); K.advance(0.06);
        window.Lab = {
          K, W,
          body: id => W.bodies.find(b => b.id === id || b.id === 'construction:' + id),
          put(id, x, y, z, yaw = 0) {
            const b = this.body(id);
            b.object.position.set(x, y, z);
            b.object.rotation.set(0, yaw, 0);
            b.syncFromObject(); b.vel.set(0, 0, 0); b.state = 'sleep';
          },
          look(x, y, z) {
            const p = K.camera.position;
            K.look(Math.atan2(p.x - x, p.z - z), Math.atan2(y - p.y, Math.hypot(p.x - x, p.z - z)));
            K.advance(0.06);
          },
          at(id) { this.look(...this.body(id).center.toArray()); },
        };
      });
    };
    const advance = s => page.evaluate(s => window.Lab.K.advance(s), s);
    const tap = async (name) => {
      const b = page.getByRole('button', { name, exact: true });
      await b.tap({ timeout: 30000 });
    };
    const press = async (key, name) => {
      if (!mobile) return page.keyboard.press(key);
      if (name === 'Use R') {
        const r = await page.locator('.t-throw').boundingBox();
        return page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
      }
      if (['Swap', 'Brace', 'Unbrace', 'Align L', 'Align R'].includes(name)) {
        if (await page.getByRole('button', { name: 'Done', exact: true }).isVisible()) await tap('Done');
        await tap('Hands');
      }
      return tap(name);
    };
    const act = async () => {
      if (!mobile) { await page.keyboard.press('e'); return; }
      await page.waitForFunction(() => performance.now() - window.Lab.K.touchUI.lastFire >= 250);
      const c = await page.evaluate(() => window.Lab.K.touchUI.actCenter());
      await page.touchscreen.tap(c.x, c.y);
    };
    const hands = () => page.evaluate(() => [window.Lab.W.holding?.id, window.Lab.W.offhand?.id]);
    const part = id => 'construction:' + id;

    await page.goto(url.href);
    await enter();
    await page.evaluate(() => {
      const K = window.Lab.K, p = K.enc.backpack.position;
      K.encGo(p.x - 900, p.z + 1.3, 0);
      K.advance(0.8); K.interact(); K.advance(0.8);
      if (!K.notes.has('backpack')) throw new Error('Backpack pickup failed');
      K.hubNow();
    });
    await page.evaluate(() => {
      const L = window.Lab;
      L.K.teleport(0, L.K.collision.groundAt(0, 22, 50, 100), 22);
      const y = L.K.player.position.y;
      L.put('board-0', -0.46, y + 0.64, 20.65);
      L.put('scrap-0', 0.67, y + 0.64, 20.55, 0.24);
      L.at('board-0');
    });
    await press('q', 'Grab L'); await advance(0.45);
    assert.deepEqual(await hands(), [undefined, part('board-0')]);
    await page.evaluate(() => window.Lab.at('scrap-0'));
    await act(); await advance(0.45);
    assert.deepEqual(await hands(), [part('scrap-0'), part('board-0')]);
    await press('z', 'Swap'); await advance(0.45);
    assert.deepEqual(await hands(), [part('board-0'), part('scrap-0')]);
    await press('y', 'Align L');
    const prior = await page.evaluate(() => window.Lab.W.offhand.center.toArray());
    if (mobile) {
      const cdp = await context.newCDPSession(page);
      const box = await page.getByRole('button', { name: 'Move ↔↕', exact: true }).boundingBox();
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 26, y: y - 18 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('PageUp');
    }
    await advance(0.45);
    assert.notDeepEqual(await page.evaluate(() => window.Lab.W.offhand.center.toArray()), prior);
    await press('Alt+b', 'Steady');
    if (mobile) await page.getByRole('button', { name: 'Unsteady', exact: true }).waitFor();
    await advance(0.06);
    const pinned = await page.evaluate(() => {
      const { K, W } = window.Lab, before = W.offhand.center.clone();
      K.look(K.player.yaw + 0.45, K.player.pitch); K.advance(0.45);
      return W.offhand.center.distanceTo(before);
    });
    assert.equal(pinned, 0);
    await press('q', 'Set L'); await advance(0.12);
    await press('x', 'Brace'); await advance(0.05);
    assert.deepEqual(await hands(), [part('board-0'), part('board-0')]);
    await press('x', 'Unbrace');
    await act(); await advance(0.4);
    assert.deepEqual(await hands(), [undefined, undefined]);

    const strength = await page.evaluate(() => {
      const { W, body } = window.Lab, b = body('menhir');
      W.strength = 0;
      const locked = !W.grab(b, 'right', true);
      W.strength = 11;
      const one = W.grab(b, 'right');
      const two = W.grab(b, 'right', true);
      W.release(); W.strength = 0;
      return { locked, one, two, empty: !W.holding && !W.offhand };
    });
    assert.deepEqual(strength, { locked: true, one: false, two: true, empty: true });

    // Stage a freely chosen wood/metal seam, with the nail supply in reach.
    // Pick up the hammer and use it through the normal right-hand controls.
    await page.evaluate(() => {
      const L = window.Lab, y = L.K.player.position.y;
      L.put('board-0', 0, y + 0.0275, 20.75);
      L.put('scrap-0', 0.15, y + 0.074, 20.75, 0.24);
      L.put('nails', -0.65, y + 0.0325, 20.83);
      L.put('hammer', 0.58, y + 0.09, 20.85);
      L.at('hammer');
    });
    await act(); await advance(0.45);
    assert.deepEqual(await hands(), [part('hammer'), undefined]);
    await page.evaluate(() => {
      const L = window.Lab, p = L.body('scrap-0').center;
      L.look(p.x, p.y + 0.019, p.z + 0.082);
    });
    const seam = page.locator('.manipulation-note');
    assert.match(await seam.textContent(), /Drive nail/);
    await press('f', 'Use R'); await advance(0.6);
    const result = () => page.evaluate(() => {
      const L = window.Lab, a = L.body('board-0'), b = L.body('scrap-0'), root = a.assembly;
      return {
        realm: a.realm, joint: root?.links[0]?.method, same: !!root && root === b.assembly,
        mass: root?.mass, relative: b.object.position.clone().sub(a.object.position).applyQuaternion(a.inverse).toArray(),
        rotation: b.object.quaternion.clone().premultiply(a.inverse).toArray(),
        stock: L.body('nails').stock, count: L.W.bodies.filter(p => p.id === a.id || p.id === b.id).length,
      };
    });
    const built = await result();
    assert.equal(built.joint, 'nail');
    assert.equal(built.same, true);
    assert.equal(built.mass, 1.35);
    assert.equal(built.stock, 47);
    await act();
    await page.evaluate(() => {
      const L = window.Lab;
      L.put('hammer', -1.2, L.K.player.position.y + 0.16, 20.15);
      L.at('board-0');
    });
    await act(); await advance(0.5);
    assert.match((await hands())[0], /^assembly:/);
    await page.evaluate(() => { const { K } = window.Lab; K.portal(); K.advance(12); });
    assert.match((await hands())[0], /^assembly:/);
    assert.equal((await result()).realm, 'gallery');
    await act(); await advance(3);
    const placed = await result();
    await page.reload(); await enter();
    await page.evaluate(() => { const { K } = window.Lab; K.toadGo('gallery'); K.advance(3); });
    const restored = await result();
    assert.equal(restored.realm, 'gallery');
    assert.equal(restored.same, true);
    assert.equal(restored.count, 2);
    assert.equal(restored.stock, 47);
    for (const field of ['relative', 'rotation']) restored[field].forEach((n, i) => assert.ok(Math.abs(n - placed[field][i]) < 1e-8));

    // Carry the compound back through its exit, then pull the marked nail.
    await page.evaluate(() => {
      const L = window.Lab, b = L.body('board-0').assembly;
      if (!L.W.grab(b)) throw new Error('Restored construction could not be lifted');
      L.K.portalBack(); L.K.advance(12);
      L.W.release(0); L.K.advance(2);
      const a = L.body('board-0');
      const p = a.center;
      L.put('hammer', p.x + 0.65, p.y + 0.06, p.z);
      L.K.player.position.set(p.x, L.K.collision.groundAt(p.x, p.z + 1.4, 50, 100), p.z + 1.4);
      L.K.advance(0.06);
      L.at('hammer');
    });
    await press('q', 'Grab L'); await advance(0.4);
    assert.equal((await hands())[1], part('hammer'));
    await page.evaluate(() => {
      const L = window.Lab, a = L.body('board-0'), j = a.assembly.links[0];
      const p = a.center.clone().fromArray(j.atA).applyQuaternion(a.object.quaternion).add(a.object.position);
      L.look(...p.toArray());
    });
    assert.match(await seam.textContent(), /Pull nail/);
    await press('t', 'Use L'); await advance(0.6);
    assert.equal((await result()).same, false);
    // Adhesive also accepts non-wood parts. Pack the small compound, reload
    // while it is in the backpack, then remove the bond with the scraper.
    await page.evaluate(() => {
      const L = window.Lab;
      L.K.teleport(0, L.K.collision.groundAt(0, 22, 50, 100), 22);
      const y = L.K.player.position.y;
      L.put('scrap-1', 0, y + 0.019, 20.72);
      L.put('scrap-2', 0.04, y + 0.057, 20.72);
      L.put('adhesive', 0.64, y + 0.055, 20.94);
      L.at('adhesive');
    });
    await act(); await advance(0.35);
    await page.evaluate(() => {
      const L = window.Lab, p = L.body('scrap-2').center;
      L.look(p.x, p.y + 0.01, p.z + 0.097);
    });
    assert.match(await seam.textContent(), /Apply adhesive/);
    await press('f', 'Use R'); await advance(0.6);
    assert.equal(await page.evaluate(() => window.Lab.body('scrap-1').assembly?.links[0]?.method), 'adhesive');
    await act(); await advance(0.2);
    await page.evaluate(() => {
      const L = window.Lab;
      L.put('adhesive', -1.2, L.K.player.position.y + 0.16, 20.15);
      L.at('scrap-2');
    });
    await act(); await advance(0.5);
    assert.match((await hands())[0], /^assembly:/);
    const pack = async () => mobile ? tap('Backpack') : page.keyboard.press('i');
    const inventoryButton = async (name) => {
      const b = page.getByRole('button', { name, exact: true });
      if (mobile) await b.tap({ timeout: 30000 });
      else await b.click({ timeout: 30000 });
    };
    await pack();
    await inventoryButton('Stow construction');
    assert.equal(await page.evaluate(() => {
      const L = window.Lab, p = L.K.fun.physics.backpack.items();
      return p.length === 1 && p[0].parts.length === 2 && !L.body('scrap-2').object.visible;
    }), true);
    await page.reload(); await enter();
    await pack();
    await inventoryButton('Take out construction');
    assert.match((await hands())[0], /^assembly:/);

    await page.evaluate(() => {
      const L = window.Lab;
      L.K.teleport(0, L.K.collision.groundAt(0, 22, 50, 100), 22);
      L.W.release(0); L.K.advance(0.4);
      const a = L.body('scrap-1'), b = a.assembly;
      b.object.position.set(0, L.K.player.position.y + 0.019, 20.73);
      b.object.quaternion.identity(); b.syncFromObject(); b.syncParts(); b.state = 'sleep';
      L.put('scraper', 0.62, L.K.player.position.y + 0.055, 20.98);
      L.at('scraper');
    });
    await press('q', 'Grab L'); await advance(0.36);
    assert.equal((await hands())[1], part('scraper'));
    await page.evaluate(() => {
      const L = window.Lab, a = L.body('scrap-1'), j = a.assembly.links[0], owner = L.body(j.a);
      const point = owner.center.clone().fromArray(j.atA).applyQuaternion(owner.object.quaternion).add(owner.object.position);
      L.look(...point.toArray());
    });
    assert.match(await seam.textContent(), /Pry bond/);
    await press('t', 'Use L'); await advance(0.6);
    assert.equal(await page.evaluate(() => !!window.Lab.body('scrap-1').assembly), false);
    assert.deepEqual(errors, []);
    console.log(`${mobile ? 'iPhone 13 emulation' : 'Desktop Chromium'}: hands, alignment, brace, tool use, nails, adhesive, compound travel, packing, reload, and disassembly passed`);
    await context.close();
  }
} finally {
  await browser.close();
}
