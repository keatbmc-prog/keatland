// Exercise the actual Smithy input paths and compare the rendered palm and
// hammer handle throughout the animation, with the tool in either hand.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(process.env.PW_DIR ? process.env.PW_DIR + '/package.json' : import.meta.url);
const { chromium, devices } = require(process.env.PLAYWRIGHT ?? 'playwright');
const { defaultBrowserType, ...phone } = devices['iPhone 13'];
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const url = new URL('?intro=0&q=mobile', process.argv[2] ?? 'http://127.0.0.1:4176/');

try {
  for (const touch of [false, true]) {
    const context = await browser.newContext(touch ? phone : { viewport: { width: 960, height: 640 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url.href);
    await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 300_000 });
    await page.evaluate(() => {
      const K = window.__keatland;
      K.pause(); K.enter(); K.smithyGo(-1.55, -0.28);
      const S = K.smithy, w = S.work, world = K.fun.physics.world;
      world.grab(w.tongs, 'left');
      world.grab(w.hammer);
      K.fp.setHold({ grip: 1, spread: 0.3 });
      const stock = w.pieces.find(p => p.kind === 'bar');
      stock.mesh.position.copy(S.site.position).add(stock.body.center.clone().set(-1.55, 0.83, -1.15));
      stock.mesh.quaternion.identity();
      stock.body.syncFromObject();
      world.settle(stock.body);
      stock.temp.fill(1150);
      K.advance(0.4);
      const point = stock.ringWorld(stock.n >> 1);
      point.y += stock.t[stock.n >> 1] / 2;
      const aim = point.sub(K.camera.position);
      K.look(Math.atan2(-aim.x, -aim.z), Math.atan2(aim.y, Math.hypot(aim.x, aim.z)));
      K.advance(0.15);
      window.hammerTestStock = stock;
    });

    const sample = (side, dt) => page.evaluate(({ side, dt }) => {
      const K = window.__keatland;
      if (dt) K.advance(dt, 0.01);
      const { fp } = K, w = K.smithy.work;
      const palm = side === 'right' ? fp.handPivot : fp.leftHand.root;
      const hammer = w.hammer.object;
      const p = hammer.position.clone();
      const grip = hammer.localToWorld(p.set(0, 0, -0.045));
      const at = palm.localToWorld(hammer.position.clone().set(0, -0.027, -0.093));
      return {
        grip: grip.toArray(), gap: at.distanceTo(grip), wrist: palm.getWorldQuaternion(hammer.quaternion.clone()).toArray(),
        hitCount: w.strikes.count, moved: w.strikes.last?.moved,
        holding: K.fun.physics.world.hand(side)?.id,
        other: K.fun.physics.world.hand(side === 'left' ? 'right' : 'left')?.id,
      };
    }, { side, dt });

    for (const side of ['right', 'left']) {
      if (side === 'left') {
        if (touch) {
          await page.getByRole('button', { name: 'Hands', exact: true }).tap();
          await page.getByRole('button', { name: 'Swap', exact: true }).tap();
        } else await page.keyboard.press('z');
        await page.evaluate(() => window.__keatland.advance(0.35));
      }
      const rest = await sample(side, 0);
      assert.equal(rest.holding, 'smithy:hammer');
      assert.equal(rest.other, 'smithy:tongs');
      assert.ok(rest.gap < 1e-6, 'The palm sits on the handle at rest.');

      if (!touch) await page.keyboard.press(side === 'right' ? 'f' : 't');
      else if (side === 'left') await page.getByRole('button', { name: 'Use L', exact: true }).tap();
      else {
        const b = await page.locator('.t-throw').boundingBox();
        await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
      }

      const windup = await sample(side, 0.065);
      const impact = await sample(side, 0.09);
      const recovery = await sample(side, 0.14);
      const rested = await sample(side, 0.18);
      for (const pose of [windup, impact, recovery, rested]) {
        assert.ok(pose.gap < 1e-6, 'The palm stays on the handle through the swing.');
        assert.equal(pose.other, 'smithy:tongs');
      }
      assert.notDeepEqual(windup.wrist, impact.wrist, 'The wrist rotates with the blow.');
      assert.ok(impact.grip.some((v, i) => Math.abs(v - rest.grip[i]) > 0.1), 'The hand follows the swing’s full reach.');
      assert.equal(windup.hitCount, rest.hitCount);
      assert.equal(rested.hitCount, rest.hitCount + 1, 'A swing strikes once at the original impact time.');
      assert.equal(rested.moved, true, 'The hot workpiece still deforms.');
    }
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`${touch ? 'iPhone emulation' : 'Desktop'}: both hands tracked windup, impact, and recovery while the other hand kept the tongs.`);
  }
} finally {
  await browser.close();
}
