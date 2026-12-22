// Shared contact profiles for loose scenery. The Smithy supplies its own tool behavior.
import { Box3, Matrix3, Matrix4, Quaternion, Vector3 } from 'three';
import { OBB } from 'three/addons/math/OBB.js';

export const surfaces = {
  stone: { friction: 2.3, bounce: 0.39 },
  wood: { friction: 5.8, bounce: 0.25 },
  metal: { friction: 3.6, bounce: 0.34, wear: 19 },
  ceramic: { friction: 5.2, bounce: 0.21, wear: 4.2 },
  glass: { friction: 4.2, bounce: 0.24, wear: 5.5 },
  paper: { friction: 8.5, bounce: 0.10, wear: 2.5 },
  plastic: { friction: 4.7, bounce: 0.43, wear: 7 },
};

export const profile = (b) => surfaces[b?.opts.surface] ?? null;
export const restitution = (b) => {
  const spec = profile(b);
  return spec ? spec.bounce / (1 + 0.48 * (b.condition ?? 0)) : 0.22;
};

const proxyCache = new WeakMap();
const box = new Box3(), center = new Vector3(), basis = new Matrix3();
const source = new OBB(), target = new OBB();
const origin = new Vector3(), end = new Vector3();

function proxies(b) {
  if (proxyCache.has(b)) return proxyCache.get(b);
  if (b.parts) {
    const shapes = b.parts.map(({ body, offset, q }) => ({
      offset: offset.clone().sub(b.offset), orientation: q, size: body.half, radius: body.half.length(),
    }));
    proxyCache.set(b, shapes);
    return shapes;
  }
  const shapes = [];
  const root = b.object;
  if (root.isGroup && !b.opts.fixture) {
    root.updateWorldMatrix(true, true);
    const toLocal = root.matrixWorld.clone().invert();
    root.traverse((mesh) => {
      if (!mesh.isMesh || !mesh.geometry || shapes.length >= 12 || mesh.material?.transparent) return;
      mesh.geometry.computeBoundingBox();
      box.copy(mesh.geometry.boundingBox);
      const frame = toLocal.clone().multiply(mesh.matrixWorld);
      const offset = box.getCenter(new Vector3()).applyMatrix4(frame).multiply(root.scale).sub(b.offset);
      const orientation = new Quaternion().setFromRotationMatrix(frame.clone().extractRotation(frame));
      const size = box.getSize(new Vector3()).multiplyScalar(0.5).multiply(new Vector3().setFromMatrixScale(frame)).multiply(root.scale);
      size.max(new Vector3(0.007, 0.007, 0.007));
      shapes.push({ offset, orientation, size, radius: size.length() });
    });
  }
  if (!shapes.length) shapes.push({ offset: new Vector3(), orientation: new Quaternion(), size: b.half.clone().max(new Vector3(0.009, 0.009, 0.009)), radius: b.half.length() });
  proxyCache.set(b, shapes);
  return shapes;
}

function fit(obb, pos, q, part) {
  obb.center.copy(part.offset).applyQuaternion(q).add(pos);
  obb.halfSize.copy(part.size);
  basis.setFromMatrix4(frame4.makeRotationFromQuaternion(partQ.copy(q).multiply(part.orientation)));
  obb.rotation.copy(basis);
  return obb;
}
const frame4 = new Matrix4(), partQ = new Quaternion();

export function contactPoint(a, pos, q, b, point) {
  for (const A of proxies(a)) {
    fit(source, pos, q, A);
    for (const B of proxies(b)) {
      fit(target, b.center, b.object.quaternion, B);
      if (source.center.distanceToSquared(target.center) > (A.radius + B.radius) ** 2) continue;
      if (source.intersectsOBB(target)) return target.clampPoint(source.center, point);
    }
  }
  return null;
}

// Swept point against a box expanded by the moving body's extents. Used for
// fast loose props, while ordinary stacks still use the engine's support query.
export function crossing(from, to, at, ext) {
  let lo = 0, hi = 1;
  for (const axis of ['x', 'y', 'z']) {
    const start = from[axis] - at[axis], delta = to[axis] - from[axis];
    const size = ext[axis];
    if (Math.abs(delta) < 1e-8) { if (Math.abs(start) > size) return null; continue; }
    const a = (-size - start) / delta, b = (size - start) / delta;
    lo = Math.max(lo, Math.min(a, b));
    hi = Math.min(hi, Math.max(a, b));
    if (lo > hi) return null;
  }
  return lo;
}

export function wallContact(collision, from, to, radius, hit) {
  let nearest = 1, found = false;
  origin.copy(from); end.copy(to);
  const shift = collision.wallShift?.(to.x, to.z);
  if (shift) { origin.x -= shift.x; origin.z -= shift.z; end.x -= shift.x; end.z -= shift.z; }
  for (const w of collision.walls ?? []) {
    if (w.off || (w.top !== undefined && to.y > w.top) || (w.bottom !== undefined && to.y < w.bottom)) continue;
    const dx = w.x2 - w.x1, dz = w.z2 - w.z1, length = Math.hypot(dx, dz);
    if (length < 0.001) continue;
    const nx = -dz / length, nz = dx / length;
    const d0 = (origin.x - w.x1) * nx + (origin.z - w.z1) * nz;
    const d1 = (end.x - w.x1) * nx + (end.z - w.z1) * nz;
    const breadth = typeof radius === 'number' ? radius : Math.abs(nx) * radius.x + Math.abs(nz) * radius.z;
    const side = Math.sign(d0 || d1 || 1), edge = (w.r ?? 0.1) + breadth;
    if (side * d1 >= edge || side * d1 >= side * d0) continue;
    const t = Math.max(0, (d0 - side * edge) / (d0 - d1));
    if (t >= nearest) continue;
    center.lerpVectors(origin, end, t);
    const along = ((center.x - w.x1) * dx + (center.z - w.z1) * dz) / length;
    if (along < -breadth || along > length + breadth) continue;
    nearest = t;
    found = true;
    hit.normal.set(nx * side, 0, nz * side);
  }
  if (!found) return null;
  hit.t = nearest;
  return hit;
}
