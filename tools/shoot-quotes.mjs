// Quote-sign verification shots (desktop + iPhone 13 portrait).
//   (cd dist && python3 -m http.server 4183) & node tools/shoot-quotes.mjs
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(process.env.PW_PATH || '/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const URL = process.env.QUOTE_URL || 'http://127.0.0.1:4183/?q=high';
const MOBILE_URL = process.env.QUOTE_MOBILE_URL || 'http://127.0.0.1:4183/?q=mobile';
const OUT = process.env.QUOTE_OUT || 'quote-shots';
fs.mkdirSync(OUT, { recursive: true });

const DESKTOP = [
  ['d-letterboard', `K.freeL(-22.12, 7.0, 9.27, -25, 6.8, 4); K.advance(0.2);`],
  ['d-lotsign', `K.freeL(-14.14, 2.05, -6.63, -14.5, 2.05, -8.4); K.advance(0.2);`],
  ['d-risksign', `K.freeL(12.5, 2.05, -6.6, 12.5, 2.05, -8.4); K.advance(0.2);`],
  ['d-valet-sticky', `K.freeL(3.82, 1.15, -9.85, 3.70, 0.86, -10.37); K.advance(0.2);`],
  ['d-counter', `K.freeL(-8, 1.55, -19.2, -8, 0.7, -21.15); K.advance(0.2);`],
  ['d-banner', `K.freeL(-8, 2.55, -19.4, -8, 2.6, -22.4); K.advance(0.2);`],
  ['d-validate', `K.freeL(-7.4, 1.45, -20.85, -7.4, 1.22, -21.42); K.advance(0.2);`],
  ['d-dorodango', `K.freeL(-4.8, 1.45, -20.85, -4.8, 1.22, -21.17); K.advance(0.2);`],
  ['d-careerladder', `K.freeL(4.4, 2.0, -26.3, 2.8, 1.95, -27.8); K.advance(0.2);`],
  ['d-hrposter', `K.freeL(1.6, 1.85, -31.2, 1.6, 1.85, -33.84); K.advance(0.2);`],
  ['d-errorposter', `K.freeL(-6, 1.7, -31.4, -6, 1.7, -33.84); K.advance(0.2);`],
  ['d-pretzelposter', `K.freeL(-13.0, 1.75, -27.35, -15.84, 1.7, -28); K.advance(0.2);`],
  ['d-specsposter', `K.freeL(-13.6, 1.8, -18.5, -15.84, 1.8, -18.5); K.advance(0.2);`],
  ['d-metaphor', `K.freeL(13.6, 1.7, -24, 15.84, 1.7, -24); K.advance(0.2);`],
  ['d-map', `K.freeL(12.1, 1.55, -32.35, 12.1, 1.55, -33.84); K.advance(0.2);`],
  ['d-sales', `K.freeL(8.2, 1.75, -90, 6.09, 1.75, -90); K.advance(0.2);`],
  ['d-benefits', `K.freeL(19.3, 1.85, -95.6, 19.3, 1.85, -97.91); K.advance(0.2);`],
  ['d-feverdream', `K.freeL(10.0, 1.5, -40, 8.09, 1.5, -40); K.advance(0.2);`],
  ['d-graffiti-start', `K.freeL(12.3, 1.7, -49.2, 13.91, 1.7, -49.2); K.advance(0.2);`],
  ['d-graffiti-middle', `K.freeL(12.7, 1.6, -60.5, 11.09, 1.6, -60.5); K.advance(0.2);`],
  ['d-doormat', `K.freeL(90.15, 1.7, -90.5, 91.1, 0.16, -90.5); K.advance(0.2);`],
  ['d-graffiti-beliefs', `K.freeL(12.3, 1.55, -56.0, 13.91, 1.55, -56.0); K.advance(0.2);`],
  ['d-failureposter', `K.freeL(21.6, 1.7, -95.2, 23.91, 1.7, -95.2); K.advance(0.2);`],
  ['d-polishposter', `K.freeL(-13.4, 1.7, -23.2, -15.84, 1.7, -23.2); K.advance(0.2);`],
  ['d-boards', `K.worksGo(0, 16, 0, 0.15); K.advance(0.3); K.freeL(0, 6.2, 16.5, 0, 4.8, 26); K.advance(0.2);`],
  ['d-board-dopamine', `K.worksGo(0, 16, 0, 0.15); K.advance(0.3); K.freeL(-10, 5.2, 30.6, -10, 4.8, 26.04); K.advance(0.2);`],
];

const PHONE = [
  ['m-lotsign', `K.freeL(-14.14, 2.05, -6.4, -14.5, 2.05, -8.4); K.advance(0.2);`],
  ['m-doormat', `K.freeL(90.15, 1.85, -90.5, 91.1, 0.16, -90.5); K.advance(0.2);`],
  ['m-letterboard', `K.freeL(-20.7, 7.3, 11.8, -25, 6.8, 4); K.advance(0.2);`],
  ['m-counter', `K.freeL(-8, 1.9, -16.2, -8, 0.9, -21.15); K.advance(0.2);`],
  ['m-careerladder', `K.freeL(4.6, 2.05, -26.0, 2.8, 1.95, -27.8); K.advance(0.2);`],
  ['m-hrposter', `K.freeL(1.6, 1.85, -29.6, 1.6, 1.85, -33.84); K.advance(0.2);`],
  ['m-map', `K.freeL(12.1, 1.55, -31.3, 12.1, 1.55, -33.84); K.advance(0.2);`],
  ['m-boards', `K.worksGo(0, 16, 0, 0.15); K.advance(0.3); K.freeL(0, 6.2, 16.5, 0, 4.8, 26); K.advance(0.2);`],
];

async function shoot(list, opts, url = URL) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext(opts.context);
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  const t0 = Date.now();
  await page.goto(url);
  await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
  const loadS = (Date.now() - t0) / 1000;
  await page.evaluate(() => {
    const K = window.__keatland; K.enter(); document.getElementById('enter')?.remove(); K.pause(true);
    K.storyGo(0, 0, 0, 0);
    const SO = K.story.root.position;
    const WO = K.works.root.position;
    K.free = (x, y, z, tx, ty, tz) => { K.freeCam = true; K.camera.position.set(x, y, z); K.camera.lookAt(tx, ty, tz); };
    K.look2 = (p) => { const c = K.camera.position; const d = { x: p[0] - c.x, y: p[1] - c.y, z: p[2] - c.z }; K.look(Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z))); };
    K.sg = (x, z, yaw, pitch) => { K.freeCam = false; K.storyGo(x, z, yaw, pitch); };
    K.lk = (p) => K.look2([p[0] + SO.x, p[1] + SO.y, p[2] + SO.z]);
    K.freeL = (x, y, z, tx, ty, tz) => {
      const O = K.realm === 'works' ? WO : SO;
      K.free(x + O.x, y + O.y, z + O.z, tx + O.x, ty + O.y, tz + O.z);
    };
    // Desktop architecture warp folds wall posters and can hide typography.
    // Zero it for verification shots so overflow/legibility can be judged.
    const flatten = (root) => root?.traverse((o) => {
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of mats) {
        const u = m.userData?.toon;
        if (u?.uWarpAmp) u.uWarpAmp.value = 0;
      }
    });
    flatten(K.story?.root);
    flatten(K.works?.root);
  });
  for (const [name, code] of list) {
    const st = await page.evaluate(async (code) => {
      const K = window.__keatland;
      try { await eval('(async()=>{' + code + '})()'); } catch (e) { return { err: e.message }; }
      K.renderOnce();
      return { realm: K.realm };
    }, code);
    if (st.err) { console.log(name, 'ERR', st.err); continue; }
    await page.screenshot({ path: `${OUT}/${name}.png` });
    console.log('shot', name, st.realm);
  }
  console.log(JSON.stringify({ mode: opts.mode, loadS, errors }, null, 1));
  await browser.close();
  return errors;
}

const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
const e1 = await shoot(DESKTOP, { mode: 'desktop', context: { viewport: { width: 1280, height: 720 } } });
const e2 = await shoot(PHONE, { mode: 'iphone13', context: iphone }, MOBILE_URL);
if (e1.some((e) => e.startsWith('pageerror')) || e2.some((e) => e.startsWith('pageerror'))) process.exit(1);
