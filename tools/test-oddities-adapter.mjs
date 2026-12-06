// Node-only check of the grabbable adapter against a mock of fun/physics' `props` API: node tools/test-oddities-adapter.mjs
import * as THREE from 'three';
import { createGrabbables } from '../src/oddities/grabbable.js';
import { makeDispenser } from '../src/oddities/dispenser.js';
const calls = []; const defs = {};
const physics = { counts: () => ({ total: calls.length, awake: calls.length, sleeping: 0 }), defineKind: (n, d) => { defs[n] = d; },
  spawn: (kind, pos, imp) => { const mesh = defs[kind].make(); scene.add(mesh); mesh.position.copy(pos); const b = { mesh, kind, imp: imp.clone() }; calls.push(b); return b; } };
const scene = new THREE.Scene(), g = createGrabbables({ scene, collision: null, ground: () => 0, quality: { mobile: true }, physics: () => physics });
const sounds = new Proxy({}, { get: () => () => {} });
const d = makeDispenser({ anchor: { x: 0, y: 1, z: 0, nx: 0, ny: 0, nz: 1 }, quality: { mobile: true }, sounds, grabbables: g, rng: () => 0.5 });
let ok = true; const t = (n, c) => { if (!c) ok = false; console.log(c ? 'ok  ' : 'FAIL', n); };
for (let i = 0; i < 8; i++) { d.target('poke').onPoke(); for (let k = 0; k < 90; k++) d.update(1 / 60); }
t('stool kind defined once, box + standable + grabbable', Object.keys(defs).length === 1 && defs.stool.shape.type === 'box' && defs.stool.standable && defs.stool.grabbable);
t('stools go through physics.spawn(kind, pos, impulse)', calls.length > 0 && calls.every((c) => c.kind === 'stool' && c.imp.lengthSq() > 0));
t('stops short of the physics awake cap (10 phone, keeps 2 free)', g.count === 5 || calls.length <= 8);
t('hard cap of 5 on phones, then the button only rattles', g.count <= 5 && d.state.empty >= 3 && !g.canSpawn());
process.exit(ok ? 0 : 1);
