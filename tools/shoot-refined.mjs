// Refinement-pass media: node tools/shoot-refined.mjs [url] [outdir] [mode] [prefix]
//   views  -> <prefix>-forge.jpg, <prefix>-benches.jpg, <prefix>-anvil.jpg (prefix: before | after)
//   lights -> lights-off.jpg, lights-on.jpg      flip -> workpiece-flip-a.jpg, workpiece-flip-b.jpg
//   persist -> persist-before-reload.jpg, persist-after-reload.jpg
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(process.env.PW_DIR || '/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://127.0.0.1:4511/', OUT = process.argv[3] || '/workspace/keatland-missions/smithy/refined', MODE = process.argv[4] || 'views', PREFIX = process.argv[5] || 'after';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
async function open(page) {
  await page.goto(URL + '?intro=0'); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
  await page.evaluate(() => { const K = window.__keatland; K.enter(); K.pause(true); K.hubNow(); for (const id of ['enter', 'toad-nav']) document.getElementById(id)?.style.setProperty('visibility', 'hidden');
    const V = K.camera.position.constructor;
    window.__H = { K, frame(n = 1) { for (let i = 0; i < n; i++) K.advance(1 / 30, 1 / 30); K.renderOnce?.(); },
      L(x, y, z) { const S = K.smithy.site.position; return new V(S.x + x, S.y + y, S.z + z); },
      lookAt(p) { const e = K.camera.position; K.look(Math.atan2(-(p.x - e.x), -(p.z - e.z)), Math.atan2(p.y - e.y, Math.hypot(p.x - e.x, p.z - e.z))); } };
    K.ensureSmithy(); });
  await page.waitForTimeout(800);
}
const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await open(page);
const shot = async (name, fn, arg) => { await page.evaluate(fn, arg); await page.screenshot({ path: OUT + '/' + name + '.jpg', type: 'jpeg', quality: 90 }); console.log('still', name); };
const go = (x, z, lx, ly, lz) => ({ x, z, lx, ly, lz });
const VIEWS = { forge: go(-1.9, 0.4, -3.9, 0.9, -3.4), benches: go(2.6, 0.9, 5.2, 1.0, -1.6), anvil: go(0.1, 1.1, -1.55, 0.8, -1.4) };
const view = (v) => { const H = window.__H, K = H.K; K.smithyGo(v.x, v.z, 0, 0); H.frame(3); H.lookAt(H.L(v.lx, v.ly, v.lz)); H.frame(30); };
if (MODE === 'views') for (const [k, v] of Object.entries(VIEWS)) await shot(PREFIX + '-' + k, view, v);
if (MODE === 'lights') {
  for (const on of [false, true]) await shot(on ? 'lights-on' : 'lights-off', ([v, on]) => { const H = window.__H, K = H.K; K.smithyGo(v.x, v.z, 0, 0); H.frame(2); K.smithy.stations.setWorkLights?.(on, true); H.frame(40); H.lookAt(H.L(v.lx, v.ly, v.lz)); H.frame(2); }, [go(1.6, 2.6, 0.6, 1.0, -2.2), on]);
}
if (MODE === 'flip') {
  // a flat bar with one ground, polished bevel along one edge and a sweep, carried at eye level: turned over with R
  const setup = () => { const H = window.__H, K = H.K, w = K.smithy.work; K.smithyGo(0.9, 0.6, 0, 0); H.frame(3); K.look(0.35, -0.12); H.frame(2);
    const wp = w.pieces.find((p) => p.kind === 'flat'); wp.temp.fill(22); for (let i = 0; i <= wp.n; i++) { wp.eR[i] = i > 4 ? 0.12 : 1; wp.polish[i] = i > 4 ? 0.95 : 0.1; wp.bend[i] = 0.01; wp.temperC[i] = i > 20 ? 0.35 : 0; } wp.rebuild(-1); wp.writeAttrs(true);
    const Wd = K.fun.physics.world; Wd.grab(wp.body); K.fp.setHold({ grip: 1, spread: 0.3 }); H.frame(25); };
  await shot('workpiece-flip-a', setup);
  await shot('workpiece-flip-b', () => { const H = window.__H, K = H.K; K.fun.physics.turnHeld('flip'); H.frame(5); });
  await shot('workpiece-flip-c', () => { const H = window.__H; H.frame(20); });
}
if (MODE === 'persist') {
  const view = () => { const H = window.__H, K = H.K; K.smithyGo(-0.15, -0.75, 0, 0); H.frame(3); H.lookAt(H.L(-0.6, 0.72, -1.9)); H.frame(2); };
  await shot('persist-before-reload', (v) => { const H = window.__H, K = H.K, w = K.smithy.work; K.smithyGo(-0.4, 0.5, 0, 0); H.frame(3);
    const wp = w.pieces.find((p) => p.kind === 'bar'); wp.temp.fill(1150); const V = K.camera.position.constructor;
    for (let i = 0; i < 16; i++) w.applyStrike({ kind: 'bar', wp, ring: i < 10 ? wp.n - 1 - (i % 3) : 9 + (i % 4), side: 0, mode: 'face', point: wp.ringWorld(wp.n - 2, new V()) }, 1);
    wp.temp.fill(22); for (let i = 0; i <= wp.n; i++) wp.polish[i] = i > 12 ? 0.9 : 0.1; wp.writeAttrs(true);
    const b = wp.body; wp.mesh.rotation.set(0, 0.5, 0); b.object.position.copy(H.L(-0.6, 0.8, -1.9)); b.syncFromObject(); b.vel.set(0, 0, 0); K.fun.physics.world.wake(b); H.frame(30); K.smithy.saveNow(); });
  await page.evaluate(view); await page.screenshot({ path: OUT + '/persist-before-reload.jpg', type: 'jpeg', quality: 90 });
  await page.reload(); await open(page);
  await shot('persist-after-reload', view);
}
console.log('errors', errors.slice(0, 5));
await browser.close();
