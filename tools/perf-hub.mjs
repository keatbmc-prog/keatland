// Draw calls / triangles of the hub (the spawn space) from a ring of viewpoints, desktop + iPhone 13.
// node tools/perf-hub.mjs [url] [desktop|mobile|both]  -> JSON { desktop: {max, avg, views}, mobile: ... }
import { createRequire } from 'module';
const require = createRequire('/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const URL = process.argv.slice(2).find((a) => /^https?:/.test(a)) || 'http://localhost:4180/';
const which = ['desktop', 'mobile', 'both'].find((m) => process.argv.includes(m)) || 'both';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
const out = {};
for (const mode of which === 'both' ? ['desktop', 'mobile'] : [which]) {
  const context = await browser.newContext(mode === 'mobile' ? iphone : { viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  await page.goto(URL); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
  const r = await page.evaluate(async () => {
    const K = window.__keatland; K.enter(); K.pause(true);
    const cem = [];
    if (K.cemetery) { // the cemetery first (where you arrive), from a few places and directions
      for (const [x, z, yaw] of [[-700, 7.5, 0.12], [-700, 7.5, 2.2], [-700, 7.5, -1.2], [-696, -3, 0.9], [-705, -4, 0.5], [-700, 0, 3.1]]) {
        K.teleport(x, 1, z, yaw, 0); K.advance(0.3); K.renderOnce(); const i = K.info(); cem.push({ x, z, yaw, calls: i.calls, tris: i.triangles });
      }
    }
    if (K.cemetery) { K.skipCemetery(); for (let i = 0; i < 40 && K.state.transition; i++) K.advance(0.5); }
    else { K.setRealm('hub'); }
    const views = [];
    const pts = K.cemetery ? K.perfViews() : [[0, 25, 0], [0, 25, Math.PI / 2], [0, 25, Math.PI], [0, 25, -Math.PI / 2], [-6, 10, 0.8], [8, 0, -2.4]];
    for (const [x, z, yaw] of pts) {
      const y = K.collision.groundAt(x, z, 50, 100) ?? 0;
      K.teleport(x, y, z, yaw, 0); K.advance(0.3); K.renderOnce(); const i = K.info();
      views.push({ x, z, yaw: +yaw.toFixed(2), calls: i.calls, tris: i.triangles });
    }
    return { realm: K.realm, views, cem };
  });
  const calls = r.views.map((v) => v.calls), tris = r.views.map((v) => v.tris);
  const cc = r.cem.map((v) => v.calls), ct = r.cem.map((v) => v.tris);
  out[mode] = { cemetery: cc.length ? { maxCalls: Math.max(...cc), avgCalls: Math.round(cc.reduce((a, b) => a + b) / cc.length), maxTris: Math.max(...ct), avgTris: Math.round(ct.reduce((a, b) => a + b) / ct.length), views: r.cem } : null, realm: r.realm, maxCalls: Math.max(...calls), avgCalls: Math.round(calls.reduce((a, b) => a + b) / calls.length), maxTris: Math.max(...tris), avgTris: Math.round(tris.reduce((a, b) => a + b) / tris.length), views: r.views };
  await context.close();
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
