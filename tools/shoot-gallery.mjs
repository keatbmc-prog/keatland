// The maker's wall with the nine knife photos. node tools/shoot-gallery.mjs [url] [outdir]
import { createRequire } from 'module';
const require = createRequire(process.env.PW_DIR || '/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://127.0.0.1:4522/', OUT = process.argv[3] || '/workspace/keatland-missions/smithy/gallery';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
async function open(opts, q = '') {
  const ctx = await browser.newContext(opts); const page = await ctx.newPage(); const errors = [], reqs = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('request', (r) => { if (/smithy\/works/.test(r.url())) reqs.push(r.url()); });
  await page.goto(URL + '?intro=0' + q); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
  await page.evaluate(() => { const K = window.__keatland; K.enter(); K.pause(true); K.hubNow(); for (const id of ['enter', 'toad-nav']) document.getElementById(id)?.style.setProperty('visibility', 'hidden'); });
  await page.waitForTimeout(1500);
  return { page, errors, reqs };
}
const look = async (P, x, z, yaw, pitch, tx, ty, tz) => P.page.evaluate(async ([x, z, yaw, pitch, tx, ty, tz]) => {
  const K = window.__keatland; K.smithyGo(x, z, yaw, pitch);
  if (tx !== undefined) { const S = K.smithy.site.position, e = K.camera.position, dx = S.x + tx - e.x, dy = S.y + ty - e.y, dz = S.z + tz - e.z; K.look(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))); }
  for (let i = 0; i < 20; i++) K.advance(1 / 30, 1 / 30); for (let i = 0; i < 100 && K.smithy.gallery.loaded + K.smithy.gallery.failed < K.smithy.gallery.slots.filter((s) => s.piece).length; i++) await new Promise((r) => setTimeout(r, 100)); K.renderOnce();
  const G = K.smithy.gallery; return { loaded: G.loaded, failed: G.failed, calls: K.info().calls, slots: G.slots.map((s) => s.kind[0] + s.row + (s.piece ? '*' : '') + ' ' + s.z.toFixed(2) + ',' + s.y.toFixed(2) + ' ' + s.w.toFixed(2) + 'x' + (s.h ?? 0).toFixed(2)) };
}, [x, z, yaw, pitch, tx, ty, tz]);
const D = await open({ viewport: { width: 1280, height: 720 } });
console.log('hub requests for works before smithy:', D.reqs.length);
let r = await look(D, -2.75, 1.8, 1.57, 0.0); console.log('wall', JSON.stringify(r));
await D.page.screenshot({ path: OUT + '/gallery-wall.jpg', type: 'jpeg', quality: 90 });
console.log('works requests after smithy:', D.reqs.length);
r = await look(D, -5.2, 3.56, 1.57, 0, -6.0, 2.13, 3.56); console.log('close1', r.calls);
await D.page.screenshot({ path: OUT + '/gallery-closeup-1.jpg', type: 'jpeg', quality: 90 });
r = await look(D, -5.2, 2.35, 1.57, 0, -6.0, 1.39, 2.35); console.log('close2', r.calls);
await D.page.screenshot({ path: OUT + '/gallery-closeup-2.jpg', type: 'jpeg', quality: 90 });
console.log('desktop errors', D.errors);
const M = await open(iphone, '&q=mobile');
console.log('phone hub requests for works:', M.reqs.length);
r = await look(M, -0.3, 1.8, 1.57, 0.0); console.log('phone wall', JSON.stringify(r));
await M.page.screenshot({ path: OUT + '/gallery-phone.jpg', type: 'jpeg', quality: 90 });
console.log('phone errors', M.errors);
await browser.close();
