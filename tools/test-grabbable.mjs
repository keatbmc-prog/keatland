// The grabbable API (src/physics/grabbable.js), headless in node, no browser: node tools/test-grabbable.mjs
// A flat floor 10 x 10 m (no floor beyond = rock), a fake player and camera.
import * as THREE from 'three';
import { CollisionWorld } from '../src/player/collision.js';
import { GrabbableWorld, makeGrabbable } from '../src/fun/physics/grabbable.js';

const res = {}; const ok = (n, c, d) => { res[n] = { ok: !!c, ...(d !== undefined ? { d } : {}) }; };
const world = (maxActive = 10) => {
  const collision = new CollisionWorld(); collision.addGround((x, z) => (Math.abs(x) < 5 && Math.abs(z) < 5 ? 0 : null));
  const camera = new THREE.PerspectiveCamera(70, 1.6, 0.05, 100); camera.rotation.order = 'YXZ';
  const player = { position: new THREE.Vector3(0, 0, 3), vel: new THREE.Vector3(), yaw: 0, pitch: 0, radius: 0.45, eye: 1.7, enabled: true };
  const aim = () => { camera.position.set(player.position.x, player.position.y + player.eye, player.position.z); camera.rotation.set(player.pitch, player.yaw, 0); camera.updateMatrixWorld(); };
  aim();
  const W = new GrabbableWorld({ collision, player, camera, maxActive });
  const run = (sec, dt = 1 / 60) => { for (let t = 0; t < sec; t += dt) { aim(); W.step(dt); } };
  return { W, collision, player, camera, run, aim };
};
const BODY = { r: 0.3, h: 0.9 }; // a moving body: solid tops are only offered to one (movement lane's collision)
const box = (x, y, z, s = [0.5, 0.5, 0.5]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...s)); m.position.set(x, y, z); m.updateMatrixWorld(); return m; };

{ // a drop lands, bounces a little, sleeps; one impact
  const { W, run } = world(); const b = makeGrabbable(W, box(0, 2, 0)); const ev = [];
  W.on('impact', (_, i) => ev.push(i.speed)); W.on('sleep', () => ev.push('sleep'));
  W.wake(b); run(2);
  ok('dropLands', Math.abs(b.bottom) < 0.01 && b.sleeping, [b.bottom, b.state]);
  ok('dropImpactEvent', ev.some((e) => typeof e === 'number' && e > 4) && ev.includes('sleep'), ev);
  ok('meshFollows', Math.abs(b.object.position.y - 0.25) < 0.01, b.object.position.y);
}
{ // stack: a box dropped over another rests on it; the floor under the stack is its top (standable)
  const { W, collision, run } = world(); const a = W.add(box(0, 0.25, 0)), b = W.add(box(0.1, 1.5, 0.05)); W.wake(b); run(2);
  ok('stacks', Math.abs(b.bottom - 0.5) < 0.01 && b.sleeping, b.bottom);
  ok('standOnTop', Math.abs(collision.groundAt(0, 0, 0.5, 0.7, BODY) - 1.0) < 0.01, collision.groundAt(0, 0, 0.5, 0.7, BODY));
  ok('surfaceAtBody', W.surfaceAt(0, 0, 1.0).body === b, W.surfaceAt(0, 0, 1.0)?.y);
  ok('stepLimit', collision.groundAt(0, 0, 0, 0.7) === 0.5 || collision.groundAt(0, 0, 0, 0.7) === 0, collision.groundAt(0, 0, 0, 0.7)); // from the floor you only reach the lower box
  // pull the bottom one out: the top one falls
  W.grab(a); ok('grabWakesAbove', b.state === 'awake', b.state);
  ok('heldNotGround', Math.abs(collision.groundAt(-2, -2, 0, 0.7)) < 1e-6);
}
{ // carry: the held body follows the view; let go while swinging = a throw
  const { W, player, run } = world(); const b = W.add(box(0, 0.25, 1.5));
  const ev = []; W.on('grab', () => ev.push('grab')); W.on('release', (_, i) => ev.push(['release', i.speed]));
  W.grab(b); run(0.5);
  ok('heldInFront', b.held && b.center.z < 2.2 && b.center.z > 0.8 && b.center.y > 0.8, b.center.toArray());
  player.yaw = 0.6; run(0.3); const x0 = b.center.x;
  ok('carryTurns', x0 < -0.3, x0); // turning left carries it left
  for (let i = 0; i < 6; i++) { player.yaw -= 0.08; run(1 / 60); } // a quick swing right
  W.release(); ok('throwHasSpeed', b.vel.length() > 2 && W.holding === null, b.vel.length());
  run(3); ok('thrownSettles', b.sleeping && Math.abs(b.bottom) < 0.01, [b.state, b.bottom]);
  ok('grabEvents', ev[0] === 'grab' && ev[1][0] === 'release', ev);
  ok('releaseZero', (() => { W.grab(b); run(0.2); W.release(0); return b.vel.length() < 1e-6; })());
}
{ // tall things topple when shoved hard, slide when shoved softly; once down, they are low enough to stand on
  const { W, collision, run } = world(); const m = W.add(box(0, 0.8, 0, [0.5, 1.6, 0.4]), { mass: 3, grab: false });
  W.shove(m, new THREE.Vector3(0.3, 0, 0), 0.5); run(1);
  ok('softShoveSlides', m.ext.y > 0.75 && m.center.x > 0.001, [m.ext.y, m.center.x]);
  const tipped = []; W.on('tip', () => tipped.push(1));
  W.shove(m, new THREE.Vector3(1, 0, 0), 6); run(2);
  ok('hardShoveTopples', tipped.length === 1 && m.ext.y < 0.3 && m.sleeping, [m.ext.y.toFixed(3), m.state]);
  ok('fallsTowardPush', m.center.x > 0.6, m.center.x);
  ok('toppledIsStandable', Math.abs(collision.groundAt(m.center.x, m.center.z, 0, 0.7, BODY) - m.top) < 0.01);
  ok('notGrabbable', W.grab(m) === false);
}
{ // overhang: a box mostly off the one under it slides off
  const { W, run } = world(); const a = W.add(box(0, 0.25, 0)); const b = W.add(box(0.36, 0.75, 0)); W.wake(b); run(3);
  ok('overhangSlidesOff', b.bottom < 0.05 && b.center.x > 0.45, [b.bottom, b.center.x]);
}
{ // rock: no floor = wall; a box shoved at it stays on the floor side
  const { W, run } = world(); const b = W.add(box(4.5, 0.25, 0)); W.shove(b, new THREE.Vector3(1, 0, 0), 10); run(3);
  ok('wallsHold', b.center.x < 5 && b.bottom > -0.01, b.center.toArray());
}
{ // the player walking into a tall box pushes it; running into a tall thin one knocks it over; a pebble gets kicked
  const { W, player, run } = world(); const b = W.add(box(0, 0.4, 2.3, [0.6, 0.8, 0.6]));
  const z0 = b.center.z; for (let i = 0; i < 60; i++) { player.vel.set(0, 0, -2); player.position.z = Math.max(player.position.z - 2 / 60, b.center.z + b.ext.z + 0.4); run(1 / 60); }
  ok('walkPushes', b.center.z < z0 - 0.3, [z0, b.center.z]);
  ok('isObstacle', W.obstacles().some((o) => o.body === b));
  const { W: W2, player: p2, run: run2 } = world(); const t = W2.add(box(0, 0.7, 2.4, [0.35, 1.4, 0.35])); p2.position.z = 2.4 + 0.175 + 0.5;
  p2.vel.set(0, 0, -6.5); run2(1 / 60); p2.vel.set(0, 0, 0); run2(2);
  ok('runKnocksOver', t.ext.y < 0.3, t.ext.y);
  const { W: W3, player: p3, run: run3 } = world(); const r = W3.add(box(0, 0.1, 2.4, [0.2, 0.2, 0.2])); p3.position.z = 2.4 + 0.1 + 0.5;
  p3.vel.set(0, 0, -3); run3(1 / 60); p3.vel.set(0, 0, 0); run3(2);
  ok('pebbleKicked', r.center.z < 2.0 && r.sleeping, r.center.z);
}
{ // the cap: never more than maxActive awake; all asleep afterwards (no idle simulation)
  const { W, run } = world(4); const B = []; for (let i = 0; i < 12; i++) B.push(W.add(box(-4 + (i % 4) * 2.5, 1 + Math.floor(i / 4), -3 + Math.floor(i / 4) * 2.5)));
  let peak = 0; for (const b of B) { W.wake(b); peak = Math.max(peak, W.active); }
  for (let i = 0; i < 120; i++) { run(1 / 60); peak = Math.max(peak, W.active); }
  ok('capHolds', peak <= 4, peak);
  ok('allOnFloorAsleep', B.every((b) => b.sleeping && Math.abs(b.bottom) < 0.01) && W.active === 0, B.map((b) => b.bottom.toFixed(2)).join(' '));
}
{ // pick: the ray finds the nearest body within reach
  const { W, camera, aim } = world(); const a = W.add(box(0, 1.6, 1.5)), b = W.add(box(0, 1.6, 0.5)); aim();
  const dir = camera.getWorldDirection(new THREE.Vector3());
  ok('pickNearest', W.pick(camera.position, dir, 2.4)?.body === a);
  ok('pickReach', W.pick(camera.position, dir, 1.0) === null);
  W.remove(a); ok('removed', W.pick(camera.position, dir, 3)?.body === b && !a.object.userData.body);
}
{ // interfaces.md names: defineKind / spawn / impulse / colliders / counts / total cap
  const { W, run } = world(); const grp = new THREE.Group(); W.spawnParent = grp; W.maxTotal = 3;
  W.defineKind('stool', { make: () => new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.45, 0.4)), mass: 1 });
  const s = W.spawn('stool', new THREE.Vector3(1, 1.5, 0), new THREE.Vector3(0, 0, 0.5)); run(3);
  ok('spawnLands', s.sleeping && Math.abs(s.bottom) < 0.01 && grp.children.length === 1, [s.state, s.bottom]);
  const col = W.colliders; ok('colliders', col.length === 1 && Math.abs(col[0].top - 0.45) < 0.01 && Math.abs(col[0].bottom) < 0.01 && col[0].r > 0.1, col[0]);
  ok('countsIdle', JSON.stringify(W.counts()) === '{"total":1,"awake":0,"sleeping":1}', W.counts());
  W.impulse(s, new THREE.Vector3(2, 0, 0)); ok('impulseWakes', W.counts().awake === 1); run(3);
  for (let i = 0; i < 4; i++) { W.spawn('stool', new THREE.Vector3(-3 + i * 0.1, 1 + i, -3)); run(2); }
  ok('totalCap', W.bodies.length <= 3 && grp.children.length === W.bodies.length, [W.bodies.length, grp.children.length]);
}
{ // default caps + a cheap step timing (node, not a phone measurement)
  const d = new GrabbableWorld({ collision: new CollisionWorld() });
  const m = new GrabbableWorld({ collision: new CollisionWorld(), quality: { mobile: true } });
  ok('capsDesktop', d.maxActive === 24 && d.maxTotal === 64, [d.maxActive, d.maxTotal]);
  ok('capsPhone', m.maxActive === 10 && m.maxTotal === 32, [m.maxActive, m.maxTotal]);
  const { W, run } = world();
  for (let i = 0; i < 8; i++) W.add(box(-3 + i, 1.2, 0));
  for (const b of W.bodies) W.wake(b);
  const t0 = performance.now(); for (let i = 0; i < 240; i++) W.step(1 / 60);
  const ms = (performance.now() - t0) / 240;
  ok('stepBudgetNode', ms < 2.0, +ms.toFixed(4)); // desktop node, not the phone 1 ms budget
}
{ // Yardhand (src/oddities/grabbable.js) contract: defineKind/spawn/counts, mesh alias, impulse is Δp (vel = imp/mass)
  const { W, run } = world(); const grp = new THREE.Group(); W.spawnParent = grp;
  W.defineKind('stool', { make: () => new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.45, 0.4)), mass: 2, grabbable: true, standable: true, shape: { type: 'box', hx: 0.2, hy: 0.225, hz: 0.2, r: 0.2, h: 0.45 } });
  const vel = new THREE.Vector3(0, 1, 2);
  const b = W.spawn('stool', new THREE.Vector3(0, 1.2, 0), vel.clone().multiplyScalar(2)); // adapter: impulse = velocity * mass
  ok('yardMeshAlias', b.mesh === b.object && b.obj === b.object && b.mesh.parent === grp && !b.removed, !!b.mesh);
  ok('yardShapeBox', Math.abs(b.half.y - 0.225) < 1e-6 && Math.abs(b.offset.y - 0.225) < 1e-6, [b.half.toArray(), b.offset.toArray()]);
  ok('yardImpulseIsMassTimesVel', Math.abs(b.vel.z - 2) < 1e-4 && Math.abs(b.vel.y - 1) < 1e-4, b.vel.toArray());
  ok('yardCounts', W.counts().total === 1 && W.counts().awake === 1, W.counts());
  run(3);
  ok('yardLandsStandable', b.rest && b.sleeping && Math.abs(b.bottom) < 0.02 && Math.abs(b.top - 0.45) < 0.02 && Math.abs(b.mesh.position.y) < 0.02, [b.bottom, b.top, b.mesh.position.y]);
  W.remove(b); ok('yardRemoved', b.removed === true && !b.mesh.parent, { removed: b.removed, parent: !!b.mesh.parent });
}
{ // the world's solids (the car, the altar, a stone): a dropped prop lands on the top, a thrown one bumps off the side (it used to fall through)
  const { W, collision, run } = world();
  collision.addObstacle({ x: 0, z: 0, r: 1.05, top: 1.5, kind: 'car' }); // the car roof
  const drop = W.add(box(0.3, 3.0, 0.2)); W.wake(drop); run(2.5);
  ok('solidDropRestsOnTop', Math.abs(drop.bottom - 1.5) < 0.03 && drop.sleeping, [drop.bottom, drop.state]);
  const side = W.add(box(3.2, 0.25, 0)); W.wake(side); side.vel.set(-6, 0.5, 0); run(1.5);
  const d = Math.hypot(side.center.x, side.center.z);
  ok('solidSideBumpsOff', d > 1.05 + 0.2 && side.vel.x > -0.5 && side.bottom < 1.0, [d, side.vel.x, side.bottom]);
  const hit = []; const w2 = world(); w2.collision.addObstacle({ x: 0, z: 0, r: 1.05, top: 1.5 }); const s2 = w2.W.add(box(1.5, 0.25, 0)); w2.W.on('impact', (_, i) => hit.push(i.speed)); w2.W.wake(s2); s2.vel.set(-8, 0, 0); w2.run(0.8);
  ok('solidImpactEvent', hit.some((v) => v > 2), hit);
  const tall = world(); tall.collision.addObstacle({ x: 0, z: 0, r: 0.55, top: 0.7, kind: 'altar' }); const t2 = tall.W.add(box(0.1, 2.0, 0)); tall.W.wake(t2); tall.run(2);
  ok('solidAltarHoldsAStool', Math.abs(t2.bottom - 0.7) < 0.03, t2.bottom);
}
{ // the whole car (bonnet, roof, boot circles): a prop dropped on the roof stays on the roof at any frame time (it used to be shoved off the side as it landed)
  for (const dt of [1 / 60, 1 / 30, 1 / 24, 1 / 20]) {
    const { W, collision } = world(); for (const [z, top] of [[0, 1.5], [1.5, 1.0], [-1.5, 1.0]]) collision.addObstacle({ x: 0, z, r: 1.05, top, kind: 'car' });
    const b = W.add(box(0.05, 3.5, -0.1, [0.4, 0.45, 0.4])); W.wake(b); for (let t = 0; t < 2; t += dt) W.step(dt);
    ok('carRoofHolds_dt' + Math.round(1 / dt), Math.abs(b.bottom - 1.5) < 0.03 && b.sleeping && Math.hypot(b.center.x - 0.05, b.center.z + 0.1) < 0.05, [b.bottom, b.center.x, b.center.z]);
  }
}
const fails = Object.entries(res).filter(([, r]) => !r.ok);
console.log(JSON.stringify(res, null, 1));
console.log(fails.length ? `FAIL ${fails.length}/${Object.keys(res).length}: ${fails.map(([n]) => n).join(', ')}` : `PASS ${Object.keys(res).length}/${Object.keys(res).length}`);
process.exit(fails.length ? 1 : 0);
