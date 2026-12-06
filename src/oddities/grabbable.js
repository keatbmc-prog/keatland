// A thin adapter between the oddities and the grabbable physics (3diddy's lane, mission section 02).
// The dispenser only ever calls spawn() / canSpawn(); everything else is the physics' business.
//
// When a physics world is passed in it is used as is. The contract assumed here (until the shared
// interfaces doc settles it) is:
//   physics.canSpawn?() -> boolean           (the global active-object cap)
//   physics.spawn(object3D, { position, velocity, yaw, shape: { kind: 'cylinder', r, h }, mass, tag }) -> handle | null
// A null handle means "no room": the dispenser just rattles, empty.
//
// Without one (main has no physics yet) a tiny fallback keeps the dispensed things honest: they fall,
// land on the floor or on top of each other (so they stack), stay where they land for the session, and
// can be stood on (each resting one adds a floor to the collision world). It has its own cap, and it does
// not do grabbing or carrying.
import * as THREE from 'three';

export function createGrabbables({ scene, collision, ground, quality, physics = null }) {
  if (physics?.spawn) {
    return {
      backend: 'physics',
      get count() { return physics.count ?? 0; },
      canSpawn: () => (physics.canSpawn ? !!physics.canSpawn() : true),
      spawn: (obj, opts) => physics.spawn(obj, opts) ?? null,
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
