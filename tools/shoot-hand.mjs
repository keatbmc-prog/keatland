// First-person hand close-ups + hand-rig render cost: node tools/shoot-hand.mjs <desktop|mobile> <outdir> <prefix> [url]
// Poses: idle (photo-cube stand), mid-slap (at the contact beat), poke (at the jab), pat (resting on a hooded gnome).
// Writes <prefix>-<pose>.png (full frame) and <prefix>-<pose>-close.png (cropped round the hand's bones), and
// <prefix>-info.json: renderer.info calls / triangles with and without the hand, plus the hand geometry's size.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const MODE = process.argv[2] || 'desktop', OUT = process.argv[3] || '/tmp/hand', PRE = process.argv[4] || 'hand', URL = process.argv[5] || 'http://127.0.0.1:4192/';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
const context = await browser.newContext(MODE === 'mobile' ? iphone : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto(URL); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
const ev = (f, a) => page.evaluate(f, a);
if (MODE !== 'desktop') { await page.tap('#enter'); await page.waitForTimeout(200); }
await ev(() => { const K = window.__keatland; K.enter(); K.pause(true); const e = document.querySelector('#enter'); if (e) e.style.display = 'none'; });
const cube = () => ev(() => { const K = window.__keatland; K.setRealm('hub'); K.teleport(K.cubeStand.x, K.cubeStand.y, K.cubeStand.z, 0, 0); const c = K.cubeCenter(); const p = K.camera.position; K.look(Math.atan2(-(c[0] - p.x), -(c[2] - p.z)) + 0.35, 0.02); K.advance(1.5, 1 / 30); });
// the hand's screen box: its bones projected, padded
const box = () => ev(() => { const K = window.__keatland, H = K.fp.hand, V = K.camera.position.constructor; K.renderOnce(); K.fp.handRoot.updateMatrixWorld(true);
  let x0 = 1, y0 = 1, x1 = -1, y1 = -1; const v = new V();
  H.bones.forEach((b, i) => { if (i === 0) return; b.getWorldPosition(v); v.project(K.camera); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); });
  return { x0, y0, x1, y1, w: innerWidth, h: innerHeight }; });
const shot = async (name) => {
  await ev(() => window.__keatland.renderOnce());
  await page.screenshot({ path: `${OUT}/${PRE}-${name}.png` });
  const b = await box();
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, half = Math.max(b.x1 - b.x0, (b.y1 - b.y0) * b.w / b.h, 0.18) * 0.9; // ndc
  const pw = half * b.w, side = Math.min(b.w, b.h, Math.max(160, pw * 1.15));
  let x = (cx * 0.5 + 0.5) * b.w - side / 2, y = (0.5 - cy * 0.5) * b.h - side / 2;
  x = Math.max(0, Math.min(b.w - side, x)); y = Math.max(0, Math.min(b.h - side, y));
  await page.screenshot({ path: `${OUT}/${PRE}-${name}-close.png`, clip: { x, y, width: side, height: side } });
};
const info = {};
// ---- idle + the cost of the hand rig
await cube();
info.geometry = await ev(() => { const g = window.__keatland.fp.hand.mesh.geometry; return { verts: g.attributes.position.count, tris: (g.index ? g.index.count : g.attributes.position.count) / 3, indexed: !!g.index, bones: window.__keatland.fp.hand.bones.length, attrs: Object.keys(g.attributes) }; });
info.bodyGeometry = await ev(() => { const g = window.__keatland.fp.body.mesh.geometry; return { verts: g.attributes.position.count, tris: (g.index ? g.index.count : g.attributes.position.count) / 3 }; });
const ri = () => ev(() => { const K = window.__keatland; K.renderOnce(); const i = K.renderer.info.render; return { calls: i.calls, tris: i.triangles }; });
info.all = await ri();
await ev(() => { window.__keatland.fp.handRoot.visible = false; }); info.noHand = await ri();
await ev(() => { window.__keatland.fp.bodyRoot.visible = false; }); info.noHandNoBody = await ri();
await ev(() => { const K = window.__keatland; K.fp.handRoot.visible = true; K.fp.bodyRoot.visible = true; K.advance(0.05, 1 / 30); });
info.handRig = { calls: info.all.calls - info.noHand.calls, tris: info.all.tris - info.noHand.tris };
await shot('idle');
// ---- mid-slap at the contact beat (hit 170 ms)
await ev(() => { const K = window.__keatland; K.fp.reach('', 'slap', { contact: 'wall' }); K.advance(0.17, 1 / 120); });
info.slapMid = await ri(); await shot('slap');
await ev(() => window.__keatland.advance(0.8, 1 / 30));
// ---- poke at the jab (0.42 of 0.32 s)
await ev(() => { const K = window.__keatland; K.fp.reach('', 'poke', { contact: 'wall' }); K.advance(0.135, 1 / 120); });
await shot('poke');
await ev(() => window.__keatland.advance(0.8, 1 / 30));
// ---- the pat, resting on a hooded congregant
const pat = await ev(() => { const K = window.__keatland, V = K.camera.position.constructor; K.setRealm('hub'); K.setPhase('chant'); K.flock.creatures.forEach((c) => { c.target = null; c.mode = 'chant'; }); K.advance(0.4, 1 / 30);
  const c = K.flock.creatures[1]; const aim = () => { const head = c.headPos(new V()), fy = c.root.rotation.y;
    for (const [dist, side] of [[1.25, 0.12], [1.2, 0], [1.3, 0.15], [1.45, 0.1], [1.65, 0.28]]) {
      const base = new V(c.pos.x + Math.sin(fy) * dist + Math.cos(fy) * side, c.pos.y, c.pos.z + Math.cos(fy) * dist - Math.sin(fy) * side);
      const dx = head.x - base.x, dz = head.z - base.z, yaw = Math.atan2(-dx, -dz); K.teleport(base.x, base.y, base.z, yaw, 0);
      const eye = K.player.position.y + K.player.eye; K.look(yaw, Math.atan2(head.y - eye, Math.hypot(dx, dz))); if (K.reactionAt() === 'gnome') return true; } return false; };
  aim(); K.advance(0.2, 1 / 30); K.flock.creatures.forEach((cc) => { cc.target = null; cc.walkTo = () => {}; }); const ok = aim(); const kind = K.reactionAt();
  // keep the head centred while the hand settles on it (the narrow portrait frustum otherwise loses it)
  const look = () => { const head = c.headPos(new V()), dx = head.x - K.player.position.x, dz = head.z - K.player.position.z, eye = K.player.position.y + K.player.eye; K.look(Math.atan2(-dx, -dz), Math.atan2(head.y - eye, Math.hypot(dx, dz))); };
  K.interact(); for (let i = 0; i < 54; i++) { K.advance(1 / 60, 1 / 60); look(); } return { ok, kind, pat: K.fp.pat, reachT: K.fp.reachT }; });
info.pat = pat; await shot('pat');
info.errors = errors;
fs.writeFileSync(`${OUT}/${PRE}-info.json`, JSON.stringify(info, null, 1));
console.log(JSON.stringify(info));
await browser.close();
