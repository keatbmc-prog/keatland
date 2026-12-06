// Boundary escapes (src/fun/escape/), in node, against the real collision world, walker and Transitions:
// ordinary walking never gets out; pushing into each place does; and every way of being out (falling off,
// the timer, wandering off, 500 m away, below the world, a stuck state, NaN) ends standing on the cave floor.
//   node tools/test-fun-escape.mjs
import * as THREE from 'three';
globalThis.addEventListener ??= () => {}; globalThis.document ??= { addEventListener() {}, pointerLockElement: null };
const { CollisionWorld } = await import('../src/player/collision.js');
const { Player } = await import('../src/player/player.js');
const { Transitions } = await import('../src/transitions/transitions.js');
const { caveFloor } = await import('../src/world/cavern/plan.js');
const { hubFloor } = await import('../src/world/layout.js');
const { T } = await import('../src/fun/escape/logic.js');
const { MOVE } = await import('../src/fun/move/controller.js');
const { initEscape } = await import('../src/fun/escape/index.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const setup = () => {
  const collision = new CollisionWorld(); collision.addGround(hubFloor);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.08, 100), scene = new THREE.Scene();
  const player = new Player(camera, collision, null); player.enabled = true;
  const u = () => ({ value: 0 }), post = { uniforms: { uWarp: u(), uChroma: u(), uSwirl: u(), uFlash: u(), uFade: u() } };
  const transitions = new Transitions({ camera, player, post, audio: null });
  const esc = initEscape({ scene, camera, renderer: null, player, collision, transitions, post, audio: null, inCavern: () => true, entered: () => true });
  player.onTeleport = () => esc.onTeleport();
  const step = (dt = 1 / 30) => { if (!transitions.update(dt)) player.update(dt); esc.post(dt); };
  const run = (sec, until) => { for (let s = 0; s < sec; s += 1 / 30) { step(); if (until?.()) return true; } return false; };
  const put = (x, z, yaw) => player.teleport(new THREE.Vector3(x, 0, z), yaw, 0);
  return { collision, player, esc, transitions, post, run, put, S: esc.logic.S, base: collision.grounds.length };
};
const ESCAPES = setup().esc.logic.gaps;
const yawToward = (dx, dz) => Math.atan2(-dx, -dz); // forward = (-sin yaw, -cos yaw)
const onFloor = (p) => { const f = caveFloor(p.x, p.z); return f !== null && Math.abs(p.y - f) < 0.02; };

// 1. the places themselves
for (const e of ESCAPES) {
  if (e.kind !== 'squeeze') continue;
  ok(caveFloor(...e.mouth) !== null, `${e.id}: the mouth is walkable`);
  ok(caveFloor(e.mouth[0] + e.dir[0] * 0.8, e.mouth[1] + e.dir[1] * 0.8) === null && caveFloor(...e.crack) === null, `${e.id}: the gap itself is not (you are blocked there)`);
}
{ const W = setup(); ok(W.esc.safeSpots.length >= 3 && W.esc.safeSpots.every((p) => caveFloor(p.x, p.z) !== null), `safe spots validated (${W.esc.safeSpots.length})`); }

// 2. ordinary walking never gets out: a long random wander over the whole cavern, bumping into everything
{
  const W = setup(); let rng = 12345; const r = () => (rng = (rng * 16807) % 2147483647) / 2147483647;
  for (const leg of [1.5, 2.2]) {
    W.put(0, 25.2, 0); let escaped = 0;
    for (let k = 0; k < 1200; k++) { // ~ 30-45 minutes of aimless walking, legs of `leg` s, into every wall
      W.player.yaw = r() * Math.PI * 2; W.player.keys.clear(); W.player.keys.add(r() < 0.8 ? 'KeyW' : 'KeyA'); if (r() < 0.3) W.player.keys.add('ShiftLeft');
      W.run(leg, () => (W.esc.state === 'glitch')); if ((W.esc.state === 'glitch')) { escaped++; W.esc.logic.finish(); }
    }
    ok(escaped === 0, `random wander (${(1200 * leg / 60).toFixed(0)} min, ${leg} s legs): no escapes (${escaped})`);
  }
  // walking straight at each mouth and bumping it for a moment, then turning away
  for (const e of ESCAPES.filter((x) => x.kind === 'squeeze')) {
    W.put(e.mouth[0] - e.dir[0] * 3, e.mouth[1] - e.dir[1] * 3, yawToward(...e.dir)); W.player.keys.clear(); W.player.keys.add('KeyW');
    W.run(1.6); W.player.keys.clear(); W.run(1);
    ok(!(W.esc.state === 'glitch'), `${e.id}: walking into it and stopping (bump ~0.8 s) does not open it`);
  }
}
// 3. pushing into each gap does; then every recovery path
const cases = ['fall', 'timer', 'far', 'far500', 'below', 'stuck', 'nan', 'manual'];
for (const e of ESCAPES) for (const how of cases) {
  const W = setup();
  if (e.kind === 'squeeze') {
    W.put(e.mouth[0] - e.dir[0] * 2, e.mouth[1] - e.dir[1] * 2, yawToward(...e.dir)); W.player.keys.add('KeyW');
    const got = W.run(T.PRESS_TIME + 1.5, () => W.S.state === 'out');
    ok(got, `${e.id}: pushing into it gets you out (after ${W.S.total.toFixed(2)} s out-state, press ${T.PRESS_TIME} s)`);
  } else {
    W.put(e.mouth[0], e.mouth[1], 0); W.player.position.y += e.rise + 0.2; // whatever got you up there (a mantle, a stack)
    const got = W.run(1, () => W.S.state === 'out'); ok(got, `${e.id}: feet up in the shaft gets you out`);
  }
  ok(W.collision.grounds.length === W.base + 1 && W.esc.state === 'glitch' && !W.esc.triggersOK(), `${e.id}: void floor in, state glitch, portals inert`);
  const p = W.player.position; W.run(1); // land on the scrap of floor
  ok(Math.abs(p.y - W.S.slabY) < 0.02, `${e.id}: standing on the void floor (y ${p.y.toFixed(2)}, slab ${W.S.slabY.toFixed(2)})`);
  W.player.keys.clear();
  if (how === 'fall') { W.player.yaw = 0; W.player.keys.add('KeyW'); W.player.keys.add('ShiftLeft'); }
  if (how === 'far') { p.x += 40; }
  if (how === 'far500') { p.x += 500; }
  if (how === 'below') { p.y = -45; }
  if (how === 'stuck') { W.S.state = 'retrieve'; } // retrieving with no ride running: the hard limit must still end it
  if (how === 'nan') { p.x = NaN; }
  if (how === 'manual') { ok(W.esc.retrieve('manual') === true, 'retrieve() accepted'); }
  const back = W.run(T.HARD_LIMIT + T.RET + 3, () => W.S.state === 'idle' && !W.transitions.busy);
  ok(back, `${e.id} [${how}]: fetched back (why: ${W.S.why}, ${W.S.total.toFixed(1)} s)`);
  W.player.keys.clear(); W.run(0.5);
  ok(onFloor(p), `${e.id} [${how}]: on the cave floor afterwards at (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`);
  ok(W.collision.grounds.length === W.base, `${e.id} [${how}]: the void floor is gone`);
  W.player.keys.add('KeyW'); W.run(1.5); ok(onFloor(p) && !(W.esc.state === 'glitch'), `${e.id} [${how}]: can walk on normally`);
}
// 3b. with the movement lane (the real controller): pushing into a mouth turns you sideways ('squeeze') and opens it
// in ~SQUEEZE_TIME after that, well before the PRESS_TIME fallback; with squeezing disabled the 2.4 s push fallback still opens it
for (const e of ESCAPES.filter((x) => x.kind === 'squeeze')) {
  const W = setup(); W.put(e.mouth[0] - e.dir[0] * 2, e.mouth[1] - e.dir[1] * 2, yawToward(...e.dir)); W.player.keys.add('KeyW');
  let sawSqueeze = false, tOut = null, t0 = 0;
  for (let s = 0; s < T.PRESS_TIME + 2; s += 1 / 30) { t0 = s; W.run(1 / 30); if (W.player.state === 'squeeze') sawSqueeze = true; if (W.S.state === 'pop' || W.S.state === 'out') { tOut = s; break; } }
  ok(sawSqueeze && tOut !== null && tOut < T.PRESS_TIME + 1, `${e.id}: movement lane squeeze at the mouth opens it (state squeeze seen: ${sawSqueeze}, opened at ${tOut?.toFixed(2)} s)`);
}
{
  const keep = MOVE.pushSqueeze; MOVE.pushSqueeze = 1e9; // squeeze can't trigger: only the press fallback is left
  for (const e of ESCAPES.filter((x) => x.kind === 'squeeze')) {
    const W = setup(); W.put(e.mouth[0] - e.dir[0] * 2, e.mouth[1] - e.dir[1] * 2, yawToward(...e.dir)); W.player.keys.add('KeyW');
    let tOut = null; for (let s = 0; s < T.PRESS_TIME + 2.5; s += 1 / 30) { W.run(1 / 30); if (W.S.state === 'pop' || W.S.state === 'out') { tOut = s; break; } }
    ok(W.player.state !== 'squeeze' && tOut !== null && tOut >= T.PRESS_TIME - 0.3 && tOut < T.PRESS_TIME + 1.5, `${e.id}: push fallback (no squeeze) opens it at ~${T.PRESS_TIME} s (${tOut?.toFixed(2)} s)`);
  }
  MOVE.pushSqueeze = keep;
}
// 4. the timer alone, standing still, is bounded; and a portal/transition mid-escape just lets go
{
  const W = setup(); W.esc.force('crack'); W.run(0.6);
  const back = W.run(T.ROAM + T.RET + 2, () => W.S.state === 'idle' && !W.transitions.busy);
  ok(back && W.S.why === 'timer' && onFloor(W.player.position), `standing still outside: fetched by the timer within ${T.ROAM + T.RET + 2} s`);
  W.esc.force('slot'); W.run(0.6); W.put(-16, 13, 0); // a portal / the directory teleports you mid-escape
  ok(W.esc.state === 'in' && W.collision.grounds.length === W.base, 'someone else teleports you mid-escape: escape dropped cleanly');
  W.esc.force('crack'); W.run(0.6); W.esc.onRealm('gallery'); ok(W.esc.state === 'in', 'realm change mid-escape: dropped');
  ok(W.esc.retrieve() === false, 'retrieve() while in: harmless no-op');
}
console.log(fails ? `\n${fails} FAILED` : '\nall escape checks passed');
process.exit(fails ? 1 : 0);
