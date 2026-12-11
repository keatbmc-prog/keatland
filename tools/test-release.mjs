// Touch grab is a toggle (smithy-hands, Keaten: "grab and lock with one press and then release with another
// press"; this replaces the lift-to-drop regression the file used to check). Pressing X on a crate grabs it
// and it stays held when the finger lifts — even if the finger slipped off the button, another thumb is on
// the joystick, or Safari fired a visualViewport resize. The next tap on X (it says "release") puts it down,
// also in case the original press was lost. node tools/test-release.mjs [url]
import { createRequire } from 'module';
const require = createRequire('/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://127.0.0.1:4460/';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
const page = await (await browser.newContext(iphone)).newPage();
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.goto(URL + (URL.includes('?') ? '&' : '?') + 'intro=0&q=mobile');
await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });

const ev = (f, a) => page.evaluate(f, a);
await ev(() => {
  const K = window.__keatland; K.enter(); K.pause(true);
  document.querySelector('#enter')?.style.setProperty('display', 'none');
  if (K.touchUI) K.touchUI.enabled = true; // the test hook K.enter() does not, but the real #enter click does
});
const aim = () => ev(() => {
  const K = window.__keatland, b = K.fun.physics.world.bodies.find((x) => x.id === 'crate-a'), V = K.camera.position.constructor;
  const c = b.center, yaw0 = 0.9, base = new V(c.x + Math.sin(yaw0) * 1.3, 0, c.z + Math.cos(yaw0) * 1.3);
  K.teleport(base.x, 1, base.z, yaw0, 0);
  const eye = K.player.position.y + K.player.eye; K.look(yaw0, Math.atan2(c.y - eye, 1.3)); K.advance(1 / 30, 1 / 30);
  const r = document.querySelector('#touch-ui .t-act').getBoundingClientRect();
  return { hint: K.fun.physics.hint(), x: r.left + r.width / 2, y: r.top + r.height / 2, enabled: K.touchUI.enabled };
});
const snap = () => ev(() => {
  const K = window.__keatland;
  return { held: K.fun.physics.world.holding?.id ?? null, grip: K.fp.grip, press: K.touchUI?.press ? { id: K.touchUI.press.id, held: !!K.touchUI.press.held } : null, look: !!K.touchUI?.look, hint: K.fun.physics.hint() };
});

const send = (type, touches, changed) => ev(({ type, touches, changed }) => {
  const el = document.getElementById('touch-ui');
  const mk = (t) => new Touch({ identifier: t.id, clientX: t.x, clientY: t.y, screenX: t.x, screenY: t.y, pageX: t.x, pageY: t.y, target: el, radiusX: 11, radiusY: 11 });
  const all = touches.map(mk);
  const ch = (changed ?? touches).map(mk);
  el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: all, targetTouches: all, changedTouches: ch }));
}, { type, touches, changed });
const run = (s) => ev((s) => { const K = window.__keatland; for (let i = 0; i < s * 30; i++) K.advance(1 / 30, 1 / 30); }, s);
const reset = async () => { await ev(() => { const K = window.__keatland; K.fun.physics.world.resetAll(); K.fp.setHold(null); K.touchUI.reset(); }); return aim(); };

const results = {};
const ok = (n, c, d) => { results[n] = { ok: !!c, d }; console.log((c ? 'ok   ' : 'FAIL ') + n, JSON.stringify(d)); };

const a0 = await aim();
console.log('aimed', a0);

// A. still lift drops
{
  await send('touchstart', [{ id: 1, x: a0.x, y: a0.y }]);
  await page.waitForTimeout(280);
  await run(1/30);
  const mid = await snap();
  await send('touchend', [], [{ id: 1, x: a0.x, y: a0.y }]);
  await run(0.2);
  const after = await snap();
  ok('A_stillLiftKeeps_toggle', mid.held === 'crate-a' && after.held === 'crate-a', { mid, after });
}

// B. grab, slip >12px, lift — expected user: drop; current: stuck
{
  const r = await reset();
  await send('touchstart', [{ id: 1, x: r.x, y: r.y }]);
  await page.waitForTimeout(280);
  await run(1/30);
  const mid = await snap();
  await send('touchmove', [{ id: 1, x: r.x - 40, y: r.y - 30 }]);
  const moved = await snap();
  await send('touchend', [], [{ id: 1, x: r.x - 40, y: r.y - 30 }]);
  await run(0.2);
  const after = await snap();
  ok('B_moveThenLiftKeeps_toggle', mid.held === 'crate-a' && after.held === 'crate-a', { mid, moved, after });
}

// C. grab, window resize (Safari toolbar / visualViewport), lift
{
  const r = await reset();
  await send('touchstart', [{ id: 1, x: r.x, y: r.y }]);
  await page.waitForTimeout(280);
  await run(1/30);
  const mid = await snap();
  await ev(() => window.dispatchEvent(new Event('resize')));
  const resized = await snap();
  await send('touchend', [], [{ id: 1, x: r.x, y: r.y }]);
  await run(0.2);
  const after = await snap();
  ok('C_resizeThenLiftKeeps_toggle', mid.held === 'crate-a' && after.held === 'crate-a', { mid, resized, after });
}

// D. the original hold press was lost (the old bug) but the ring still says "release": a tap must drop
{
  const r = await reset();
  await send('touchstart', [{ id: 1, x: r.x, y: r.y }]);
  await page.waitForTimeout(280);
  await run(1/30);
  const mid = await snap();
  await ev(() => { const U = window.__keatland.touchUI; U.press = null; U.act.classList.remove('down'); }); // lose the press, keep the grab
  const stuck = await snap();
  await send('touchstart', [{ id: 2, x: r.x, y: r.y }]);
  await send('touchend', [], [{ id: 2, x: r.x, y: r.y }]);
  await run(0.2);
  const afterTap = await snap();
  ok('D_tapReleaseUnsticks', mid.held === 'crate-a' && stuck.held === 'crate-a' && !afterTap.held, { mid, stuck, afterTap });
}

// E. joystick + ring, slip the ring finger
{
  const r = await reset();
  const joy = { id: 8, x: 70, y: 500 };
  await send('touchstart', [{ id: 8, x: joy.x, y: joy.y }]);
  await send('touchstart', [{ id: 8, x: joy.x, y: joy.y }, { id: 1, x: r.x, y: r.y }], [{ id: 1, x: r.x, y: r.y }]);
  await page.waitForTimeout(280);
  await run(1/30);
  const mid = await snap();
  await send('touchmove', [{ id: 8, x: joy.x + 20, y: joy.y - 40 }, { id: 1, x: r.x + 18, y: r.y - 18 }]);
  await send('touchend', [{ id: 8, x: joy.x + 20, y: joy.y - 40 }], [{ id: 1, x: r.x + 18, y: r.y - 18 }]);
  await run(0.2);
  const after = await snap();
  ok('E_joystickSlipKeeps_toggle', mid.held === 'crate-a' && after.held === 'crate-a', { mid, after });
  await send('touchend', [], [{ id: 8, x: joy.x, y: joy.y }]);
}

console.log(JSON.stringify({ results }, null, 1));
await browser.close();
const bad = Object.entries(results).filter(([, v]) => !v.ok).map(([k]) => k);
console.log(bad.length ? "FAIL: " + bad.join(", ") : "ALL OK");
process.exit(bad.length ? 1 : 0);
