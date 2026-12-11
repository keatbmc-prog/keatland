// The Smithy's media: stills + the demo clip, by pausing the game and stepping it frame by frame.
// node tools/shoot-smithy.mjs [url] [outdir] [clip|stills|phone|all]
//   clip  -> outdir/frames/%05d.jpg (30 fps; ffmpeg them into smithy-demo.mp4) + stills taken from the clip
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(process.env.PW_DIR || '/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://127.0.0.1:4511/', OUT = process.argv[3] || '/workspace/keatland-missions/smithy', PART = process.argv[4] || 'all';
fs.mkdirSync(OUT + '/frames', { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];

async function open(opts, q = '') {
  const page = await (await browser.newContext(opts)).newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL + '?intro=0' + q); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
  await page.evaluate(() => { const K = window.__keatland; K.enter(); K.pause(true); K.hubNow(); for (const id of ['enter', 'toad-nav']) document.getElementById(id)?.style.setProperty('visibility', 'hidden'); });
  await page.waitForTimeout(1200);
  return { page, errors, ev: (f, a) => page.evaluate(f, a) };
}
// helpers living in the page
const HELP = () => {
  const K = window.__keatland, V = K.camera.position.constructor;
  const H = window.__H = {
    K, V,
    yawPitch(from, to) { return [Math.atan2(-(to.x - from.x), -(to.z - from.z)), Math.atan2(to.y - from.y, Math.hypot(to.x - from.x, to.z - from.z))]; },
    lookAt(p) { const e = K.camera.position; const [y, pi] = H.yawPitch(e, p); K.look(y, pi); },
    lerpAng(a, b, k) { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * k; },
    // move the player (no teleport: a held tool stays in hand) and turn toward a look point
    place(p, look, k = 1) { const P = K.player.position; P.x += (p.x - P.x) * k; P.z += (p.z - P.z) * k; P.y = p.y; if (look) { const e = K.camera.position; const [y, pi] = H.yawPitch(e, look); K.look(H.lerpAng(K.player.yaw, y, Math.min(1, k * 1.5)), K.player.pitch + (pi - K.player.pitch) * Math.min(1, k * 1.5)); } },
    L(x, y, z) { const S = K.smithy.site.position; return new V(S.x + x, S.y + y, S.z + z); },
    put(b, x, y, z, yaw = 0) { const p = H.L(x, y, z); b.object.position.copy(p); b.object.rotation.set(0, yaw, 0); b.syncFromObject(); b.vel.set(0, 0, 0); K.fun.physics.world.wake(b); },
    top(wp, i) { wp.mesh.updateMatrixWorld(); const p = wp.ringWorld(i, new V()); p.y += wp.t[i] / 2; return p; },
    hold(b) { const Wd = K.fun.physics.world; if (Wd.holding) Wd.release(0); Wd.grab(b); K.fp.setHold({ grip: 1, spread: 0.3 }); },
    drop() { K.fun.physics.world.release(0); K.fp.setHold(null); },
    frame(n = 1) { for (let i = 0; i < n; i++) K.advance(1 / 30, 1 / 30); K.renderOnce(); },
  };
};

async function clip() {
  const P = await open({ viewport: { width: 1280, height: 720 } }), ev = P.ev; await ev(HELP);
  let f = 0; const stills = {};
  const grab = async (still) => { const path = OUT + '/frames/' + String(f++).padStart(5, '0') + '.jpg'; await P.page.screenshot({ path, type: 'jpeg', quality: 88 }); if (still) { fs.copyFileSync(path, OUT + '/' + still + '.jpg'); stills[still] = path; } };
  // run an act: setup once, then per frame step(i, n); stills = { frameIndex: name }
  const act = async (name, frames, setup, step, still = {}, speed = 1) => {
    await ev(setup ?? (() => {}));
    for (let i = 0; i < frames; i++) { await ev(([s, i, n, sp]) => { const H = window.__H; if (s) new Function('H', 'i', 'n', s)(H, i, n); H.frame(sp); }, [step ? '(' + step.toString() + ')(H, i, n)' : null, i, frames, speed]); await grab(still[i]); }
    console.log(name, 'done, frame', f);
  };
  // 1. the sword's stone: walk up to the lever
  await act('approach', 60, () => { const H = window.__H, K = H.K, g = K.gate, b = K.swordBase(), lp = g.lever.position, d = new H.V(lp.x - b[0], 0, lp.z - b[2]).normalize();
      H.A = lp.clone().addScaledVector(d, 4.2).add(new H.V(d.z, 0, -d.x).multiplyScalar(1.2)); H.B = lp.clone().addScaledVector(d, 1.45); H.A.y = H.B.y = K.collision.groundAt(H.B.x, H.B.z, 50, 100); K.teleport(H.A.x, H.A.y, H.A.z); H.lookAt(g.knob()); H.frame(3); },
    (H, i, n) => { const k = (i + 1) / n; const p = H.A.clone().lerp(H.B, k * k * (3 - 2 * k)); H.place(p, H.K.gate.knob().clone().setY(H.K.gate.knob().y - 0.2), 0.5); });
  // 2. pull: it ratchets, the stone shudders, the veins go molten, the air cracks open
  await act('pull', 105, () => { window.__H.K.leverPull(); },
    (H, i, n) => { const g = H.K.gate, k = Math.min(1, Math.max(0, (i - 20) / 50)); const look = g.knob().clone().lerp(g.pos.clone().setY(g.pos.y + 1.2), k); H.place(H.K.player.position.clone().lerp(g.pos.clone().addScaledVector(g.normal, 3.0).setY(H.K.player.position.y), k * 0.06), look, 0.3); }, { 100: 'hub-lever-portal' });
  // 3. into the heat
  await act('walk in', 130, () => { const H = window.__H, K = H.K; K.player.keys.add('KeyW'); },
    (H, i) => { const g = H.K.gate; if (!H.K.state.transition && H.K.realm === 'hub') H.place(H.K.player.position, g.pos.clone().setY(g.pos.y + 1.3), 0.25); if (H.K.state.transition) H.K.player.keys.delete('KeyW'); });
  await ev(() => window.__H.K.player.keys.delete('KeyW'));
  // 4. arriving in the smithy, looking in
  await act('arrive', 60, null, (H, i, n) => { H.K.look(0.36 - 0.5 * Math.sin((i / n) * Math.PI) * 0.6, -0.05); }, { 40: 'smithy-arrival' });
  // 5. the fire: a bar in the coals, the blower cranked, the colour climbing (time-lapse x3)
  await act('heat', 180, () => { const H = window.__H, K = H.K, w = K.smithy.work; H.bar = w.pieces[0]; H.bar.reset(); H.put(H.bar.body, -3.9, 0.95, -3.55, 0.3); K.smithyGo(-3.55, -2.25, 0.3, -0.55); H.frame(2); H.lookAt(H.L(-3.9, 0.82, -3.5)); },
    (H, i) => { if (i % 40 === 0) H.K.smithy.stations.crankIt(); }, { 170: 'forge-glowing-metal' }, 3);
  // 6. tongs: grip the hot end, carry it to the anvil
  await act('tongs', 75, () => { const H = window.__H, K = H.K, w = K.smithy.work; H.hold(w.tongs); H.frame(3); H.lookAt(H.top(H.bar, H.bar.n)); H.frame(2); w.grip(H.bar); H.S = H.K.player.position.clone(); H.E = H.L(-1.55, 0, -0.42); },
    (H, i, n) => { const k = Math.min(1, i / (n - 15)); const p = H.S.clone().lerp(H.E, k * k * (3 - 2 * k)); H.place(p, H.L(-1.55, 0.8, -1.15), 0.35); });
  // 7. the hammer: the tip drawn out, the middle spread, an edge beveled
  await act('hammer', 260, () => { const H = window.__H, K = H.K, w = K.smithy.work; w.letGo(); H.put(H.bar.body, -1.55, 0.86, -1.15, 0); H.hold(w.hammer); H.frame(4); H.plan = [H.bar.n - 1, H.bar.n - 2, H.bar.n - 1, H.bar.n >> 1, (H.bar.n >> 1) + 2, (H.bar.n >> 1) - 2, 8, 6, 10]; },
    (H, i) => { const j = Math.floor(i / 26), k = i % 26; const ring = H.plan[Math.min(j, H.plan.length - 1)], bar = H.bar; const p = H.top(bar, ring); if (j >= 6) p.z += bar.w[ring] * 0.4; const e = H.K.camera.position, [y, pi] = H.yawPitch(e, p); H.K.look(H.lerpAng(H.K.player.yaw, y, 0.35), H.K.player.pitch + (pi - H.K.player.pitch) * 0.35); if (k === 14 && j < H.plan.length) H.K.fun.physics.useHeld(); },
    { 248: 'hammered-workpiece', 127: 'hammer-strike' });
  // 8. the quench
  await act('quench', 105, () => { const H = window.__H, K = H.K, w = K.smithy.work; H.hold(w.tongs); H.frame(2); H.lookAt(H.top(H.bar, H.bar.n)); H.frame(1); w.grip(H.bar); H.S = K.player.position.clone(); H.E = H.L(-3.0, 0, -0.2); },
    (H, i, n) => { const w = H.K.smithy.work; if (i < 45) { const k = i / 45; H.place(H.S.clone().lerp(H.E, k * k * (3 - 2 * k)), H.L(-3.0, 0.7, -1.05), 0.35); } else if (i === 48) { w.letGo(); H.put(H.bar.body, -3.0, 0.75, -1.05, 0.25); } else H.place(H.K.player.position, H.L(-3.0, 0.7, -1.05), 0.2); }, { 62: 'quench-steam' });
  // 9. the belt grinder (the bar's cold now: by hand)
  await act('grind', 150, () => { const H = window.__H, K = H.K, S = K.smithy, w = S.work, bar = H.bar; H.drop(); K.smithyGo(2.95, -2.45, 0, -0.1); H.frame(2); H.put(bar.body, 2.95, 1.2, -3.0, 0); H.hold(bar.body); H.frame(4);
      const t = H.L(2.95, 1.17, -3.635); for (let it = 0; it < 10; it++) { H.frame(8); const c = bar.ringWorld(Math.round(bar.n * 0.65), new H.V()); const P = K.player.position; P.x += t.x - c.x; P.z += t.z - c.z; K.look(K.player.yaw, K.player.pitch + (t.y - c.y) * 0.9); } S.stations.toggleGrinder(true); },
    (H, i) => { const bar = H.bar, t = H.L(2.95 + Math.sin(i * 0.05) * 0.1, 1.17, -3.635), c = bar.ringWorld(Math.round(bar.n * 0.65), new H.V()); const P = H.K.player.position; P.x += (t.x - c.x) * 0.5; P.z += (t.z - c.z) * 0.5; }, { 110: 'grinder-sparks' });
  await ev(() => { const H = window.__H; H.K.smithy.stations.toggleGrinder(false); H.drop(); });
  // 10. home through the split stone
  await act('return', 140, () => { const H = window.__H, K = H.K, S = K.smithy, n = S.returnNormal, p = S.portalPos.clone().addScaledVector(n, 2.6); K.teleport(p.x, S.site.position.y, p.z, Math.atan2(n.x, n.z), 0); H.frame(2); K.player.keys.add('KeyW'); },
    (H) => { if (H.K.state.transition) H.K.player.keys.delete('KeyW'); else if (H.K.realm === 'smithy') H.place(H.K.player.position, H.K.smithy.portalPos.clone().setY(H.K.smithy.portalPos.y + 1.3), 0.3); }, { 25: 'return-stone' });
  await ev(() => window.__H.K.player.keys.delete('KeyW'));
  console.log('frames', f, 'errors', P.errors.slice(0, 5));
  await P.page.context().close();
}

async function stills() {
  const P = await open({ viewport: { width: 1280, height: 720 } }), ev = P.ev; await ev(HELP);
  const shot = async (name, fn) => { await ev(fn); await P.page.screenshot({ path: OUT + '/' + name + '.jpg', type: 'jpeg', quality: 90 }); console.log('still', name); };
  await shot('smithy-overview', () => { const H = window.__H, K = H.K; K.ensureSmithy(); K.smithyGo(-1.8, 6.9, -0.3, -0.06); H.frame(20); });
  await shot('gallery-wall', () => { const H = window.__H, K = H.K; K.smithyGo(-3.3, 1.8, 1.57, 0.04); H.frame(10); });
  await shot('demonstration', () => { const H = window.__H, K = H.K, S = K.smithy; K.smithyGo(-0.2, 0.35, 0.75, -0.25); H.frame(2); S.stations.ringBell(); S.demo.begin(); for (let i = 0; i < 26 * 30 && !(S.demo.state.step === 6 && S.demo.state.t > 4.5); i++) H.K.advance(1 / 30, 1 / 30); H.lookAt(H.L(-1.55, 1.0, -1.4)); H.frame(1); });
  await P.page.context().close();
}
async function phone() {
  const P = await open(iphone, '&q=mobile'), ev = P.ev; await ev(HELP);
  await ev(() => { const H = window.__H, K = H.K; K.touchUI.enabled = true; K.ensureSmithy(); K.smithyGo(-1.1, -0.2, 0.35, -0.55); H.frame(3); const w = K.smithy.work; H.bar = w.pieces[0]; H.bar.temp.fill(1050); H.put(H.bar.body, -1.55, 0.86, -1.15, 0); H.hold(w.hammer); H.frame(10); H.lookAt(H.top(H.bar, H.bar.n - 2)); H.frame(2); });
  await P.page.screenshot({ path: OUT + '/phone-view.jpg', type: 'jpeg', quality: 90 }); console.log('still phone-view');
  await P.page.context().close();
}
if (PART === 'clip' || PART === 'all') await clip();
if (PART === 'stills' || PART === 'all') await stills();
if (PART === 'phone' || PART === 'all') await phone();
await browser.close();
