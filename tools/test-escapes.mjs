// Boundary escapes (src/world/cavern/escapeLogic.js + escapes.js), in node, against the real collision world
// and the real walker: ordinary walking never gets out; pushing into each place does; and every way of being
// out (falling off, the timer, wandering off, a broken state, NaN) ends with you standing on the cave floor.
//   node tools/test-escapes.mjs
import * as THREE from 'three';
globalThis.addEventListener ??= () => {}; globalThis.document ??= { addEventListener() {}, pointerLockElement: null };
const { CollisionWorld } = await import('../src/player/collision.js');
const { Player } = await import('../src/player/player.js');
const { caveFloor } = await import('../src/world/cavern/plan.js');
const { hubFloor } = await import('../src/world/layout.js');
const { ESCAPES, T, RETURN } = await import('../src/world/cavern/escapeLogic.js');
const { createEscapes } = await import('../src/world/cavern/escapes.js');

let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const setup = () => {
  const collision = new CollisionWorld(); collision.addGround(hubFloor);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.08, 100);
  const player = new Player(camera, collision, null); player.enabled = true;
  const esc = createEscapes({ scene: new THREE.Scene(), camera, player, collision, post: null, audio: null });
  let t = 0;
  const step = (dt = 1 / 30) => { t += dt; if (!esc.drive(dt, { realm: 'hub', busy: false })) player.update(dt); esc.after(dt, { realm: 'hub', busy: false, enabled: true, t }); };
  const run = (sec, until) => { for (let s = 0; s < sec; s += 1 / 30) { step(); if (until?.()) return true; } return false; };
  const put = (x, z, yaw) => player.teleport(new THREE.Vector3(x, 0, z), yaw, 0);
  return { collision, player, esc, run, put, S: esc.logic.S, base: collision.grounds.length };
};
const yawToward = (dx, dz) => Math.atan2(-dx, -dz); // forward = (-sin yaw, -cos yaw)
const onFloor = (p) => { const f = caveFloor(p.x, p.z); return f !== null && Math.abs(p.y - f) < 0.02; };

// 1. the places themselves
for (const e of ESCAPES) {
  if (e.kind !== 'squeeze') continue;
  ok(caveFloor(...e.mouth) !== null, `${e.id}: the mouth is walkable`);
  ok(caveFloor(e.mouth[0] + e.dir[0] * 0.8, e.mouth[1] + e.dir[1] * 0.8) === null && caveFloor(...e.crack) === null, `${e.id}: the gap itself is not (you are blocked there)`);
}
ok(caveFloor(RETURN.x, RETURN.z) !== null, 'the return point under the shaft is walkable');

// 2. ordinary walking never gets out: a long random wander over the whole cavern, bumping into everything
{
  const W = setup(); let rng = 12345; const r = () => (rng = (rng * 16807) % 2147483647) / 2147483647;
  for (const leg of [1.5, 2.2]) {
    W.put(0, 25.2, 0); let escaped = 0;
    for (let k = 0; k < 1200; k++) { // ~ 30-45 minutes of aimless walking, legs of `leg` s, into every wall
      W.player.yaw = r() * Math.PI * 2; W.player.keys.clear(); W.player.keys.add(r() < 0.8 ? 'KeyW' : 'KeyA'); if (r() < 0.3) W.player.keys.add('ShiftLeft');
      W.run(leg, () => W.esc.out); if (W.esc.out) { escaped++; W.esc.logic.finish(); }
    }
    ok(escaped === 0, `random wander (${(1200 * leg / 60).toFixed(0)} min, ${leg} s legs): no escapes (${escaped})`);
  }
  // walking straight at each mouth and bumping it for a moment, then turning away
  for (const e of ESCAPES.filter((x) => x.kind === 'squeeze')) {
    W.put(e.mouth[0] - e.dir[0] * 3, e.mouth[1] - e.dir[1] * 3, yawToward(...e.dir)); W.player.keys.clear(); W.player.keys.add('KeyW');
    W.run(1.6); W.player.keys.clear(); W.run(1);
    ok(!W.esc.out, `${e.id}: walking into it and stopping (bump ~0.8 s) does not open it`);
  }
}
// 3. pushing into each gap does; then every recovery path
const cases = ['fall', 'timer', 'far', 'stuck', 'nan'];
for (const e of ESCAPES) for (const how of cases) {
  const W = setup();
  if (e.kind === 'squeeze') {
    W.put(e.mouth[0] - e.dir[0] * 2, e.mouth[1] - e.dir[1] * 2, yawToward(...e.dir)); W.player.keys.add('KeyW');
    const got = W.run(T.PRESS_TIME + 1.5, () => W.S.state === 'out');
    ok(got, `${e.id}: pushing into it gets you out (after ${W.S.total.toFixed(2)} s out-state, press ${T.PRESS_TIME} s)`);
  } else {
    W.put(e.axis[0], e.axis[1], 0); W.player.position.y += e.rise + 0.2; // whatever got you up there (a mantle, a stack)
    const got = W.run(1, () => W.S.state === 'out'); ok(got, `${e.id}: feet up in the shaft gets you out`);
  }
  ok(W.collision.grounds.length === W.base + 1, `${e.id}: the void floor is in the collision world while out`);
  const p = W.player.position; W.run(1); // land on the scrap of floor
  ok(Math.abs(p.y - W.S.slabY) < 0.02, `${e.id}: standing on the void floor (y ${p.y.toFixed(2)}, slab ${W.S.slabY.toFixed(2)})`);
  W.player.keys.clear();
  if (how === 'fall') { W.player.yaw = 0; W.player.keys.add('KeyW'); W.player.keys.add('ShiftLeft'); }
  if (how === 'far') { p.x += 40; }
  if (how === 'stuck') { W.S.state = 'retrieve'; W.S.phase = 'bogus'; }
  if (how === 'nan') { p.x = NaN; }
  const back = W.run(T.HARD_LIMIT + 5, () => W.S.state === 'idle');
  ok(back, `${e.id} [${how}]: fetched back (why: ${W.S.why}, ${W.S.total.toFixed(1)} s)`);
  W.player.keys.clear(); W.run(0.5);
  ok(onFloor(p), `${e.id} [${how}]: on the cave floor afterwards at (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`);
  ok(W.collision.grounds.length === W.base, `${e.id} [${how}]: the void floor is gone`);
  W.player.keys.add('KeyW'); W.run(1.5); ok(onFloor(p) && !W.esc.out, `${e.id} [${how}]: can walk on normally`);
}
// 4. the timer alone, standing still, is bounded; and a portal/transition mid-escape just lets go
{
  const W = setup(); W.esc.force('crack'); W.run(0.6);
  const back = W.run(T.ROAM + 6, () => W.S.state === 'idle');
  ok(back && W.S.why === 'timer' && onFloor(W.player.position), `standing still outside: fetched by the timer within ${T.ROAM + 6} s`);
  W.esc.force('slot'); W.run(0.6); W.esc.drive(1 / 30, { realm: 'gallery', busy: true });
  ok(!W.esc.out && W.collision.grounds.length === W.base, 'a transition mid-escape: escape dropped cleanly');
}
console.log(fails ? `\n${fails} FAILED` : '\nall escape checks passed');
process.exit(fails ? 1 : 0);
