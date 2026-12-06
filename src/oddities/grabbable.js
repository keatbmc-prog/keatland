// A thin adapter between the oddities and the grabbable physics (3diddy's lane, mission section 02;
// API: /workspace/keatland-missions/grabbable-api.md, branch fun/physics). The dispenser only ever calls
// canSpawn() / spawn(); everything else is the physics' business.
//
// With the physics world (`props`, passed as `physics`): each stool is `props.add(mesh, { id, mass, grab,
// standable })`, then `props.wake(body)` and a little `body.vel` pop out of the slot. The physics owns the
// awake-body cap (props.maxActive, settles the oldest); on top of that the dispenser keeps a hard total of
// its own (8 desktop, 5 phone): at that many, canSpawn() is false and the button only rattles.
// Without it (main has no physics yet) a tiny fallback keeps the stools honest: they fall, land on the
// floor or on each other (so they stack), stay for the session, and can be stood on. Own cap, no grabbing.
import * as THREE from 'three';

export function createGrabbables({ scene, collision, ground, quality, physics = null }) {
  if (physics?.add) {
    const cap = quality?.mobile ? 5 : 8, bodies = []; let n = 0;
    return {
      backend: 'physics', cap, bodies,
      get count() { return bodies.length; },
      canSpawn: () => bodies.length < cap,
      spawn(obj, { position, velocity, mass = 1 } = {}) {
        if (bodies.length >= cap) return null;
        obj.position.copy(position); scene.add(obj); obj.updateMatrixWorld(true);
        const body = physics.add(obj, { id: 'yard:stool-' + n++, mass, grab: true, standable: true });
        if (!body) { scene.remove(obj); return null; }
        physics.wake?.(body); if (velocity && body.vel) body.vel.copy(velocity);
        bodies.push(body); return body;
      },
      update() {},
    };
  }
  const cap = quality?.mobile ? 4 : 8, bodies = [];
  const G = 9.8;
  const supportAt = (b) => { // the highest thing under a body: the floor or another resting body's top
    let h = ground(b.obj.position.x, b.obj.position.z) ?? b.obj.position.y - 50;
    for (const o of bodies) {
      if (o === b || !o.rest) continue;
      const d = Math.hypot(o.obj.position.x - b.obj.position.x, o.obj.position.z - b.obj.position.z);
      if (d < (o.r + b.r) * 0.45) h = Math.max(h, o.obj.position.y + o.h);
    }
    return h;
  };
  return {
    backend: 'fallback', cap,
    get count() { return bodies.length; },
    bodies,
    canSpawn: () => bodies.length < cap,
    spawn(obj, { position, velocity, yaw = 0, shape = { r: 0.2, h: 0.45 } } = {}) {
      if (bodies.length >= cap) return null;
      obj.position.copy(position); obj.rotation.set(0, yaw, 0); scene.add(obj);
      const b = { obj, v: new THREE.Vector3().copy(velocity ?? new THREE.Vector3()), r: shape.r, h: shape.h, rest: false, spin: (Math.random() - 0.5) * 6, floor: null };
      bodies.push(b);
      return b;
    },
    update(dt) {
      for (const b of bodies) {
        if (b.rest) continue;
        b.v.y -= G * dt;
        const p = b.obj.position; p.addScaledVector(b.v, dt); b.obj.rotation.y += b.spin * dt;
        const s = supportAt(b);
        if (p.y <= s) {
          p.y = s; b.rest = true; b.v.set(0, 0, 0); b.onRest?.(b);
          // you can stand on it (a floor the size of the seat; small steps up are climbed automatically)
          const x = p.x, z = p.z, top = p.y + b.h, R = b.r * 1.25;
          b.floor = collision.addGround((qx, qz) => ((qx - x) * (qx - x) + (qz - z) * (qz - z) < R * R ? top : null));
        }
      }
    },
  };
}
