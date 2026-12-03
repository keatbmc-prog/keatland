// A sample benchmark run: node tools/run-diag-benchmark.mjs [url] [seconds] [outdir]
// Opens the diagnostics, records while a scripted walk wanders the hub, travels to the gallery and the
// jungle through the nav row and comes back, then saves the JSON report and the summary.
// Headless Chromium uses software GL (SwiftShader): the numbers are NOT representative of a real GPU.
import { createRequire } from 'module';
const require = createRequire('/workspace/keatland/tests/');
const fs = require('fs');
const { chromium } = require('playwright');
const URL0 = process.argv[2] || 'http://127.0.0.1:4277/', SECS = +(process.argv[3] || 30), OUT = process.argv[4] || '/workspace/perf-share';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
await page.goto(URL0 + (URL0.includes('?') ? '&' : '?') + 'intro=0'); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
await page.evaluate(() => { const K = window.__keatland; K.enter(); document.querySelector('#enter').style.display = 'none'; });
await page.keyboard.press('F3'); await page.waitForFunction(() => window.__keatland.diag.on, null, { timeout: 30000 });
await page.waitForTimeout(1500);
const done = page.evaluate((s) => window.__keatland.diag.impl.startBenchmark(s).then(() => true), SECS);
const t0 = Date.now(); const el = () => (Date.now() - t0) / 1000;
const plan = [[0.0, 'walk'], [0.25, 'gallery'], [0.45, 'walk'], [0.55, 'jungle'], [0.75, 'walk'], [0.85, 'hub']];
let step = 0;
await page.keyboard.down('KeyW');
while (el() < SECS + 1) {
  const f = el() / SECS;
  while (step < plan.length && f >= plan[step][0]) { const a = plan[step++][1]; if (a !== 'walk') await page.evaluate((id) => window.__keatland.toadGo(id), a); }
  await page.evaluate((t) => { const K = window.__keatland; K.look(K.player.yaw + 0.35 * Math.sin(t * 0.7), 0.02 * Math.sin(t)); }, el());
  await page.waitForTimeout(400);
}
await page.keyboard.up('KeyW');
await done;
const r = await page.evaluate(() => ({ json: JSON.stringify(window.__keatland.diag.impl.lastReport, null, 2), md: window.__keatland.diag.impl.summary() }));
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(`${OUT}/sample-benchmark-${SECS}s.json`, r.json);
const note = '> Sample output from headless Chromium with SwiftShader (software GL) on a shared CPU: frame rates and timings are NOT representative of a real GPU or phone. The structure, tagging, inventory and the wasted-work findings are what this run demonstrates.\n\n';
fs.writeFileSync(`${OUT}/sample-benchmark-${SECS}s.md`, note + r.md);
await page.evaluate(() => { const d = document.getElementById('kdiag'); d.querySelector('[data-k="togd"]').open = false; d.querySelector('[data-k="benchd"]').open = true; d.querySelector('[data-k="sumview"]').hidden = false; d.querySelector('[data-k="sumview"]').scrollIntoView(); });
await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/diag-summary-after-30s-run.png` });
console.log(r.md);
await browser.close();
