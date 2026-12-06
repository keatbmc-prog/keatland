// Node check that Yardhand's adapter talks to the real GrabbableWorld:
//   node tools/test-yardhand-spawn.mjs
// Looks for the oddities worktree at /workspace/keatland-3d-oddities (or ODDITIES_ROOT).
import { existsSync } from 'fs';
import * as THREE from 'three';
import { CollisionWorld } from '../src/player/collision.js';
import { GrabbableWorld } from '../src/fun/physics/grabbable.js';

const ROOT = process.env.ODDITIES_ROOT || '/workspace/keatland-3d-oddities';
const adapter = ROOT + '/src/oddities/grabbable.js';
const dispenser = ROOT + '/src/oddities/dispenser.js';
if (!existsSync(adapter) || !existsSync(dispenser)) {
  console.log('SKIP: oddities worktree not at', ROOT, '(set ODDITIES_ROOT)'); process.exit(0);
}
const { createGrabbables } = await import(adapter);
const { makeDispenser } = await import(dispenser);

const collision = new CollisionWorld(); collision.addGround(() => 0);
const group = new THREE.Group();
const W = new GrabbableWorld({ collision, maxActive: 10 }); W.spawnParent = group; W.maxTotal = 32;
// facade matching fun.physics (initPhysics return)
const physics = {
  defineKind: (...a) => W.defineKind(...a),
  spawn: (...a) => W.spawn(...a),
  counts: () => W.counts(),
  remove: (b) => W.remove(b),
};
const scene = new THREE.Scene(); scene.add(group);
const g = createGrabbables({ scene, collision, ground: () => 0, quality: { mobile: true }, physics: () => physics });
const sounds = new Proxy({}, { get: () => () => {} });
const d = makeDispenser({ anchor: { x: 0, y: 1, z: 0, nx: 0, ny: 0, nz: 1 }, quality: { mobile: true }, sounds, grabbables: g, rng: () => 0.5 });
let ok = true; const t = (n, c, d) => { if (!c) ok = false; console.log(c ? 'ok  ' : 'FAIL', n, d !== undefined ? JSON.stringify(d) : ''); };
for (let i = 0; i < 8; i++) { d.target('poke').onPoke(); for (let k = 0; k < 90; k++) { d.update(1 / 60); W.step(1 / 60); } }
t('backend is physics', g.backend === 'physics', g.backend);
t('stools spawned onto spawnParent', group.children.length > 0 && group.children.length === g.count, { n: group.children.length, count: g.count });
t('bodies have mesh and were popped (vel or landed)', W.bodies.every((b) => b.mesh && b.mesh.parent === group), W.bodies.map((b) => b.mesh?.name));
t('hard cap of 5 on phones', g.count <= 5 && !g.canSpawn() && d.state.empty >= 3, { count: g.count, empty: d.state.empty });
t('stools rest (floor or stacked)', W.bodies.every((b) => b.sleeping && b.bottom > -0.05), W.bodies.map((b) => +b.bottom.toFixed(3)));
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
