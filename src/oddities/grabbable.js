// A thin adapter between the oddities and the grabbable physics (3diddy's lane, src/fun/physics; contract in
// /workspace/keatland-missions/interfaces.md section 3). The dispenser only calls canSpawn() / spawn(kind, ...).
//
// With the physics world (`physics`, or a getter for it, resolved lazily because it is built just before this
// lane): the kind is registered once with physics.defineKind(name, { make, shape, mass, grabbable, standable })
// and every stool is physics.spawn(name, position, impulse). The physics owns the awake / total caps (24 / 64
// desktop, 10 / 32 phone, oldest sleeping body is despawned); on top of that the dispenser keeps a hard total
// of its own (8 desktop, 5 phone) and stays out of the last two awake slots, so a button can never starve what
// the visitor is carrying. At the limit canSpawn() is false and the button only rattles.
// Without physics (that lane not merged yet) a tiny fallback keeps the stools honest: they fall, land on the
// floor or on each other (so they stack), stay for the session, and can be stood on. Own cap, no grabbing.
import * as THREE from 'three';

export function createGrabbables({ scene, collision, ground, quality, physics = null }) {
  const phys = () => (typeof physics === 'function' ? physics() : physics);
  const live = phys, ready = () => { const p = live(); return p && typeof p.spawn === 'function' && typeof p.defineKind === 'function' ? p : null; };
  const cap = quality?.mobile ? 5 : 8, defined = new WeakMap(), mine = [];
  const awakeMax = quality?.mobile ? 10 : 24;
  const api = {
    cap,
    get backend() { return ready() ? 'physics' : 'fallback'; },
    get count() { return ready() ? prune().length : bodies.length; },
    canSpawn() {
      const p = ready();
      if (!p) return bodies.length < cap;
      const c = p.counts?.(); return prune().length < cap && (!c || c.awake < awakeMax - 2);
    },
    /** kind = { name, make(quality) -> Mesh, shape, mass }; position / velocity: Vector3 */
    spawn(kind, position, velocity, yaw = 0) {
      const p = ready();
      if (p) {
        if (!defined.get(p)?.has(kind.name)) { p.defineKind(kind.name, { make: () => kind.make(quality), shape: kind.shape, mass: kind.mass, grabbable: true, standable: true }); (defined.get(p) ?? defined.set(p, new Set()).get(p)).add(kind.name); }
        if (prune().length >= cap) return null;
        const imp = _imp.copy(velocity).multiplyScalar(kind.mass);
        const body = p.spawn(kind.name, position, imp); if (!body) return null;
        if (body.mesh) body.mesh.rotation.y = yaw;
        mine.push(body); return body;
      }
      if (bodies.length >= cap) return null;
      const obj = kind.make(quality); obj.position.copy(position); obj.rotation.set(0, yaw, 0); scene.add(obj);
      const b = { obj, v: new THREE.Vector3().copy(velocity), r: kind.shape.r, h: kind.shape.h, rest: false, spin: (Math.random() - 0.5) * 6, floor: null };
      bodies.push(b); return b;
    },
    update(dt) { if (!ready()) fall(dt); },
    bodies: null,
  };
  const _imp = new THREE.Vector3();
  const prune = () => { for (let i = mine.length - 1; i >= 0; i--) if (mine[i].removed || (mine[i].mesh && !mine[i].mesh.parent)) mine.splice(i, 1); return mine; };
  const bodies = api.bodies = [], G = 9.8;
  const supportAt = (b) => { // the highest thing under a body: the floor or another resting body's top
    let h = ground(b.obj.position.x, b.obj.position.z) ?? b.obj.position.y - 50;
    for (const o of bodies) {
      if (o === b || !o.rest) continue;
      const d = Math.hypot(o.obj.position.x - b.obj.position.x, o.obj.position.z - b.obj.position.z);
      if (d < (o.r + b.r) * 0.45) h = Math.max(h, o.obj.position.y + o.h);
    }
    return h;
  };
  function fall(dt) {
    for (const b of bodies) {
      if (b.rest) continue;
      b.v.y -= G * dt;
      const p = b.obj.position; p.addScaledVector(b.v, dt); b.obj.rotation.y += b.spin * dt;
      const s = supportAt(b);
      if (p.y <= s) {
        p.y = s; b.rest = true; b.v.set(0, 0, 0); b.onRest?.(b);
        const x = p.x, z = p.z, top = p.y + b.h, R = b.r * 1.25; // standable: a floor the size of the seat
        b.floor = collision.addGround((qx, qz) => ((qx - x) * (qx - x) + (qz - z) * (qz - z) < R * R ? top : null));
      }
    }
  }
  return api;
}
