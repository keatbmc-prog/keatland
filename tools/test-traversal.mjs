import assert from 'node:assert/strict';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three';
import { CollisionWorld } from '../src/player/collision.js';
import { Player } from '../src/player/player.js';
import { GrabbableWorld } from '../src/fun/physics/grabbable.js';
import { createPropPersistence } from '../src/fun/physics/persist.js';

const storage = new Map();
globalThis.addEventListener = () => {};
globalThis.document = { addEventListener() {} };
globalThis.localStorage = {
  get length() { return storage.size; },
  key: i => [...storage.keys()][i],
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
};

const material = new MeshStandardMaterial();
const box = (w, h, d, x, y, z) => {
  const mesh = new Mesh(new BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  return mesh;
};
const setup = () => {
  const collision = new CollisionWorld();
  collision.addGround(() => 0);
  collision.setRealm('hub');
  const camera = new PerspectiveCamera();
  const player = new Player(camera, collision, null);
  player.enabled = true;
  const world = new GrabbableWorld({ collision, camera, player });
  world.realm = 'hub';
  const step = () => { world.step(1 / 60); player.update(1 / 60); };
  return { collision, player, world, step };
};
function climb({ player, step }, y, touch = false) {
  if (touch) player.touch.mv.set(0, -1);
  else player.keys.add('KeyW');
  let reached = false;
  for (let i = 0; i < 340; i++) {
    step();
    if (player.grounded && !player.ctl.mantle && player.position.y >= y - 0.01) {
      reached = true;
      break;
    }
  }
  player.keys.clear();
  player.touch.mv.set(0, 0);
  player.vel.set(0, 0, 0);
  return reached;
}

{
  const scene = new Group();
  // Two feet and a wide, thin top. Its open centre remains crawlable from below.
  scene.add(box(2.2, 0.08, 1.3, 0, 1.02, -3));
  for (const x of [-1, 1]) scene.add(box(0.2, 1, 1.2, x, 0.5, -3));
  const { collision, player, step } = setup();
  collision.addGeometry(scene, 'hub');
  assert.equal(collision.geometryFloor(0, -3, 0, 2).toFixed(2), '1.06');
  assert(collision.probe(new Vector3(0, 1.02, -1), new Vector3(0, 0, -1), 2));
  assert.equal(collision.clearanceAbove(0, 0, -3).toFixed(2), '0.98');
  assert(climb({ player, step }, 1.06), 'mantle onto previously unregistered geometry');
  collision.setRealm('gallery');
  assert.equal(collision.geometryFloor(0, -3, 0, 2), null);
}

{
  const sim = setup(), scene = new Group();
  for (let i = 1; i <= 11; i++) scene.add(box(0.55, 0.04, 0.04, 0, 0.32 * i, -2));
  scene.add(box(2, 0.15, 2, 0, 3.65, -3));
  sim.collision.addGeometry(scene, 'hub');
  assert(climb(sim, 3.725), 'existing forward input climbs narrow repeated rungs onto a roof');
}

{
  const sim = setup(), { world, player, step } = sim;
  const stools = Array.from({ length: 3 }, (_, i) => world.add(box(0.4, 0.44, 0.4, 0, 0.22 + 0.44 * i, -2), {
    id: 'stool:' + i, persist: true, place: true,
  }));
  for (const b of stools) world.wake(b);
  for (let i = 0; i < 70; i++) step();
  assert(climb(sim, 1.32, true), 'touch movement climbs stacked stools');
  assert(stools.every(b => b.sleeping));
  const b = stools[0];
  b.object.position.y += 1.5;
  b.object.rotation.set(0.33, Math.PI / 4, 0.18);
  b.syncFromObject();
  const persistence = createPropPersistence(world, new Set(['hub', 'gallery']));
  persistence.restore(b);
  assert(world.toggleAnchor(b));
  const original = b.object.position.toArray(), rotation = b.object.quaternion.toArray();
  world.impulse(b, new Vector3(4, 2, -1));
  world.shove(b, new Vector3(1, 0, 0), 20);
  for (let i = 0; i < 60; i++) step();
  assert.deepEqual(b.object.position.toArray(), original);
  assert.deepEqual(b.object.quaternion.toArray(), rotation);

  const fresh = setup();
  const restored = fresh.world.add(box(0.4, 0.44, 0.4, 0, 0, 0), b.opts);
  createPropPersistence(fresh.world, new Set(['hub', 'gallery'])).restore(restored);
  assert(restored.anchored);
  assert.deepEqual(restored.object.position.toArray(), original);
  assert(restored.object.quaternion.toArray().every((v, i) => Math.abs(v - rotation[i]) < 1e-8));
  assert(fresh.world.toggleAnchor(restored));
  for (let i = 0; i < 60; i++) fresh.step();
  assert(restored.center.y < original[1] - 1);
}

{
  const { player, world, step } = setup();
  const deck = world.add(box(1.2, 0.5, 1.2, 0, 0.25, 0));
  player.position.y = deck.top;
  step();
  assert.equal(player.support?.mover.body, deck);
  world.impulse(deck, new Vector3(4, 0, 0));
  for (let i = 0; i < 20; i++) step();
  assert(deck.center.x > 0.2);
  assert(Math.abs(player.position.x - deck.center.x) < 0.001);
  player.jump();
  step();
  assert(!player.grounded && !player.support);
}

{
  const { world } = setup();
  const held = world.add(box(0.5, 0.5, 0.5, 0, 1.7, -1), { place: true, persist: true });
  world.camera.position.y = 1.7;
  assert(world.grab(held));
  held.vel.set(2, 1, -3);
  world.placeHeld(2.4, 1);
  assert.deepEqual(held.vel.toArray(), [2, 1, -3], 'release into open air preserves the carried momentum');
}

{
  const { player, collision, world, step } = setup();
  collision.grounds = [x => x < -0.4 ? 0 : null];
  player.teleport(new Vector3(-1, 0, 0));
  const ledge = world.add(box(1.2, 0.4, 1.2, -0.15, 0.2, 0));
  player.position.set(0, ledge.top, 0);
  step();
  assert(player.support?.mover.body === ledge);
  world.remove(ledge);
  for (let i = 0; i < 90; i++) step();
  assert(player.grounded && player.position.x < -0.4, 'a lost support over the void recovers at the last floor');
}

{
  const { world, step } = setup();
  const base = world.add(box(1.2, 0.3, 1.2, 0, 1.5, -2), { persist: true });
  assert(world.toggleAnchor(base));
  const load = world.add(box(0.45, 0.5, 0.45, 0, 3.1, -2));
  world.wake(load);
  for (let i = 0; i < 120; i++) step();
  assert(load.sleeping && Math.abs(load.bottom - base.top) < 0.01, 'a floating anchor supports a loose object');
  world.toggleAnchor(base);
  for (let i = 0; i < 180; i++) step();
  assert(load.sleeping && load.bottom < 0.5, 'release wakes the load and gravity settles the stack');
}

console.log('Traversal passed: mesh mantle, headroom, touch stack, anchor reload and release, moving platform and jump-off');
