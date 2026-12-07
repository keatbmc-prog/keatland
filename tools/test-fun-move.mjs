// FUN:move: movement logic (mission 01: physical freedom), headless, no browser: node tools/test-fun-move.mjs
// Runs the real Player + CollisionWorld against small synthetic worlds and the real cave plan.
globalThis.addEventListener ??= () => {}; globalThis.document ??= { addEventListener() {}, pointerLockElement: null };
const { CollisionWorld } = await import('../src/player/collision.js');
const { Player } = await import('../src/player/player.js');
const { CAPSULE, MOVE } = await import('../src/fun/move/controller.js');
const { initMove } = await import('../src/fun/move/index.js');
const { hubFloor, L } = await import('../src/world/layout.js');
const { floorRaw, caveFloor, caveGround, caveCeiling, SPOTS, caveSDF } = await import('../src/world/cavern/plan.js');
const THREE = await import('three');

let fails = 0;
const ok = (cond, msg, extra = '') => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg} ${extra}`); if (!cond) fails++; };
const cam = new THREE.PerspectiveCamera();
const mk = (setup) => { const C = new CollisionWorld(); setup(C); const P = new Player(cam, C, null); P.enabled = true; return { C, P }; };
const flat = (C, x0 = -50, x1 = 50) => C.addGround((x, z) => (x > x0 && x < x1 && Math.abs(z) < 50 ? 0 : null));
const run = (P, s, fn) => { for (let t = 0; t < s; t += 1 / 60) { if (fn?.(t) === false) return; P.update(1 / 60); } };
// walk forward until standing on something at least `y` high (then let go), or time runs out
const climb = (P, y, s = 3) => { hold(P, 'KeyW', true); run(P, s, () => !(P.grounded && !P.mantle && P.position.y > y - 0.02)); hold(P, 'KeyW', false); P.vel.set(0, 0, 0); run(P, 0.3); };
const hold = (P, code, on) => (on ? P.keys.add(code) : P.keys.delete(code));

// 1. jump: a short hop that comes back down
{ const { P } = mk((C) => flat(C)); P.teleport(new THREE.Vector3(0, 0, 0), 0); let top = 0; P.jump(); run(P, 1.2, () => (top = Math.max(top, P.position.y)));
  ok(top > 1.0 && top < 1.35, 'jump apex', top.toFixed(2)); ok(P.grounded && Math.abs(P.position.y) < 1e-6, 'lands again'); }
// 2. mantle: walk into a 1.0 m solid and end up on top of it (no button)
{ const { P } = mk((C) => { flat(C); C.addSolid({ x: 0, z: -3, r: 1.0, top: 1.0 }); }); P.teleport(new THREE.Vector3(0, 0, 0), 0);
  climb(P, 1.0);
  ok(Math.abs(P.position.y - 1.0) < 0.01, 'mantles onto a 1 m solid', P.position.y.toFixed(2)); }
// 3. too tall to reach from the floor, reachable with a jump
{ const w = () => mk((C) => { flat(C); C.addSolid({ x: 0, z: -3, r: 1.0, top: 2.0 }); });
  let { P } = w(); P.teleport(new THREE.Vector3(0, 0, 0), 0); hold(P, 'KeyW', true); run(P, 2.5);
  ok(P.position.y < 0.01, '2 m top is out of reach standing', P.position.y.toFixed(2));
  P.jump(); climb(P, 2.0); ok(Math.abs(P.position.y - 2.0) < 0.01, 'jump + push reaches a 2 m top', P.position.y.toFixed(2)); }
// 4. dynamic solids (3diddy's objects) can be stood on; never over the void
{ const box = { x: 0, z: -2, r: 0.4, top: 0.4 }; const { C, P } = mk((C) => { flat(C); C.addDynamic(() => [box]); }); P.teleport(new THREE.Vector3(0, 0, 0), 0);
  climb(P, 0.4);
  ok(Math.abs(P.position.y - 0.4) < 0.01, 'steps onto a low dynamic solid', P.position.y.toFixed(2));
  box.top = 0.9; P.teleport(new THREE.Vector3(0, 0, 0), 0); climb(P, 0.9);
  ok(Math.abs(P.position.y - 0.9) < 0.01, 'mantles onto a taller dynamic solid', P.position.y.toFixed(2));
  ok(C.groundAt(60, 0, 5, 0.8, P.ctl.body()) === null, 'no ground over the void'); box.x = 60; ok(C.groundAt(60, 0, 5, 0.8, P.ctl.body()) === null, 'a dynamic solid over the void holds nothing'); }
// 5. low ceiling: crouch by yourself, crawl under lower rock, stand up after
{ const { P } = mk((C) => { flat(C); C.addCeiling((x, z) => (z < -2 && z > -6 ? (z < -3.5 && z > -4.5 ? 0.85 : 1.3) : Infinity)); });
  P.teleport(new THREE.Vector3(0, 0, 0), 0); hold(P, 'KeyW', true); let minH = 9; run(P, 6, () => (minH = Math.min(minH, P.height))); hold(P, 'KeyW', false); run(P, 1);
  ok(P.position.z < -6.5, 'passes under a low overhang', P.position.z.toFixed(2)); ok(minH < 0.85, 'crawled under the lowest part', minH.toFixed(2)); ok(P.height > 1.75, 'stands back up', P.height.toFixed(2)); }
// 6. held crouch (C) and the head stays out of a ceiling when jumping
{ const { P } = mk((C) => { flat(C); C.addCeiling(() => 2.1); }); P.teleport(new THREE.Vector3(0, 0, 0), 0);
  hold(P, 'KeyC', true); run(P, 0.6); ok(Math.abs(P.height - CAPSULE.crouch.h) < 0.03 && P.state === 'crouch', 'C crouches', P.height.toFixed(2)); hold(P, 'KeyC', false); run(P, 0.8);
  let top = 0; P.jump(); run(P, 1, () => (top = Math.max(top, P.position.y + P.height))); ok(top <= 2.1 + 1e-6, 'jump bonks on the ceiling', top.toFixed(2)); }
// 7. squeeze through a gap narrower than the body
{ const { P } = mk((C) => { flat(C); C.addWall({ x1: -10, z1: -3, x2: -0.33, z2: -3, r: 0.05 }); C.addWall({ x1: 0.33, z1: -3, x2: 10, z2: -3, r: 0.05 }); });
  P.teleport(new THREE.Vector3(0, 0, 0), 0); hold(P, 'KeyW', true); run(P, 6); hold(P, 'KeyW', false); run(P, 2);
  ok(P.position.z < -3.4, 'squeezes through a 0.56 m gap', P.position.z.toFixed(2)); ok(P.radius > CAPSULE.walk.r - 0.01, 'back to full width after', P.radius.toFixed(2)); }
// 8. obstacles without `top` are still infinite pillars; old resolve() callers unchanged
{ const C = new CollisionWorld(); C.addObstacle({ x: 0, z: 0, r: 1 }); const r = C.resolve(0.5, 0, 0.4); ok(Math.abs(r.x - 1.4) < 1e-6, 'legacy resolve'); const r2 = C.resolve(0.5, 0, 0.4, 50); ok(Math.abs(r2.x - 1.4) < 1e-6, 'topless obstacle blocks at any height'); }

// 9. the shared queries (grab / escape lanes) and the state events
{ const box = { x: 3, z: 0, r: 0.5, top: 0.8, bottom: 0, id: 'stool-1' }, lid = { x: -3, z: 0, r: 1, bottom: 1.2, top: 1.4 };
  const { C, P } = mk((C) => { flat(C); C.addDynamic(() => [box, lid]); C.addCeiling((x) => (x > 8 ? 1.0 : Infinity)); });
  const s = C.getSurfaceUnder(3, 0, 1.0, 0.8, P.ctl.body()); ok(s.kind === 'body' && s.id === 'stool-1' && Math.abs(s.y - 0.8) < 1e-6, 'getSurfaceUnder sees a body', JSON.stringify(s));
  ok(C.getSurfaceUnder(0, 0, 1.0).kind === 'ground', 'getSurfaceUnder sees the ground');
  ok(Math.abs(C.clearanceAbove(-3, 0, 0) - 1.2) < 1e-6 && Math.abs(C.clearanceAbove(9, 0, 0) - 1.0) < 1e-6 && C.clearanceAbove(0, 0, 0) === 3, 'clearanceAbove: bodies overhead, rock, open air');
  ok(C.canStandAt(0, 0, 0, CAPSULE.walk) && !C.canStandAt(9, 0, 0, CAPSULE.walk) && C.canStandAt(9, 0, 0, CAPSULE.crawl) && C.canStandAt(3, 0.8, 0, CAPSULE.walk), 'canStandAt by capsule');
  const seen = []; let landed = 0; P.onStateChange = (to, from) => seen.push(to); P.onLand = (v) => (landed = v);
  P.teleport(new THREE.Vector3(0, 0, 4), 0); P.jump(); run(P, 1.5);
  ok(seen.includes('airborne') && P.state === 'walk' && landed > 4, 'onStateChange + onLand fire', seen.join('>') + ' v=' + landed.toFixed(1));
  P.touch.crouch = true; run(P, 0.5); ok(P.state === 'crouch' && P.ctl.stance === 1, 'phone crouch button: a tap crouches and stays crouched'); run(P, 1); ok(P.state === 'crouch', 'it stays crouched');
  P.touch.jump = true; run(P, 0.6); ok(P.state === 'walk' && P.position.y < 0.01, 'phone jump button while crouched stands up first (no hop)');
  P.touch.jump = true; let top = 0; run(P, 1.2, () => (top = Math.max(top, P.position.y))); ok(top > 0.8 && top < 1.0, 'phone jump button: a hop of about half a person (0.9 m)', top.toFixed(2)); }

// 3b. one jump + push reaches a 2.2 m top (the mossy log, the lower standing stones)
{ const { P } = mk((C) => { flat(C); C.addSolid({ x: 0, z: -3, r: 1.0, top: 2.2 }); }); P.teleport(new THREE.Vector3(0, 0, 0), 0);
  hold(P, 'KeyW', true); run(P, 0.4); P.jump(); climb(P, 2.2, 3);
  ok(Math.abs(P.position.y - 2.2) < 0.01, 'jump + push reaches a 2.2 m top (log / lower stones)', P.position.y.toFixed(2)); }

// 9b. phone stances: the crouch button taps up/down one level, holding goes prone, jump / crouch tap climb back up a level
{ const { P } = mk((C) => flat(C)); P.teleport(new THREE.Vector3(0, 0, 0), 0);
  P.touch.crouch = true; run(P, 0.5); ok(P.ctl.stance === 1 && Math.abs(P.height - CAPSULE.crouch.h) < 0.02, 'crouch tap: crouch', P.height.toFixed(2));
  P.touch.prone = true; run(P, 0.6); ok(P.ctl.stance === 2 && P.state === 'crawl' && Math.abs(P.height - CAPSULE.crawl.h) < 0.02, 'crouch held: prone (crawl height)', P.state + ' ' + P.height.toFixed(2));
  P.touch.mv.set(0, -1); const z0 = P.position.z; run(P, 1); P.touch.mv.set(0, 0); const d = Math.abs(P.position.z - z0); ok(d > 0.6 && d < 1.4, 'prone: crawls with the stick (slowly, ~1.1 m/s)', d.toFixed(2));
  P.touch.jump = true; run(P, 0.6); ok(P.ctl.stance === 1 && P.state === 'crouch' && P.position.y < 0.01, 'jump while prone: up to crouch (no hop)', P.state);
  P.touch.prone = true; run(P, 0.6); P.touch.crouch = true; run(P, 0.6); ok(P.ctl.stance === 1, 'crouch tap while prone: up one level');
  P.touch.crouch = true; run(P, 0.6); ok(P.ctl.stance === 0 && P.state === 'walk', 'crouch tap again: stand');
  const t = (c) => { for (const k of ['crouch', 'prone', 'jump']) P.touch[k] = false; P.touch[c] = true; run(P, 0.5); };
  t('prone'); t('crouch'); t('crouch'); ok(P.ctl.stance === 0, 'prone -> crouch -> stand with two crouch taps');
  P.teleport(new THREE.Vector3(0, 0, 0), 0); t('crouch'); P.teleport(new THREE.Vector3(0, 0, 0), 0); ok(P.ctl.stance === 0, 'a teleport stands you up'); }
// 9c. the phone hop (0.9 m) mantles a head-high ledge by pushing into it; the desktop jump (Space) is unchanged
{ const { P } = mk((C) => { flat(C); C.addSolid({ x: 0, z: -3, r: 1.0, top: 1.8 }); }); P.teleport(new THREE.Vector3(0, 0, 0), 0);
  hold(P, 'KeyW', true); run(P, 0.4); P.touch.jump = true; climb(P, 1.8, 3);
  ok(Math.abs(P.position.y - 1.8) < 0.01, 'hop + push mantles a head-high (1.8 m) ledge', P.position.y.toFixed(2)); }
{ const { P } = mk((C) => { flat(C); C.addSolid({ x: 0, z: -3, r: 1.0, top: 1.8 }); }); P.teleport(new THREE.Vector3(0, 0, 0), 0);
  climb(P, 1.8, 2); ok(P.position.y < 0.1, 'walking alone does not climb a head-high ledge (needs a hop)', P.position.y.toFixed(2)); }
{ const { P } = mk((C) => flat(C)); P.teleport(new THREE.Vector3(0, 0, 0), 0); let top = 0; P.jump(); run(P, 1.2, () => (top = Math.max(top, P.position.y)));
  ok(top > 1.1 && top < 1.3, 'desktop Space jump still ~1.2 m', top.toFixed(2)); }


// 10. fun.triggersOK: no portals while airborne, mantling, perched on the car or the log, or out of bounds
{ const { C, P } = mk((C) => { C.addGround(hubFloor); C.addCeiling(caveCeiling); });
  const carY = (hubFloor(SPOTS.car.x, SPOTS.car.z) ?? 0) + 1.5;
  const logY = (hubFloor(SPOTS.log.x, SPOTS.log.z) ?? 0) + 1.2 * 1.82;
  C.addSolid({ x: SPOTS.car.x, z: SPOTS.car.z, r: 1.05, top: carY, kind: 'car' });
  C.addSolid({ x: SPOTS.log.x, z: SPOTS.log.z, r: 1.2 * 1.05, top: logY, kind: 'log' });
  let realmNow = 'hub'; const move = initMove({ collision: C, player: P, spots: SPOTS, realm: () => realmNow });
  P.teleport(new THREE.Vector3(0, 4, 0), 0);
  ok(P.grounded && P.state === 'walk' && move.triggersOK(), 'triggersOK on the cave floor', P.state);
  P.jump(); run(P, 0.15);
  ok(P.state === 'airborne' && !move.triggersOK(), 'triggersOK false while airborne', P.state);
  run(P, 1.2);
  const perch = (x, y, z) => { P.teleport(new THREE.Vector3(x, y + 2, z), 0); P.position.y = y; P.grounded = true; P.ctl.updateHeight(1); P.ctl.updateState(); };
  perch(SPOTS.car.x, carY, SPOTS.car.z);
  ok(Math.abs(P.position.y - carY) < 0.05 && !move.triggersOK() && C.getSurfaceUnder(P.position.x, P.position.z, P.position.y, 0.8, P.ctl.body()).kind === 'body',
    'standing on the car roof does not fire a portal', `y=${P.position.y.toFixed(2)} state=${P.state} ok=${move.triggersOK()}`);
  perch(SPOTS.log.x, logY, SPOTS.log.z);
  ok(Math.abs(P.position.y - logY) < 0.05 && !move.triggersOK() && C.getSurfaceUnder(P.position.x, P.position.z, P.position.y, 0.8, P.ctl.body()).kind === 'body',
    "standing on the log's back does not fire a portal", `y=${P.position.y.toFixed(2)} state=${P.state} ok=${move.triggersOK()}`);
  P.teleport(new THREE.Vector3(0, 4, 0), 0);
  P.position.set(SPOTS.bounds.x1 + 2, 0, 0); P.grounded = true; P.ctl.setState('walk');
  ok(!move.triggersOK(), 'triggersOK false out of bounds');
  // other realms (gallery/story/woods at x,z in the hundreds) and the place below must keep their own triggers + E actions
  realmNow = 'encounters'; ok(move.triggersOK(), 'triggersOK true in another realm (outside the cave bounds)'); realmNow = 'hub';
  P.position.set(70, -128, -168); ok(move.triggersOK(), 'triggersOK true in the place below the gullet'); }

// 11. crawl / mantle room in the cave comes from caveSDF (not a 2.5D floor test)
{ const { C, P } = mk((C) => { C.addGround(hubFloor); C.addCeiling(caveCeiling); });
  P.teleport(new THREE.Vector3(-7.6, 3, 7.75), Math.PI / 2);
  hold(P, 'KeyW', true); let minH = 9; run(P, 2.5, () => (minH = Math.min(minH, P.height)));
  const ceil = caveCeiling(P.position.x, P.position.z, P.position.y, 3);
  ok(minH < 0.9 && ceil - P.position.y < 1.0 && caveSDF(P.position.x, P.position.y + 1.1, P.position.z) > -0.55,
    'walking into tight cave rock auto-crawls via caveSDF', `h=${minH.toFixed(2)} ceil=${ceil} pos=${P.position.x.toFixed(2)},${P.position.z.toFixed(2)}`); }

// --- the real cave
const C = new CollisionWorld(); C.addGround(hubFloor); C.addCeiling(caveCeiling);
{ let same = 0, n = 0; for (let x = -20; x < 24; x += 0.7) for (let z = -28; z < 30; z += 0.7) { n++; if (hubFloor(x, z) === caveFloor(x, z)) same++; } ok(same === n, 'plain floor lookups unchanged', `${same}/${n}`); }
{ let nCr = 0, nSq = 0, shell = 0; const b = { r: CAPSULE.walk.r, h: CAPSULE.crawl.h }, bs = { r: CAPSULE.squeeze.r, h: CAPSULE.crawl.h };
  for (let x = -22; x < 26; x += 0.5) for (let z = -30; z < 32; z += 0.5) {
    if (caveFloor(x, z) !== null) continue; const fr = floorRaw(x, z, 1.6); if (fr === null) continue;
    for (let y = fr + 0.5; y < fr + 4; y += 0.5) { const g = caveGround(x, z, y, b); if (g !== null && g > fr + 0.3) { shell++; break; } }
    if (caveGround(x, z, fr + 0.8, b) !== null) nCr++; else if (caveGround(x, z, fr + 0.8, bs) !== null) nSq++;
  }
  ok(nCr > 50 && nSq > 50 && shell > 5, 'new ground in the cave (0.5 m cells)', JSON.stringify({ crouchCrawl: nCr, squeezeOnly: nSq, rockTops: shell })); }
{ const P = new Player(cam, C, null); P.enabled = true; P.teleport(L.spawn.clone(), L.spawnYaw); hold(P, 'KeyW', true); run(P, 6); hold(P, 'KeyW', false);
  ok(P.position.z < 12 && P.grounded, 'spawn -> down the stairs into the hall', `z=${P.position.z.toFixed(1)} y=${P.position.y.toFixed(2)}`); }
{ const P = new Player(cam, C, null); P.enabled = true; let t = performance.now(); P.teleport(new THREE.Vector3(0, 0, 0), 0); hold(P, 'KeyW', true); let frames = 0; run(P, 8, () => { frames++; if (frames % 90 === 0) P.yaw += 1.3; }); const ms = (performance.now() - t) / frames;
  ok(ms < 0.5, 'per-frame movement cost in the cave (walking into walls)', ms.toFixed(3) + ' ms'); }
console.log(fails ? `${fails} FAILED` : 'all movement tests passed'); process.exit(fails ? 1 : 0);
