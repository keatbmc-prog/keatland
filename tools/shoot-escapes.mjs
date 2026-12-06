// Boundary escape screenshots + an in-browser run of a real escape and its retrieval.
//   PW_DIR=/tmp/pw node tools/shoot-escapes.mjs [url] [out dir] [desktop|mobile|both]
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire((process.env.PW_DIR || '/tmp/pw') + '/');
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://localhost:5173/?intro=0', OUT = process.argv[3] || 'screenshots/escapes', MODE = process.argv[4] || 'both';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
for (const mode of MODE === 'both' ? ['desktop', 'mobile'] : [MODE]) {
  const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
  const context = await browser.newContext(mode === 'mobile' ? iphone : { viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL);
  await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
  const ev = (f, a) => page.evaluate(f, a);
  if (mode === 'mobile') { await page.tap('#enter'); await page.waitForTimeout(200); }
  await ev(() => { const K = window.__keatland; K.enter(); K.pause(true); const e = document.querySelector('#enter'); if (e) e.style.display = 'none'; });
  const shot = async (n) => { await ev(() => window.__keatland.renderOnce()); await page.screenshot({ path: `${OUT}/${n}.png`, timeout: 180000 }); console.log('  shot', `${OUT}/${n}.png`); };
  const st = () => ev(() => ({ ...({ ...window.__keatland.fun.escape.logic.S, cells: undefined, cellSet: undefined, gap: window.__keatland.fun.escape.logic.S.gap?.id }), pos: window.__keatland.state.pos.map((v) => +v.toFixed(2)) }));
  // a real escape: walk up to the crack in the cube pocket and keep pushing into it
  const r = await ev(() => {
    const K = window.__keatland, P = K.player, e = K.fun.escape.logic.gaps.find((x) => x.id === (innerWidth < 600 ? 'slot' : 'crack'));
    K.teleport(e.mouth[0] - e.dir[0] * 2, 0, e.mouth[1] - e.dir[1] * 2, Math.atan2(-e.dir[0], -e.dir[1]), 0);
    P.keys.add('KeyW'); let t = 0; while (K.fun.escape.logic.S.state !== 'out' && t < 5) { K.advance(0.1); t += 0.1; }
    P.keys.clear(); K.advance(1.0);
    // turn round: look back at where you came from
    K.look(Math.atan2(e.dir[0], e.dir[1]) + 0.25, 0.32); K.advance(0.05);
    return { t, id: e.id };
  });
  const s1 = await st(); console.log(mode, 'escaped via', r.id, 'after', r.t.toFixed(1), 's:', JSON.stringify(s1));
  if (s1.state !== 'out') fails++;
  await shot(mode === 'mobile' ? 'e03-phone-outside-' + r.id : 'e01-desktop-outside-' + r.id);
  if (mode === 'desktop') {
    // walk off the edge: fall catch -> retrieval; grab a frame of the yank
    await ev(() => { const K = window.__keatland; K.player.keys.add('KeyW'); K.player.keys.add('ShiftLeft'); let t = 0; while (K.fun.escape.logic.S.state === 'out' && t < 12) { K.advance(0.1); t += 0.1; } K.player.keys.clear(); K.advance(1.2); });
    console.log(mode, 'mid-retrieval:', JSON.stringify(await st()));
    await shot('e04-desktop-retrieval');
    await ev(() => { const K = window.__keatland; let t = 0; while (K.fun.escape.logic.S.state !== 'idle' && t < 30) { K.advance(0.1); t += 0.1; } K.advance(0.5); });
    const s2 = await st(); console.log(mode, 'after retrieval:', JSON.stringify(s2)); if (s2.state !== 'idle') fails++;
    // portals still work afterwards: walk into the photo cube
    const portal = await ev(() => { const K = window.__keatland; const c = K.cubeCenter(); K.teleport(c[0] + 1.2, 0, c[2], Math.PI / 2, 0); let t = 0; while (!K.state.transition && t < 3) { K.advance(0.1); t += 0.1; } const tr = K.state.transition; t = 0; while (K.state.transition && t < 20) { K.advance(0.1); t += 0.1; } const r = K.state.realm; K.hubNow(); K.teleport(0, 0, 25.2, 0, 0); K.advance(0.3); return { tr, realm: r }; });
    console.log(mode, 'portal after escape:', JSON.stringify(portal)); if (!portal.tr) fails++;
    // the shaft: over the top of the world, looking down into it
    await ev(() => { const K = window.__keatland; K.fun.escape.force('shaft'); K.advance(1.5); K.look(0.35, -0.6); K.advance(0.05); });
    await shot('e02-desktop-over-the-shaft');
    await ev(() => { const K = window.__keatland; K.fun.escape.retrieve('debug'); let t = 0; while (K.fun.escape.logic.S.state !== 'idle' && t < 30) { K.advance(0.1); t += 0.1; } });
  } else {
    await ev(() => { const K = window.__keatland; let t = 0; while (K.fun.escape.logic.S.state !== 'idle' && t < 40) { K.advance(0.1); t += 0.1; } K.advance(0.5); });
    const s2 = await st(); console.log(mode, 'after timer retrieval:', JSON.stringify(s2)); if (s2.state !== 'idle' || s2.why !== 'timer') fails++;
  }
  const fpsInfo = await ev(() => { const K = window.__keatland; K.renderOnce(); const i = K.renderer.info.render; return { calls: i.calls, tris: i.triangles, tier: K.quality.name ?? K.quality.tier ?? null }; });
  console.log(mode, 'render', JSON.stringify(fpsInfo));
  if (errors.length) { console.log(mode, 'ERRORS', errors.slice(0, 5)); fails++; }
  await context.close();
}
await browser.close();
console.log(fails ? `${fails} FAILED` : 'escape shots ok');
process.exit(fails ? 1 : 0);
