import { createRequire } from 'module';
const require = createRequire(process.env.PW_DIR || '/workspace/keatland/tests/');
const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1024, height: 576 } })).newPage();
await page.goto('http://127.0.0.1:4531/?intro=0'); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
const r = await page.evaluate(() => {
  window.__smithyNoSave = true; const K = window.__keatland; K.enter(); K.pause(true); K.hubNow(); document.querySelector('#enter')?.style.setProperty('display', 'none');
  K.ensureSmithy(); const S = K.smithy, w = S.work, Wd = K.fun.physics.world, SM = S.site.position, bar = w.pieces.find((p) => p.kind === 'bar');
  const look = (x, y, z) => { const c = K.camera.position, yaw = Math.atan2(-(x - c.x), -(z - c.z)), pitch = Math.atan2(y - c.y, Math.hypot(x - c.x, z - c.z)); K.look(yaw, pitch); };
  K.smithyGo(-4.5, -2.3, 0, -0.5); K.advance(0.2); Wd.grab(w.tongs); w.grip(bar); Wd.stow(); look(SM.x - 3.9, SM.y + 0.8, SM.z - 3.55); for (let i = 0; i < 40; i++) K.advance(1 / 30, 1 / 30);
  const L = (v) => [v.x - SM.x, v.y - SM.y, v.z - SM.z].map((a) => +a.toFixed(3));
  const out = { on: w.onSurface, r0: L(bar.ringWorld(0, bar.mesh.position.clone())), rm: L(bar.ringWorld(bar.n >> 1, bar.mesh.position.clone())), rn: L(bar.ringWorld(bar.n, bar.mesh.position.clone())), tongsPos: L(w.tongs.object.position), tongsC: L(w.tongs.center), grip: w.clamp.grip, T: Math.round(bar.maxTemp) };
  K.renderOnce(); return out;
});
console.log(JSON.stringify(r)); await page.screenshot({ path: '/tmp/hands-probe.jpg' });
await browser.close();