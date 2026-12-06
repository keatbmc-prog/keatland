// The cavern's incidental oddities (src/oddities/): node tools/test-oddities.mjs [url] [mobile]   (against a preview)
//  - all four are built into the cave walls; the hand finds each one only when you look at it within reach
//  - the hole: a poke is held (the finger stays out, then a pop), a pat makes it breathe
//  - the eye: comes out when you are near, withdraws on a poke, slams in and comes straight back on a slap
//  - the knocker: knocks back after slaps
//  - the dispenser: a poke drops a stool through the grabbable adapter; they rest, stack, can be stood on, and stop at the cap
import { createRequire } from 'module';
const require = createRequire('/workspace/keatland/tests/');
const { chromium } = require('playwright');
const mobile = process.argv[3] === 'mobile';
const URL = (process.argv[2] || 'http://localhost:4191/') + (mobile ? '?intro=0&q=mobile' : '?intro=0');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 960, height: 540 } })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(URL); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
const ev = (f, a) => page.evaluate(f, a);
await ev(() => { const K = window.__keatland; K.enter(); K.pause(true); const e = document.querySelector('#enter'); if (e) e.style.display = 'none'; K.setRealm('hub');
  // stand ~1.1 m out from an oddity and look straight at it
  window.__face = (kind, out = 1.1) => { const o = K.fun.discover.oddities.byKind(kind), at = o.at, g = o.group, V = at.constructor;
    const n = new V(0, 0, 1).applyQuaternion(g.getWorldQuaternion(new g.quaternion.constructor())); n.y = 0; n.normalize();
    const x = at.x + n.x * out, z = at.z + n.z * out, y = K.collision.groundAt(x, z, at.y, 5) ?? 0;
    const yaw = Math.atan2(n.x, n.z); K.teleport(x, y, z, yaw, 0); const eye = K.player.position.y + K.player.eye; K.look(yaw, Math.atan2(at.y - eye, out)); return { x, y, z }; };
  window.__run = (sec) => { const dt = 1 / 60; for (let i = 0; i < sec * 60; i++) K.advance(dt, dt); }; });
const res = {}; const ok = (n, c, d) => { res[n] = { ok: !!c, ...(d !== undefined ? { d } : {}) }; if (process.env.V) console.log(n, !!c, JSON.stringify(d)); };
page.on('crash', () => console.log('PAGE CRASHED')); page.on('console', (m) => { if (m.type() === 'error') console.log('console.error', m.text()); });

const built = await ev(() => window.__keatland.fun.discover.oddities.list.map((o) => o.kind));
ok('allFourBuilt', ['eye', 'hole', 'knocker', 'dispenser'].every((k) => built.includes(k)), built);

const meshes = await ev(() => { let n = 0; window.__keatland.fun.discover.oddities.root.traverse((o) => { if (o.isMesh && o.userData.grabbable === undefined && o.name !== 'stool') n++; }); return n; });
ok('lanePhoneDrawCalls<=6', meshes <= 6, meshes);

// ---- aim: only when looking at one, within reach
const aim = await ev(() => { const K = window.__keatland; window.__face('knocker'); const a = K.fun.discover.oddities.aim(K.camera)?.kind; K.look(K.player.yaw + Math.PI, 0); const b = K.fun.discover.oddities.aim(K.camera); window.__face('knocker', 4); const c = K.fun.discover.oddities.aim(K.camera); return { a, b, c }; });
ok('aimOnlyWhenLooking', aim.a === 'knocker' && aim.b === null && aim.c === null, aim);

// ---- the hole: a held poke, then a pat
const hole = await ev(() => { const K = window.__keatland, o = K.fun.discover.oddities.byKind('hole'); window.__face('hole', 1.0); window.__run(0.5); o.style = () => 'poke';
  K.interact(); let held = false, dur = 0; const dt = 1 / 60; for (let i = 0; i < 240 && (K.fp.reachT >= 0 || i < 2); i++) { K.advance(dt, dt); dur += dt; held = held || o.state.holding; }
  const a = { held, dur, count: o.state.held, after: o.state.holding, g: K.fp.lastGesture.style };
  window.__run(0.3); o.style = () => 'pat'; K.interact(); window.__run(2.3);
  return { ...a, breaths: o.state.breaths, pat: K.fp.lastGesture.pat }; });
ok('holeHoldsFinger', hole.held && hole.count === 1 && hole.g === 'poke' && hole.dur > 0.9 && !hole.after, hole);
ok('holeBreathesOnPat', hole.pat === true && hole.breaths === 1, hole);

// ---- the eye
const eye = await ev(() => { const K = window.__keatland, o = K.fun.discover.oddities.byKind('eye'); window.__face('eye', 12); window.__run(2); const far = o.state.z;
  window.__face('eye', 1.2); window.__run(2.5); const near = { out: o.state.out, z: o.state.z, open: o.state.open };
  o.style = () => 'slap'; K.interact(); window.__run(0.6); const slapped = o.state.z; window.__run(2.0); const back = o.state.z;
  o.style = () => 'poke'; K.interact(); window.__run(1.5); const poked = { z: o.state.z, out: o.state.out };
  return { far, near, slapped, back, poked, slaps: o.state.slaps, pokes: o.state.pokes }; });
ok('eyeHiddenWhenFar', eye.far < -0.1, eye.far);
ok('eyeComesOutNear', eye.near.out && eye.near.z > 0.03 && eye.near.open > 0.5, eye.near);
ok('eyeSlapInAndBack', eye.slaps === 1 && eye.slapped < 0 && eye.back > 0.03, [eye.slapped, eye.back]);
ok('eyePokeWithdraws', eye.pokes === 1 && eye.poked.z < -0.1 && !eye.poked.out, eye.poked);

// ---- the knocker
const kn = await ev(() => { const K = window.__keatland, o = K.fun.discover.oddities.byKind('knocker'); window.__face('knocker', 1.1); o.style = () => 'slap';
  K.interact(); window.__run(0.5); K.interact(); window.__run(0.4); const pending = o.state.pending; window.__run(4); const soon = o.state.knocks; window.__run(10);
  return { pending, soon, knocks: o.state.knocks }; });
ok('knockerKnocksBack', kn.pending === 2 && kn.knocks >= 2 && kn.knocks <= 3, kn);

// ---- the dispenser
const ds = await ev(() => { const K = window.__keatland, o = K.fun.discover.oddities.byKind('dispenser'), G = K.fun.discover.oddities.grabbables; window.__face('dispenser', 1.0);
  // backend-agnostic: physics Bodies (.mesh, .top, .sleeping) or the fallback's records (.obj, .rest)
  const pos = (q) => (q.mesh ?? q.obj).position, rest = (q) => (q.sleeping ?? q.rest), top = (q) => q.top ?? q.obj.position.y + 0.45;
  K.interact(); window.__run(2.5); const b = G.bodies?.[0]; const first = { n: G.count, rest: b && rest(b), y: b && pos(b).y, x: b && pos(b).x, z: b && pos(b).z, top: b && top(b) };
  const floor = window.__keatland.collision.groundAt(first.x, first.z, -10, 99, { r: 0.3, h: 0.9 }); // a moving body is offered solid tops
  for (let i = 0; i < (G.cap ?? 8) + 2; i++) { window.__face('dispenser', 1.0); K.interact(); window.__run(2.2); }
  window.__run(4); // let the last stack settle (physics bodies topple off each other and sleep)
  const ys = G.bodies.map((q) => +pos(q).y.toFixed(2)); const stacked = ys.some((y) => y > first.y + 0.3);
  return { first, floorTop: floor, backend: G.backend, cap: G.cap, n: G.count, empty: o.state.empty, presses: o.state.presses, stacked, ys, allRest: G.bodies.every((q) => rest(q)) }; });
ok('dispenserDropsStool', ds.first.n === 1 && ds.first.rest && ds.backend === 'physics', ds.first);
ok('stoolStandable', Math.abs(ds.floorTop - ds.first.top) < 0.02, [ds.floorTop, ds.first.top]);
ok('dispenserCap', ds.n === ds.cap && ds.empty >= 1, [ds.n, ds.cap, ds.empty]);
ok('stoolsStayAndRest', ds.allRest, ds.ys);
ok('stillInTheCave', (await ev(() => window.__keatland.realm)) === 'hub');
ok('noErrors', errors.length === 0, errors);
console.log(JSON.stringify({ mobile, stacked: ds.stacked, ys: ds.ys, res }, null, 1));
const bad = Object.entries(res).filter(([, v]) => !v.ok).map(([k]) => k);
console.log(bad.length ? 'FAIL: ' + bad.join(', ') : 'ALL OK');
await browser.close(); process.exit(bad.length ? 1 : 0);
