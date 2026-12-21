// Run on the Vite development server so stage and stock shortcuts are available.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium, devices } = require(process.env.PLAYWRIGHT ?? 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const url = new URL(process.argv[2] ?? 'http://localhost:4177/');
url.searchParams.set('intro', '0');
url.searchParams.set('q', 'mobile');
const { defaultBrowserType, ...phone } = devices['iPhone 13'];

try {
  for (const mobile of [false, true]) {
    const context = await browser.newContext(mobile ? phone : { viewport: { width: 720, height: 500 } });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', (e) => { errors.push(e.message); console.error(e.message); });
    await page.addInitScript(() => {
      // The test advances the game clock explicitly. Leave input animation frames
      // available, but avoid rendering the same world between scripted updates.
      const request = window.requestAnimationFrame;
      window.requestAnimationFrame = (fn) => fn.name === 'frame' ? 0 : request.call(window, fn);
    });
    await page.goto(url.href);
    const enter = async () => {
      await page.waitForFunction(() => window.__keatland?.ready, null, { polling: 250, timeout: 300_000 });
      await page.evaluate(() => {
        const K = window.__keatland;
        K.pause(true); K.enter(); K.smithyGo(4.18, -2.15);
        window.testSmithy = {
          run(seconds) { for (let t = 0; t < seconds; t += 1 / 30) K.advance(1 / 30, 1 / 30); },
          look(p) { const d = p.clone().sub(K.camera.position); K.look(Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z))); K.advance(0.03); },
          put(wp, x, y, z, yaw = 0) {
            const S = K.smithy, b = wp.body;
            wp.mesh.position.set(x, y, z).add(S.site.position);
            wp.mesh.rotation.set(0, yaw, 0); wp.mesh.updateMatrixWorld(true);
            b.syncFromObject(); b.vel.set(0, 0, 0); b.state = 'sleep';
          },
        };
        testSmithy.run(0.15);
      });
    };
    await enter();
    console.log(mobile ? 'Phone workshop ready' : 'Desktop workshop ready');
    const picked = await page.evaluate(() => {
      const K = window.__keatland, S = K.smithy;
      window.wood = S.dev.stock('wood');
      testSmithy.put(wood, 5.24, 0.944, -2.4, Math.PI / 2);
      const drill = K.fun.physics.world.bodies.find((b) => b.id === 'smithy:drill');
      testSmithy.look(drill.center);
      return K.fun.physics.canGrab();
    });
    assert.equal(picked, true);
    const tap = async (selector) => {
      const { x, y, width, height } = await page.locator(selector).boundingBox();
      await page.touchscreen.tap(x + width / 2, y + height / 2);
    };
    if (mobile) await tap('#touch-ui .t-act');
    else await page.keyboard.press('e');

    const aim = await page.evaluate(() => {
      const K = window.__keatland, S = K.smithy, d = K.fun.physics.world.holding;
      const p = wood.ringWorld(wood.n >> 1);
      testSmithy.look(p);
      return { holding: d?.id, aimed: S.work.aimStrike().wp === wood };
    });
    assert.deepEqual(aim, { holding: 'smithy:drill', aimed: true });
    for (let i = 0; i < 3; i++) {
      if (mobile) await tap('#touch-ui .t-throw');
      else await page.keyboard.press('f');
      await page.evaluate(() => testSmithy.run(0.35));
    }
    const bored = await page.evaluate(() => Array.from(wood.holes).findIndex((v) => v >= 1));
    assert.ok(bored > 0, 'input drills a physical opening');

    const craft = await page.evaluate((hole) => {
      const K = window.__keatland, S = K.smithy, d = S.dev, w = S.work, world = K.fun.physics.world;
      K.fun.physics.letGo();
      const before = wood.w[wood.n >> 1];
      d.operate('shave', wood, wood.n >> 1); d.operate('shave', wood, wood.n >> 1);
      const bar = d.stock('bar'); d.heat(bar);
      const mass = bar.mass, bars = new Set(w.pieces);
      testSmithy.put(bar, -1.53, 0.812, -1.15);
      for (let i = 0; i < 3; i++) d.operate('cut', bar, bar.n >> 2);
      const fragment = w.pieces.find((p) => !bars.has(p));
      if (!fragment) return { cut: false };
      const conserved = Math.abs(bar.mass + fragment.mass - mass) < 0.00001;
      const head = bar.length < fragment.length ? bar : fragment;
      d.heat(head, 22);
      testSmithy.put(head, 5.34, 0.937, -2.4);
      const mid = head.n >> 1;
      for (let i = 0; i < 5; i++) d.operate('drill', head, mid);
      const joined = d.operate('rivet', wood, hole);
      const carried = world.grab(wood.body);
      if (carried) { K.fun.physics.useHeld(); world.release(0); }
      testSmithy.put(wood, 5.33, 0.977, -2.31);
      S.saveNow();
      return { cut: true, conserved, joined, carved: wood.w[wood.n >> 1] < before, carried,
        kind: wood.body.tool, id: wood.id, component: head.id, mass: wood.mass };
    }, bored);
    assert.equal(craft.cut, true);
    assert.equal(craft.conserved, true);
    assert.equal(craft.carved, true);
    assert.equal(craft.joined, true);
    assert.equal(craft.carried, true);
    assert.equal(craft.kind, 'crafted hammer');

    if (!mobile) {
      const lifecycle = await page.evaluate(() => {
        const K = window.__keatland, d = K.smithy.dev;
        const visible = [];
        for (let i = 0; i < 8; i++) {
          d.cinderpeed.stage(i); testSmithy.run(1.2);
          visible.push([d.cinderpeed.state().stage, d.cinderpeed.state().visible]);
        }
        d.cinderpeed.stage(8); testSmithy.run(11);
        const passing = d.cinderpeed.state();
        K.smithy.saveNow();
        return { visible, passing };
      });
      assert.deepEqual(lifecycle.visible, Array.from({ length: 8 }, (_, i) => [i, true]));
      assert.equal(lifecycle.passing.activity, 'passing');
      assert.equal(lifecycle.passing.visible, true);
    }

    await page.reload();
    await enter();
    const loaded = await page.evaluate(({ id, component }) => {
      const S = window.__keatland.smithy, wp = S.work.pieces.find((p) => p.id === id);
      return { kind: wp?.body.tool, component: wp?.components[0]?.piece.id === component, mass: wp?.mass,
        encounter: S.dev.cinderpeed.state() };
    }, craft);
    assert.equal(loaded.kind, 'crafted hammer');
    assert.equal(loaded.component, true);
    assert.ok(Math.abs(loaded.mass - craft.mass) < 0.00002);
    if (!mobile) {
      assert.equal(loaded.encounter.stage, 8);
      assert.ok(loaded.encounter.event > 0);
      const repeats = await page.evaluate(() => {
        const K = window.__keatland, S = K.smithy, d = S.dev.cinderpeed;
        testSmithy.run(23);
        const first = d.state();
        d.qualify(49); testSmithy.run(10);
        const early = d.state();
        d.qualify(1); testSmithy.run(30);
        const repeat = d.state();
        K.smithyOut(); testSmithy.run(5);
        const out = K.realm;
        K.smithyIn(); testSmithy.run(5);
        return { first, early, repeat, out, back: K.realm, id: S.work.pieces.find((p) => p.components.length)?.id };
      });
      assert.equal(repeats.first.seen, 1);
      assert.equal(repeats.early.eligible, 1);
      assert.equal(repeats.repeat.eligible, 2);
      assert.ok(repeats.repeat.event >= 0 || repeats.repeat.seen === 2);
      assert.equal(repeats.out, 'hub');
      assert.equal(repeats.back, 'smithy');
      assert.equal(repeats.id, craft.id);
    }
    assert.deepEqual(errors, []);
    console.log(mobile ? 'PASS phone controls, construction and reload' : 'PASS desktop controls, construction, portals, reload and all Cinderpeed stages');
    await context.close();
  }
} finally {
  await browser.close();
}
