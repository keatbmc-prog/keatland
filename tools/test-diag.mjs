// The performance diagnostics overlay: node tools/test-diag.mjs [url] [--shots=dir]
//  - closed: the panel chunk is not even fetched; nothing wraps the world's update loops
//  - F3 opens it, the live fields populate (fps, frame ms, draw calls, triangles, objects, characters, lights,
//    GPU objects, memory ESTIMATE, resolution, environment, collision; GPU timing or 'unsupported')
//  - each test toggle changes what it says and puts back exactly what it touched (off, restore all, close)
//  - the resolution slider sets the pixel ratio and restores it
//  - a short benchmark (3 s: a test-only length) produces a report whose every value is tagged
//  - on a phone viewport the corner button opens it without covering the nav row or the touch ring
//  - zoom regression (iOS Safari: the page zoomed and the panel vanished): WebKit iPhone, Chromium iPhone (incl. a pinch-zoomed page),
//    desktop F3 / fullscreen / pointer lock: every field >= 16 px, scale stays 1, one toggle per tap, panel always on screen
import { createRequire } from 'module';
const require = createRequire('/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const URL0 = process.argv.slice(2).find((a) => /^https?:/.test(a)) || 'http://127.0.0.1:4277/';
const SHOTS = (process.argv.find((a) => a.startsWith('--shots=')) || '').slice(8) || null;
const URL = URL0 + (URL0.includes('?') ? '&' : '?') + 'intro=0';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const res = {}; const ok = (n, c, d) => { res[n] = { ok: !!c, ...(d !== undefined ? { d } : {}) }; };
const errors = [];
const ZOOM_ONLY = process.argv.includes('--zoom-only'); // just the zoom regression (the first two blocks boot the whole game and are slow)

// ------------------------------------------------------------------ desktop
if (!ZOOM_ONLY) {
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
if (!ZOOM_ONLY) {
  const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
  const ctx = await browser.newContext(iphone);
  const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push('[phone] ' + e.message));
  await page.goto(URL); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
  await page.evaluate(() => { const K = window.__keatland; K.enter(); document.querySelector('#enter').style.display = 'none'; });
  await page.waitForTimeout(1500);
  const b = await page.evaluate(() => { const r = document.getElementById('diag-btn')?.getBoundingClientRect(), a = document.querySelector('#touch-ui .t-act')?.getBoundingClientRect(), op = getComputedStyle(document.getElementById('diag-btn')).opacity;
    return r && { x: r.x, y: r.y, w: r.width, h: r.height, op: +op, ring: a && { x: a.x, y: a.y, w: a.width, h: a.height }, vh: innerHeight, vw: innerWidth }; });
  const overlapRing = b?.ring && !(b.x + b.w < b.ring.x || b.ring.x + b.ring.w < b.x || b.y + b.h < b.ring.y || b.ring.y + b.ring.h < b.y);
  ok('phoneButton', b && b.w <= 32 && b.op <= 0.5 && b.y >= 112 && b.y < 200 && b.y < b.vh / 3 && b.x < 40 && !overlapRing, b);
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


// ------------------------------------------------------------------ zoom regression (iOS Safari report: "the screen zooms and I can't see the tool")
// The whole game cannot boot in headless WebKit, so WebKit gets tools/diag-harness.html: the real diagnostics module, the real touch
// overlay and nav-row CSS, the same viewport meta, served by a throwaway vite dev server. Chromium runs cover the real game.
const panelState = () => { const r = document.getElementById('kdiag').getBoundingClientRect(), v = window.visualViewport, nav = document.getElementById('toad-nav')?.getBoundingClientRect();
  const mid = document.elementFromPoint(r.left + r.width / 2, r.top + 30); const btn = document.getElementById('diag-btn')?.getBoundingClientRect();
  return { r: [r.left, r.top, r.right, r.bottom].map(Math.round), vv: { s: v.scale, w: v.width, h: v.height, ox: v.offsetLeft, oy: v.offsetTop }, iw: innerWidth, sw: document.documentElement.scrollWidth, top: mid && !!mid.closest('#kdiag'),
    navBottom: nav ? Math.round(nav.bottom) : 0, btnTop: btn ? Math.round(btn.top) : null, btnR: btn ? [btn.left, btn.top, btn.right, btn.bottom].map(Math.round) : null, btnAt: btn ? (document.elementFromPoint(btn.left + btn.width / 2, btn.top + btn.height / 2)?.id || '?') : null, bar: document.getElementById('fake-toolbar')?.offsetHeight || 0, scrolls: document.getElementById('kdiag').scrollHeight > document.getElementById('kdiag').clientHeight, fonts: [...document.querySelectorAll('#kdiag input, #kdiag select, #kdiag textarea')].map((e) => parseFloat(getComputedStyle(e).fontSize)), meta: document.querySelector('meta[name=viewport]').content }; };
let dev = null, harnessUrl = (process.argv.find((a) => a.startsWith('--harness=')) || '').slice(10) || null;
if (!harnessUrl) { try { const { createServer } = await import('vite'); dev = await createServer({ root: require('path').resolve(import.meta.dirname, '..'), logLevel: 'silent', server: { host: '127.0.0.1', port: 4283, strictPort: false } }); await dev.listen(); harnessUrl = dev.resolvedUrls.local[0] + 'tools/diag-harness.html'; } catch (e) { errors.push('[harness] ' + e.message); } }
if (harnessUrl) {
  const innerH = (st) => st.vv.h; // the visible height
  const checkPhone = (name, st, { navMin = 112 } = {}) => {
    ok(name + ':scaleIs1', Math.abs(st.vv.s - 1) < 1e-6 && st.sw <= st.iw, st);
    ok(name + ':panelVisible', st.r[0] >= 0 && st.r[2] <= st.iw + 1 && st.r[1] >= st.navBottom - 1 && st.r[3] <= st.vv.h - 40 && st.top === true, st);
    // the corner button is under the nav row, not at the bottom: reachable even with Safari's floating toolbar over the bottom edge
    ok(name + ':buttonReachable', st.btnR && st.btnAt === 'diag-btn' && st.btnR[1] >= st.navBottom - 1 && st.btnR[3] < st.r[1] && st.btnR[3] < st.vv.h / 2 && st.btnR[0] >= 0, { btnR: st.btnR, btnAt: st.btnAt, navBottom: st.navBottom });
    if (st.bar) ok(name + ':panelAboveToolbar', st.r[3] <= innerH(st) - st.bar, { r: st.r, bar: st.bar });
    ok(name + ':fieldsAtLeast16px', st.fonts.every((f) => f >= 16), st.fonts);
  };
  // ---- WebKit, iPhone 13
  let wk = null; try { wk = await require('playwright').webkit.launch(); } catch (e) { ok('webkitAvailable', true, 'skipped: ' + String(e.message).split('\n')[0]); }
  if (wk) {
    const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
    const ctx = await wk.newContext(iphone); const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push('[webkit] ' + e.message));
    await page.goto(harnessUrl + '?touch=1&toolbar=115'); await page.waitForFunction(() => window.__harness, null, { timeout: 60000 });
    const pre = await page.evaluate(() => ({ s: visualViewport.scale, meta: document.querySelector('meta[name=viewport]').content, btnAt: (() => { const r = document.getElementById('diag-btn').getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && e.id; })(), touchAction: getComputedStyle(document.getElementById('diag-btn')).touchAction }));
    ok('webkit:viewportMeta', /width=device-width/.test(pre.meta) && /maximum-scale=1/.test(pre.meta) && /viewport-fit=cover/.test(pre.meta) && pre.s === 1 && pre.touchAction === 'manipulation', pre);
    ok('webkit:buttonOnTop', pre.btnAt === 'diag-btn', pre.btnAt);
    // a synthetic touchend + the click iOS may still send: one toggle only
    await page.evaluate(() => { const b = document.getElementById('diag-btn'); window.__n = 0; const d = window.__harness.diag; const t = d.toggle.bind(d); d.toggle = () => { window.__n++; return t(); }; b.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true })); b.click(); });
    await page.waitForFunction(() => window.__harness.diag.on, null, { timeout: 30000 }); await page.waitForTimeout(600);
    ok('webkit:oneToggleForTouchPlusClick', (await page.evaluate(() => window.__n)) === 1);
    await page.tap('#diag-btn'); await page.waitForFunction(() => !window.__harness.diag.on); await page.tap('#diag-btn'); await page.waitForFunction(() => window.__harness.diag.on); await page.waitForTimeout(1500);
    checkPhone('webkit:open', await page.evaluate(panelState));
    // use every kind of control; the page must never zoom
    await page.evaluate(() => { const d = document.getElementById('kdiag'); for (const k of ['insp', 'flagsd', 'sysd', 'togd', 'benchd']) d.querySelector(`[data-k="${k}"]`).open = true; });
    await page.tap('#kdiag [data-a="d60"]'); await page.tap('#kdiag [data-a="d30"]'); await page.tap('#kdiag [data-a="scan"]'); await page.tap('#kdiag [data-a="reset"]');
    const sl = await page.$('#kdiag input[type=range]'); await sl.scrollIntoViewIfNeeded(); const bb = await sl.boundingBox(); await page.touchscreen.tap(bb.x + bb.width * 0.3, bb.y + bb.height / 2); await page.waitForTimeout(400);
    await page.tap('#kdiag [data-a="restore"]'); await page.waitForTimeout(500);
    const used = await page.evaluate(() => ({ ...window.visualViewport && { s: visualViewport.scale }, panelFocus: document.activeElement?.tagName }));
    ok('webkit:controlsDoNotZoom', used.s === 1, used);
    ok('webkit:noSelectLeft', (await page.evaluate(() => document.querySelectorAll('#kdiag select').length)) === 0);
    const after = await page.evaluate(panelState); checkPhone('webkit:afterControls', after);
    ok('webkit:panelScrollsInside', after.scrolls === true && after.r[3] <= after.vv.h - after.bar, { scrolls: after.scrolls, r: after.r });
    if (SHOTS) { await page.evaluate(() => { const d = document.getElementById('kdiag'); d.scrollTop = 0; d.querySelector('[data-k="insp"]').open = false; d.querySelector('[data-k="flagsd"]').open = false; d.querySelector('[data-k="sysd"]').open = false; }); await page.waitForTimeout(500); await page.screenshot({ path: SHOTS + '/zoomfix-iphone-webkit-open.png' }); }
    await page.tap('#diag-btn'); await page.waitForFunction(() => !window.__harness.diag.on);
    // landscape iPhone: the panel scrolls inside what is visible
    await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(400);
    await page.tap('#diag-btn'); await page.waitForFunction(() => window.__harness.diag.on); await page.waitForTimeout(1000);
    const ls = await page.evaluate(panelState); ok('webkit:landscape', ls.r[1] >= ls.navBottom - 1 && ls.r[3] <= ls.vv.h && ls.r[2] <= ls.iw + 1 && ls.vv.s === 1, ls);
    if (SHOTS) await page.screenshot({ path: SHOTS + '/zoomfix-iphone-webkit-landscape.png' });
    await ctx.close(); await wk.close();
  }
  // ---- Chromium, iPhone 13: the real game, plus a page that ends up pinch-zoomed anyway
  {
    const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
    const ctx = await browser.newContext(iphone); const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push('[chromium-phone] ' + e.message));
    await page.goto(URL); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
    await page.evaluate(() => { const K = window.__keatland; K.enter(); document.querySelector('#enter').style.display = 'none'; }); await page.waitForTimeout(1500);
    await page.waitForSelector('#diag-btn', { state: 'attached', timeout: 60000 }); await page.waitForTimeout(1000);
    await page.tap('#diag-btn'); await page.waitForFunction(() => window.__keatland.diag.on, null, { timeout: 30000 }); await page.waitForTimeout(2000);
    checkPhone('game-phone:open', await page.evaluate(panelState));
    // the game's viewport meta (maximum-scale=1) makes Chromium refuse to zoom; iOS ignores it, so lift it to emulate the zoomed state iOS can end up in
    await page.evaluate(() => { document.querySelector('meta[name=viewport]').content = 'width=device-width, initial-scale=1, maximum-scale=5'; }); await page.waitForTimeout(300);
    const cdp = await ctx.newCDPSession(page); for (let i = 0; i < 6 && (await page.evaluate(() => visualViewport.scale)) < 2; i++) { await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2.5 }); await page.waitForTimeout(800); } await page.waitForTimeout(400);
    const z = await page.evaluate(() => { const r = document.getElementById('kdiag').getBoundingClientRect(), v = visualViewport; return { s: v.scale, r: [r.left, r.top, r.right, r.bottom].map(Math.round), vis: [v.offsetLeft, v.offsetTop, v.offsetLeft + v.width, v.offsetTop + v.height].map(Math.round), fontPx: +(parseFloat(getComputedStyle(document.getElementById('kdiag')).fontSize) * r.width / document.getElementById('kdiag').offsetWidth).toFixed(1) }; });
    ok('game-phone:zoomedPageStillShowsPanel', z.s > 2 && z.r[0] >= z.vis[0] - 1 && z.r[2] <= z.vis[2] + 1 && z.r[1] >= z.vis[1] - 1 && z.r[3] <= z.vis[3] + 1, z);
    if (SHOTS) await page.screenshot({ path: SHOTS + '/zoomfix-iphone-chromium-zoomed-open.png' });
    for (let i = 0; i < 6 && (await page.evaluate(() => visualViewport.scale)) > 1.05; i++) { await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 }); await page.waitForTimeout(800); } await page.waitForTimeout(600);
    ok('game-phone:unpinnedWhenScale1', await page.evaluate(() => document.getElementById('kdiag').style.transform === ''));
    await ctx.close();
  }
  // ---- Chromium desktop: F3 is not the browser's find, fullscreen, pointer lock
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push('[chromium-desktop] ' + e.message));
    await page.goto(URL); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
    await page.evaluate(() => { const K = window.__keatland; K.enter(); document.querySelector('#enter').style.display = 'none'; window.__f3 = null; addEventListener('keydown', (e) => { if (e.code === 'F3') window.__f3 = e.defaultPrevented; }); }); await page.waitForTimeout(1000);
    await page.keyboard.press('F3'); await page.waitForFunction(() => window.__keatland.diag.on, null, { timeout: 30000 }); await page.waitForTimeout(1500);
    ok('desktop:f3DefaultPrevented', await page.evaluate(() => window.__f3 === true));
    const base = await page.evaluate(panelState); ok('desktop:panelVisible', base.r[0] >= 0 && base.r[2] <= base.iw && base.r[3] <= base.vv.h && base.top === true && base.vv.s === 1, base);
    await page.keyboard.press('F3'); await page.waitForFunction(() => !window.__keatland.diag.on);
    // fullscreen (the page's own element is the fullscreen target; the panel lives inside it)
    const fs = await page.evaluate(async () => { try { await document.documentElement.requestFullscreen(); } catch (e) { return { err: String(e) }; } return { el: document.fullscreenElement?.tagName }; });
    if (fs.el) {
      await page.waitForTimeout(500); await page.keyboard.press('F3'); await page.waitForFunction(() => window.__keatland.diag.on, null, { timeout: 30000 }); await page.waitForTimeout(1200);
      const f = { ...(await page.evaluate(panelState)), contained: await page.evaluate(() => document.fullscreenElement?.contains(document.getElementById('kdiag'))) };
      ok('desktop:fullscreenPanelVisible', f.contained && f.top === true && f.r[2] <= f.iw && f.r[3] <= f.vv.h && f.vv.s === 1, f);
      if (SHOTS) await page.screenshot({ path: SHOTS + '/zoomfix-desktop-fullscreen-open.png' });
      await page.keyboard.press('F3'); await page.waitForFunction(() => !window.__keatland.diag.on); await page.evaluate(() => document.exitFullscreen?.());
    } else ok('desktop:fullscreenPanelVisible', true, 'skipped: ' + fs.err);
    // pointer lock: opening releases it so the mouse can use the panel
    const pl = await page.evaluate(async () => { document.getElementById('world').requestPointerLock?.(); await new Promise((r) => setTimeout(r, 400)); return !!document.pointerLockElement; });
    if (pl) { await page.keyboard.press('F3'); await page.waitForFunction(() => window.__keatland.diag.on, null, { timeout: 30000 }); ok('desktop:openReleasesPointerLock', await page.evaluate(() => !document.pointerLockElement)); await page.keyboard.press('F3'); }
    else ok('desktop:openReleasesPointerLock', true, 'skipped: headless could not take pointer lock');
    await ctx.close();
  }
}
if (dev) await dev.close();

ok('noPageErrors', errors.length === 0, errors.slice(0, 5));
const failed = Object.entries(res).filter(([, v]) => !v.ok);
console.log(JSON.stringify(res, null, 1));
console.log(failed.length ? `FAIL: ${failed.map(([k]) => k).join(', ')}` : 'ALL OK');
await browser.close();
process.exit(failed.length ? 1 : 0);
