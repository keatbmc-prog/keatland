// The performance diagnostics overlay: node tools/test-diag.mjs [url] [--shots=dir]
//  - closed: the panel chunk is not even fetched; nothing wraps the world's update loops
//  - F3 opens it, the live fields populate (fps, frame ms, draw calls, triangles, objects, characters, lights,
//    GPU objects, memory ESTIMATE, resolution, environment, collision; GPU timing or 'unsupported')
//  - each test toggle changes what it says and puts back exactly what it touched (off, restore all, close)
//  - the resolution slider sets the pixel ratio and restores it
//  - a short benchmark (3 s: a test-only length) produces a report whose every value is tagged
//  - on a phone viewport the corner button opens it without covering the nav row or the touch ring
import { createRequire } from 'module';
const require = createRequire('/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const URL0 = process.argv.slice(2).find((a) => /^https?:/.test(a)) || 'http://127.0.0.1:4277/';
const SHOTS = (process.argv.find((a) => a.startsWith('--shots=')) || '').slice(8) || null;
const URL = URL0 + (URL0.includes('?') ? '&' : '?') + 'intro=0';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const res = {}; const ok = (n, c, d) => { res[n] = { ok: !!c, ...(d !== undefined ? { d } : {}) }; };
const errors = [];

// ------------------------------------------------------------------ desktop
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  const fetched = []; page.on('request', (r) => fetched.push(r.url()));
  await page.goto(URL); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { const K = window.__keatland; K.enter(); document.querySelector('#enter').style.display = 'none'; });
  await page.waitForTimeout(1500);
  const closed = await ev(() => { const K = window.__keatland; return { on: K.diag.on, impl: !!K.diag.impl, panel: !!document.getElementById('kdiag'), wrapped: Object.prototype.hasOwnProperty.call(K.flock, 'update') }; });
  ok('closedIsInert', !closed.on && !closed.impl && !closed.panel && !closed.wrapped && !fetched.some((u) => /panel-.*\.js|diagnostics\/panel/.test(u)), closed);

  await page.keyboard.press('F3');
  await page.waitForFunction(() => window.__keatland.diag.on && document.getElementById('kdiag') && !document.getElementById('kdiag').hidden, null, { timeout: 30000 });
  ok('panelChunkLazy', fetched.some((u) => /panel/.test(u)));
  await page.waitForTimeout(2500);
  const f = await ev(() => { const d = window.__keatland.diag.impl, s = d.snapshot(); const rows = [...document.querySelectorAll('#kdiag .kd-grid > span')].map((x) => x.textContent); const o = {}; for (let i = 0; i < rows.length; i += 2) o[rows[i]] = rows[i + 1]; return { s, rows: o, wrapped: Object.prototype.hasOwnProperty.call(window.__keatland.flock, 'update') }; });
  const R = f.rows;
  ok('fpsRow', /now .* avg .* min .* max/.test(R.FPS) && f.s.fps.cur > 0, R.FPS);
  ok('frameRow', /ms avg/.test(R.frame) && f.s.frameMs > 0, R.frame);
  ok('cpuRow', /update .* ms .* render submit/.test(R.CPU), R.CPU);
  ok('gpuRowHonest', f.s.gpuSupported ? /ms|waiting/.test(R.GPU) : /unsupported/.test(R.GPU), R.GPU);
  ok('drawCalls', f.s.info.calls > 0 && /^\d+/.test(R['draw calls']), R['draw calls']);
  ok('triangles', f.s.info.triangles > 0, R.triangles);
  ok('objects', f.s.scene.total > 0 && f.s.scene.vis > 0 && f.s.scene.inFr > 0 && f.s.scene.inFr <= f.s.scene.vis, R.objects);
  ok('characters', f.s.scene.charsL > 0 && /active \/ .* loaded/.test(R.characters), R.characters);
  ok('animation', /mixers 0/.test(R.animation), R.animation);
  ok('lights', /lit .* shadow-casting/.test(R.lights), R.lights);
  ok('gpuObjects', f.s.memory.geometries > 0 && f.s.memory.textures > 0, R['GPU objects']);
  ok('memoryEstimate', /ESTIMATE/.test(R.memory) && /geo .* MB/.test(R.memory), R.memory);
  ok('resolution', /\d+×\d+ · pr .* DPR/.test(R.resolution), R.resolution);
  ok('environment', /hub/.test(R.environment) && /loaded:/.test(R.environment), R.environment);
  ok('collision', /obstacles .* walls/.test(R.collision), R.collision);
  ok('heapHonest', /MB used|unavailable/.test(R['JS heap']), R['JS heap']);
  ok('updateLoopsInstrumented', f.wrapped && f.s.systems.some((x) => x.calls > 0), f.s.systems.length);

  // graph drawn
  ok('graph', await ev(() => { const c = document.querySelector('#kdiag canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n > 200; }));

  // inspector
  const insp = await ev(() => { const d = window.__keatland.diag.impl, s = d.lastScan; return { envs: s.envs.map((e) => e.id), hub: s.envs.find((e) => e.id === 'hub'), flags: s.flags.length, dup: s.duplicates, rts: s.renderTargets.length, lights: s.lights.length, passes: s.passes.length }; });
  ok('inspectorEnvs', ['hub', 'shared'].every((x) => insp.envs.includes(x)) && insp.hub.cats.length > 0 && insp.hub.cats[0].assets.length > 0, insp.envs);
  ok('inspectorDetail', insp.rts > 0 && insp.lights > 0 && insp.passes > 0 && insp.flags >= 0, { rts: insp.rts, lights: insp.lights, passes: insp.passes, flags: insp.flags });

  // ---- toggles: each one flips and restores exactly
  const T = await ev(async () => {
    const K = window.__keatland, d = K.diag.impl, tg = d.toggles, r = K.renderer, post = K.post, col = K.collision;
    const frames = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    const pts = []; K.scene.traverse((o) => { if (o.isPoints) pts.push([o, o.visible]); });
    const before = () => ({ shadow: r.shadowMap.enabled, passes: post.composer.passes.map((p) => p.enabled).join(), dyn: col.dynamic, dynLen: col.dynamic.length, fog: K.scene.fog, pts: pts.map(([o]) => o.visible).join(), pr: r.getPixelRatio(), skip: JSON.stringify(tg.skip) });
    const same = (a, b) => a.shadow === b.shadow && a.passes === b.passes && a.dyn === b.dyn && a.fog === b.fog && a.pr === b.pr && a.skip === b.skip;
    const out = {}; const b0 = before();
    for (const t of tg.list()) {
      const avail = tg.available(t.id); if (!avail) { out[t.id] = { avail }; continue; }
      await frames(3); const info0 = { ...r.info.render };
      tg.set(t.id, true); await frames(4);
      const on = before(), info1 = { ...r.info.render }, sys = d.snapshot().systems;
      let effect = false;
      if (t.id === 'shadows') effect = on.shadow === false;
      if (t.id === 'post') effect = post.composer.passes.filter((p) => p.enabled).length === 1;
      if (t.id === 'physics') effect = on.dynLen === 0;
      if (t.id === 'particles') effect = info1.points < info0.points || info0.points === 0;
      if (t.id === 'atmosphere') effect = info1.calls <= info0.calls;
      if (t.id === 'characters') { await frames(20); effect = d.snapshot().systems.filter((s) => s.category === 'character' && s.skipped).length > 0; }
      if (t.id === 'environment') { await frames(20); effect = d.snapshot().systems.filter((s) => s.category === 'environment' && s.skipped).length > 0; }
      const renderOnly = ['particles', 'atmosphere'].includes(t.id) ? on.pts === b0.pts && on.fog === b0.fog : true; // the world's own state is never left changed between frames
      tg.set(t.id, false); await frames(3);
      out[t.id] = { avail, effect, renderOnly, restored: same(before(), b0), info0: info0.calls + '/' + info0.points, info1: info1.calls + '/' + info1.points };
    }
    // restore all (several at once + the resolution)
    for (const t of tg.list()) if (tg.available(t.id)) tg.set(t.id, true);
    tg.setResolution(0.5); await frames(3);
    const prDuring = r.getPixelRatio();
    tg.restoreAll(); await frames(3);
    out.restoreAll = { prDuring, restored: same(before(), b0), anyOn: tg.anyOn() };
    // close restores too
    tg.set('shadows', true); tg.set('post', true); tg.setResolution(0.6);
    K.diag.close(); await frames(3);
    out.closeRestores = { restored: same(before(), b0), unwrapped: !Object.prototype.hasOwnProperty.call(K.flock, 'update') };
    await K.diag.open(); await frames(2);
    return out;
  });
  for (const [k, v] of Object.entries(T)) {
    if (k === 'restoreAll') ok('restoreAll', v.restored && !v.anyOn && Math.abs(v.prDuring - 0.5) < 1e-6, v);
    else if (k === 'closeRestores') ok('closeRestores', v.restored && v.unwrapped, v);
    else ok('toggle:' + k, v.avail === false || (v.effect && v.restored && v.renderOnly), v);
  }
  ok('allSevenToggles', ['shadows', 'particles', 'atmosphere', 'characters', 'physics', 'post', 'environment'].every((k) => k in T), Object.keys(T));

  // ---- short benchmark (3 s) while walking forward
  await page.keyboard.down('KeyW');
  const rep = await ev(() => window.__keatland.diag.impl.startBenchmark(3));
  await page.keyboard.up('KeyW');
  const KINDS = new Set(['measured', 'estimated', 'suspected', 'unavailable']);
  const bad = []; const walk = (o, p) => { if (!o || typeof o !== 'object') return; if ('kind' in o && !KINDS.has(o.kind)) bad.push(p); for (const k in o) walk(o[k], p + '.' + k); }; walk(rep, '$');
  const shape = rep && rep.schema === 'keatland-perf-report/1' && rep.performance.avgFps.kind === 'measured' && rep.performance.avgFps.value > 0
    && rep.performance.onePercentLowFps.value > 0 && rep.performance.onePercentLowFps.value <= rep.performance.avgFps.value + 1e-6
    && typeof rep.spikes.count.value === 'number' && Object.keys(rep.environments).length >= 1 && rep.environments.hub?.avgFps.kind === 'measured'
    && rep.resources.samples.value.length >= 2 && rep.resources.atEnd.geometryMB.kind === 'estimated'
    && Array.isArray(rep.bottlenecks) && rep.bottlenecks.every((b) => KINDS.has(b.kind)) && Array.isArray(rep.recommendations) && rep.recommendations.every((r) => r.rank && r.visualCost)
    && rep.device.glRenderer.kind === 'measured' && (rep.performance.gpuMs.kind === 'unavailable' || rep.performance.gpuMs.mean?.kind === 'measured')
    && ['hardwareConcurrency', 'deviceMemoryGB', 'jsHeap'].every((k) => rep.device[k].kind === 'measured' || (rep.device[k].kind === 'unavailable' && rep.device[k].value === null))
    && rep.frames.value > 5 && rep.systems.value.length > 10;
  ok('benchmarkJsonShape', shape && bad.length === 0, { frames: rep?.frames, avg: rep?.performance.avgFps, low: rep?.performance.onePercentLowFps, gpu: rep?.performance.gpuMs, bad, envs: Object.keys(rep?.environments ?? {}) });
  const sum = await ev(() => window.__keatland.diag.impl.summary());
  ok('summary', /# Keatland performance report/.test(sum) && /1% low FPS/.test(sum) && /Identified bottlenecks/.test(sum) && /Recommendations/.test(sum) && /Device, browser, renderer/.test(sum) && /\[measured\]/.test(sum) && /\[estimated\]/.test(sum), sum.length);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }).catch(() => null), page.click('#kdiag button[data-a="json"]')]);
  let dlOk = false; if (dl) { const p = await dl.path(); const txt = require('fs').readFileSync(p, 'utf8'); dlOk = JSON.parse(txt).schema === 'keatland-perf-report/1'; }
  ok('jsonDownload', dlOk, dl?.suggestedFilename());
  const [dl2] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }).catch(() => null), page.click('#kdiag button[data-a="md"]')]);
  ok('mdDownload', !!dl2 && /\.md$/.test(dl2.suggestedFilename()), dl2?.suggestedFilename());

  if (SHOTS) {
    require('fs').mkdirSync(SHOTS, { recursive: true });
    // summary view
    await ev(() => { const d = document.getElementById('kdiag'); d.querySelector('[data-k="togd"]').open = false; d.querySelector('[data-k="benchd"]').open = true; d.querySelector('[data-k="sumview"]').hidden = false; d.querySelector('[data-k="sumview"]').scrollIntoView(); });
    await page.waitForTimeout(400); await page.screenshot({ path: SHOTS + '/diag-summary-desktop.png' });
    // inspector expanded
    await ev(() => { const d = document.getElementById('kdiag'); d.querySelector('[data-k="benchd"]').open = false; const i = d.querySelector('[data-k="insp"]'); i.open = true; const e = i.querySelector('details'); if (e) { e.open = true; const c = e.querySelector('details'); if (c) c.open = true; } d.querySelector('[data-k="flagsd"]').open = true; d.scrollTop = 0; });
    await page.waitForTimeout(400); await page.screenshot({ path: SHOTS + '/diag-desktop-inspector.png' });
    await ev(() => { const d = document.getElementById('kdiag'); d.querySelector('[data-k="insp"]').scrollIntoView(); });
    await page.waitForTimeout(300); await page.screenshot({ path: SHOTS + '/diag-desktop-inspector-scrolled.png' });
    await ev(() => { const d = document.getElementById('kdiag'); d.querySelector('[data-k="insp"]').open = false; d.querySelector('[data-k="flagsd"]').open = false; d.querySelector('[data-k="togd"]').open = true; d.scrollTop = 0; });
    await page.waitForTimeout(400); await page.screenshot({ path: SHOTS + '/diag-desktop-overview.png' });
  }
  await page.keyboard.press('F3'); await page.waitForTimeout(300);
  ok('f3Closes', await ev(() => !window.__keatland.diag.on && document.getElementById('kdiag').hidden));
  await ctx.close();
}

// ------------------------------------------------------------------ phone
{
  const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
  const ctx = await browser.newContext(iphone);
  const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push('[phone] ' + e.message));
  await page.goto(URL); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
  await page.evaluate(() => { const K = window.__keatland; K.enter(); document.querySelector('#enter').style.display = 'none'; });
  await page.waitForTimeout(1500);
  const b = await page.evaluate(() => { const r = document.getElementById('diag-btn')?.getBoundingClientRect(), a = document.querySelector('#touch-ui .t-act')?.getBoundingClientRect(), op = getComputedStyle(document.getElementById('diag-btn')).opacity;
    return r && { x: r.x, y: r.y, w: r.width, h: r.height, op: +op, ring: a && { x: a.x, y: a.y, w: a.width, h: a.height }, vh: innerHeight, vw: innerWidth }; });
  const overlapRing = b?.ring && !(b.x + b.w < b.ring.x || b.ring.x + b.ring.w < b.x || b.y + b.h < b.ring.y || b.ring.y + b.ring.h < b.y);
  ok('phoneButton', b && b.w <= 32 && b.op <= 0.5 && b.y > b.vh - 60 && b.x < 40 && !overlapRing, b);
  await page.tap('#diag-btn');
  await page.waitForFunction(() => window.__keatland.diag.on && !document.getElementById('kdiag').hidden, null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  const m = await page.evaluate(() => { const r = document.getElementById('kdiag').getBoundingClientRect(); const rows = [...document.querySelectorAll('#kdiag .kd-grid > span')].map((x) => x.textContent); return { top: r.top, left: r.left, right: r.right, vw: innerWidth, fps: rows[1], calls: rows[9], moved: window.__keatland.player.keys.size }; });
  ok('phonePanel', m.top >= 112 && m.left >= 0 && m.right <= m.vw && /avg/.test(m.fps), m);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/diag-mobile.png' });
  await page.tap('#diag-btn'); await page.waitForTimeout(300);
  ok('phoneButtonCloses', await page.evaluate(() => !window.__keatland.diag.on));
  await ctx.close();
}

ok('noPageErrors', errors.length === 0, errors.slice(0, 5));
const failed = Object.entries(res).filter(([, v]) => !v.ok);
console.log(JSON.stringify(res, null, 1));
console.log(failed.length ? `FAIL: ${failed.map(([k]) => k).join(', ')}` : 'ALL OK');
await browser.close();
process.exit(failed.length ? 1 : 0);
