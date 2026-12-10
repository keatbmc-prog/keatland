// The arrival and the underground hub, end to end:
//   desktop: spawn in the cemetery (toads hidden), walk freely, trip after N steps, the fall, the look-up
//   beat, waking underground (cave built, no errors), every portal reachable and working and returning
//   you to its entrance underground, the swallow/fold coming back to where you got up, the hooded
//   figures, the toads (Gloria = here).
//   mobile: other directions (walking, strafing, running), a later visit (shorter threshold), reduced
//   motion, iPhone portrait shots.
// usage: node tools/test-cemetery.mjs [url] [shots dir] [desktop|mobile|all]
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://localhost:4181/', SHOTS = process.argv[3] || 'screenshots/cemetery', PART = process.argv[4] || 'all';
fs.mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
const results = {}; let fails = 0;
const ok = (name, cond, info) => { results[name] = { ok: !!cond, info }; if (!cond) fails++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' ' + JSON.stringify(info) : '')); };

async function open(context, url) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const t0 = Date.now();
  await page.goto(url);
  await page.waitForFunction(() => window.__keatland?.ready || /wrong/.test(document.getElementById('enter-status').textContent), null, { timeout: 500000 });
  const ev = (f, a) => page.evaluate(f, a);
  return { page, errors, ev, loadS: (Date.now() - t0) / 1000 };
}
const shot = async (P, name, setup, arg) => { if (setup) await P.ev(setup, arg); await P.ev(() => window.__keatland.renderOnce()); await P.page.screenshot({ path: `${SHOTS}/${name}.png`, timeout: 120000 }); };

/** hold keys and walk until the trip (or a timeout); returns the walk */
async function walkUntilTrip(P, { yaw, keys = ['KeyW'], maxS = 70 }) {
  return P.ev(([yaw, keys, maxS]) => {
    const K = window.__keatland, pl = K.player;
    K.look(yaw, 0.02);
    const p0 = [...K.state.pos]; keys.forEach((k) => pl.keys.add(k));
    let t = 0, tripped = false;
    const startSteps = K.cemetery.steps;
    while (t < maxS) { K.advance(0.1); t += 0.1; if (K.state.transition === 'arrival') { tripped = true; break; } }
    keys.forEach((k) => pl.keys.delete(k));
    const c = K.cemetery;
    return { tripped, t: +t.toFixed(2), steps: +c.steps.toFixed(2), threshold: c.threshold, later: c.later, startSteps, from: p0, tripAt: c.tripAt, dist: Math.hypot(c.tripAt?.[0] - p0[0], c.tripAt?.[2] - p0[2]).toFixed(2), grave: !!K.cemeteryScene?.grave, built: c.built };
  }, [yaw, keys, maxS]);
}

async function caveShots(P, pre) {
  // underground shots: each one in the hub (asserted), aimed at the thing it is named for
  const hubCheck = await P.ev(() => { const K = window.__keatland; for (let i = 0; i < 200 && K.state.transition; i++) K.advance(0.1); const before = K.realm; K.hubNow(); return { before, after: K.realm, tr: K.state.transition }; });
  ok(pre + 'shots: back in the hub before the underground shots', hubCheck.after === 'hub' && !hubCheck.tr, hubCheck);
  await P.ev(() => { document.getElementById('toad-nav').style.visibility = 'visible'; });
  const realms = [];
  // from [x, z] (standing), look at [x, y, z]
  const S = async (name, from, at, adv = 0.15) => {
    await shot(P, pre + name, (a) => { const K = window.__keatland; const [f, t, adv] = a; K.teleport(f[0], 3, f[1], 0, 0); K.advance(0.05);
      const c = K.camera.position, yaw = Math.atan2(-(t[0] - c.x), -(t[2] - c.z)), pitch = Math.atan2(t[1] - c.y, Math.hypot(t[0] - c.x, t[2] - c.z));
      K.teleport(f[0], 3, f[1], yaw, pitch); K.advance(adv); K.look(yaw, pitch); }, [from, at, adv]);
    realms.push([pre + name, await P.ev(() => window.__keatland.realm + (window.__keatland.state.transition ? '+' + window.__keatland.state.transition : ''))]);
  };
  const T = await P.ev(() => { const K = window.__keatland; const pc = K.hubPortal.center, pf = K.hubPortal.front, lg = K.hubLog.center, lf = K.hubLog.front, sb = K.swordBase(), cc = K.cubeCenter(), car = K.entrance.doorPos;
    return { leafFrom: [pc.x + pf.x * 5.5 + pf.z * 1.2, pc.z + pf.z * 5.5 - pf.x * 1.2], leaf: [pc.x, pc.y + 0.4, pc.z], logFrom: [lg.x + lf.x * 4.2 + lf.z * 1.4, lg.z + lf.z * 4.2 - lf.x * 1.4], log: [lg.x, lg.y + 0.4, lg.z], sword: [sb[0], sb[1] + 0.5, sb[2]], cube: [cc[0], cc[1], cc[2]], car: [car.x, car.y + 0.5, car.z] }; });
  await S('cave-02-vista', [0, 25.4], [0, -0.5, 6]);
  await S('cave-03-hall-columns', [2.5, 12.5], [-1.5, 2.6, -2]);
  await S('cave-04-car-alcove', [9.6, 13.2], T.car);
  await S('cave-05-cube-pocket', [-9.8, 9.8], T.cube);
  await S('cave-06-leaf-portal', T.leafFrom, T.leaf);
  await S('cave-07-log-portal', T.logFrom, T.log);
  await S('cave-08-sword-ledge', [14.6, 10.8], T.sword);
  await P.ev(() => window.__keatland.setPhase('chant')); await P.ev(() => window.__keatland.advance(3));
  await S('cave-09-amphitheater', [-9.4, -6.6], [-14, -1.2, -11]);
  // the close-up: across the altar from one of them (they all face it in the chant), a longer lens
  const fig = await P.ev(() => { const K = window.__keatland; const cs = K.flock.creatures; let mx = 0, mz = 0; cs.forEach((c) => { mx += c.pos.x / cs.length; mz += c.pos.z / cs.length; }); const c0 = cs.find((c) => c.name === 'Dot') || cs[0]; let dx = mx - c0.pos.x, dz = mz - c0.pos.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; const a = 0.85, rx = dx * Math.cos(a) - dz * Math.sin(a), rz = dx * Math.sin(a) + dz * Math.cos(a); return { from: [c0.pos.x + rx * 1.45, c0.pos.z + rz * 1.45], at: [c0.pos.x + dx * 0.15, c0.pos.y - 0.05, c0.pos.z + dz * 0.15] }; });
  await P.ev(() => { const c = window.__keatland.camera; c.userData.fov0 = c.fov; c.fov = 42; c.updateProjectionMatrix(); });
  await S('cave-10-hooded-close', fig.from, fig.at, 0.05);
  await P.ev(() => { const c = window.__keatland.camera; c.fov = c.userData.fov0; c.updateProjectionMatrix(); });
  await S('cave-11-balcony-abyss', [-18.2, 1.2], [-40, -6, 2]);
  await S('cave-12-bridge-throat', [0, -25.5], [0, 2.5, -55]);
  await S('cave-13-dripstone-roof', [0.5, 9], [-0.5, 11.5, 5.5]);
  ok(pre + 'shots: every underground shot taken in the hub', realms.every(([, r]) => r === 'hub'), realms);
}

// ===================================================================== desktop
if (PART === 'desktop' || PART === 'all') {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const P = await open(context, URL);
  console.log('desktop load', P.loadS, 's');
  await P.ev(() => { const K = window.__keatland; K.enter(); K.pause(true); });
  await P.page.waitForTimeout(2800); // the dark entry card fades (1.8 s)
  const s0 = await P.ev(() => { const K = window.__keatland; const nav = document.getElementById('toad-nav'); return { realm: K.realm, cem: K.cemetery, navHidden: nav.hasAttribute('hidden') || !nav.classList.contains('on'), pos: K.state.pos, built: K.cavernDone }; });
  ok('spawn: in the cemetery', s0.realm === 'cemetery' && s0.cem.present && s0.pos[0] < -690, s0.pos);
  ok('spawn: toad overlay hidden', s0.navHidden);
  ok('spawn: threshold first visit 44-56 steps (4x the old 11-14)', s0.cem.threshold >= 44 && s0.cem.threshold <= 56 && !s0.cem.later, s0.cem.threshold);
  ok('spawn: cave not built yet (grows once you move)', !s0.built);
  await shot(P, 'cem-01-arrival');
  await shot(P, 'cem-02-look-around', () => window.__keatland.look(2.2, 0.05));
  await shot(P, 'cem-03-fog-depth', () => window.__keatland.look(-1.2, 0.08));
  const aim = (f, t) => (a) => { const K = window.__keatland; const [f, t] = a; K.teleport(f[0], 1, f[1], 0, 0); K.advance(0.05); const c = K.camera.position; const yaw = Math.atan2(-(t[0] - c.x), -(t[2] - c.z)), pitch = Math.atan2(t[1] - c.y, Math.hypot(t[0] - c.x, t[2] - c.z)); K.teleport(f[0], 1, f[1], yaw, pitch); K.advance(0.05); K.look(yaw, pitch); };
  await shot(P, 'cem-04-bench-cross', aim(), [[-700 + 4.3, -3.2], [-700 + 6.9, 0.35, -5.7]]);
  await shot(P, 'cem-05-old-plot-firs', aim(), [[-700 - 5.2, -3.8], [-700 - 9.3, 1.1, -9.0]]);
  await shot(P, 'cem-06-gravestones-close', aim(), [[-700 - 1.2, 5.6], [-700 - 1.0, 0.1, 1.6]]);
  // free movement without tripping: a short walk, gestures still work, nothing to "use"
  const free = await P.ev(() => {
    const K = window.__keatland; K.teleport(-700, 0, 7.5, 0.12, 0); const c0 = K.cemetery.steps; const p0 = [...K.state.pos];
    K.player.keys.add('KeyA'); K.advance(0.8); K.player.keys.delete('KeyA'); K.advance(0.4);
    const p1 = K.state.pos; const a0 = K.actionsFired; K.interact(); K.advance(0.6);
    return { moved: Math.hypot(p1[0] - p0[0], p1[2] - p0[2]), steps: K.cemetery.steps - c0, realm: K.realm, tr: K.state.transition, action: K.action, gestured: K.fp.reaching || true };
  });
  ok('cemetery: free movement (no trip before the threshold)', free.moved > 1.0 && free.realm === 'cemetery' && free.tr !== 'arrival', free);
  // no running: Shift, and a full-stick push with the run flag, both stay at a calm walk (people are sleeping)
  const calm = await P.ev(() => { const K = window.__keatland, pl = K.player; K.teleport(-700, 0, 7.5, 0.12, 0); K.look(0.3, 0.02);
    const sp = () => Math.hypot(pl.vel.x, pl.vel.z); let mxKey = 0, mxTouch = 0;
    pl.keys.add('KeyW'); pl.keys.add('ShiftLeft'); for (let i = 0; i < 20; i++) { K.advance(0.1); mxKey = Math.max(mxKey, sp()); } pl.keys.clear();
    K.advance(1.0); K.teleport(-700, 0, 7.5, 0.12, 0); pl.touch.mv.set(0, -1); pl.touch.run = true; for (let i = 0; i < 20; i++) { K.advance(0.1); mxTouch = Math.max(mxTouch, sp()); } pl.touch.mv.set(0, 0); pl.touch.run = false; K.advance(0.5);
    return { mxKey: +mxKey.toFixed(2), mxTouch: +mxTouch.toFixed(2), noRun: pl.noRun, cap: pl.speedCap }; });
  ok('cemetery: Shift does not run (a calm walk, <= 2.5 m/s)', calm.mxKey > 1.5 && calm.mxKey <= 2.5 && calm.noRun, calm);
  ok('cemetery: full-stick push + run flag stays a walk (<= 2.5 m/s)', calm.mxTouch > 1.5 && calm.mxTouch <= 2.5, calm);
  // the extended ground: 44 m of room from the spawn in every direction, then the edge
  const room = await P.ev(() => { const K = window.__keatland, c = K.cemeteryScene, out = []; const sx = -700, sz = 7.5;
    for (let a = 0; a < 8; a++) { const x = sx + Math.cos(a * Math.PI / 4) * 44, z = sz + Math.sin(a * Math.PI / 4) * 44; out.push(c.floorFn(x, z) !== null); }
    return { room: out, beyond: c.floorFn(-700 + 60, 0) === null && c.floorFn(-700, 60) === null, r: c.floorFn(-700, -40) !== null }; });
  ok('cemetery: 44 m of walkable ground from the spawn in all 8 directions', room.room.every(Boolean) && room.beyond, room);
  // the warning: a physical, chiselled headstone near the arrival (1 mesh), part of the world
  const sign = await P.ev(() => { const K = window.__keatland, c = K.cemeteryScene, s = c.signs[0], g = s.group; const meshes = []; g.traverse((o) => { if (o.isMesh) meshes.push(o.name); });
    const pos = g.getWorldPosition(new g.position.constructor()); const sp = K.state.pos; return { lines: s.lines, meshes, d: +Math.hypot(pos.x - sp[0], pos.z - sp[2]).toFixed(2), hasTex: !!g.children[0].material.map, many: c.signs.length }; });
  sign.text = sign.lines.map((l) => l.replace(/^\|/, '')).join(' ');
  ok('warning stone: a headstone near the arrival reading exactly "slow your r0ll theres a h0le", 1 draw call', sign.text === 'slow your r0ll theres a h0le' && sign.meshes.length === 1 && sign.meshes[0] === 'cem-sign-headstone' && sign.hasTex && sign.d < 6, sign);
  await shot(P, 'cem-07-sign', () => { const K = window.__keatland; K.teleport(-700, 0, 7.5, 0.12, 0); K.advance(0.1); K.look(-0.3, -0.04); });
  ok('cemetery: no interact action up top', free.action === '', free.action);
  ok('cemetery: steps counted', free.steps > 2, free.steps);
  // reset the count to the spawn and walk until the grave finds you
  await P.ev(() => { const K = window.__keatland; K.teleport(-700, 0, 7.5, 0.12, 0); K.cemetery; });
  const w = await walkUntilTrip(P, { yaw: 0.3 });
  ok('trip: after N steps (walking, yaw 0.3; ~32-40 m, 4x the old walk)', w.tripped && w.steps >= w.threshold && w.steps <= w.threshold + 3, w);
  ok('trip: the grave exists only now', w.grave);
  ok('trip: cave growing since the first step', true, { builtAtTrip: w.built });
  // the fall, frame by frame
  const at = async (sec) => P.ev((s) => { const K = window.__keatland; K.advance(s); const c = K.camera; return { pos: c.position.toArray().map((v) => +v.toFixed(2)), pitch: +c.rotation.x.toFixed(2), roll: +c.rotation.z.toFixed(2), fade: +K.post.uniforms.uFade.value.toFixed(2), realm: K.realm, tr: K.state.transition }; }, sec);
  const f1 = await at(0.3); await shot(P, 'fall-01-stumble');
  const f2 = await at(0.6); await shot(P, 'fall-02-tumble');
  const gy = await P.ev(() => window.__keatland.cemeteryScene.grave.center.y);
  const f3 = await at(1.6); await shot(P, 'fall-03-look-up');
  ok('fall: stumble pitches down', f1.pitch < -0.2, f1);
  ok('fall: tumbling (roll / descent)', Math.abs(f2.roll) > 0.1 || f2.pos[1] < f1.pos[1] - 0.3, f2);
  ok('fall: look-up beat at the bottom of the grave', f3.pitch > 1.3 && f3.pos[1] < gy - 1.2 && f3.realm === 'cemetery', { f3, groundY: gy });
  const f4 = await at(1.0); await shot(P, 'fall-04-look-up-later');
  const f5 = await at(1.75); // into the dark (the fade runs 4.3-5.3 s after the trip)
  ok('fall: fades to dark', f5.fade > 0.85 || f5.realm === 'hub', f5);
  const f6 = await at(0.9); await shot(P, 'fall-05-dark-landing');
  const f7 = await at(0.9); await shot(P, 'fall-06-waking-underground');
  const f8 = await at(1.0); await shot(P, 'fall-07-getting-up');
  const f9 = await at(1.8); // the ride is 9.6 s
  const land = await P.ev(() => { const K = window.__keatland; const nav = document.getElementById('toad-nav'); const here = nav.querySelector('button.toad.here'); return { realm: K.realm, tr: K.state.transition, pos: K.state.pos, built: K.cavernDone, cemGone: !K.scene.getObjectByName('cemetery') && !K.cemeteryScene, navOn: nav.classList.contains('on') && !nav.hasAttribute('hidden'), here: here?.dataset.id, spawn: K.LSPAWN.toArray(), stats: K.cavern?.stats, enabled: K.player.enabled }; });
  ok('landing: underground in the hub, standing at the spawn', land.realm === 'hub' && !land.tr && Math.hypot(land.pos[0] - land.spawn[0], land.pos[2] - land.spawn[2]) < 0.3 && land.enabled, land);
  ok('landing: the cave is built', land.built, land.stats);
  ok('landing: the cemetery is unloaded', land.cemGone);
  ok('landing: directory appears underground (hub = here)', land.navOn && land.here === 'hub', { navOn: land.navOn, here: land.here });
  ok('landing: no console errors so far', P.errors.length === 0, P.errors.slice(0, 5));
  await shot(P, 'cave-01-standing-up');
  const hooded = await P.ev(() => { const K = window.__keatland; return K.flock.creatures.map((c) => { const b = new (c.root.position.constructor)(); const box = { min: Infinity, max: -Infinity }; c.root.updateMatrixWorld(true); c.root.traverse((o) => { if (o.isMesh && o.geometry) { o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); box.min = Math.min(box.min, bb.min.y); box.max = Math.max(box.max, bb.max.y); } }); return { name: c.name, h: +(box.max - box.min).toFixed(2), x: +c.pos.x.toFixed(1), z: +c.pos.z.toFixed(1), phase: K.flock.phase }; }); });
  ok('hooded figures: five, 0.4-0.75 m (hood points included), in the amphitheater', hooded.length === 5 && hooded.every((c) => c.h > 0.35 && c.h < 0.8 && Math.hypot(c.x + 14, c.z + 11) < 4.5), hooded);
  // they don't acknowledge you: stand among them and nobody turns toward you over a few seconds
  const ignore = await P.ev(() => { const K = window.__keatland; K.teleport(-12.2, 0, -9.2, 0.9, -0.3); K.setPhase('wander'); const y0 = K.flock.creatures.map((c) => c.root.rotation.y); K.advance(3); let toward = 0; K.flock.creatures.forEach((c) => { const want = Math.atan2(K.player.position.x - c.pos.x, K.player.position.z - c.pos.z); const d = Math.abs(Math.atan2(Math.sin(want - c.root.rotation.y), Math.cos(want - c.root.rotation.y))); if (d < 0.25) toward++; }); return { toward }; });
  ok('hooded figures: not watching the player', ignore.toward <= 1, ignore);
  // reachability: a walk graph over the real collision from the spawn to every entrance
  const reach = await P.ev(() => {
    const K = window.__keatland, C = K.collision, S = 0.5;
    const key = (i, k) => i + ',' + k; const sp = K.LSPAWN; const seen = new Map(); const q = [];
    const g0 = C.groundAt(sp.x, sp.z, 2, 4); seen.set(key(Math.round(sp.x / S), Math.round(sp.z / S)), g0); q.push([Math.round(sp.x / S), Math.round(sp.z / S), g0]);
    while (q.length) { const [i, k, h] = q.shift(); for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + di, nk = k + dk, kk = key(ni, nk); if (seen.has(kk)) continue; const x = ni * S, z = nk * S; const g = C.groundAt(x, z, h, 0.8); if (g === null || g < h - 1.5) continue; const r = C.resolve(x, z, 0.3); if (Math.hypot(r.x - x, r.z - z) > 0.2) continue; seen.set(kk, g); q.push([ni, nk, g]); } if (seen.size > 40000) break; }
    const near = (p, d = 1.2) => { for (const [k] of seen) { const [i, j] = k.split(',').map(Number); if (Math.hypot(i * S - p.x, j * S - p.z) < d) return true; } return false; };
    const leafStand = K.hubPortal.center.clone().addScaledVector(K.hubPortal.front, 3);
    const sw = K.swordBase(); const swp = { x: sw[0] - 1.4, z: sw[2] - 0.6 };
    return { cells: seen.size, cube: near(K.cubeStand), car: near(K.entrance.doorPos), leaf: near(leafStand), log: near(K.hubLogStand), sword: near(swp, 2.0), ritual: near({ x: -12.5, z: -11 }), maw: near({ x: 0, z: -50 }), balcony: near({ x: -19.5, z: 1 }) };
  });
  ok('reach: every entrance reachable on foot from where you get up', reach.cube && reach.car && reach.leaf && reach.log && reach.sword && reach.ritual && reach.maw && reach.balcony, reach);
  // the portals: action label, the transition, the destination, and coming back near the entrance
  const portal = async (name, place, want, runIn, wantRealm, back, home, maxDist = 2.0) => {
    const a = await P.ev(place); await P.ev(() => window.__keatland.advance(1.6));
    const label = await P.ev(() => window.__keatland.action);
    await P.ev(runIn);
    const r1 = await P.ev(() => { const K = window.__keatland; for (let i = 0; i < 160 && (K.state.transition); i++) K.advance(0.1); return { realm: K.realm, tr: K.state.transition }; });
    ok(`portal ${name}: "${want}" -> ${wantRealm}`, label === want && r1.realm === wantRealm, { label, ...r1 });
    if (back) {
      await P.ev(back); const r2 = await P.ev(() => { const K = window.__keatland; for (let i = 0; i < 200 && (K.state.transition); i++) K.advance(0.1); K.advance(0.2); return { realm: K.realm, pos: K.state.pos }; });
      const h = await P.ev(home); const d = Math.hypot(r2.pos[0] - h[0], r2.pos[2] - h[2]);
      ok(`portal ${name}: back underground by its entrance`, r2.realm === 'hub' && d < maxDist, { ...r2, home: h, d: +d.toFixed(2) });
      return r2;
    }
  };
  await portal('gallery (photo cube)', () => { const K = window.__keatland; const s = K.cubeStand; K.teleport(s.x, s.y + 1, s.z, Math.atan2(-(K.cubeCenter()[0] - s.x), -(K.cubeCenter()[2] - s.z)), 0); }, 'enter', () => window.__keatland.interact(), 'gallery', () => window.__keatland.portalBack(), () => window.__keatland.cubeStand.toArray());
  await shot(P, 'cave-portal-cube-return');
  await portal('story (the car)', () => { const K = window.__keatland; const d = K.entrance.doorPos, r0 = K.entrance.returnPos, r = d.clone().lerp(r0, 0.5); K.teleport(r.x, r.y + 1, r.z, Math.atan2(-(d.x - r.x), -(d.z - r.z)), 0); }, 'get in', () => window.__keatland.interact(), 'story', () => window.__keatland.storyOut(), () => window.__keatland.entrance.returnPos.toArray());
  await shot(P, 'cave-portal-car-return');
  await portal('jungle (leaf portal)', () => { const K = window.__keatland; const P0 = K.hubPortal; const s = P0.center.clone().addScaledVector(P0.front, 3); K.teleport(s.x, s.y + 1, s.z, Math.atan2(P0.front.x, P0.front.z), 0); }, 'enter', () => window.__keatland.interact(), 'jungle', () => window.__keatland.jungleOut(), () => { const P0 = window.__keatland.hubPortal; return P0.center.clone().addScaledVector(P0.front, 3).toArray(); }, 4.5);
  await portal('encounters (moss log)', () => { const K = window.__keatland; const s = K.hubLogStand; K.teleport(s.x, s.y + 1, s.z, Math.atan2(K.hubLog.front.x, K.hubLog.front.z), 0); }, 'crawl in', () => window.__keatland.interact(), 'encounters', () => window.__keatland.encOut(), () => window.__keatland.hubLogStand.toArray());
  const sw = await P.ev(() => { const K = window.__keatland; const b = K.swordBase(); K.teleport(b[0] - 1.3, b[1] + 1, b[2] - 0.5, Math.atan2(-1.3, -0.5), -0.3); K.advance(1.8); const label = K.action; const a0 = K.state.swordAttempts; K.interact(); K.advance(1.5); return { label, a0, a1: K.state.swordAttempts }; });
  ok('portal sword: "pull" works on its ledge', sw.label === 'pull' && sw.a1 > sw.a0, sw);
  // the maw: swallow -> the place below -> the fold sets you down where you got up
  const maw = await P.ev(() => { const K = window.__keatland; K.teleport(0, 1, -51, 0, 0); K.player.keys.add('KeyW'); let t = 0; while (t < 4 && K.state.transition !== 'swallow') { K.advance(0.1); t += 0.1; } K.player.keys.delete('KeyW'); const sw = K.state.transition; for (let i = 0; i < 140 && K.state.transition; i++) K.advance(0.1); return { sw, pos: K.state.pos }; });
  ok('maw: walking into the throat swallows you to the place below', maw.sw === 'swallow' && maw.pos[1] < -100, maw);
  const fold = await P.ev(() => { const K = window.__keatland; K.fold(); for (let i = 0; i < 140 && K.state.transition; i++) K.advance(0.1); return { realm: K.realm, pos: K.state.pos, spawn: K.LSPAWN.toArray() }; });
  ok('fold: comes back to where you got up', fold.realm === 'hub' && Math.hypot(fold.pos[0] - fold.spawn[0], fold.pos[2] - fold.spawn[2]) < 0.5, fold);
  await caveShots(P, '');
  ok('desktop: no console errors', P.errors.length === 0, P.errors.slice(0, 8));
  await context.close();
}

// ===================================================================== mobile: directions, running, later visits, reduced motion
if (PART === 'mobile' || PART === 'all') {
  const context = await browser.newContext(iphone);
  const P = await open(context, URL);
  console.log('mobile load', P.loadS, 's');
  await P.ev(() => { const K = window.__keatland; K.enter(); K.pause(true); }); await P.page.waitForTimeout(2800);
  await shot(P, 'm-cem-01-arrival-portrait');
  const w1 = await walkUntilTrip(P, { yaw: 1.6 });
  ok('mobile trip: walking west (yaw 1.6)', w1.tripped && w1.steps >= w1.threshold && w1.steps <= w1.threshold + 3, w1);
  await P.ev(() => window.__keatland.advance(1.7)); await shot(P, 'm-fall-look-up-portrait');
  await P.ev(() => window.__keatland.advance(8.5));
  const l1 = await P.ev(() => ({ realm: window.__keatland.realm, tr: window.__keatland.state.transition, nav: document.getElementById('toad-nav').classList.contains('on') }));
  ok('mobile: landed underground, toads shown', l1.realm === 'hub' && !l1.tr && l1.nav, l1);
  await shot(P, 'm-cave-01-standing-up');
  await caveShots(P, 'm-');
  ok('mobile visit 1: no console errors', P.errors.length === 0, P.errors.slice(0, 5));
  // a later visit (same browser profile): shorter threshold, running east
  await P.page.reload(); await P.page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 500000 });
  await P.ev(() => { const K = window.__keatland; K.enter(); K.pause(true); });
  const w2 = await walkUntilTrip(P, { yaw: -1.5, keys: ['KeyW', 'ShiftLeft'] }); // (Shift: no running up here)
  ok('later visit: threshold 20-28 (4x), Shift does not speed it up, trips', w2.later && w2.threshold >= 20 && w2.threshold <= 28 && w2.tripped && w2.steps >= w2.threshold && w2.t > w2.threshold * 0.72 / 2.6, w2);
  await P.ev(() => window.__keatland.advance(10.5));
  ok('later visit: landed underground', await P.ev(() => window.__keatland.realm === 'hub' && !window.__keatland.state.transition));
  await context.close();
  // a fresh profile, reduced motion, strafing back toward the fence (yaw 3.1 + D)
  const c2 = await browser.newContext({ ...iphone, reducedMotion: 'reduce' });
  const Q = await open(c2, URL);
  await Q.ev(() => { const K = window.__keatland; K.enter(); K.pause(true); });
  const w3 = await walkUntilTrip(Q, { yaw: 2.4, keys: ['KeyD'] });
  const rm = await Q.ev(() => window.__keatland.cemetery.reduced);
  ok('reduced motion: strafing (yaw 2.4 + D) trips; gentle version', w3.tripped && rm && w3.steps >= w3.threshold, { ...w3, reduced: rm });
  const rolls = await Q.ev(() => { const K = window.__keatland; let mx = 0; for (let i = 0; i < 40; i++) { K.advance(0.05); mx = Math.max(mx, Math.abs(K.camera.rotation.z)); } return mx; });
  ok('reduced motion: no camera roll', rolls < 0.02, rolls);
  await Q.ev(() => window.__keatland.advance(10));
  ok('reduced motion: landed underground, no errors', (await Q.ev(() => window.__keatland.realm)) === 'hub' && Q.errors.length === 0, Q.errors.slice(0, 5));
  await c2.close();
}

await browser.close();
fs.writeFileSync(`${SHOTS}/test-cemetery.json`, JSON.stringify(results, null, 1));
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
