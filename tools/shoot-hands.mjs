// The two-hands Smithy clip (smithy-hands): a phone (iPhone 13, landscape) driven by real touch events on the touch
// controls, stepped frame by frame: X grabs the tongs (and they stay: a toggle), the throw button closes them on a bar (they
// go to the left hand), the steel in the coals, the blower pumped with X while the tongs stay held, X takes the hammer, blows
// on the anvil, and two swipes turn all the way round while both hands hold. A soft dot shows where the thumb is (clip only).
// node tools/shoot-hands.mjs [url] [outdir]   -> outdir/frames/%05d.jpg (30 fps) + stills; ffmpeg them into hands-demo.mp4
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(process.env.PW_DIR || '/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://127.0.0.1:4531/', OUT = process.argv[3] || '/workspace/keatland-missions/smithy/hands';
fs.mkdirSync(OUT + '/frames', { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const { defaultBrowserType, ...phone } = devices['iPhone 13 landscape'];
const page = await (await browser.newContext(phone)).newPage(); const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(URL + '?intro=0&q=mobile'); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
const ev = (f, a) => page.evaluate(f, a);
await ev(() => {
  window.__smithyNoSave = true; localStorage.removeItem('keatland:smithy');
  const K = window.__keatland; K.enter(); K.pause(true); K.hubNow(); K.touchUI.enabled = true;
  for (const id of ['enter', 'toad-nav']) document.getElementById(id)?.style.setProperty('visibility', 'hidden');
  const V = K.camera.position.constructor;
  const H = window.__H = {
    K, V,
    yawPitch(from, to) { return [Math.atan2(-(to.x - from.x), -(to.z - from.z)), Math.atan2(to.y - from.y, Math.hypot(to.x - from.x, to.z - from.z))]; },
    lerpAng(a, b, k) { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * k; },
    L(x, y, z) { const S = K.smithy.site.position; return new V(S.x + x, S.y + y, S.z + z); },
    put(b, x, y, z, yaw = 0) { const p = H.L(x, y, z); b.object.position.copy(p); b.object.rotation.set(0, yaw, 0); b.syncFromObject(); b.vel.set(0, 0, 0); K.fun.physics.world.wake(b); },
    top(wp, i) { wp.mesh.updateMatrixWorld(); const p = wp.ringWorld(i, new V()); p.y += wp.t[i] / 2; return p; },
    // ease the view toward a point (k per frame) and the feet toward a spot (no teleport: what you hold stays in your hands)
    turn(p, k = 0.15) { const e = K.camera.position, [y, pi] = H.yawPitch(e, p); K.look(H.lerpAng(K.player.yaw, y, k), K.player.pitch + (pi - K.player.pitch) * k); },
    walk(x, z, k = 0.06) { const P = K.player.position, t = H.L(x, 0, z); P.x += (t.x - P.x) * k; P.z += (t.z - P.z) * k; },
    frame(n = 1) { for (let i = 0; i < n; i++) K.advance(1 / 30, 1 / 30); K.renderOnce(); },
    tap(i, a, b, k, id) { const p = k === 'look' ? { x: innerWidth * 0.7, y: innerHeight * 0.35 } : H.btn(k); if (i === a) H.touch('touchstart', id, p.x, p.y); if (i === b) H.touch('touchend', id, p.x, p.y); },
    // a swipe on the look side from x0 to x1 (fractions of the width) over frames a..b
    swipe(i, a, b, x0, x1, y, id) { if (i < a || i > b) return; const x = innerWidth * (x0 + (x1 - x0) * (i - a) / (b - a)), yy = innerHeight * y; H.touch(i === a ? 'touchstart' : i === b ? 'touchend' : 'touchmove', id, x, yy); },
    btn(k) { const r = K.touchUI.btn[k].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; },
    touch(type, id, x, y) {
      const el = document.getElementById('touch-ui'), t = new Touch({ identifier: id, clientX: x, clientY: y, screenX: x, screenY: y, pageX: x, pageY: y, target: el, radiusX: 11, radiusY: 11 });
      const live = type === 'touchend' ? [] : [t];
      el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: live, targetTouches: live, changedTouches: [t] }));
      const d = H.dot ||= Object.assign(document.body.appendChild(document.createElement('div')), {}); // the thumb (clip only)
      d.style.cssText = 'position:fixed;width:38px;height:38px;margin:-19px 0 0 -19px;border-radius:50%;background:rgba(255,236,200,.28);border:2px solid rgba(255,240,215,.7);z-index:9;pointer-events:none;transition:opacity .15s';
      d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.opacity = type === 'touchend' ? '0' : '1';
    },
  };
  K.ensureSmithy();
  const w = K.smithy.work, sp = w.pieces.find((p) => p.kind === 'spike'); H.bar = w.pieces.find((p) => p.kind === 'bar');
  K.smithyGo(-1.0, -0.75, 0.4, -0.45); K.advance(0.3);
  H.put(sp.body, 1.2, 0.8, -4.25, 0); H.bar.reset(); H.bar.temp.fill(22); H.put(H.bar.body, -0.8, 0.8, -1.85, 0.3);
  K.smithy.stations.setWorkLights?.(true, true); K.advance(0.6); H.frame();
});
await page.waitForTimeout(800);
let f = 0;
const grab = async (still) => { const path = OUT + '/frames/' + String(f++).padStart(5, '0') + '.jpg'; await page.screenshot({ path, type: 'jpeg', quality: 86 }); if (still) fs.copyFileSync(path, OUT + '/' + still + '.jpg'); };
// one act: per frame, step(H, i, n) runs in the page, then one frame is drawn and saved; stills = { frame: name }
const act = async (name, n, step, stills = {}) => { for (let i = 0; i < n; i++) { await ev(([s, i, n]) => { const H = window.__H; new Function('H', 'i', 'n', s)(H, i, n); H.frame(); }, ['(' + step.toString() + ')(H, i, n)', i, n]); await grab(stills[i]); } console.log(name, 'frame', f); };

const W = (H) => H.K.smithy.work;
const marks = [];
const mark = async (name) => { const st = await ev(() => { const K = window.__keatland, Wd = K.fun.physics.world, w = K.smithy.work; return { main: Wd.holding?.id ?? null, off: Wd.offhand?.id ?? null, clamp: w.clamp?.wp.kind ?? null, on: w.onSurface, strikes: w.strikes.count, yaw: +K.player.yaw.toFixed(2), act: K.action, temp: Math.round(w.clamp?.wp.maxTemp ?? 0) }; }); marks.push({ name, frame: f, t: +(f / 30).toFixed(2), ...st }); };
// look at a local point, eased
const lookL = (x, y, z, k = 0.15) => `H.turn(H.L(${x}, ${y}, ${z}), ${k});`;
// 1. the tongs on the tool table: X grabs them; the thumb lifts and they stay in the hand (toggle)
await act('tongs', 55, (H, i) => { H.turn(H.K.smithy.work.tongs.center, 0.2); H.tap(i, 26, 31, 'act', 1); });
await mark('tongs grabbed');
// 2. the bar: the throw button closes the tongs on it, and they go to the left hand
await act('clamp', 46, (H, i) => { const b = H.K.smithy.work.pieces.find((p) => p.kind === 'bar'); if (!H.K.smithy.work.clamp) H.turn(b.body.center, 0.2); H.tap(i, 16, 21, 'throw', 2); });
await mark('clamped, tongs in off hand');
// 3. look down: the tongs with the steel held low on the left
await act('carry', 50, (H, i) => { H.walk(-1.0, -0.55, 0.1); const c = H.K.camera.position; H.K.look(H.K.player.yaw, H.K.player.pitch + (-0.75 - H.K.player.pitch) * 0.12); });
await mark('tongs low-left');
// 4. over to the fire (around the anvil and the quench), looking down so the tongs stay in view
await act('walk', 70, (H, i) => { const wp = i < 28 ? [-1.25, -0.15] : i < 50 ? [-3.7, -0.2] : [-4.5, -2.3]; H.walk(wp[0], wp[1], 0.12); if (i < 50) { H.turn(H.L(wp[0] - 0.8, 0.6, wp[1] - 0.6), 0.1); } else H.turn(H.L(-3.9, 0.55, -3.55), 0.12); });
// 5. the steel in the coals, tongs reaching in from the left
await act('coals', 40, (H) => { H.walk(-4.5, -2.3, 0.2); H.turn(H.L(-3.9, 0.55, -3.55), 0.2); });
await mark('steel in coals');
// 6. stand where the blower and the fire are both in view, the tongs still reaching into the coals; X pumps
await act('toPump', 30, (H) => { H.walk(-4.6, -2.0, 0.15); { const S = H.K.smithy, a = S.stations.aims.find((x) => x.id === 'crank'); H.turn(a.at.clone().add(S.site.position), 0.15); } });
await act('crank', 110, (H, i) => { H.walk(-4.6, -2.0, 0.2); { const S = H.K.smithy, a = S.stations.aims.find((x) => x.id === 'crank'); H.turn(a.at.clone().add(S.site.position), 0.15); } for (const t of [14, 32, 50, 68, 86]) H.tap(i, t, t + 5, 'act', 3); }, { 55: 'pump-blower-with-tongs' });
await mark('pumped');
await act('glow', 36, (H) => { H.walk(-4.5, -2.3, 0.15); H.turn(H.L(-3.9, 0.55, -3.55), 0.12); }, { 30: 'steel-in-forge' });
// 7. back to the anvil, hot steel in the left hand; look at the hammer lying on the table
await act('toAnvil', 66, (H, i) => { const wp = i < 20 ? [-3.7, -0.2] : i < 46 ? [-1.25, -0.15] : [-1.0, -0.6]; H.walk(wp[0], wp[1], 0.13); H.turn(i < 46 ? H.L(wp[0] + 0.8, 0.7, wp[1] - 0.4) : H.K.smithy.work.hammer.center, 0.12); });
await act('hammer on table', 24, (H) => { H.walk(-1.0, -0.6, 0.2); H.turn(H.K.smithy.work.hammer.center, 0.2); }, { 20: 'hammer-on-table' });
// 8. X takes the hammer in the right hand: both hands full
await act('hammer', 50, (H, i) => { if (!H.K.fun.physics.world.holding) H.turn(H.K.smithy.work.hammer.center, 0.2); H.tap(i, 8, 13, 'act', 4); }, { 40: 'hammer-in-hand' });
await mark('hammer picked up');
// 9. the anvil: the steel lies on the face; blows (the throw button) at the tip, the view coming back to the same spot between blows
await act('anvil', 36, (H) => { H.walk(-0.9, -0.35, 0.2); H.turn(H.L(-1.55, 0.8, -1.15), 0.15); }, { 32: 'steel-before-strikes' });
await mark('before strikes');
await act('strike', 170, (H, i) => {
  const w = H.K.smithy.work, b = w.clamp?.wp; if (b && b.maxTemp < 1000) b.temp.fill(1100);
  const blows = [16, 36, 56, 76, 96, 116, 136];
  const aiming = blows.some((t) => i >= t - 8 && i <= t + 5);
  if (b && aiming) H.turn(H.top(b, b.n - 2), 0.3); else H.turn(H.L(-1.55, 0.8, -1.15), 0.2);
  for (const t of blows) H.tap(i, t, t + 4, 'throw', 5);
}, { 150: 'strike-with-both-hands' });
await mark('after strikes');
// 10. two swipes: all the way round with both hands full
await act('spin', 110, (H, i) => { H.swipe(i, 5, 45, 0.95, 0.4, 0.4, 6); H.swipe(i, 55, 95, 0.95, 0.4, 0.45, 7); }, { 30: 'spin-holding-both' });
await mark('after spin');
await act('end', 30, (H) => { H.turn(H.L(-1.55, 0.8, -1.15), 0.08); });
const fin = await ev(() => { const K = window.__keatland, Wd = K.fun.physics.world, b = K.smithy.work.clamp?.wp; return { main: Wd.holding?.id, off: Wd.offhand?.id, strikes: K.smithy.work.strikes.count, yaw: K.player.yaw, w: b ? Array.from(b.w).map((v) => +v.toFixed(4)) : null }; });
console.log('marks', JSON.stringify(marks));
console.log('frames', f, JSON.stringify(fin), 'errors', errors.slice(0, 5));
await browser.close();
