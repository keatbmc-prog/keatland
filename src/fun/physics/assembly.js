import { Box3, MathUtils, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { finite } from './persist.js';

const MAX_PARTS = 12;
const MAX_SPAN = 4;
export const CONTACT_GAP = 0.075;
const axes = ['x', 'y', 'z'];

// Each method supplies its own eligibility and removal tool. The rigid solver
// contracts the graph into one body. A future articulated solver can consume
// the same two local anchors and relative frame.
export const jointMethods = {
  nail: { rigid: true, removeWith: 'claw hammer', match: (a, b) => [a, b].some(p => p.opts.surface === 'wood') &&
    [a, b].every(p => ['wood', 'metal'].includes(p.opts.surface)) },
  adhesive: { rigid: true, removeWith: 'scraper', match: () => true },
};

export const rootOf = (b) => b?.assembly ?? b;
const members = (b) => b.parts?.map(({ body }) => body) ?? [b];
const validLink = (j) => typeof j?.id === 'string' && typeof j.a === 'string' && typeof j.b === 'string' &&
  j.a !== j.b && jointMethods[j.method]?.rigid === true && finite(j.atA, 3) && finite(j.atB, 3) &&
  finite(j.p, 3) && finite(j.q, 4);
const relative = (origin, q, point) => point.clone().sub(origin).applyQuaternion(q);
export const anchorAt = (b, anchor) => new Vector3().fromArray(anchor).applyQuaternion(b.object.quaternion).add(b.object.position);

// Nearest point on the oriented component bounds, including for points just inside a face.
export function surfacePoint(b, point) {
  const p = relative(b.center, b.inverse, point);
  const q = p.clone().clamp(b.half.clone().negate(), b.half);
  if (q.equals(p)) {
    const axis = axes.reduce((best, k) => b.half[k] - Math.abs(q[k]) < b.half[best] - Math.abs(q[best]) ? k : best);
    q[axis] = Math.sign(q[axis] || 1) * b.half[axis];
  }
  return q.applyQuaternion(b.object.quaternion).add(b.center);
}

export function createAssembly(world, persistence) {
  const roots = new Set();
  const lookup = new Map();
  const materialEligible = (b) => b?.id && b.opts.persist && b.grab && !b.opts.fixture && !b.opts.assemblyExcluded && !b.tool;
  const eligible = (b) => materialEligible(b) && world.inRealm(rootOf(b)) && !rootOf(b).anchored && rootOf(b).state !== 'tip';

  function describe(bodies) {
    const first = bodies[0].object;
    const position = first.position.clone(), rotation = first.quaternion.clone();
    const inverse = rotation.clone().invert();
    const bounds = new Box3();
    const matrix = new Matrix4();
    const parts = bodies.map(body => {
      const p = relative(position, inverse, body.object.position);
      const q = new Quaternion().multiplyQuaternions(inverse, body.object.quaternion);
      const offset = body.offset.clone().applyQuaternion(q).add(p);
      const box = new Box3(body.half.clone().negate(), body.half.clone());
      box.applyMatrix4(matrix.makeRotationFromQuaternion(q).setPosition(offset));
      bounds.union(box);
      return { body, p, q, offset };
    });
    return { parts, position, rotation, bounds };
  }

  function build(bodies, links, shape = describe(bodies)) {
    const { parts, position, rotation, bounds } = shape;
    const object = new Object3D();
    object.position.copy(position); object.quaternion.copy(rotation);
    const mass = bodies.reduce((sum, b) => sum + b.mass, 0);
    const lift = Math.max(...bodies.map(b => b.opts.lift ?? 0), Math.ceil(Math.max(0, mass - 3) * 3));
    const b = world.add(object, {
      id: 'assembly:' + bodies[0].id, realm: bodies[0].realm, mass, lift, size: bounds.getSize(new Vector3()).toArray(),
      center: bounds.getCenter(new Vector3()).toArray(), turn: true, place: true, tip: false, persist: true,
      kind: 'Construction', hint: 'hold construction',
    });
    b.parts = parts; b.links = links;
    b.packed = bodies[0].packed;
    if (!b.packed && bodies.some(p => !p.sleeping)) b.state = 'awake';
    for (const part of bodies) {
      part.assembly = b; part.state = 'sleep'; part.vel.set(0, 0, 0);
    }
    b.syncParts();
    roots.add(b);
    return b;
  }

  function dissolve(b) {
    if (!b.parts) return;
    b.syncParts();
    for (const { body } of b.parts) {
      body.assembly = null;
      body.packed = b.packed;
      body.state = 'sleep';
      body.support = null;
      body.vel.set(0, 0, 0);
    }
    roots.delete(b);
    world.remove(b);
    for (const { body } of b.parts) world.wakeAbove(body);
  }

  function groups(ids, links) {
    const neighbors = new Map(ids.map(id => [id, []]));
    for (const j of links) {
      if (!neighbors.has(j.a) || !neighbors.has(j.b)) continue;
      neighbors.get(j.a).push(j.b);
      neighbors.get(j.b).push(j.a);
    }
    const found = new Set(), result = [];
    for (const id of ids) {
      if (found.has(id)) continue;
      const group = [id];
      found.add(id);
      for (const member of group) for (const other of neighbors.get(member)) {
        if (found.has(other)) continue;
        found.add(other); group.push(other);
      }
      result.push(group);
    }
    return result;
  }

  function restore() {
    const links = persistence.joints().filter(validLink);
    const ids = [...new Set(links.flatMap(j => [j.a, j.b]))];
    for (const group of groups(ids, links)) {
      if (group.length > MAX_PARTS) continue;
      const bodies = group.map(id => lookup.get(id));
      if (bodies.some(b => !materialEligible(b) || b.assembly || b.anchored)) continue;
      if (bodies.some(b => b.realm !== bodies[0].realm || !!b.packed !== !!bodies[0].packed)) continue;
      const shape = describe(bodies);
      if (shape.bounds.getSize(new Vector3()).toArray().some(n => n > MAX_SPAN)) continue;
      build(bodies, links.filter(j => group.includes(j.a) && group.includes(j.b)), shape);
    }
  }

  function accessible(a, b, method) {
    return eligible(a) && eligible(b) && a !== b && jointMethods[method]?.match(a, b) &&
      !rootOf(a).links?.some(j => (j.a === a.id && j.b === b.id) || (j.a === b.id && j.b === a.id));
  }

  function attach({ a, b, atA, atB }, method, supply) {
    if (!accessible(a, b, method) || atA.distanceTo(atB) > CONTACT_GAP) return false;
    const A = rootOf(a), B = rootOf(b);
    const bodies = A === B ? members(A) : [...members(A), ...members(B)];
    if (bodies.length > MAX_PARTS) return false;
    const shape = describe(bodies);
    if (shape.bounds.getSize(new Vector3()).toArray().some(n => n > MAX_SPAN)) return false;
    const inverse = a.object.quaternion.clone().invert();
    const j = {
      id: MathUtils.generateUUID(), method, a: a.id, b: b.id,
      atA: relative(a.object.position, inverse, atA).toArray(),
      atB: relative(b.object.position, b.object.quaternion.clone().invert(), atB).toArray(),
      p: relative(a.object.position, inverse, b.object.position).toArray(),
      q: inverse.multiply(b.object.quaternion).toArray(),
    };
    const changes = new Map(bodies.map(p => [p, { falling: true, recovery: { p: p.object.position.toArray(), q: p.object.quaternion.toArray() } }]));
    if (supply) {
      if (!(supply.stock > 0)) return false;
      changes.set(supply, { stock: supply.stock - 1 });
    }
    if (!persistence.save(changes, [...persistence.joints(), j])) return false;
    if (supply) supply.stock--;
    if (A === B) { A.links.push(j); return true; }

    const hands = ['right', 'left'].filter(side => [A, B].includes(world.hand(side)));
    const links = [...(A.links ?? []), ...(B.links ?? []), j];
    for (const side of hands) world.setHand(side, null);
    for (const root of [A, B]) {
      dissolve(root);
      root.state = 'sleep';
      root.vel.set(0, 0, 0);
    }
    const combined = build(bodies, links, shape);
    if (hands.length && world.canLift(combined)) {
      world.grab(combined, hands[0]);
      combined.pinned = true; // keep the workpiece where the joint was made
    } else if (hands.length === 2 && world.grab(combined, 'right', true)) combined.pinned = true;
    else world.wake(combined);
    world.collision.refresh();
    return true;
  }

  function detach(root, joint) {
    if (!roots.has(root) || root.packed || !root.links.includes(joint)) return false;
    const bodies = members(root);
    const links = root.links.filter(j => j !== joint);
    if (!persistence.save(new Map(bodies.map(b => [b, { falling: true }])), persistence.joints().filter(j => j.id !== joint.id))) return false;
    const components = groups(bodies.map(b => b.id), links);
    if (components.length === 1) { root.links = links; return true; }
    const velocity = root.vel.clone();
    dissolve(root);
    for (const group of components) {
      const parts = group.map(id => lookup.get(id));
      const b = parts.length === 1 ? parts[0] : build(parts, links.filter(j => group.includes(j.a)));
      world.wake(b); b.vel.copy(velocity);
    }
    world.collision.refresh();
    return true;
  }

  world.on('resetAssembly', () => {
    for (const root of roots) if (!root.packed) dissolve(root);
    persistence.save(new Map(), persistence.joints().filter(j => lookup.get(j.a)?.assembly?.packed || !lookup.has(j.a)));
  });

  return {
    register(b) { if (materialEligible(b)) lookup.set(b.id, b); },
    restore, attach, detach, accessible, eligible, roots,
    component: (id) => lookup.get(id),
  };
}
