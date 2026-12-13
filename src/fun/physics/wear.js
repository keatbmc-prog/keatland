import { Vector3 } from 'three';

// Retain the original geometry and recut the same chipped lip / dent from its
// vertices on every load. No replacement body or physics debris is created.
const originals = new WeakMap();
export function applyCondition(b, level) {
  if (!level && !originals.has(b)) return;
  if (!originals.has(b)) {
    const parts = [];
    b.object.traverse((o) => {
      if (!o.isMesh || !o.geometry?.attributes.position || o.geometry.attributes.position.count > 10000 || o.material?.map && o.geometry.type === 'PlaneGeometry') return;
      const geometry = o.geometry.clone();
      o.geometry = geometry;
      geometry.computeBoundingBox();
      const bounds = geometry.boundingBox.clone();
      parts.push({ geometry, bounds, rest: geometry.attributes.position.array.slice() });
    });
    originals.set(b, parts);
  }
  const brittle = b.opts.surface === 'ceramic' || b.opts.surface === 'glass';
  const size = new Vector3();
  for (const { geometry, bounds, rest } of originals.get(b)) {
    const p = geometry.attributes.position;
    bounds.getSize(size);
    for (let i = 0; i < p.count; i++) {
      const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2];
      const X = (x - bounds.min.x) / Math.max(size.x, 0.001);
      const Y = (y - bounds.min.y) / Math.max(size.y, 0.001);
      const Z = (z - bounds.min.z) / Math.max(size.z, 0.001);
      const fold = Math.max(0, 1 - Math.hypot((X - 0.8) * 1.7, (Y - 0.95) * 1.9, (Z - 0.75) * 1.3));
      const chip = brittle ? Y ** 4 * Math.max(0, Math.sin(X * 7 + Z * 4)) : 0;
      const bite = level * (fold * 0.11 + chip * 0.18);
      p.setXYZ(i, x - size.x * bite * X, y - size.y * bite, z - size.z * bite * Z * 0.65);
    }
    p.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }
}
