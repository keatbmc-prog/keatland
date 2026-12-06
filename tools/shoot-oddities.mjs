// Stills of the cavern's oddities: node tools/shoot-oddities.mjs [url] [outDir]
//   desktop 1280x720: the eye out of the wall, watching; the stool button with what it has given
//   phone 390x844 (q=mobile): a finger caught in the hole
import { createRequire } from 'module';
const require = createRequire('/workspace/keatland/tests/');
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:4263/', OUT = process.argv[3] || '/workspace/keatland-missions/screenshots/oddities';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function open(ctxOpts, q) {
  const ctx = await browser.newContext(ctxOpts), page = await ctx.newPage();
  await page.goto(BASE + '?intro=0' + (q ? '&q=' + q : '')); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 720000 });
  await page.evaluate(() => { const K = window.__keatland; K.enter(); K.pause(true); document.querySelector('#enter')?.style.setProperty('display', 'none'); K.setRealm('hub');
    window.__face = (kind, out, side = 0, dy = 0) => { const o = K.fun.discover.oddities.byKind(kind), at = o.at, g = o.group, V = at.constructor;
      const n = new V(0, 0, 1).applyQuaternion(g.getWorldQuaternion(new g.quaternion.constructor())); n.y = 0; n.normalize(); const s = new V(n.z, 0, -n.x);
      const x = at.x + n.x * out + s.x * side, z = at.z + n.z * out + s.z * side, y = K.collision.groundAt(x, z, at.y, 5) ?? 0;
      const dx = at.x - x, dz = at.z - z, yaw = Math.atan2(-dx, -dz); K.teleport(x, y, z, yaw, 0); const eye = K.player.position.y + K.player.eye; K.look(yaw, Math.atan2(at.y + dy - eye, Math.hypot(dx, dz))); };
    window.__run = (sec) => { const dt = 1 / 60; for (let i = 0; i < sec * 60; i++) K.advance(dt, dt); }; });
  return { page, ctx };
}
const shot = async (page, name) => { await page.evaluate(() => window.__keatland.renderOnce()); await page.screenshot({ path: `${OUT}/${name}.png` }); console.log('saved', `${OUT}/${name}.png`); };

if (!process.env.ONLY || process.env.ONLY === 'desktop') { const { page, ctx } = await open({ viewport: { width: 1280, height: 720 } });
  await page.evaluate(() => { window.__face('eye', 1.7, 0.7, -0.05); window.__run(3); window.__face('eye', 1.7, 0.7, -0.05); window.__run(0.4); });
  await shot(page, 'desktop-eye');
  await page.evaluate(() => { const K = window.__keatland; for (let i = 0; i < 5; i++) { window.__face('dispenser', 1.0); K.fun.discover.oddities.byKind('dispenser').style = () => 'poke'; K.interact(); window.__run(2.2); }
    window.__face('dispenser', 2.6, -0.8, -0.35); window.__run(0.3); window.__face('dispenser', 2.6, -0.8, -0.35); });
  await shot(page, 'desktop-stools');
  await ctx.close(); }
if (!process.env.ONLY || process.env.ONLY === 'phone') { const { page, ctx } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, 'mobile');
  await page.evaluate(() => { const K = window.__keatland, o = K.fun.discover.oddities.byKind('hole'); window.__face('hole', 0.95); window.__run(0.5); window.__face('hole', 0.95); o.style = () => 'poke'; K.interact(); window.__run(0.5); });
  await shot(page, 'phone-hole');
  await ctx.close(); }
await browser.close();
