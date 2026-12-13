import assert from 'node:assert/strict';
import { BoxGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Vector3 } from 'three';
import { GrabbableWorld } from '../src/fun/physics/grabbable.js';
import { createDoinking, throwSpeed } from '../src/fun/physics/doinking.js';
import { createPropPersistence } from '../src/fun/physics/persist.js';
import { createBackpack } from '../src/fun/physics/backpack.js';
import { contactPoint } from '../src/fun/physics/contact.js';
import { CollisionWorld } from '../src/player/collision.js';
import { buildHubCast } from '../src/characters/hubCast.js';
import { contactEffects } from '../src/fun/physics/contactEffects.js';

const data = new Map();
globalThis.addEventListener = () => {};
globalThis.document = { addEventListener() {} };
Object.defineProperty(globalThis, 'localStorage', { value: {
  get length() { return data.size; }, key: (i) => [...data.keys()][i],
  getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value),
} });

function makeWorld() {
  const collision = new CollisionWorld();
  collision.addGround(() => 0);
  const camera = new PerspectiveCamera();
  camera.position.y = 1.6;
  const player = { position: new Vector3(), yaw: 0, height: 1.7, radius: .28, vel: new Vector3(), enabled: true,
    jolts: [], jolt(direction, amount) { this.jolts.push({ normal: direction.clone(), amount }); } };
  const world = new GrabbableWorld({ collision, camera, player });
  world.realm = 'hub';
  const actions = world.doinking = createDoinking(world);
  const persistence = createPropPersistence(world, new Set(['hub', 'gallery']));
  const hits = [];
  world.on('impact', (body, info) => hits.push({ id: body.id, source: info.source?.id, speed: info.speed, changed: info.changed }));
  const body = (id, size, pos, opts = {}) => {
    const mesh = new Mesh(new BoxGeometry(...size, 3, 3, 3), new MeshStandardMaterial());
    mesh.position.set(...pos);
    const b = world.add(mesh, { id, standable: false, ...opts });
    if (opts.persist) persistence.restore(b);
    return b;
  };
  const run = (seconds) => { for (let t = 0; t < seconds; t += 1 / 90) { world.step(1 / 90); actions.update(1 / 90); } };
  return { body, actions, run, world, hits, camera, player, persistence };
}

function reach(wide, facing) {
  const x = makeWorld();
  const prop = x.body('wielded', [wide, .12, .17], [0, 1.2, -1], { mass: 1.2, surface: 'wood' });
  prop.object.rotation.y = facing; prop.syncFromObject();
  x.body('target', [.4, .45, .4], [0, 1.2, -3.4], { surface: 'metal' });
  x.world.grab(prop);
  x.run(.3);
  assert.ok(x.actions.swing('thrust'));
  x.run(.9);
  return x.hits.some((h) => h.id === 'target' && h.source === 'wielded');
}
assert.equal(reach(1.75, Math.PI / 2), true);
assert.equal(reach(1.75, 0), false);
assert.equal(reach(.25, 0), false);

{
  const x = makeWorld();
  const plank = x.body('plank', [1.7, .11, .22], [0, 1.2, -1], { surface: 'wood' });
  const target = x.body('off-axis', [.35, .5, .35], [.87, 1.22, -2.1], { surface: 'wood' });
  x.world.grab(plank); x.run(.26);
  assert.ok(x.actions.swing());
  x.run(.7);
  assert.ok(x.hits.some((h) => h.id === target.id && h.source === plank.id));
}

{
  const x = makeWorld();
  const log = x.body('log', [.4, .4, .4], [0, .5, 0], { mass: 4, surface: 'wood' });
  const first = x.body('first', [.3, .3, .3], [0, .5, -2.1], { mass: .8, surface: 'wood' });
  x.body('second', [.3, .3, .3], [0, .48, -3.1], { mass: .45, surface: 'plastic' });
  x.world.wake(log); log.vel.set(0, 0, -17);
  x.run(.6);
  assert.ok(x.hits.some((h) => h.id === 'first' && h.source === 'log'));
  assert.ok(x.hits.some((h) => h.id === 'second' && (h.source === first.id || h.source === log.id)));
}

{
  const x = makeWorld();
  const sign = x.body('sign', [.65, 1.1, .07], [0, 1.15, -2], { surface: 'wood', fixture: 'pendulum', grab: false });
  const stone = x.body('ball', [.25, .25, .25], [0, 1.15, -1], { surface: 'stone', mass: 1.4 });
  x.world.wake(stone); stone.vel.z = -11;
  x.run(.25);
  assert.ok(sign.object.quaternion.angleTo(sign.home.q) > .1);
  x.run(7);
  assert.ok(sign.object.quaternion.angleTo(sign.home.q) < .02);
}

{
  const x = makeWorld();
  const rock = x.body('rebound', [.26, .26, .26], [0, 1, -.8], { mass: 2, surface: 'stone' });
  x.world.wake(rock); rock.vel.z = 8;
  x.run(.25);
  assert.ok(x.player.jolts.some((j) => j.normal.z > .9 && j.amount > .4));
  x.world.collision.addWall({ x1: -2, z1: -2, x2: 2, z2: -2, r: .08 });
  rock.center.set(0, 1, -1.4); rock.vel.set(0, 0, -20);
  x.run(.065);
  assert.ok(rock.vel.z > 0 && rock.center.z > -2);
}

{
  const x = makeWorld();
  const jar = x.body('ceramic', [.23, .45, .23], [0, 1, -1], { persist: true, mass: .8, surface: 'ceramic' });
  const original = jar.object.geometry.attributes.position.array.slice();
  x.world.emit('impact', jar, { speed: 1.4 });
  assert.equal(jar.condition ?? 0, 0);
  x.world.emit('impact', jar, { speed: 7 });
  assert.equal(jar.condition, 1);
  const wear = jar.object.geometry.attributes.position.array.slice();
  assert.notDeepEqual(wear, original);
  const backpack = createBackpack({ world: x.world, player: x.player, persistence: x.persistence, canUse: () => true, buildScenery() {}, resetInput() {}, setGrip() {} });
  assert.ok(x.world.grab(jar)); assert.equal(backpack.stow(), '');
  x.world.realm = 'gallery';
  assert.equal(backpack.take(jar), '');
  assert.equal(x.world.holding, jar);
  const reload = makeWorld();
  const restored = reload.body('ceramic', [.23, .45, .23], [0, .25, 0], { persist: true, mass: .8, surface: 'ceramic' });
  assert.equal(restored.condition, 1);
  assert.equal(restored.realm, 'gallery');
  assert.deepEqual(restored.object.geometry.attributes.position.array, wear);
}

{
  const x = makeWorld();
  const stone = x.body('throwable', [.2, .2, .2], [0, 1, -1], { mass: .5, surface: 'stone' });
  assert.ok(x.world.grab(stone));
  assert.ok(x.actions.startCharge());
  x.actions.update(3.0);
  assert.equal(x.actions.progress(), 1);
  assert.equal(x.world.holding, stone);
  x.camera.rotation.y = Math.PI / 2;
  assert.ok(x.actions.finishCharge());
  assert.ok(stone.vel.x < -14 && Math.abs(stone.vel.z) < .01);
  assert.ok(throwSpeed(.5, 0, 1) > 2 * throwSpeed(9, 0, 1));
  assert.ok(throwSpeed(1, 40, .6) > throwSpeed(1, 0, .6));
  assert.ok(throwSpeed(1, 0, 0) < throwSpeed(1, 0, .5));
}
{
  const cast = buildHubCast(new Scene(), () => 0);
  const person = cast.residents[0];
  cast.disturb(person.rig.root.position.clone().add(new Vector3(.5, 0, 0)), 11);
  assert.equal(person.reaction.move, 'crouch');
  for (let n = 0; n < 60; n++) cast.update(.03);
  assert.equal(person.reaction, null);
}
{
  const x = makeWorld(), scene = new Scene(), sounds = [];
  const effects = contactEffects({
    scene, world: x.world, camera: x.camera, quality: { mobile: true },
    audio: { propContact(material) { sounds.push(material); } },
  });
  const metal = x.body('tin', [.4, .4, .4], [0, .2, -1], { surface: 'metal' });
  const wood = x.body('board', [.4, .4, .4], [.6, .2, -1], { surface: 'wood' });
  x.world.emit('impact', metal, { speed: 7, surface: 'stone' });
  x.world.emit('impact', wood, { speed: 3.5 });
  effects.update(.03);
  assert.deepEqual(sounds, ['metal', 'wood']);
  assert.ok(scene.children[0].geometry.drawRange.count > 0 && scene.children[0].geometry.drawRange.count <= 32);
  for (let n = 0; n < 50; n++) effects.update(.022);
  assert.equal(scene.children[0].geometry.drawRange.count, 0);
}
console.log('Doinking physics passed: oriented thrust, side swing, chain impulse, sign swing, ricochet, recoil, throw charge, reactions and packed wear');
