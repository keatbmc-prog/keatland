// Exercise the production controls with a larger fixed layout viewport than
// the visible page, as can happen when a mobile browser shows its toolbar.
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
  const context = await browser.newContext(phone);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url.href);
  await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 300_000 });
  await page.evaluate(() => {
    const K = window.__keatland;
    K.pause(); K.enter(); K.smithyGo(-1, -0.8);
    const { work } = K.smithy;
    const world = K.fun.physics.world;
    world.grab(work.tongs, 'left');
    world.grab(work.pieces.find(p => p.kind === 'bar').body);
    K.advance(0.1);
  });

  async function setChrome({ covered, left = 0, right = 0, top = 0, event = 'resize' }) {
    return page.evaluate(async ({ covered, left, right, top, event }) => {
      const viewport = window.visualViewport;
      const frame = document.querySelector('#touch-ui').getBoundingClientRect();
      const height = frame.height - covered - top;
      // Report the smaller height through *both* JS APIs. The fixed
      // containing block still has its original CSS height.
      for (const [key, value] of Object.entries({ height, width: frame.width - left - right, offsetTop: top, offsetLeft: left })) {
        Object.defineProperty(viewport, key, { configurable: true, value });
      }
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
      viewport.dispatchEvent(new Event(event));
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return { bottom: top + height, left, right: frame.right - right };
    }, { covered, left, right, top, event });
  }

  async function verify(visible, mode) {
    const layout = await page.evaluate(() => {
      const K = window.__keatland;
      const panel = document.querySelector('#hand-controls');
      const visible = e => getComputedStyle(e).visibility === 'visible' && !!e.getClientRects().length;
      const buttons = [...document.querySelectorAll('#touch-ui .t-btn, #hand-controls button')]
        .filter(visible).map(e => {
          const { left, top, right, bottom } = e.getBoundingClientRect();
          return { left, top, right, bottom, name: e.textContent.trim() || e.className };
        });
      return {
        buttons, actions: visible(panel.querySelector('.hand-actions')), pads: visible(panel.querySelector('.position-pads')),
        grip: K.fun.physics.world.offhand?.id,
        hit: ['act', 'jump', 'crouch'].map(key => {
          const r = K.touchUI.btn[key].getBoundingClientRect();
          return K.touchUI.hitBtn({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 });
        }),
      };
    });
    assert.equal(layout.grip, 'smithy:tongs');
    assert.deepEqual(layout.hit, ['act', 'jump', 'crouch']);
    assert.equal(layout.actions, mode === 'actions');
    assert.equal(layout.pads, mode === 'alignment');
    for (const button of layout.buttons) {
      assert.ok(button.left >= visible.left && button.right <= visible.right && button.bottom <= visible.bottom - 11,
        JSON.stringify({ button, visible, mode }));
    }
    for (const [i, a] of layout.buttons.entries()) for (const b of layout.buttons.slice(i + 1)) {
      assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
        JSON.stringify({ overlap: [a.name, b.name], mode }));
    }
  }

  async function tap(name) {
    await page.getByRole('button', { name, exact: true }).tap();
  }

  for (const [width, height, chrome] of [
    [390, 664, { covered: 96, top: 24 }],
    [320, 548, { covered: 78, top: 14 }],
    [844, 390, { covered: 52, left: 44, right: 36 }],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.__keatland.advance(0.1));
    const expanded = await setChrome(chrome);
    await verify(expanded, 'brief');
    await tap('Hands');
    await verify(expanded, 'actions');
    await tap('Align R');
    await verify(expanded, 'alignment');
    await tap('Steady');
    assert.equal(await page.evaluate(() => !!window.__keatland.fun.physics.world.holding?.pinned), true);
    await tap('Unsteady');
    await tap('Done');
    const collapsed = await setChrome({ ...chrome, covered: 0, event: 'scroll' });
    await verify(collapsed, 'brief');
  }

  // The bottom X still releases the right-hand object while the toolbar is up.
  await setChrome({ covered: 85 });
  const c = await page.evaluate(() => window.__keatland.touchUI.actCenter());
  await page.touchscreen.tap(c.x, c.y);
  assert.equal(await page.evaluate(() => window.__keatland.fun.physics.world.holding), null);
  assert.deepEqual(errors, []);
  console.log('Touch controls remain reachable with expanded and collapsed browser chrome. Hands and alignment stay exclusive at all three viewport sizes.');
} finally {
  await browser.close();
}
