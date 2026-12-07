// Never trapped in a pocket: drive the player (real Player.update, real collision) with the stick from open floor into every low-ceiling
// pocket / crevice / rubble nook found by the reachability scan (the Keatland Motors alcove, the altar side of the amphitheater), as a
// phone player would (stick toward it, a hop now and then), then hold the stick in assorted directions: you must come out, to a spot
// with room to stand, with the stick alone. Also: no rubble perch under the roof; props rest on the car and bump off it.
// usage: node tools/test-stuck.mjs [url]
import { createRequire } from 'module';
const require = createRequire('/workspace/keatland/tests/');
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:4181/';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 800, height: 500 } })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(URL + '?intro=0'); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 500000 });
await page.evaluate(() => { const K = window.__keatland; K.enter(); K.pause(true); if (K.realm === 'cemetery') K.skipCemetery(); K.setRealm('hub'); for (let i = 0; i < 40 && K.state.transition; i++) K.advance(0.5); });
const res = {}; let fails = 0; const ok = (n, c, d) => { res[n] = { ok: !!c, d }; if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? ' ' + JSON.stringify(d) : '')); };

const POCKETS = [ // [start x, z], [pocket x, z]  (hub coordinates; from the scan of the whole cave)
  [[9.6, 13.2], [8.8, 17.3]], [[9.6, 13.2], [7.3, 15.5]], [[9.6, 13.2], [6.65, 14.75]], [[9.6, 13.2], [17.5, 15.5]], [[9.6, 13.2], [18.6, 16.2]], [[9.6, 13.2], [11.5, 22.9]],
  [[9.6, 13.2], [14.3, 13.5]], [[9.6, 13.2], [4.9, 13.4]], [[9.6, 13.2], [3.4, 13.4]], [[9.6, 13.2], [10.5, 21.3]], [[9.6, 13.2], [18.85, 16.6]], [[9.6, 13.2], [8.1, 16.4]],
  [[-9.4, -6.6], [-13, -3]], [[-9.4, -6.6], [-14.25, -4.2]], [[-9.4, -6.6], [-9.1, -14.9]], [[-9.4, -6.6], [-19.5, -8]], [[-9.4, -6.6], [-15.7, -17.2]],
  [[-9.4, -6.6], [-19.9, -12.5]], [[-9.4, -6.6], [-10.6, -16.0]], [[-9.4, -6.6], [-12.6, -3.0]],
];
const out = await page.evaluate((POCKETS0) => {
  const K = window.__keatland, P = K.player, ctl = P.ctl, C = K.collision; let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const settle = (x, z) => { K.teleport(x, 3, z, 0, 0); P.touch.mv.set(0, 0); for (let i = 0; i < 90; i++) P.update(1 / 30); };
  const aim = (tx, tz) => { P.yaw = Math.atan2(-(tx - P.position.x), -(tz - P.position.z)); P.pitch = 0; };
  const room = () => C.clearanceAbove(P.position.x, P.position.y, P.position.z, 3);
  const rows = [];
  // every bit of rubble with less than crawl room over its top (jammed into the foot of a wall under the roof): approach it from open floor
  const POCKETS = POCKETS0.slice();
  for (const o of C.obstacles) if (o.kind === 'rubble' && C.clearanceAbove(o.x, o.top, o.z, 3) < 0.78) {
    let best = null; for (let a = 0; a < 16 && !best; a++) for (const d of [1.6, 2.2, 3]) { const x = o.x - Math.sin(a * 0.3927) * d, z = o.z - Math.cos(a * 0.3927) * d; const g = C.groundAt(x, z, o.top, 1.0, { r: 0.4, h: 1.8 }); if (g !== null && C.clearanceAbove(x, g, z, 3) >= 1.9 && C.canStandAt(x, g, z, { r: 0.45, h: 1.8 })) { best = [x, z]; break; } }
    if (best) POCKETS.push([best, [o.x, o.z], 'rubble']);
  }
  for (const [s, t] of POCKETS) {
    let cramped = false, minRoom = 9;
    // 1. into it: stick toward it, hop now and then (a thumb on the jump button), 8 s
    settle(s[0], s[1]);
    for (let f = 0; f < 240; f++) { aim(t[0], t[1]); P.touch.mv.set(0, -1); if (f % 40 === 5) P.touch.jump = true; P.update(1 / 30); minRoom = Math.min(minRoom, room()); if (Math.hypot(P.position.x - t[0], P.position.z - t[1]) < 0.3 && f > 30) break; }
    const gHere = C.groundAt(P.position.x, P.position.z, P.position.y + 0.05, 0.1, { r: 0.28, h: 0.7 }); const perched = gHere !== null && C._lastSolid?.kind === 'rubble' && room() < 0.78; // standing on rubble with no crawl room over it
    cramped = room() < 1.2; const inPos = [+P.position.x.toFixed(2), +P.position.z.toFixed(2)];
    // 2. out of it with the stick only: pointed back at where you came from, then every which way, 20 s
    let freed = room() >= 1.4, t0 = 0;
    for (let f = 0; f < 600 && !freed; f++) { const seg = Math.floor(f / 30); if (seg < 4) aim(s[0], s[1]); else P.yaw = ((seg * 2.399) % 6.283); P.touch.mv.set(0, -1); if (f % 90 === 40) P.touch.jump = true; P.update(1 / 30); if (room() >= 1.4 && P.grounded && !ctl.mantle) { freed = true; t0 = f / 30; } }
    P.touch.mv.set(0, 0);
    rows.push({ s, t, perched, inPos, cramped, minRoom: +minRoom.toFixed(2), freed, secs: +t0.toFixed(1), end: [+P.position.x.toFixed(2), +P.position.z.toFixed(2)], state: ctl.state });
  }
  return rows;
}, POCKETS);
for (const r of out) ok(`pocket (${r.t}) ${r.cramped ? 'cramped' : 'open'}: stick alone gets you out`, r.freed, r.freed ? undefined : r);
ok('the test is not vacuous: it drove into at least 10 rubble nooks and some of them are tight', out.length >= 30 && out.filter((r) => r.cramped || r.minRoom < 1.2).length >= 1, [out.length, out.filter((r) => r.cramped || r.minRoom < 1.2).length, out.filter((r) => r.perched).length]);
ok('nobody is left perched on rubble under the roof (anyone who ends up on one walks off it)', out.filter((r) => r.perched && !r.freed).length === 0, out.filter((r) => r.perched).map((r) => [r.t, r.freed]));
// rubble under the roof is not a perch
const rub = await page.evaluate(() => { const C = window.__keatland.collision; const bad = []; let n = 0;
  for (const o of C.obstacles) if (o.kind === 'rubble') { n++; const g = C.groundAt(o.x, o.z, o.top + 0.1, 0.2, { r: 0.28, h: 0.7 }); if (g !== null && Math.abs(g - o.top) < 0.01 && C.clearanceAbove(o.x, o.top, o.z, 3) < 0.78) bad.push([+o.x.toFixed(1), +o.z.toFixed(1)]); }
  return { n, bad }; });
ok('rubble: no standable top without crawl room over it', rub.bad.length === 0 && rub.n > 20, rub);
// the car takes props: dropped on the roof one rests on it; thrown at the side one bumps off (both used to fall straight through)
const car = await page.evaluate(async () => { const K = window.__keatland, C = K.collision, G = K.fun.discover.oddities.grabbables; const cars = C.obstacles.filter((o) => o.kind === 'car');
  const roofO = cars.reduce((a, b) => (b.top > a.top ? b : a)); const disp = K.fun.discover.oddities.byKind('dispenser'); K.teleport(disp.podium.x, disp.podium.y + 1, disp.podium.z, 0, 0); K.advance(0.2); disp.target('poke').onPoke(); for (let i = 0; i < 60; i++) K.advance(0.05);
  const b = G.bodies[0]; const res = { n: cars.length, roofTop: roofO.top, haveStool: !!b };
  if (!b) return res;
  const mk = (x, y, z, vx, vz) => { b.center.set(x, y, z); b.vel.set(vx, 0, vz); b.state = 'awake'; b.still = 0; b.syncToObject?.(); return b; };
  K.teleport(roofO.x + 5, 3, roofO.z + 5, 0, 0); K.advance(0.1);
  const drop = mk(roofO.x + 0.1, roofO.top + 1.5, roofO.z, 0, 0); for (let i = 0; i < 60; i++) K.advance(0.05);
  res.dropBottom = drop.bottom; res.dropSleeping = drop.sleeping;
  const roofSeen = res.dropBottom;
    const side = mk(roofO.x + 3.0, roofO.top - 0.8, roofO.z, -7, 0); // thrown straight at the car from the side
  for (let i = 0; i < 40; i++) K.advance(0.05);
  const d = Math.min(...cars.map((o) => Math.hypot(side.center.x - o.x, side.center.z - o.z) - o.r));
  res.sideClear = d; res.sideBottom = side.bottom;
  return res; });
ok('car: three solids with tops (bonnet, roof, boot)', car.n === 3, car);
ok('car: a prop dropped on the roof rests on it', Math.abs(car.dropBottom - car.roofTop) < 0.06 && car.dropSleeping, car);
ok('car: a prop thrown at the side bumps off (stays outside the body)', car.sideClear > -0.05, car);
console.log(fails ? `FAIL ${fails}` : 'PASS all');
console.log(JSON.stringify(res).length > 0 ? '' : '');
await browser.close(); process.exit(fails || errors.length ? 1 : 0);
