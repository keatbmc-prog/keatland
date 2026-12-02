// What the diagnostics cost: node tools/measure-diag-overhead.mjs <baseline-url> <diag-build-url> [rounds]
// Times every requestAnimationFrame callback (the whole frame(): simulate + render submit) at one fixed
// view, alternating builds, with the tool closed; then once more with the overlay open.
// SwiftShader / a shared CPU make absolute numbers noisy: compare medians across alternating rounds.
import { createRequire } from 'module';
const require = createRequire('/workspace/keatland/tests/');
const { chromium } = require('playwright');
const [BASE, NEW] = process.argv.slice(2, 4); const ROUNDS = +(process.argv[4] || 3), FRAMES = 240;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function run(url, open = false) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window); window.__cb = [];
    window.requestAnimationFrame = (cb) => raf((t) => { const a = performance.now(); cb(t); window.__cb.push(performance.now() - a); });
  });
  const page = await ctx.newPage();
  await page.goto(url + (url.includes('?') ? '&' : '?') + 'intro=0'); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
  await page.evaluate(() => { const K = window.__keatland; K.enter(); document.querySelector('#enter').style.display = 'none'; K.teleport(0, K.collision.groundAt(0, 18, 50, 100) ?? 0, 18, 0, 0); });
  if (open) await page.evaluate(() => window.__keatland.diag.open());
  await page.waitForTimeout(2500);
  const r = await page.evaluate(async (N) => { window.__cb.length = 0; while (window.__cb.length < N) await new Promise((res) => setTimeout(res, 100)); const a = window.__cb.slice(0, N).sort((x, y) => x - y); return { median: a[a.length >> 1], mean: a.reduce((s, x) => s + x, 0) / a.length, p90: a[Math.floor(a.length * 0.9)] }; }, FRAMES);
  await ctx.close(); return r;
}
const out = { base: [], closed: [], open: [] };
for (let i = 0; i < ROUNDS; i++) { out.base.push(await run(BASE)); out.closed.push(await run(NEW)); }
out.open.push(await run(NEW, true));
const med = (a, k) => { const v = a.map((x) => x[k]).sort((x, y) => x - y); return +v[v.length >> 1].toFixed(3); };
console.log(JSON.stringify({ framesPerRun: FRAMES, rounds: ROUNDS, msPerFrameCallback: { baselineMedian: med(out.base, 'median'), closedMedian: med(out.closed, 'median'), openMedian: med(out.open, 'median'), baselineMean: med(out.base, 'mean'), closedMean: med(out.closed, 'mean'), openMean: med(out.open, 'mean') }, raw: out }, null, 1));
await browser.close();
