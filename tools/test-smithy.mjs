// The Smithy, end to end (src/smithy/): the lever at the sword opens the heat portal and carries you in; the
// split stone carries you back; steel heats in the forge and cools in the air; hammer blows at different
// places change the bar differently (and cold steel does not move); the quench (steam, hiss, hardened);
// the belt grinder (polish, sparks); the maker's wall makes its slots from gallery.config.js and hangs a
// real photo when one is added; the cinder smith's demonstration; phone controls (iPhone 13): grab the
// hammer with X, swing it with the throw button; draw calls <= 112 on the phone (smithy views, and the
// hub with the portal open).
// usage: node tools/test-smithy.mjs [url] [desktop|mobile|all]
import { createRequire } from 'module';
const require = createRequire(process.env.PW_DIR || '/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const URL = process.argv.slice(2).find((a) => /^https?:/.test(a)) || 'http://127.0.0.1:4511/';
const PART = ['desktop', 'mobile', 'all'].find((m) => process.argv.includes(m)) || 'all';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
let fails = 0; const ok = (n, c, d) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? ' ' + JSON.stringify(d) : '')); };

async function open(ctxOpts, q) {
  const page = await (await browser.newContext(ctxOpts)).newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL + (URL.includes('?') ? '&' : '?') + 'intro=0' + (q ? '&q=' + q : ''));
  await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => {
    const K = window.__keatland; K.enter(); K.pause(true); K.hubNow(); document.querySelector('#enter')?.style.setProperty('display', 'none');
    // helpers shared by the cases
    window.__sm = {
      lookAt(x, y, z) { const c = K.camera.position, yaw = Math.atan2(-(x - c.x), -(z - c.z)), pitch = Math.atan2(y - c.y, Math.hypot(x - c.x, z - c.z)); K.look(yaw, pitch); },
      put(b, x, y, z, yaw = 0) { const S = K.smithy, SM = S.site.position; b.object.position.set(SM.x + x, SM.y + y, SM.z + z); b.object.rotation.set(0, yaw, 0); b.syncFromObject(); b.vel.set(0, 0, 0); K.fun.physics.world.wake(b); },
      top(wp, i) { wp.mesh.updateMatrixWorld(); const p = wp.ringWorld(i, wp.mesh.position.clone()); p.y += wp.t[i] / 2; return p; },
      run(s, dt = 1 / 30) { for (let t = 0; t < s; t += dt) K.advance(dt, dt); },
    };
  });
  return { page, ev, errors };
}

async function desktop() {
  const P = await open({ viewport: { width: 1280, height: 720 } }), ev = P.ev;
  // ---- the lever opens the portal
  const lever = await ev(() => {
    const K = window.__keatland, g = K.gate, b = K.swordBase(), lp = g.lever.position, d = [lp.x - b[0], lp.z - b[2]], n = Math.hypot(...d);
    const st = [lp.x + (d[0] / n) * 1.5, lp.z + (d[1] / n) * 1.5]; K.teleport(st[0], K.collision.groundAt(st[0], st[1], 50, 100), st[1]); K.advance(0.1);
    const k = g.knob(); __sm.lookAt(k.x, k.y - 0.3, k.z); K.advance(0.05);
    const action = K.action; const before = g.state.phase; K.interact(); __sm.run(0.4); const mid = g.state.phase; __sm.run(3);
    return { action, before, mid, after: g.state.phase, open: g.state.open, built: !!K.smithy, sword: K.state.swordAttempts };
  });
  ok('lever_aimedSaysPull', lever.action === 'pull', lever);
  ok('lever_opensPortal', lever.before === 'shut' && lever.mid === 'pulling' && lever.after === 'open' && lever.open === 1 && lever.built, lever);
  ok('lever_swordUntouched', lever.sword === 0, lever);
  // ---- walk into the shimmer: carried through, arrive in the smithy
  const arrive = await ev(() => {
    const K = window.__keatland, g = K.gate, p = g.pos.clone().addScaledVector(g.normal, 1.6); K.teleport(p.x, K.collision.groundAt(p.x, p.z, 50, 100), p.z, g.arrivalYaw + Math.PI, 0);
    const walk = []; K.player.keys.add('KeyW'); for (let i = 0; i < 90 && !K.state.transition; i++) K.advance(1 / 30); K.player.keys.delete('KeyW'); const tr = K.state.transition;
    __sm.run(4); const a = K.smithy.arrival.pos, q = K.player.position;
    return { tr, realm: K.realm, d: +Math.hypot(q.x - a.x, q.z - a.z).toFixed(2), y: +(q.y - a.y).toFixed(2) };
  });
  ok('portal_walkInCarriesToSmithy', arrive.tr === 'smithyIn' && arrive.realm === 'smithy' && arrive.d < 0.6, arrive);
  // ---- the way back
  const back = await ev(() => {
    const K = window.__keatland, S = K.smithy, n = S.returnNormal, p = S.portalPos.clone().addScaledVector(n, 1.4);
    K.teleport(p.x, S.site.position.y, p.z, Math.atan2(n.x, n.z), 0); K.advance(0.1);
    const act = K.action; K.player.keys.add('KeyW'); for (let i = 0; i < 90 && !K.state.transition; i++) K.advance(1 / 30); K.player.keys.delete('KeyW'); const tr = K.state.transition;
    __sm.run(4); const s = K.gate.standAt(), q = K.player.position; const out = { act, tr, realm: K.realm, d: +Math.hypot(q.x - s.x, q.z - s.z).toFixed(2) };
    __sm.run(8); out.closed = K.gate.state.phase; return out;
  });
  ok('return_stoneCarriesBackToHub', back.tr === 'smithyOut' && back.realm === 'hub' && back.d < 0.6, back);
  ok('return_portalClosesBehindYou', back.closed === 'shut', back);
  // ---- heat and cool
  const heat = await ev(() => {
    const K = window.__keatland; K.smithyGo(-3.9, -2.4, 0, -0.5); const S = K.smithy, bar = S.work.pieces[0];
    __sm.put(bar.body, -3.9, 0.95, -3.55, 0.3); const T = [];
    for (let i = 0; i < 12; i++) { if (i % 2 === 0) S.stations.crankIt(); __sm.run(1); T.push(Math.round(bar.maxTemp)); }
    const hot = bar.maxTemp; __sm.put(bar.body, 1.0, 0.1, 0.5); __sm.run(15); const cool = bar.maxTemp;
    return { T, hot: Math.round(hot), cool: Math.round(cool), glowing: Array.from(bar.aHeat.array ?? bar.aHeat).some((v) => v > 0.5) };
  });
  ok('heat_forgeHeatsSteel', heat.hot > 900 && heat.T[0] < heat.T[5], heat);
  ok('heat_coolsInTheAir', heat.cool < heat.hot - 300, heat);
  // ---- hammer: where you hit matters; cold steel does not move
  const ham = await ev(() => {
    const K = window.__keatland, S = K.smithy, w = S.work, Wd = K.fun.physics.world, A = (x) => Array.from(x);
    K.smithyGo(-1.55, -0.3, 0, -0.6); K.advance(0.1); Wd.grab(w.hammer); K.fp.setHold({ grip: 1, spread: 0.3 }); K.advance(0.2);
    const bar = w.pieces[0], res = {};
    const hitAt = (i, label) => {
      bar.reset(); bar.temp.fill(1100); __sm.put(bar.body, -1.55, 0.86, -1.15, 0); __sm.run(0.4);
      const t0 = A(bar.t), w0 = A(bar.w), l0 = bar.length; const p = __sm.top(bar, i); __sm.lookAt(p.x, p.y, p.z); K.advance(0.02);
      for (let k = 0; k < 3; k++) { bar.temp.fill(1100); const p2 = __sm.top(bar, i); __sm.lookAt(p2.x, p2.y, p2.z); K.fun.physics.useHeld(); __sm.run(0.5); }
      const dt = A(bar.t).map((v, j) => t0[j] - v), dw = A(bar.w).map((v, j) => v - w0[j]); const peak = dt.indexOf(Math.max(...dt));
      res[label] = { peak, n: bar.n, dtPeak: +Math.max(...dt).toFixed(4), dwMax: +Math.max(...dw).toFixed(4), dL: +(bar.length - l0).toFixed(4), last: w.strikes.last };
    };
    hitAt(bar.n - 1, 'tip'); hitAt(bar.n >> 1, 'middle');
    bar.reset(); bar.temp.fill(22); __sm.put(bar.body, -1.55, 0.86, -1.15, 0); __sm.run(0.4); const t0 = A(bar.t); const p = __sm.top(bar, bar.n >> 1); __sm.lookAt(p.x, p.y, p.z); K.fun.physics.useHeld(); __sm.run(0.5);
    res.cold = { same: A(bar.t).every((v, j) => Math.abs(v - t0[j]) < 1e-6), last: w.strikes.last };
    Wd.release(0); K.fp.setHold(null); return res;
  });
  ok('hammer_tipBlowsWorkTheTip', ham.tip.last.kind === 'bar' && ham.tip.last.mode === 'face' && ham.tip.peak >= ham.tip.n - 4 && ham.tip.dtPeak > 0.001, ham.tip);
  ok('hammer_middleBlowsWorkTheMiddle', Math.abs(ham.middle.peak - (ham.middle.n >> 1)) <= 4 && ham.middle.dwMax > 0.001 && ham.middle.dL > 0.002, ham.middle);
  ok('hammer_coldSteelDoesNotMove', ham.cold.same && ham.cold.last.kind === 'bar' && ham.cold.last.moved === false, ham.cold);
  // ---- quench
  const q = await ev(() => {
    const K = window.__keatland, S = K.smithy, w = S.work, bar = w.pieces[1]; K.smithyGo(-3.0, -0.2, 0, -0.6); w.hissPeak = 0;
    bar.temp.fill(1000); bar.hardened = false; __sm.put(bar.body, -3.0, 0.55, -1.05, 0.2); __sm.run(0.6); const mid = Math.round(bar.maxTemp), hiss = w.hissPeak; __sm.run(3);
    return { mid, end: Math.round(bar.maxTemp), hiss: +hiss.toFixed(2), hardened: bar.hardened, y: +(bar.body.bottom - S.site.position.y).toFixed(2) };
  });
  ok('quench_steamHissAndCold', q.hiss > 0.2 && q.end < 120 && q.hardened && q.y < 0.5, q);
  // ---- the belt grinder: switch it on, hold steel to it
  const gr = await ev(() => {
    const K = window.__keatland, S = K.smithy, w = S.work, Wd = K.fun.physics.world, bar = w.pieces[2], SM = S.site.position;
    bar.reset(); K.smithyGo(2.95, -2.4, 0, -0.1); K.advance(0.1); __sm.put(bar.body, 2.95, 1.2, -3.0, 0); Wd.grab(bar.body); K.advance(0.2);
    const tgt = [SM.x + 2.95, SM.y + 1.17, SM.z - 3.635];
    for (let it = 0; it < 10; it++) { __sm.run(0.3); const c = bar.ringWorld(bar.n >> 1, bar.mesh.position.clone()); const P = K.player.position; P.x += tgt[0] - c.x; P.z += tgt[2] - c.z; K.look(K.player.yaw, K.player.pitch + (tgt[1] - c.y) * 0.9); }
    const held = Wd.holding === bar.body;
    const sw = S.action(() => {}); const pol0 = bar.polish.reduce((a, b) => a + b, 0); w.grindT = 0;
    S.stations.toggleGrinder(true); __sm.run(2); const pol1 = bar.polish.reduce((a, b) => a + b, 0); S.stations.toggleGrinder(false);
    const c = bar.ringWorld(bar.n >> 1, bar.mesh.position.clone()); Wd.release(0); K.fp.setHold(null);
    return { held, at: [c.x - tgt[0], c.y - tgt[1], c.z - tgt[2]].map((v) => +v.toFixed(3)), grindT: +w.grindT.toFixed(2), pol0: +pol0.toFixed(2), pol1: +pol1.toFixed(2) };
  });
  ok('grinder_polishesAndSparks', gr.grindT > 0.5 && gr.pol1 > gr.pol0 + 1, gr);
  const sw = await ev(() => { const K = window.__keatland; K.smithyGo(3.4, -3.0, 0, 0); K.advance(0.05); const S = K.smithy, a = S.stations.aims.find((x) => x.id === 'switch'), p = a.at.clone().add(S.site.position); __sm.lookAt(p.x, p.y, p.z); K.advance(0.05); const act = K.action; const on0 = S.stations.grinderOn; K.interact(); __sm.run(0.6); return { act, on0, on1: S.stations.grinderOn }; });
  ok('grinder_switchByHand', sw.act === 'switch' && !sw.on0 && sw.on1, sw);
  // ---- the maker's wall
  const gal = await ev(async () => {
    const K = window.__keatland, G = K.smithy.gallery; const s0 = G.slots.map((s) => s.kind + (s.piece ? '*' : ''));
    const veils = !!G.group.getObjectByName('smithy:gallery:veils');
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 48; const c = cv.getContext('2d'); c.fillStyle = '#a63'; c.fillRect(0, 0, 64, 48);
    G.rebuild({ minSlots: 6, pieces: [{ kind: 'photo', src: cv.toDataURL('image/png'), title: 'test' }] });
    for (let i = 0; i < 50 && !G.loaded; i++) await new Promise((r) => setTimeout(r, 100));
    const out = { s0, veils, loaded: G.loaded, filled: G.slots.filter((s) => s.piece).length, works: G.group.children.filter((o) => o.name === 'smithy:work').length };
    G.rebuild({ minSlots: 6, pieces: [] }); return out;
  });
  ok('gallery_slotsFromConfig', gal.s0.length >= 6 && gal.s0.filter((k) => k === 'photo').length >= 3 && gal.s0.filter((k) => k === 'model').length >= 3 && gal.veils, gal);
  ok('gallery_addedPhotoHangs', gal.loaded === 1 && gal.filled === 1 && gal.works === 1, gal);
  // ---- the cinder smith's demonstration (ring the bell)
  const demo = await ev(() => {
    const K = window.__keatland, S = K.smithy, w = S.work; K.smithyGo(-2.6, -2.6, 0.4, 0); K.advance(0.05);
    const a = S.stations.aims.find((x) => x.id === 'ring'), p = a.at.clone().add(S.site.position); __sm.lookAt(p.x, p.y, p.z); K.advance(0.05);
    const act = K.action, s0 = w.strikes.count; K.interact(); __sm.run(0.5); const on = S.demo.active; let t = 0; while (S.demo.active && t < 70) { __sm.run(1); t++; }
    const made = w.pieces.find((x) => x.fromDemo); return { act, on, t, strikes: w.strikes.count - s0, made: !!made, len: made ? +made.length.toFixed(3) : 0, onBench: made ? +(made.body.bottom - S.site.position.y).toFixed(2) : null };
  });
  ok('demo_bellStartsTheSmith', demo.act === 'ring' && demo.on, demo);
  ok('demo_forgesAPieceAndLeavesIt', demo.t < 70 && demo.strikes >= 10 && demo.made && demo.len > 0.405 && demo.onBench > 0.8, demo);
  ok('desktop_noErrors', P.errors.length === 0, P.errors.slice(0, 5));
  await P.page.context().close();
}

async function mobile() {
  const P = await open(iphone, 'mobile'), ev = P.ev;
  await ev(() => { window.__keatland.touchUI.enabled = true; });
  const send = (type, touches, changed) => ev(({ type, touches, changed }) => {
    const el = document.getElementById('touch-ui'), mk = (t) => new Touch({ identifier: t.id, clientX: t.x, clientY: t.y, screenX: t.x, screenY: t.y, pageX: t.x, pageY: t.y, target: el, radiusX: 11, radiusY: 11 });
    el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: touches.map(mk), targetTouches: touches.map(mk), changedTouches: (changed ?? touches).map(mk) }));
  }, { type, touches, changed });
  const btn = (k) => ev((k) => { const r = window.__keatland.touchUI.btn[k].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, k);
  // ---- the lever and the portal work by touch too
  const lv = await ev(() => { const K = window.__keatland, g = K.gate, b = K.swordBase(), lp = g.lever.position, d = [lp.x - b[0], lp.z - b[2]], n = Math.hypot(...d); const st = [lp.x + (d[0] / n) * 1.5, lp.z + (d[1] / n) * 1.5]; K.teleport(st[0], K.collision.groundAt(st[0], st[1], 50, 100), st[1]); K.advance(0.1); const k = g.knob(); __sm.lookAt(k.x, k.y - 0.3, k.z); K.advance(0.05); return K.action; });
  const A = await btn('act'); await send('touchstart', [{ id: 1, ...A }]); await send('touchend', [], [{ id: 1, ...A }]);
  const lv2 = await ev(() => { __sm.run(3.5); return window.__keatland.gate.state.phase; });
  ok('phone_leverByTouch', lv === 'pull' && lv2 === 'open', { lv, lv2 });
  // ---- draw calls: the hub with the portal open (the usual views + the sword ledge), the smithy
  const dc = await ev(() => {
    const K = window.__keatland, g = K.gate, b = K.swordBase(), hub = [], hubBase = [];
    const f = g.pos.clone().addScaledVector(g.normal, 3.2), fy = Math.atan2(g.normal.x, g.normal.z);
    const views = K.perfViews().concat([[b[0] - 5.5, b[2] - 2.5, 1.25], [b[0] - 4, b[2] + 1.5, 1.9], [b[0] - 3.6, b[2] - 2.6, 0.9], [b[0] - 1, b[2] - 4.0, 0.2], [f.x, f.z, fy]]);
    // each view twice: without the lever and portal (the hub as it was), then with the lever pulled and the portal open
    for (const [x, z, yaw] of views) for (const on of [false, true]) {
      K.teleport(x, K.collision.groundAt(x, z, 50, 100) ?? 0, z, yaw, 0); K.advance(0.3); if (on) g.forceOpen(); else g.shut(); g.lever.visible = on; K.renderOnce(); (on ? hub : hubBase).push(K.info().calls);
    }
    g.lever.visible = true; g.shut();
    const nStd = K.perfViews().length, added = hub.map((v, i) => v - hubBase[i]);
    const sm = []; K.ensureSmithy();
    for (const [x, z, yaw, pitch] of [[3.75, 5.05, 0.36, 0], [3.5, 4.2, 0.5, -0.12], [0, 3.5, 0, 0], [0, 3.5, Math.PI, 0], [-2.6, -1.6, 0.85, -0.4], [-1.55, -0.3, 0, -0.6], [-3.4, 1.8, 1.57, 0], [2.6, -2.2, 0.15, -0.3], [3.8, -0.9, -1.57, -0.3], [0, -2, 2.4, 0.1], [0, -2, -2.4, 0.1], [5.5, 6.5, -0.8, 0]]) { K.smithyGo(x, z, yaw, pitch); K.advance(0.3); K.renderOnce(); sm.push(K.info().calls); }
    return { hub, hubBase, added, sm, hubStdMax: Math.max(...hub.slice(0, nStd)), addedMax: Math.max(...added), smMax: Math.max(...sm) };
  });
  ok('phone_drawCalls_hubPortalOpen_le112', dc.hubStdMax <= 112, dc); // (the perf-hub views; a few sword-ledge views were over 112 before the lever existed)
  ok('phone_drawCalls_leverAndPortalAddAtMost3', dc.addedMax <= 3, { added: dc.added });
  ok('phone_drawCalls_smithy_le112', dc.smMax <= 112, dc);
  // ---- X grabs the hammer, the throw button swings it, lifting X puts it down
  await ev(() => { const K = window.__keatland, w = K.smithy.work; K.smithyGo(-0.6, -0.95, 0, -0.75); K.advance(0.1); const c = w.hammer.center; __sm.lookAt(c.x, c.y, c.z); K.advance(0.05); });
  const X = await btn('act'), T = await btn('throw');
  await send('touchstart', [{ id: 1, ...X }]); await ev(() => __sm.run(0.5));
  const g1 = await ev(() => ({ held: window.__keatland.fun.physics.world.holding?.id ?? null, s: window.__keatland.smithy.work.strikes.count }));
  await send('touchstart', [{ id: 1, ...X }, { id: 2, ...T }], [{ id: 2, ...T }]); await send('touchend', [{ id: 1, ...X }], [{ id: 2, ...T }]); await ev(() => __sm.run(0.6));
  const g2 = await ev(() => ({ held: window.__keatland.fun.physics.world.holding?.id ?? null, s: window.__keatland.smithy.work.strikes.count }));
  await send('touchend', [], [{ id: 1, ...X }]); await ev(() => __sm.run(0.4));
  const g3 = await ev(() => ({ held: window.__keatland.fun.physics.world.holding?.id ?? null }));
  ok('phone_X_grabsHammer', g1.held === 'smithy:hammer', g1);
  ok('phone_throwButtonSwingsTool', g2.held === 'smithy:hammer' && g2.s === g1.s + 1, g2);
  ok('phone_liftXDrops', g3.held === null, g3);
  ok('mobile_noErrors', P.errors.length === 0, P.errors.slice(0, 5));
  await P.page.context().close();
}

if (PART !== 'mobile') await desktop();
if (PART !== 'desktop') await mobile();
await browser.close();
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);
