// Screenshots of the framed directory: desktop + iPhone 13 portrait.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://localhost:4186/';
const OUT = process.argv[3] || '/tmp/fs';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];

async function session(mode) {
  const context = await browser.newContext(mode === 'phone' ? iphone : { viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const q = mode === 'phone' ? 'q=mobile' : 'q=high';
  // cemetery first (no intro skip)
  await page.goto(URL + (URL.includes('?') ? '&' : '?') + q);
  await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
  await page.evaluate(() => { const K = window.__keatland; K.enter(); K.pause(true); });
  await page.waitForTimeout(2000);
  const cemInfo = await page.evaluate(() => {
    const nav = document.getElementById('toad-nav');
    return { realm: window.__keatland.realm, hidden: nav.hasAttribute('hidden') || !nav.classList.contains('on') };
  });
  await page.screenshot({ path: `${OUT}/${mode}-cemetery.png`, animations: 'disabled' });
  // skip to the hub
  await page.evaluate(() => { const K = window.__keatland; if (K.cemetery) K.skipCemetery(); K.setRealm('hub'); K.teleport(0, 1, 25.2, 0, 0.05); K.advance(0.4); K.toadNav.show(); K.toadNav.closeAll(); K.toadNav.setRealm('hub'); K.toadNav.update(0.8); K.renderOnce(); });
  const snap = async (name, fn, arg) => {
    if (fn) await page.evaluate(fn, arg);
    await page.evaluate(() => { const K = window.__keatland; K.toadNav.update(0.9); K.renderOnce(); });
    await page.screenshot({ path: `${OUT}/${mode}-${name}.png`, animations: 'disabled' });
  };
  await snap('closed');
  for (const id of ['hub', 'story', 'gallery', 'jungle', 'encounters', 'quotes']) {
    await snap('open-' + id, (id) => { const K = window.__keatland; K.toadNav.closeAll(); K.toadNav.setRealm('hub'); K.toadNav.open(id); K.toadNav.update(0.9); }, id);
  }
  await snap('here-gallery', () => { const K = window.__keatland; K.toadNav.closeAll(); K.toadNav.setRealm('gallery'); });
  await snap('here-jungle', () => { const K = window.__keatland; K.toadNav.closeAll(); K.toadNav.setRealm('jungle'); });
  await snap('here-encounters', () => { const K = window.__keatland; K.toadNav.closeAll(); K.toadNav.setRealm('encounters'); });
  const info = await page.evaluate(() => {
    const K = window.__keatland; K.toadNav.closeAll(); K.toadNav.setRealm('hub'); K.toadNav.update(0.4); K.renderOnce();
    return { world: { calls: K.renderer.info.render.calls, tris: K.renderer.info.render.triangles }, overlay: K.toadNav.info(), q: K.quality.name };
  });
  await context.close();
  return { mode, cemInfo, info, errors };
}

const out = { desktop: await session('desktop'), phone: await session('phone') };
console.log(JSON.stringify(out, null, 2));
await browser.close();
