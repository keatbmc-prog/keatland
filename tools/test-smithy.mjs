// The Smithy, end to end (src/smithy/): the lever at the sword opens the heat portal and carries you in; the
// split stone carries you back; steel heats in the forge and cools in the air; hammer blows at different
// places change the bar differently (and cold steel does not move); the quench (steam, hiss, hardened);
// the belt grinder (polish, sparks); the maker's wall makes its slots from gallery.config.js and hangs a
// real photo when one is added; the cinder smith's demonstration; phone controls (iPhone 13): grab the
// hammer with X, swing it with the throw button; draw calls <= 112 on the phone (smithy views, and the
// hub with the portal open).
// The refinement pass (refined()): the work lights (pull chain, flicker on, saved), turning held steel over (R) and
// about (yaw), setting it down where you aim with its turn kept, rolling it in the tongs, the stock drum that never
// runs dry (and the cap), the cinder smith's piece is ordinary steel (grab, heat, hammer, quench, grind), the steel and
// the lights survive a reload, corrupt saved data never breaks loading, and the main walks through the shop stay clear.
// Phone: the turn button shows only while carrying steel and turns it over.
// Two hands (hands(), and the phone part): grabbing is a toggle (press = grab and keep, the next press = put down); the tongs,
// closed on a bar, go to the other hand, so the hammer can be held at once; the steel lies on the anvil's face / in the coals as
// you look there; a blow then works that spot (hot) and cold steel does not move; the blower cranks with the tongs held (hold E / X);
// the empty main hand's press opens the jaws; R rolls the steel in the off-hand tongs; on the phone, swipes (one starting on the
// throw button) turn you more than half way round while both hands hold. usage adds: [hands] = only the two-hands desktop part
// usage: node tools/test-smithy.mjs [url] [desktop|refined|hands|mobile|all]
import { createRequire } from 'module';
const require = createRequire(process.env.PW_DIR || '/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const URL = process.argv.slice(2).find((a) => /^https?:/.test(a)) || 'http://127.0.0.1:4511/';
const PART = ['desktop', 'refined', 'mobile', 'hands', 'all'].find((m) => process.argv.includes(m)) || 'all';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
let fails = 0; const ok = (n, c, d) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? ' ' + JSON.stringify(d) : '')); };

async function open(ctxOpts, q) {
  const page = await (await browser.newContext(ctxOpts)).newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL + (URL.includes('?') ? '&' : '?') + 'intro=0' + (q ? '&q=' + q : ''));
  await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
  const ev = (f, a) => page.evaluate(f, a);
  await boot(page);
  return { page, ev, errors };
}
async function boot(page) {
  await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
  await page.evaluate(() => {
    const K = window.__keatland; K.enter(); K.pause(true); K.hubNow(); document.querySelector('#enter')?.style.setProperty('display', 'none');
    // helpers shared by the cases
    window.__sm = {
      lookAt(x, y, z) { const c = K.camera.position, yaw = Math.atan2(-(x - c.x), -(z - c.z)), pitch = Math.atan2(y - c.y, Math.hypot(x - c.x, z - c.z)); K.look(yaw, pitch); },
      put(b, x, y, z, yaw = 0) { const S = K.smithy, SM = S.site.position; b.object.position.set(SM.x + x, SM.y + y, SM.z + z); b.object.rotation.set(0, yaw, 0); b.syncFromObject(); b.vel.set(0, 0, 0); K.fun.physics.world.wake(b); },
      top(wp, i) { wp.mesh.updateMatrixWorld(); const p = wp.ringWorld(i, wp.mesh.position.clone()); p.y += wp.t[i] / 2; return p; },
      run(s, dt = 1 / 30) { for (let t = 0; t < s; t += dt) K.advance(dt, dt); },
    };
  });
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
    const K = window.__keatland, G = K.smithy.gallery; const s0 = G.slots.map((s) => s.kind + (s.piece ? '*' : '')); window.__galSaved = G.slots.filter((s) => s.piece).map((s) => s.piece);
    const veils = !!G.group.getObjectByName('smithy:gallery:veils');
    for (let i = 0; i < 100 && G.loaded + G.failed < 9; i++) await new Promise((r) => setTimeout(r, 100));
    const hung = G.slots.filter((s) => s.piece), works = G.group.children.filter((o) => o.name === 'smithy:work');
    // every hung photo sits in a frame slot of its own kind, and its print is inside the frame opening
    const framed = hung.every((s) => s.kind === 'photo') && works.every((m) => hung.some((s) => Math.abs(s.z - m.position.z) < 0.01 && Math.abs(s.y - m.position.y) < 0.01));
    const rows = [...new Set(hung.map((s) => s.row))].map((r) => hung.filter((s) => s.row === r).length);
    // left to right as you face the wall (+z is the viewer's left): pieces in config order
    const ordered = hung.every((s, i) => i === 0 || s.row > hung[i - 1].row || s.z < hung[i - 1].z);
    const shelfVeiled = G.slots.filter((s) => s.kind === 'model' && !s.piece).length;
    const srcs = hung.map((s) => s.piece.src);
    const out = { s0, veils, loaded: G.loaded, filled: hung.length, works: works.length, framed, rows, ordered, shelfVeiled, srcs };
    G.rebuild({ minSlots: 6, pieces: [] }); out.emptySlots = G.slots.length; return out;
  });
  ok('gallery_nineKnifePhotosHung', gal.s0.filter((k) => k === 'photo*').length === 9 && gal.srcs.length === 9 && gal.srcs.every((u, i) => u === `smithy/works/knife-0${i + 1}.jpg`) && gal.loaded === 9 && gal.works === 9 && gal.framed, gal);
  ok('gallery_photosInTwoFrameRows_5and4', JSON.stringify(gal.rows) === '[5,4]' && gal.ordered && gal.s0.every((k) => !k.startsWith('model*')), gal);
  ok('gallery_veiledShelvesKeptForModels', gal.shelfVeiled >= 2 && gal.veils, gal);
  ok('gallery_emptyConfigBackToVeiledSlots', gal.emptySlots >= 6, gal);
  const gal1 = await ev(async () => {
    const G = window.__keatland.smithy.gallery;
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 48; const c = cv.getContext('2d'); c.fillStyle = '#a63'; c.fillRect(0, 0, 64, 48);
    G.rebuild({ minSlots: 6, pieces: [{ kind: 'photo', src: cv.toDataURL('image/png'), title: 'test' }] });
    for (let i = 0; i < 50 && !G.loaded; i++) await new Promise((r) => setTimeout(r, 100));
    const out = { loaded: G.loaded, filled: G.slots.filter((s) => s.piece).length, works: G.group.children.filter((o) => o.name === 'smithy:work').length, slots: G.slots.map((s) => s.kind + (s.piece ? '*' : '')) };
    G.rebuild({ minSlots: 6, pieces: window.__galSaved }); for (let i = 0; i < 80 && G.loaded < 9; i++) await new Promise((r) => setTimeout(r, 100));
    out.restored = G.slots.filter((s) => s.piece).length; return out;
  });
  ok('gallery_addedPhotoHangs', gal1.loaded === 1 && gal1.filled === 1 && gal1.works === 1 && gal1.slots.filter((k) => k === 'model').length >= 3, gal1);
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

async function refined() {
  const P = await open({ viewport: { width: 1280, height: 720 } }), ev = P.ev, page = P.page;
  await ev(() => { localStorage.removeItem('keatland:smithy'); });
  await page.reload(); await boot(page);
  // ---- the work lights: aim at a pull chain, E pulls it; they flicker and catch; pulled again, off
  const li = await ev(() => {
    const K = window.__keatland; K.smithyGo(-0.3, 0.2, 0, 0); K.advance(0.1); const S = K.smithy, st = S.stations, SM = S.site.position;
    const a = st.aims.find((x) => x.id === 'lights'), p = a.at.clone().add(SM); __sm.lookAt(p.x, p.y, p.z); K.advance(0.05);
    const act = K.action, on0 = st.lightsOn; K.interact(); const seq = []; for (let i = 0; i < 36; i++) { K.advance(1 / 30, 1 / 30); seq.push(+st.workLights[0].intensity.toFixed(1)); }
    const on1 = st.lightsOn, full = st.workLights[0].intensity; K.interact(); __sm.run(0.3); const off = { on: st.lightsOn, i: st.workLights[0].intensity }; K.interact(); __sm.run(1.2);
    return { act, on0, on1, full, seq, flick: seq.slice(0, 26).some((v) => v === 0) && seq.slice(0, 26).some((v) => v > 0), off, onAgain: st.lightsOn, draws: [S.stations.workFixtures, S.stations.tubes, S.stations.pullChains].map((m) => m.isMesh) };
  });
  ok('lights_pullChainToggles', li.act === 'pull' && !li.on0 && li.on1 && li.full > 1 && !li.off.on && li.off.i === 0 && li.onAgain, li);
  ok('lights_flickerOnAsTheyStart', li.flick, { seq: li.seq });
  // ---- turning what you carry: R turns it over, a yaw turn, then set it down where you aim (the turn kept)
  const turn = await ev(async () => {
    const K = window.__keatland, S = K.smithy, w = S.work, Wd = K.fun.physics.world, bar = w.pieces.find((p) => p.kind === 'flat');
    K.smithyGo(-1.55, -0.35, 0, -0.5); K.advance(0.1); __sm.put(bar.body, -0.6, 0.8, -1.9, 0.2); __sm.run(0.5);
    Wd.grab(bar.body); K.fp.setHold({ grip: 1, spread: 0.3 }); __sm.run(0.3); const q0 = bar.mesh.quaternion.clone();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', key: 'r', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyR', key: 'r', bubbles: true }));
    __sm.run(0.6); const q1 = bar.mesh.quaternion.clone(); const up = new q0.constructor(); const yUp = (q) => { const v = K.camera.up.clone().set(0, 1, 0).applyQuaternion(q); return +v.y.toFixed(2); };
    const can = K.fun.physics.canTurn(); K.fun.physics.turnHeld('yaw', Math.PI / 2); __sm.run(0.5); const q2 = bar.mesh.quaternion.clone();
    const face = S.site.position.clone().add({ x: -1.55, y: 0.8, z: -1.15 }); __sm.lookAt(face.x, face.y, face.z); K.advance(0.05); const qBefore = bar.mesh.quaternion.clone();
    K.fun.physics.holdEnd(); __sm.run(0.6); const c = bar.body.center.clone().sub(S.site.position);
    return { flipAngle: +q0.angleTo(q1).toFixed(3), upBefore: yUp(q0), upAfter: yUp(q1), can, yawAngle: +q1.angleTo(q2).toFixed(3), held: !!Wd.holding, keptTurn: +qBefore.angleTo(bar.mesh.quaternion).toFixed(3), at: [c.x, c.y, c.z].map((v) => +v.toFixed(2)), bottom: +(bar.body.bottom - S.site.position.y).toFixed(3) };
  });
  ok('handling_RTurnsItOver', Math.abs(turn.flipAngle - Math.PI) < 0.05 && turn.upBefore * turn.upAfter < 0 && turn.can, turn);
  ok('handling_yawTurn', Math.abs(turn.yawAngle - Math.PI / 2) < 0.05, turn);
  ok('handling_setDownWhereYouAimTurnKept', !turn.held && turn.keptTurn < 0.05 && Math.hypot(turn.at[0] + 1.55, turn.at[2] + 1.15) < 0.3 && Math.abs(turn.bottom - 0.8) < 0.05, turn);
  // ---- the tongs roll the bar they hold (a quarter turn about its length)
  const roll = await ev(() => {
    const K = window.__keatland, S = K.smithy, w = S.work, Wd = K.fun.physics.world, bar = w.pieces.find((p) => p.kind === 'bar');
    K.smithyGo(-1.55, -0.35, 0, -0.5); K.advance(0.1); Wd.grab(w.tongs); K.fp.setHold({ grip: 1, spread: 0.3 }); __sm.run(0.3); w.grip(bar); __sm.run(0.2);
    const q0 = bar.mesh.quaternion.clone(); const can = K.fun.physics.canTurn(); const r = K.fun.physics.turnHeld('flip'); __sm.run(0.5);
    const rel = q0.clone().invert().multiply(bar.mesh.quaternion); const ang = 2 * Math.acos(Math.min(1, Math.abs(rel.w)));
    const out = { can, r, roll: +w.clamp.roll.toFixed(3), relAngle: +ang.toFixed(3) }; w.letGo(); Wd.release(0); K.fp.setHold(null); __sm.run(0.5); return out;
  });
  ok('handling_tongsRollTheBar', roll.can && roll.r && Math.abs(roll.roll - Math.PI / 2) < 0.01, roll);
  // ---- the stock drum never runs dry, and the shop keeps at most MAX pieces (plain stock goes first)
  const stock = await ev(() => {
    const K = window.__keatland, S = K.smithy, w = S.work; K.smithyGo(0.3, -3.2, 0, 0); K.advance(0.1);
    const a = S.stations.aims.find((x) => x.id === 'stock'), p = a.at.clone().add(S.site.position); __sm.lookAt(p.x, p.y, p.z); K.advance(0.05);
    const act = K.action; const worked = w.pieces.find((x) => x.kind === 'flat'); worked.strikes = 5; const got = [];
    for (let i = 0; i < 40; i++) { const wp = w.restock(); got.push(!!wp && wp.strikes === 0 && wp.body && !wp.body.removed); K.advance(1 / 30, 1 / 30); }
    K.interact(); __sm.run(0.2);
    return { act, all: got.every(Boolean), n: w.pieces.length, MAX: w.MAX, workedKept: w.pieces.includes(worked), bodies: w.pieces.every((x) => K.fun.physics.world.bodies.includes(x.body) || x.clamped) };
  });
  ok('stock_neverRunsDry', stock.act === 'take' && stock.all, stock);
  ok('stock_capped_workedKept', stock.n <= stock.MAX && stock.n >= stock.MAX - 1 && stock.workedKept && stock.bodies, stock);
  // ---- the cinder smith's piece is ordinary steel: pick it up, heat it, hammer it, quench it, grind it
  const dp = await ev(() => {
    const K = window.__keatland, S = K.smithy, w = S.work, Wd = K.fun.physics.world, A = (x) => Array.from(x), SM = S.site.position;
    K.smithyGo(-2.6, -2.6, 0.4, 0); K.advance(0.05); S.stations.ringBell(); S.demo.begin(); let t = 0; while (S.demo.active && t < 70) { __sm.run(1); t++; }
    const wp = w.pieces.filter((x) => x.fromDemo).pop(); if (!wp) return { made: false };
    const out = { made: true, inWorld: Wd.bodies.includes(wp.body), demoFlag: wp.demo };
    K.smithyGo(-1.0, -0.5, 0, -0.4); K.advance(0.1); const c = wp.body.center; __sm.lookAt(c.x, c.y, c.z); out.grab = Wd.grab(wp.body); __sm.run(0.2); Wd.release(0); K.fp.setHold(null);
    K.smithyGo(-3.9, -2.4, 0, -0.5); __sm.put(wp.body, -3.9, 0.95, -3.55, 0.3); for (let i = 0; i < 10; i++) { if (i % 2 === 0) S.stations.crankIt(); __sm.run(1); } out.hot = Math.round(wp.maxTemp);
    K.smithyGo(-1.55, -0.3, 0, -0.6); K.advance(0.1); __sm.put(wp.body, -1.55, 0.86, -1.15, 0); __sm.run(0.3); wp.temp.fill(1100); const t0 = A(wp.t);
    const hit = w.aimStrike.call ? null : null; const p = __sm.top(wp, wp.n >> 1); __sm.lookAt(p.x, p.y, p.z); K.advance(0.02); const h = w.aimStrike(); out.aim = h.kind; if (h.kind === 'bar') w.applyStrike(h, 1);
    out.moved = A(wp.t).some((v, j) => Math.abs(v - t0[j]) > 1e-4);
    wp.temp.fill(1000); wp.hardened = false; K.smithyGo(-3.0, -0.2, 0, -0.6); __sm.put(wp.body, -3.0, 0.55, -1.05, 0.2); __sm.run(3); out.hardened = wp.hardened; out.cold = Math.round(wp.maxTemp);
    K.smithyGo(2.95, -2.4, 0, -0.1); K.advance(0.1); __sm.put(wp.body, 2.95, 1.2, -3.0, 0); Wd.grab(wp.body); K.advance(0.2);
    const tgt = [SM.x + 2.95, SM.y + 1.17, SM.z - 3.635];
    for (let it = 0; it < 10; it++) { __sm.run(0.3); const c2 = wp.ringWorld(wp.n >> 1, wp.mesh.position.clone()); const Pp = K.player.position; Pp.x += tgt[0] - c2.x; Pp.z += tgt[2] - c2.z; K.look(K.player.yaw, K.player.pitch + (tgt[1] - c2.y) * 0.9); }
    const pol0 = wp.polish.reduce((a, b) => a + b, 0); S.stations.toggleGrinder(true); __sm.run(2); S.stations.toggleGrinder(false); out.polished = +(wp.polish.reduce((a, b) => a + b, 0) - pol0).toFixed(2);
    Wd.release(0); K.fp.setHold(null); S.saveNow(); out.saved = JSON.parse(localStorage.getItem('keatland:smithy')).pieces.some((r) => r.fromDemo);
    return out;
  });
  ok('demoPiece_isOrdinarySteel', dp.made && dp.inWorld && !dp.demoFlag && dp.grab, dp);
  ok('demoPiece_heatHammerQuenchGrind', dp.hot > 800 && dp.aim === 'bar' && dp.moved && dp.hardened && dp.cold < 150 && dp.polished > 0.5, dp);
  ok('demoPiece_saved', dp.saved, dp);
  // ---- the main walks through the shop stay clear (the lights' chains hang free; nothing new blocks a path)
  const walk = await ev(() => {
    const K = window.__keatland, S = K.smithy, SM = S.site.position; const res = [];
    const routes = [[[3.75, 5.05], [-1.0, -0.4]], [[-1.0, -0.4], [-3.4, -2.6]], [[-3.4, -2.6], [2.9, -2.9]], [[2.9, -2.9], [4.4, -0.6]], [[4.4, -0.6], [-4.8, 1.8]], [[-4.8, 1.8], [-0.6, -1.3]], [[-0.6, -1.3], [3.7, 4.6]]];
    for (const [a, b] of routes) {
      K.smithyGo(a[0], a[1], 0, 0); K.advance(0.05); K.player.keys.add('KeyW'); let t = 0, d = 99, stuck = 0, last = null;
      for (; t < 20 && d > 0.45; t += 1 / 30) { const p = K.player.position; d = Math.hypot(SM.x + b[0] - p.x, SM.z + b[1] - p.z); K.look(Math.atan2(-(SM.x + b[0] - p.x), -(SM.z + b[1] - p.z)), 0); K.advance(1 / 30, 1 / 30); }
      K.player.keys.delete('KeyW'); res.push({ from: a, to: b, d: +d.toFixed(2), t: +t.toFixed(1), realm: K.realm });
    }
    return res;
  });
  ok('walk_mainRoutesClear', walk.every((r) => r.d <= 0.45 && r.realm === 'smithy'), walk);
  // ---- it all survives a reload: shape, turn, place, heat (cooled a little), quench, polish; the lights
  const before = await ev(() => {
    const K = window.__keatland, S = K.smithy, w = S.work; K.smithyGo(-0.4, 0.5, 0, 0); K.advance(0.1);
    const wp = w.pieces.find((p) => p.kind === 'bar' && !p.fromDemo); wp.temp.fill(1150); const V = K.camera.position.constructor;
    for (let i = 0; i < 8; i++) w.applyStrike({ kind: 'bar', wp, ring: wp.n - 1 - (i % 3), side: 0.6, mode: 'face', point: wp.ringWorld(wp.n - 2, new V()) }, 1);
    wp.hardened = true; for (let i = 0; i <= wp.n; i++) wp.polish[i] = i > 12 ? 0.9 : 0.1; wp.temp.fill(600); wp.writeAttrs(true);
    wp.mesh.rotation.set(0, 0.7, 0); __sm.put(wp.body, -0.6, 0.8, -1.9, 0.7); __sm.run(1); S.stations.setWorkLights(true, true); S.saveNow();
    const c = wp.body.center.clone().sub(S.site.position); window.__keep = { t: Array.from(wp.t), eR: Array.from(wp.eR), polish: Array.from(wp.polish) };
    return { n: w.pieces.length, t: Array.from(wp.t), eR: Array.from(wp.eR), polish: Array.from(wp.polish), c: [c.x, c.y, c.z], q: wp.mesh.quaternion.toArray(), temp: wp.maxTemp, size: localStorage.getItem('keatland:smithy').length };
  });
  await page.reload(); await boot(page);
  const after = await ev((b) => {
    const K = window.__keatland; K.ensureSmithy(); K.smithyGo(-0.4, 0.5, 0, 0); K.advance(0.1); const S = K.smithy, w = S.work;
    const near = (a, c, e) => a.length === c.length && a.every((v, i) => Math.abs(v - c[i]) < e);
    const wp = w.pieces.find((p) => near(Array.from(p.t), b.t, 2e-4)); if (!wp) return { found: false, n: w.pieces.length };
    const c = wp.body.center.clone().sub(S.site.position), q = wp.mesh.quaternion.clone(), q0 = q.clone().fromArray(b.q);
    return { found: true, n: w.pieces.length, eR: near(Array.from(wp.eR), b.eR, 2e-3), polish: near(Array.from(wp.polish), b.polish, 2e-3), dPos: +Math.hypot(c.x - b.c[0], c.y - b.c[1], c.z - b.c[2]).toFixed(3), dQ: +q.angleTo(q0).toFixed(3), temp: Math.round(wp.maxTemp), hardened: wp.hardened, lights: S.stations.lightsOn };
  }, before);
  ok('persist_pieceSurvivesReload', after.found && after.n === before.n && after.eR && after.polish && after.dPos < 0.03 && after.dQ < 0.03 && after.hardened, { after, size: before.size });
  ok('persist_heatCoolsWhileAway', after.temp <= Math.round(before.temp) && after.temp >= 22, { before: Math.round(before.temp), after: after.temp });
  ok('persist_lightsRemembered', after.lights === true, after);
  // ---- corrupt or foreign data never breaks loading
  const bad = [];
  for (const junk of ['}{ not json', JSON.stringify({ v: 1, savedAt: 'x', pieces: [{ kind: 'bar', t: 'nope' }, null, 7, { kind: 'sword' }] }), JSON.stringify({ v: 99, pieces: [] }), JSON.stringify({ v: 1, pieces: [{ kind: 'bar', ds: new Array(26).fill(1e9) }] })]) {
    await ev((j) => { window.__smithyNoSave = true; localStorage.setItem('keatland:smithy', j); }, junk); const e0 = P.errors.length; await page.reload(); await boot(page);
    bad.push(await ev(() => { const K = window.__keatland; K.ensureSmithy(); K.smithyGo(0, 2, 0, 0); for (let i = 0; i < 20; i++) K.advance(1 / 30, 1 / 30); return { n: K.smithy.work.pieces.length, realm: K.realm, kept: localStorage.getItem('keatland:smithy')?.length }; }).then((r) => ({ ...r, errs: P.errors.length - e0 })));
  }
  ok('persist_corruptDataNeverBreaks', bad.every((r) => r.n === 4 && r.realm === 'smithy' && r.errs === 0), bad);
  // ---- the cap holds across a save
  const cap = await ev(() => { const K = window.__keatland, S = K.smithy, w = S.work; for (let i = 0; i < 30; i++) w.restock(); S.saveNow(); return { n: w.pieces.length, saved: JSON.parse(localStorage.getItem('keatland:smithy')).pieces.length }; });
  ok('persist_capAt24', cap.n <= 24 && cap.saved <= 24, cap);
  await ev(() => localStorage.removeItem('keatland:smithy'));
  ok('refined_noErrors', P.errors.length === 0, P.errors.slice(0, 5));
  await P.page.context().close();
}


// ---- two hands (the off hand), toggle grab, and the phone look (smithy-hands): keyboard on desktop

async function hands() {
  const P = await open({ viewport: { width: 1280, height: 720 } }), ev = P.ev, page = P.page, key = async (k, s = 0.12) => { await page.keyboard.down(k); await ev((s) => __sm.run(s), s); await page.keyboard.up(k); await ev(() => __sm.run(0.25)); };
  const st = () => ev(() => { const W = window.__keatland.fun.physics.world; return { main: W.holding?.id ?? null, off: W.offhand?.id ?? null }; });
  const aimAt = (f) => ev(f);
  await ev(() => { window.__smithyNoSave = true; localStorage.removeItem('keatland:smithy'); const K = window.__keatland; K.smithyGo(-1.0, -0.8, 0, -0.5); K.advance(0.3); const sp = K.smithy.work.pieces.find((p) => p.kind === 'spike'); __sm.put(sp.body, 1.2, 0.8, -4.25, 0); __sm.run(0.5); }); // (the spike off the tool table: it is in the line of sight)
  // toggle: a tool comes to hand on the press, stays after the key lifts; the next press puts it down
  await aimAt(() => { const K = window.__keatland, c = K.smithy.work.hammer.center; __sm.lookAt(c.x, c.y, c.z); K.advance(0.05); });
  await key('KeyE'); const t1 = await st(); await key('KeyE'); const t2 = await st();
  // a bar: hold E (the 220 ms hold) grabs; it stays after the key lifts; a tap puts it down
  await aimAt(() => { const K = window.__keatland, w = K.smithy.work, bar = w.pieces.find((p) => p.kind === 'bar'); bar.reset(); bar.temp.fill(22); __sm.put(bar.body, -0.8, 0.8, -1.85, 0.3); __sm.run(0.5); const c = bar.body.center; __sm.lookAt(c.x, c.y, c.z); K.advance(0.05); });
  await key('KeyE', 0.4); const t3 = await st(); await key('KeyE'); const t4 = await st();
  ok('hands_toggleGrab_desktop', t1.main === 'smithy:hammer' && t2.main === null && t3.main?.startsWith('smithy:bar') && t4.main === null, { t1, t2, t3, t4 });
  // the tongs: grab, close on the bar (F = use): they go to the off hand; then the hammer into the main hand
  await aimAt(() => { const K = window.__keatland, c = K.smithy.work.tongs.center; __sm.lookAt(c.x, c.y, c.z); K.advance(0.05); });
  await key('KeyE'); const h1 = await st();
  await aimAt(() => { const K = window.__keatland, bar = K.smithy.work.pieces.find((p) => p.kind === 'bar'); __sm.put(bar.body, -0.8, 0.8, -1.85, 0.3); __sm.run(0.4); const c = bar.body.center; __sm.lookAt(c.x, c.y, c.z); K.advance(0.05); });
  await key('KeyF'); const h2 = await ev(() => ({ ...{ main: window.__keatland.fun.physics.world.holding?.id ?? null, off: window.__keatland.fun.physics.world.offhand?.id ?? null }, clamp: window.__keatland.smithy.work.clamp?.wp.kind ?? null }));
  await aimAt(() => { const K = window.__keatland, c = K.smithy.work.hammer.center; __sm.lookAt(c.x, c.y, c.z); K.advance(0.05); });
  await key('KeyE'); const h3 = await st();
  ok('hands_tongsGoToOffHand', h1.main === 'smithy:tongs' && h2.main === null && h2.off === 'smithy:tongs' && h2.clamp === 'bar', { h1, h2 });
  ok('hands_tongsAndHammerHeldAtOnce', h3.main === 'smithy:hammer' && h3.off === 'smithy:tongs', h3);
  // over the anvil: the steel lies on the face; a blow where the crosshair is on it works that spot (hot), cold steel does not move
  const anv = await ev(() => {
    const K = window.__keatland, S = K.smithy, w = S.work, SM = S.site.position, f = { x: -1.55, y: 0.8, z: -1.15 };
    __sm.lookAt(SM.x + f.x, SM.y + f.y, SM.z + f.z); __sm.run(0.8);
    const bar = w.clamp.wp, mid = bar.ringWorld(bar.n >> 1, bar.mesh.position.clone()).sub(SM);
    return { on: w.onSurface, mid: [mid.x, mid.y, mid.z].map((v) => +v.toFixed(3)) };
  });
  ok('hands_steelLiesOnAnvilFace', anv.on === 'anvil' && Math.abs(anv.mid[0] + 1.55) < 0.05 && Math.abs(anv.mid[2] + 1.15) < 0.05 && anv.mid[1] > 0.8 && anv.mid[1] < 0.84, anv);
  const blow = async (ring, temp) => {
    await ev(({ ring, temp }) => { const K = window.__keatland, bar = K.smithy.work.clamp.wp; bar.temp.fill(temp); window.__t0 = Array.from(bar.t); window.__s0 = K.smithy.work.strikes.count; const i = ring === 'tip' ? bar.n - 2 : bar.n >> 1; const p = __sm.top(bar, i); __sm.lookAt(p.x, p.y, p.z); K.advance(0.02); }, { ring, temp });
    await key('KeyF', 0.05);
    return ev(() => { const K = window.__keatland, w = K.smithy.work, bar = w.clamp.wp, dt = Array.from(bar.t).map((v, j) => window.__t0[j] - v), m = Math.max(...dt); return { n: bar.n, peak: dt.indexOf(m), dtPeak: +m.toFixed(4), strikes: w.strikes.count - window.__s0, last: w.strikes.last, main: K.fun.physics.world.holding?.id, off: K.fun.physics.world.offhand?.id }; });
  };
  const tip = await blow('tip', 1100), cold = await blow('middle', 22);
  ok('hands_strikeWhileBothHeldDeforms', tip.strikes === 1 && tip.last.kind === 'bar' && tip.last.mode === 'face' && tip.peak >= tip.n - 5 && tip.dtPeak > 0.0008 && tip.main === 'smithy:hammer' && tip.off === 'smithy:tongs', tip);
  ok('hands_coldSteelInTongsDoesNotMove', cold.strikes === 1 && cold.last.kind === 'bar' && cold.dtPeak < 1e-6, cold);
  // put the hammer down (E), the steel into the coals, and crank the blower with the free hand (hold E): the heat climbs faster
  await key('KeyE'); const d1 = await st();
  const fire = await ev(() => {
    const K = window.__keatland, S = K.smithy, w = S.work, SM = S.site.position, bar = w.clamp.wp;
    K.player.position.set(SM.x - 4.5, K.player.position.y, SM.z - 2.3); K.advance(0.1);
    __sm.lookAt(SM.x - 3.9, SM.y + 0.8, SM.z - 3.55); __sm.run(0.8); S.stations.boost = 0; bar.temp.fill(22); __sm.run(2.5);
    return { on: w.onSurface, T: Math.round(bar.maxTemp) };
  });
  await ev(() => { const K = window.__keatland, S = K.smithy, a = S.stations.aims.find((x) => x.id === 'crank'), p = a.at.clone().add(S.site.position); S.stations.boost = 0; S.work.clamp.wp.temp.fill(22); window.__f0 = K.actionsFired; __sm.lookAt(p.x, p.y, p.z); K.advance(0.05); });
  const act = await ev(() => window.__keatland.action);
  await key('KeyE', 2.5);
  const pump = await ev(() => { const K = window.__keatland, w = K.smithy.work; return { on: w.onSurface, T: Math.round(w.clamp.wp.maxTemp), strokes: K.actionsFired - window.__f0, boost: +K.smithy.stations.boost.toFixed(2), off: K.fun.physics.world.offhand?.id ?? null }; });
  ok('hands_steelInTheCoals', d1.main === null && d1.off === 'smithy:tongs' && fire.on === 'forge' && fire.T > 200, { d1, fire });
  ok('hands_blowerWithTongsHeldRaisesHeat', act === 'crank' && pump.on === 'forge' && pump.off === 'smithy:tongs' && pump.strokes >= 4 && pump.T > fire.T + 60, { act, fire, pump });
  // with the main hand empty: E opens the jaws (the tongs come back to the main hand), E again puts them down
  await ev(() => { const K = window.__keatland, SM = K.smithy.site.position; __sm.lookAt(SM.x - 3.9, SM.y + 0.8, SM.z - 3.55); K.advance(0.6); }); // (past the crank's short grace)
  await key('KeyE'); const r1 = await ev(() => ({ main: window.__keatland.fun.physics.world.holding?.id ?? null, off: window.__keatland.fun.physics.world.offhand?.id ?? null, clamp: !!window.__keatland.smithy.work.clamp }));
  await key('KeyE'); const r2 = await st();
  ok('hands_releaseTongsByToggle', r1.main === 'smithy:tongs' && r1.off === null && !r1.clamp && r2.main === null && r2.off === null, { r1, r2 });
  // R / the wheel still turn the steel in the tongs (in the off hand)
  const rl = await ev(() => { const K = window.__keatland, w = K.smithy.work, Wd = K.fun.physics.world, bar = w.pieces.find((p) => p.kind === 'flat'); K.smithyGo(-1.0, -0.8, 0, -0.5); K.advance(0.2); Wd.grab(w.tongs); w.grip(bar); Wd.stow(); __sm.run(0.3); const r0 = w.clamp.rollTo; const ok1 = K.fun.physics.turnHeld('flip'); __sm.run(0.4); const out = { ok1, d: +(w.clamp.roll - r0).toFixed(3), off: Wd.offhand?.id }; K.fun.physics.letGo(); K.fun.physics.letGo(); __sm.run(0.3); return out; });
  ok('hands_turnRollsSteelInOffHandTongs', rl.ok1 && Math.abs(rl.d - Math.PI / 2) < 0.05 && rl.off === 'smithy:tongs', rl);
  ok('hands_noErrors', P.errors.length === 0, P.errors.slice(0, 5));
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
  await P.page.waitForTimeout(300);
  await send('touchstart', [{ id: 1, ...X }]); await ev(() => __sm.run(0.1)); await send('touchend', [], [{ id: 1, ...X }]); await ev(() => __sm.run(0.4));
  const g4 = await ev(() => ({ held: window.__keatland.fun.physics.world.holding?.id ?? null }));
  ok('phone_X_grabsHammer', g1.held === 'smithy:hammer', g1);
  ok('phone_throwButtonSwingsTool', g2.held === 'smithy:hammer' && g2.s === g1.s + 1, g2);
  ok('phone_liftXKeeps_toggle', g3.held === 'smithy:hammer', g3);
  ok('phone_tapXPutsItDown', g4.held === null, g4);
  // ---- the turn button: hidden with the hammer (a tool), shown while carrying steel; a tap turns it over
  const tb0 = await ev(() => { const K = window.__keatland, Wd = K.fun.physics.world; Wd.grab(K.smithy.work.hammer); K.advance(0.1); K.touchUI.update?.(0.1, ''); const s = getComputedStyle(K.touchUI.btn.turn).visibility; Wd.release(0); K.fp.setHold(null); return s; });
  await ev(() => { const K = window.__keatland, w = K.smithy.work, bar = w.pieces.find((p) => p.kind === 'flat'); K.smithyGo(-0.6, -0.95, 0, -0.5); K.advance(0.1); __sm.put(bar.body, -0.6, 0.8, -1.9, 0); __sm.run(0.4); const c = bar.body.center; __sm.lookAt(c.x, c.y, c.z); K.advance(0.05); });
  const X2 = await btn('act'); await send('touchstart', [{ id: 1, ...X2 }]); await ev(() => __sm.run(0.4));
  const tb1 = await ev(() => { const K = window.__keatland; const b = K.fun.physics.world.holding; window.__q0 = b?.object.quaternion.clone(); const r = K.touchUI.btn.turn.getBoundingClientRect(), t = K.touchUI.btn.throw.getBoundingClientRect(); return { held: b?.id ?? null, vis: getComputedStyle(K.touchUI.btn.turn).visibility, turn: [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)], thr: [Math.round(t.left + t.width / 2), Math.round(t.top + t.height / 2)], vw: innerWidth, vh: innerHeight }; });
  const TB = await btn('turn'); await send('touchstart', [{ id: 1, ...X2 }, { id: 3, ...TB }], [{ id: 3, ...TB }]); await send('touchend', [{ id: 1, ...X2 }], [{ id: 3, ...TB }]); await ev(() => __sm.run(0.6));
  const tb2 = await ev(() => { const K = window.__keatland, b = K.fun.physics.world.holding; return { held: b?.id ?? null, ang: b ? +window.__q0.angleTo(b.object.quaternion).toFixed(2) : null }; });
  await send('touchend', [], [{ id: 1, ...X2 }]); await ev(() => __sm.run(0.5));
  const tb3 = await ev(() => ({ held: window.__keatland.fun.physics.world.holding?.id ?? null }));
  await P.page.waitForTimeout(300); // (X's one-action-per-tap guard is 250 ms of real time)
  await send('touchstart', [{ id: 1, ...X2 }]); await ev(() => __sm.run(0.1)); await send('touchend', [], [{ id: 1, ...X2 }]); await ev(() => __sm.run(0.5));
  const tb4 = await ev(() => ({ held: window.__keatland.fun.physics.world.holding?.id ?? null }));
  ok('phone_turnButtonOnlyForSteel', tb0 !== 'visible' && tb1.held?.startsWith('smithy:flat') && tb1.vis === 'visible' && tb1.turn[1] > tb1.thr[1] + 40 && Math.abs(tb1.turn[0] - tb1.thr[0]) < 4, { tb0, tb1 });
  ok('phone_turnButtonTurnsItOver', tb2.held === tb1.held && Math.abs(tb2.ang - Math.PI) < 0.1, tb2);
  ok('phone_liftXKeepsSteel_toggle', tb3.held === tb1.held, tb3);
  ok('phone_tapXSetsItDown', tb4.held === null, tb4);

  // ---- two hands on the phone (smithy-hands): X grabs the tongs (a toggle), the throw button closes them on the bar (they go to
  // the other hand), X takes the hammer; swipes turn you all the way round while both are held (one starts on the throw button)
  const tap = async (k) => { await P.page.waitForTimeout(300); const B = await btn(k); await send('touchstart', [{ id: 7, ...B }]); await ev(() => __sm.run(0.1)); await send('touchend', [], [{ id: 7, ...B }]); await ev(() => __sm.run(0.25)); };
  const hst = () => ev(() => { const W = window.__keatland.fun.physics.world; return { main: W.holding?.id ?? null, off: W.offhand?.id ?? null, clamp: window.__keatland.smithy.work.clamp?.wp.kind ?? null }; });
  await ev(() => { const K = window.__keatland, w = K.smithy.work, sp = w.pieces.find((p) => p.kind === 'spike'); K.smithyGo(-1.0, -0.8, 0, -0.5); K.advance(0.2); __sm.put(sp.body, 1.2, 0.8, -4.25, 0); const bar = w.pieces.find((p) => p.kind === 'bar'); bar.reset(); bar.temp.fill(22); __sm.put(bar.body, -0.8, 0.8, -1.85, 0.3); __sm.run(0.5); const c = w.tongs.center; __sm.lookAt(c.x, c.y, c.z); K.advance(0.05); });
  await tap('act'); const m1 = await hst();
  await ev(() => { const K = window.__keatland, bar = K.smithy.work.pieces.find((p) => p.kind === 'bar'), c = bar.body.center; __sm.lookAt(c.x, c.y, c.z); K.advance(0.05); });
  await tap('throw'); const m2 = await hst();
  await ev(() => { const K = window.__keatland, c = K.smithy.work.hammer.center; __sm.lookAt(c.x, c.y, c.z); K.advance(0.05); });
  await tap('act'); const m3 = await hst();
  ok('phone_hands_toggleTongsThenHammer', m1.main === 'smithy:tongs' && m2.main === null && m2.off === 'smithy:tongs' && !!m2.clamp && m3.main === 'smithy:hammer' && m3.off === 'smithy:tongs', { m1, m2, m3 });
  const vw = await ev(() => ({ w: innerWidth, h: innerHeight }));
  const swipe = async (x0, y0, dx, id) => { await send('touchstart', [{ id, x: x0, y: y0 }]); const n = 14; for (let i = 1; i <= n; i++) { await P.page.waitForTimeout(16); await send('touchmove', [{ id, x: x0 + (dx * i) / n, y: y0 }]); } await send('touchend', [], [{ id, x: x0 + dx, y: y0 }]); await ev(() => __sm.run(0.4)); };
  const y0 = await ev(() => { const K = window.__keatland; window.__s1 = K.smithy.work.strikes.count; return K.player.yaw; });
  const TH = await btn('throw');
  await swipe(TH.x, TH.y + 4, -Math.round(TH.x - vw.w * 0.12), 11); // starts on the throw button: a look, not a blow
  const ya = await ev(() => window.__keatland.player.yaw);
  await swipe(vw.w * 0.94, vw.h * 0.3, -Math.round(vw.w * 0.82), 12);
  const look = await ev((y0) => { const K = window.__keatland; return { dYaw: +(K.player.yaw - y0).toFixed(2), strikes: K.smithy.work.strikes.count - window.__s1, main: K.fun.physics.world.holding?.id ?? null, off: K.fun.physics.world.offhand?.id ?? null }; }, y0);
  ok('phone_swipeLookWhileHolding_over180', Math.abs(look.dYaw) > Math.PI && look.strikes === 0 && look.main === 'smithy:hammer' && look.off === 'smithy:tongs', { ...look, first: +(ya - y0).toFixed(2), vw });
  // X: the hammer down; the steel into the coals; a thumb kept on X at the crank keeps cranking (the tongs stay in the other hand)
  await tap('act'); const m4 = await hst();
  await ev(() => { const K = window.__keatland, S = K.smithy, SM = S.site.position; K.player.position.set(SM.x - 4.5, K.player.position.y, SM.z - 2.3); K.advance(0.1); __sm.lookAt(SM.x - 3.9, SM.y + 0.8, SM.z - 3.55); __sm.run(0.8); const a = S.stations.aims.find((x) => x.id === 'crank'), p = a.at.clone().add(SM); S.stations.boost = 0; S.work.clamp.wp.temp.fill(22); window.__f0 = K.actionsFired; __sm.lookAt(p.x, p.y, p.z); K.advance(0.05); });
  const XA = await btn('act'); await send('touchstart', [{ id: 13, ...XA }]);
  for (let i = 0; i < 16; i++) { await ev(() => __sm.run(0.1)); await P.page.waitForTimeout(100); }
  await send('touchend', [], [{ id: 13, ...XA }]); await ev(() => __sm.run(0.2));
  const pp = await ev(() => { const K = window.__keatland, w = K.smithy.work; return { on: w.onSurface, strokes: K.actionsFired - window.__f0, boost: +K.smithy.stations.boost.toFixed(2), T: Math.round(w.clamp?.wp.maxTemp ?? 0), main: K.fun.physics.world.holding?.id ?? null, off: K.fun.physics.world.offhand?.id ?? null }; });
  ok('phone_pumpBlowerWithTongsHeld', m4.main === null && m4.off === 'smithy:tongs' && pp.on === 'forge' && pp.strokes >= 3 && pp.boost > 0.3 && pp.T > 300 && pp.off === 'smithy:tongs', { m4, pp });
  // X with the main hand empty: the jaws open (the tongs come back to the main hand); X again: put down
  await ev(() => { const K = window.__keatland, SM = K.smithy.site.position; __sm.lookAt(SM.x - 3.9, SM.y + 0.8, SM.z - 3.55); K.advance(0.6); });
  await tap('act'); const m5 = await hst(); await tap('act'); const m6 = await hst();
  ok('phone_hands_releaseByToggle', m5.main === 'smithy:tongs' && m5.off === null && m5.clamp === null && m6.main === null, { m5, m6 });
  ok('mobile_noErrors', P.errors.length === 0, P.errors.slice(0, 5));
  await P.page.context().close();
}

if (PART === 'desktop' || PART === 'all') await desktop();
if (PART === 'desktop' || PART === 'refined' || PART === 'all') await refined();
if (PART === 'desktop' || PART === 'all' || PART === 'hands') await hands();
if (PART === 'mobile' || PART === 'all') await mobile();
await browser.close();
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);
