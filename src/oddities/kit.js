// Shared bits for the oddities: placing a group on a wall anchor, cheap stone, seeded jitter.
import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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

// ---- draw-call budget: the lane gets <= 6 phone draws, so every still part is baked (vertex colours) into ONE
// world-space mesh across all oddities, and each animated thing is one merged mesh with its own colours.
/** a shared vertex-coloured material (Lambert on phones); `emissive` for things that glow a little */
export function vcMat(quality, emissive = 0x000000) {
  const M = quality?.mobile ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial;
  return new M({ vertexColors: true, emissive, ...(quality?.mobile ? {} : { roughness: 0.9, metalness: 0 }) });
}
function colored(mesh, matrix) {
  let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  g.applyMatrix4(matrix);
  const n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = mesh.material.color.r; col[i * 3 + 1] = mesh.material.color.g; col[i * 3 + 2] = mesh.material.color.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
/** merge `meshes` (children of `frame`, positions in the frame's space) into one mesh with vertex colours */
export function mergeLocal(meshes, material, frame, pivot = null) {
  const gs = meshes.map((m) => { m.updateMatrix(); return colored(m, m.matrix); });
  const geo = mergeGeometries(gs, false); if (pivot) geo.translate(-pivot.x, -pivot.y, -pivot.z);
  const out = new THREE.Mesh(geo, material); if (pivot) out.position.copy(pivot);
  for (const m of meshes) { m.geometry.dispose(); frame.remove(m); }
  frame.add(out); return out;
}
/** bake every mesh flagged userData.still under `groups` into one world-space mesh added to `root` */
export function bakeStill(groups, root, material) {
  const list = [];
  for (const g of groups) { g.updateMatrixWorld(true); g.traverse((o) => { if (o.isMesh && o.userData.still) list.push(o); }); }
  if (!list.length) return null;
  const gs = list.map((o) => colored(o, o.matrixWorld));
  const out = new THREE.Mesh(mergeGeometries(gs, false), material); out.name = 'oddities:still'; root.add(out);
  for (const o of list) { o.geometry.dispose(); o.parent.remove(o); }
  return out;
}

