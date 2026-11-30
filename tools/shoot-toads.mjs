// Screenshots of the toad directory: desktop closed/open, iPhone 13 closed/open.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('/tmp/pw/');
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://localhost:4182/';
const OUT = process.argv[3] || '/workspace/keatland-3d-toads/screenshots/toad-nav';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function session(mode) {
  const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
  const context = await browser.newContext(mode === 'phone' ? iphone : { viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const join = URL.includes('?') ? '&' : '?';
  await page.goto(URL + join + (mode === 'phone' ? 'q=mobile' : 'q=high'));
  await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
  await page.evaluate(() => { const K = window.__keatland; K.enter(); K.pause(true); K.setRealm('hub'); K.teleport(0, 0, 25, 0, 0.1); K.advance(0.5); });
  const snap = async (name, fn) => {
    await page.evaluate(fn);
    await page.evaluate(() => { const K = window.__keatland; K.toadNav.update(0.9); K.renderOnce(); });
    const path = `${OUT}/${name}.png`;
    await page.screenshot({ path, animations: 'disabled' });
    return path;
  };
  const paths = [];
  if (mode === 'desktop') {
    paths.push(await snap('desktop-closed', () => window.__keatland.toadNav.closeAll()));
    paths.push(await snap('desktop-open', () => { window.__keatland.toadNav.closeAll(); window.__keatland.toadNav.open('story'); }));
    paths.push(await snap('desktop-open-gallery', () => { window.__keatland.toadNav.closeAll(); window.__keatland.toadNav.open('gallery'); }));
  } else {
    paths.push(await snap('phone-closed', () => window.__keatland.toadNav.closeAll()));
    paths.push(await snap('phone-open', () => { window.__keatland.toadNav.closeAll(); window.__keatland.toadNav.open('quotes'); }));
    paths.push(await snap('phone-open-story', () => { window.__keatland.toadNav.closeAll(); window.__keatland.toadNav.open('story'); }));
  }
  const info = await page.evaluate(() => {
    const K = window.__keatland; K.renderOnce();
    return { world: { calls: K.renderer.info.render.calls, tris: K.renderer.info.render.triangles }, overlay: K.toadNav.info(), q: K.quality.name };
  });
  await context.close();
  return { mode, paths, info, errors };
}

const results = [await session('desktop'), await session('phone')];
console.log(JSON.stringify(results, null, 2));
await browser.close();
