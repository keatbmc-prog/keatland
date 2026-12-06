// Screenshots for mission 01 (physical freedom): node tools/shoot-movement.mjs [desktop|mobile] [outDir] [url]
// Everything is reached by walking (held keys + simulated frames), not by placing the camera.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(process.env.PW_DIR || '/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const MODE = process.argv[2] || 'desktop', OUT = process.argv[3] || '/tmp/mv-shots', URL = process.argv[4] || 'http://localhost:4180/?intro=0';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
const land = { ...iphone, viewport: { width: iphone.viewport.height, height: iphone.viewport.width }, screen: { width: iphone.screen.height, height: iphone.screen.width } };
const context = await browser.newContext(MODE === 'mobile' ? land : { viewport: { width: 1280, height: 720 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(URL);
await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
const ev = (f, a) => page.evaluate(f, a);
if (MODE === 'mobile') { await page.tap('#enter'); await page.waitForTimeout(300); }
await ev(() => { const K = window.__keatland; K.enter(); K.pause(true); const e = document.querySelector('#enter'); if (e) e.style.display = 'none'; K.hubNow(); });
await ev(() => { const K = window.__keatland; if (!K.cavernDone) K.skipCemetery?.(); });
const shot = async (n) => { await ev(() => window.__keatland.renderOnce()); await page.screenshot({ path: `${OUT}/${n}.png`, timeout: 240000 }); console.log("shot", n, JSON.stringify(res)); };
// walk: hold keys for `s` seconds of simulated time, stopping early when `until` (a string expr on P) holds
const walk = (keys, s, until = 'false', jumpAt = -1) => ev(([keys, s, until, jumpAt]) => {
  const K = window.__keatland, P = K.player, stop = new Function('P', 'return ' + until);
  keys.forEach((k) => P.keys.add(k)); let t = 0;
  for (; t < s; t += 1 / 30) { if (jumpAt >= 0 && Math.abs(t - jumpAt) < 1 / 60) P.jump(); K.advance(1 / 30); if (stop(P)) break; }
  keys.forEach((k) => P.keys.delete(k)); P.touch.mv.set(0, 0); P.vel.set(0, 0, 0); K.advance(0.4);
  return { t: +t.toFixed(2), pos: P.position.toArray().map((v) => +v.toFixed(2)), ...P.movementState };
}, [keys, s, until, jumpAt]);
const res = {};
const solids = await ev(() => window.__keatland.player.collision.obstacles.filter((o) => o.kind).map((o) => ({ kind: o.kind, x: o.x, z: o.z, r: o.r, top: o.top })));
res.solids = solids.reduce((m, o) => ((m[o.kind] = (m[o.kind] || 0) + 1), m), {});
// 1. up onto a standing stone by the sword (jump, push, pull up), then look down the ring
{
  const st = solids.filter((o) => o.kind === 'standing-stone').sort((a, b) => a.top - b.top)[0];
  const sw = await ev(() => window.__keatland.state.pos);
  const ax = st.x + (st.x - 18.6) * 0.0, dir = Math.atan2(st.x - 18.6, st.z - 8.6); // outward from the sword
  const fx = st.x + Math.sin(dir) * 1.9, fz = st.z + Math.cos(dir) * 1.9; // stand outside it, face it
  const yaw = Math.atan2(-(st.x - fx), -(st.z - fz));
  await ev(([x, z, yaw]) => window.__keatland.teleport(x, 3, z, yaw, -0.05), [fx, fz, yaw]);
  res.stone = await walk(['KeyW'], 4, `P.grounded && !P.mantle && P.position.y > ${st.top - 0.05}`, 0.45);
  await ev(([yaw]) => { const K = window.__keatland; K.look(yaw + Math.PI * 0.8, -0.55); K.advance(0.3); }, [yaw]);
  if (MODE === 'desktop') await shot('mv01-desktop-on-standing-stone');
}
// 2. crawl under the flared foot of a column (low rock crouches you, lower rock puts you on your belly)
{
  await ev(() => window.__keatland.teleport(-7.6, 3, 7.75, Math.PI / 2, 0));
  res.crawl = await walk(['KeyW'], 3, 'P.height < 0.85');
  await walk(['KeyW'], 0.5);
  await ev(() => { const K = window.__keatland; K.look(K.player.yaw + 0.5, 0.25); K.advance(0.4); });
  res.crawlAfter = await ev(() => ({ pos: window.__keatland.player.position.toArray().map((v) => +v.toFixed(2)), ...window.__keatland.player.movementState }));
  if (MODE === 'desktop') await shot('mv02-desktop-crawling-under-column');
}
// 3. phone: up onto the car's roof (bonnet first, then the roof), no buttons
if (MODE === 'mobile') {
  const car = solids.filter((o) => o.kind === 'car');
  const mid = car[1], d2 = (o) => Math.hypot(o.x, o.z - 3), front = d2(car[0]) < d2(car[2]) ? car[0] : car[2]; // the end facing the hall
  const ox = front.x + (front.x - mid.x) * 1.9, oz = front.z + (front.z - mid.z) * 1.9;
  const yaw = Math.atan2(-(mid.x - ox), -(mid.z - oz));
  await ev(([x, z, yaw]) => window.__keatland.teleport(x, 3, z, yaw, 0), [ox, oz, yaw]);
  // the phone path: the thumb on the joystick (left); the climbs need no other input
  const cdp = await context.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  await touch('touchStart', [[90, 300, 1]]); for (let i = 1; i <= 4; i++) await touch('touchMove', [[90, 300 - i * 12, 1]]);
  res.carHood = await walk([], 3, `P.grounded && !P.mantle && P.position.y > ${front.top - 0.05}`);
  await touch('touchMove', [[91, 249, 1]]); // (a fresh nudge: the joystick was let go between the two climbs)
  res.carRoof = await walk([], 3, `P.grounded && !P.mantle && P.position.y > ${mid.top - 0.05}`);
  await touch('touchEnd', [[91, 249, 1]]);
  // and a flick-up jump on the roof (look side), recorded mid-air; the view must not tilt
  const pitch0 = await ev(() => window.__keatland.player.pitch);
  await touch('touchStart', [[650, 260, 2]]); await touch('touchMove', [[651, 210, 2]]); await touch('touchMove', [[652, 160, 2]]); await touch('touchEnd', [[652, 160, 2]]);
  res.flickJump = await ev((pitch0) => { const K = window.__keatland; const y0 = K.player.position.y; K.advance(0.25); return { rose: +(K.player.position.y - y0).toFixed(2), pitchKept: Math.abs(K.player.pitch - pitch0) < 0.01 }; }, pitch0);
  await ev(() => window.__keatland.advance(1.2));
  await ev(() => { const K = window.__keatland, p = K.player.position; K.look(Math.atan2(-(0 - p.x), -(3 - p.z)) + 0.25, -0.42); K.advance(0.2); });
  res.roofEnd = await ev(() => ({ pos: window.__keatland.player.position.toArray().map((v) => +v.toFixed(2)), ...window.__keatland.player.movementState }));
  await shot('mv03-phone-on-car-roof');
  // and the crawl on a phone
  await ev(() => window.__keatland.teleport(-7.6, 3, 7.75, Math.PI / 2, 0));
  await walk(['KeyW'], 3.5, 'P.height < 0.8');
  await ev(() => { const K = window.__keatland; K.look(K.player.yaw + 0.5, 0.25); K.advance(0.4); });
  await shot('mv04-phone-crawling');
}
res.errors = errors.slice(0, 8);
console.log(JSON.stringify(res, null, 1));
await browser.close();
