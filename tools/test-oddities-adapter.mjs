// Node-only check of the grabbable adapter against a mock of fun/physics' `props` API: node tools/test-oddities-adapter.mjs
import * as THREE from 'three';
import { createGrabbables } from '../src/oddities/grabbable.js';
import { makeDispenser } from '../src/oddities/dispenser.js';
const calls = []; const physics = { add: (m, o) => { const b = { mesh: m, o, vel: new THREE.Vector3() }; calls.push(b); return b; }, wake: (b) => { b.woke = true; } };
const scene = new THREE.Scene(), g = createGrabbables({ scene, collision: null, ground: () => 0, quality: { mobile: true }, physics });
const sounds = new Proxy({}, { get: () => () => {} });
const d = makeDispenser({ anchor: { x: 0, y: 1, z: 0, nx: 0, ny: 0, nz: 1 }, quality: { mobile: true }, sounds, grabbables: g, rng: () => 0.5 });
let ok = true; const t = (n, c) => { if (!c) ok = false; console.log(c ? 'ok  ' : 'FAIL', n); };
for (let i = 0; i < 8; i++) { d.target('poke').onPoke(); for (let k = 0; k < 90; k++) d.update(1 / 60); }
t('stools go through props.add with ids / wake / vel', calls.length === 5 && calls.every((c) => c.woke && c.o.id.startsWith('yard:stool-') && c.o.standable && c.vel.lengthSq() > 0));
t('hard cap of 5 on phones, then empty rattle', g.count === 5 && d.state.empty >= 3 && !g.canSpawn());
t('meshes live in the oddities group', calls.every((c) => c.mesh.parent === scene));
process.exit(ok ? 0 : 1);
