// Shared bits for the oddities: placing a group on a wall anchor, cheap stone, seeded jitter.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../core/noise.js';

const _n = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1);
/** put `group` on the wall at `a`, local +Z out of the rock, local +Y roughly up */
export function onWall(group, a, out = 0) {
  _n.set(a.nx, a.ny, a.nz);
  group.position.set(a.x, a.y, a.z).addScaledVector(_n, out);
  const yaw = Math.atan2(a.nx, a.nz), pitch = -Math.asin(THREE.MathUtils.clamp(a.ny, -1, 1));
  group.rotation.set(pitch, yaw, 0, 'YXZ');
  return group;
}
/** a stone material that sits in the cave's dim, warm light (cheaper Lambert on phones) */
export function stoneMat(quality, color = 0x5a4c3e, extra = {}) {
  const M = quality?.mobile ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial;
  return new M({ color, ...(quality?.mobile ? {} : { roughness: 0.95, metalness: 0 }), ...extra });
}
/** knock every vertex of `g` about a little (deterministic), keeping vertices marked by `keep(v)` */
export function lumpy(g, amt, seed = 1, keep = null) {
  g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g); // weld seams first, so nothing cracks open
  const rng = mulberry32(seed), p = g.attributes.position, v = new THREE.Vector3(), seen = new Map();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); if (keep?.(v)) continue;
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`; // welded seams move together
    let d = seen.get(key); if (!d) { d = [(rng() - 0.5) * amt, (rng() - 0.5) * amt, (rng() - 0.5) * amt]; seen.set(key, d); }
    p.setXYZ(i, v.x + d[0], v.y + d[1], v.z + d[2]);
  }
  g.computeVertexNormals(); return g;
}
export { _z as Z_AXIS };
