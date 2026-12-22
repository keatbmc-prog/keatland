import assert from 'node:assert/strict';
import { Object3D } from 'three';
import { GrabbableWorld } from '../src/fun/physics/grabbable.js';
import { createAssembly } from '../src/fun/physics/assembly.js';
import { createPropPersistence } from '../src/fun/physics/persist.js';

const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { value: {
  get length() { return storage.size; },
  key: i => [...storage.keys()][i],
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
} });
globalThis.addEventListener = () => {};
globalThis.document = new EventTarget();

function setup() {
  const world = new GrabbableWorld({ collision: {
    addDynamic() {}, refresh() {}, groundAt: () => 0, geometryFloor: () => null, obstacles: [],
    geometry: { resolve: (x, z) => ({ x, z }) },
  } });
  world.realm = 'hub';
  const persistence = createPropPersistence(world, new Set(['hub', 'gallery']));
  const assembly = createAssembly(world, persistence);
  const add = (id, x, z) => {
    const mesh = new Object3D();
    mesh.position.set(x, 0.05, z);
    const b = world.add(mesh, { id, realm: 'hub', persist: true, surface: 'wood', size: [0.1, 0.1, 0.1], mass: 1 });
    persistence.restore(b); assembly.register(b);
    return b;
  };
  const a = add('board-a', 0, 0);
  const b = add('board-b', 0.1, 0);
  const c = add('board-c', 0.1, 0.1);
  const d = add('board-d', 0, 0.1);
  assembly.restore();
  const join = (a, b) => {
    const seam = a.center.clone().lerp(b.center, 0.5);
    return assembly.attach({ a, b, atA: seam, atB: seam }, 'adhesive');
  };
  return { world, persistence, assembly, a, b, c, d, join };
}

const first = setup();
assert.equal(first.join(first.a, first.b), true);
assert.equal(first.join(first.b, first.c), true);
assert.equal(first.join(first.c, first.d), true);
assert.equal(first.join(first.d, first.a), true);
const root = first.a.assembly;
assert.equal(root.parts.length, 4);
assert.equal(root.mass, 4);
assert.equal(root.links.length, 4);
assert.equal(first.join(first.a, first.b), false);
assert.equal(first.world.grab(root), false);
first.world.strength = 3;
assert.equal(first.world.grab(root), true);
first.world.release(0);
for (let i = 0; i < 60; i++) first.world.step(1 / 60);
assert.equal(root.sleeping, true);
root.realm = 'gallery';
root.center.x += 100;
root.syncToObject();
assert.equal(first.persistence.save(), true);

const reloaded = setup();
const next = reloaded.a.assembly;
assert.equal(next.realm, 'gallery');
assert.equal(next.parts.length, 4);
assert.equal(reloaded.world.bodies.length, 5);
assert.ok(next.center.distanceTo(root.center) < 1e-8);
assert.equal(reloaded.a.opts.surface, 'wood');
assert.equal(reloaded.assembly.detach(next, next.links[0]), true);
assert.equal(next.parts.length, 4, 'a cycle stays together when one joint comes out');
assert.equal(reloaded.assembly.detach(next, next.links.find(j => j.a === 'board-b')), true);
assert.equal(reloaded.b.assembly, null);
assert.equal(reloaded.a.assembly.parts.length, 3);
assert.equal(first.assembly.detach(root, root.links[0]), false, 'a stale tab cannot change the new topology');
assert.equal(root.links.length, 4, 'failed writes leave the running assembly intact');
console.log('Assembly state: graph merges, cycles, separation, mass, strength, sleep, atomic restore and stale ownership passed.');
