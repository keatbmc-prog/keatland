// A thin adapter between the oddities and the grabbable physics (3diddy's lane, src/fun/physics; contract in
// /workspace/keatland-missions/interfaces.md section 3). The dispenser only calls canSpawn() / spawn(kind, ...).
//
// With the physics world (`physics`, or a getter for it, resolved lazily because it is built just before this
// lane): the kind is registered once with physics.defineKind(name, { make, shape, mass, grabbable, standable })
// and every stool is physics.spawn(name, position, impulse). The physics owns the awake / total caps (24 / 64
// desktop, 10 / 32 phone, oldest sleeping body is despawned); on top of that the dispenser keeps a hard total
// of its own (8 desktop, 5 phone) and stays out of the last two awake slots, so a button can never starve what
// the visitor is carrying. At the limit canSpawn() is false and the button only rattles.
// Without the physics lane there is nothing to drop: canSpawn() is false and the button only rattles (the old
// stand-alone fallback ground was removed in integration: real physics covers fall, land, stack, stand-on).
import * as THREE from 'three';

export function createGrabbables({ scene, collision, ground, quality, physics = null }) {
  const phys = () => (typeof physics === 'function' ? physics() : physics);
  const live = phys, ready = () => { const p = live(); return p && typeof p.spawn === 'function' && typeof p.defineKind === 'function' ? p : null; };
  const cap = quality?.mobile ? 5 : 8, defined = new WeakMap(), mine = [];
  const awakeMax = quality?.mobile ? 10 : 24;
  const api = {
    cap,
    get backend() { return ready() ? 'physics' : 'none'; },
    get count() { return ready() ? prune().length : 0; },
    canSpawn() {
      const p = ready();
      if (!p) return false;
      const c = p.counts?.(); return prune().length < cap && (!c || c.awake < awakeMax - 2);
    },
    /** kind = { name, make(quality) -> Mesh, shape, mass }; position / velocity: Vector3 */
    spawn(kind, position, velocity, yaw = 0) {
      const p = ready();
      if (p) {
        if (!defined.get(p)?.has(kind.name)) { p.defineKind(kind.name, { make: () => kind.make(quality), shape: kind.shape, mass: kind.mass, grabbable: true, standable: true }); (defined.get(p) ?? defined.set(p, new Set()).get(p)).add(kind.name); }
        if (prune().length >= cap) return null;
        const imp = _imp.copy(velocity).multiplyScalar(kind.mass);
        // the dispenser mouth sits in the curl of the wall where the physics' floor (rock walls must be a body-width clear)
        // does not exist yet: slide the drop point out along the throw (into the room) until it is over real floor (else it would fall forever)
        _pos.copy(position);
        if (collision && collision.groundAt(_pos.x, _pos.z, _pos.y, 5) === null) {
          const hx = velocity.x, hz = velocity.z, hl = Math.hypot(hx, hz) || 1;
          for (let s = 0.05; s <= 1.5; s += 0.05) { const x = position.x + hx / hl * s, z = position.z + hz / hl * s; if (collision.groundAt(x, z, _pos.y, 5) !== null) { _pos.x = x; _pos.z = z; break; } }
        }
        const body = p.spawn(kind.name, _pos, imp); if (!body) return null;
        if (body.mesh) { body.mesh.rotation.y = yaw; body.syncFromObject?.(); }
        mine.push(body); return body;
      }
      return null; // no physics lane: nothing to drop
    },
    update() {}, // the physics world steps itself
    get bodies() { return ready() ? prune() : []; }, // physics Bodies (mesh, top, sleeping)
  };
  const _imp = new THREE.Vector3(), _pos = new THREE.Vector3();
  const prune = () => {
    const stored = ready()?.world?.bodies.filter(b => b.opts.kind === 'stool');
    if (stored) return stored;
 for (let i = mine.length - 1; i >= 0; i--) if (mine[i].removed || (mine[i].mesh && !mine[i].mesh.parent)) mine.splice(i, 1); return mine; };
  return api;
}
