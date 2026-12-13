// The render mesh supplies the faces for static scenery. The XZ grid keeps
// queries local even when a builder batches a whole room into one draw call.
import { Matrix4, Ray, Vector3 } from 'three';

const CELL = 4;
const FLOOR_NORMAL = 0.58;
const key = (x, z) => x * 1048576 + z;
const cell = (v) => Math.floor(v / CELL);
const a = new Vector3(), b = new Vector3(), c = new Vector3(), normal = new Vector3();
const ray = new Ray(), hitPoint = new Vector3();
const instance = new Matrix4(), matrix = new Matrix4();

function visible(object) {
  for (let o = object; o; o = o.parent) if (!o.visible) return false;
  return true;
}

export class GeometryCollision {
  constructor() {
    this.grids = new Map();
    this.registered = new WeakSet();
    this.realm = null;
  }

  add(root, realm) {
    if (!root || this.registered.has(root)) return;
    this.registered.add(root);
    if (!this.grids.has(realm)) this.grids.set(realm, new Map());
    const grid = this.grids.get(realm);
    root.updateWorldMatrix(true, true);
    const visit = (o) => {
      // Animated characters and loose props supply live collision separately.
      if (o.userData.collisionManaged || o.userData.movable || o.userData.body || o.name.startsWith('figure:')) return;
      const g = o.geometry;
      if (o.isMesh && !o.isSkinnedMesh && g?.attributes.position) {
        const materials = Array.isArray(o.material) ? o.material : [o.material];
        if (materials.some(m => m && !m.transparent && !m.alphaTest && m.depthWrite && !m.isShaderMaterial)) {
          if (o.isInstancedMesh) {
            for (let i = 0; i < o.count; i++) {
              o.getMatrixAt(i, instance);
              this.addMesh(grid, o, matrix.multiplyMatrices(o.matrixWorld, instance));
            }
          } else this.addMesh(grid, o, o.matrixWorld);
        }
      }
      for (const child of o.children) visit(child);
    };
    visit(root);
  }

  addMesh(grid, mesh, transform) {
    const g = mesh.geometry, p = g.attributes.position, index = g.index;
    const end = Math.min(g.drawRange.start + g.drawRange.count, index?.count ?? p.count);
    const sx = g.boundingBox;
    if (!sx) g.computeBoundingBox();
    const bounds = g.boundingBox;
    // Skip detail smaller than a foothold, regardless of its orientation.
    const scale = normal.setFromMatrixScale(transform);
    const dims = a.subVectors(bounds.max, bounds.min).multiply(scale);
    if (Math.max(dims.x * dims.y, dims.y * dims.z, dims.z * dims.x) < 0.018) return;
    if (g.type === 'PlaneGeometry') {
      const e = transform.elements;
      if (dims.x * dims.y < 0.35 || Math.abs(e[9]) < scale.z * FLOOR_NORMAL) return;
    }
    for (let i = g.drawRange.start; i + 2 < end; i += 3) {
      a.fromBufferAttribute(p, index?.getX(i) ?? i).applyMatrix4(transform);
      b.fromBufferAttribute(p, index?.getX(i + 1) ?? i + 1).applyMatrix4(transform);
      c.fromBufferAttribute(p, index?.getX(i + 2) ?? i + 2).applyMatrix4(transform);
      normal.set(
        (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y),
        (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z),
        (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x),
      );
      if (normal.lengthSq() < 1e-12) continue;
      normal.normalize();
      const x0 = Math.min(a.x, b.x, c.x), x1 = Math.max(a.x, b.x, c.x);
      const z0 = Math.min(a.z, b.z, c.z), z1 = Math.max(a.z, b.z, c.z);
      const y0 = Math.min(a.y, b.y, c.y), y1 = Math.max(a.y, b.y, c.y);
      const face = {
        mesh, points: [a.clone(), b.clone(), c.clone()],
        x0, x1, z0, z1, y0, y1, nx: normal.x, ny: normal.y, nz: normal.z,
      };
      for (let iz = cell(z0); iz <= cell(z1); iz++) for (let ix = cell(x0); ix <= cell(x1); ix++) {
        const k = key(ix, iz);
        let faces = grid.get(k);
        if (!faces) grid.set(k, faces = []);
        faces.push(face);
      }
    }
  }

  vertical(x, z, low, high, up = false) {
    const faces = this.grids.get(this.realm)?.get(key(cell(x), cell(z)));
    if (!faces) return null;
    let hit = null;
    for (const f of faces) {
      if (up ? f.ny > -0.05 : f.ny < FLOOR_NORMAL) continue;
      if (x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1 || f.y0 > high || f.y1 < low) continue;
      const [a, b, c] = f.points;
      const y = a.y - (f.nx * (x - a.x) + f.nz * (z - a.z)) / f.ny;
      if (y < low - 1e-6 || y > high + 1e-6) continue;
      const inside = (p, q) => ((q.z - p.z) * (x - p.x) - (q.x - p.x) * (z - p.z)) * Math.sign(f.ny) >= -1e-7;
      if (inside(a, b) && inside(b, c) && inside(c, a) && visible(f.mesh)) {
        hit = y;
        if (up) high = y;
        else low = y;
      }
    }
    return hit;
  }

  probe(origin, direction, reach) {
    const grid = this.grids.get(this.realm);
    if (!grid) return null;
    ray.origin.copy(origin); ray.direction.copy(direction);
    const ex = origin.x + direction.x * reach, ez = origin.z + direction.z * reach;
    let nearest = null;
    for (let iz = cell(Math.min(origin.z, ez)); iz <= cell(Math.max(origin.z, ez)); iz++) {
      for (let ix = cell(Math.min(origin.x, ex)); ix <= cell(Math.max(origin.x, ex)); ix++) {
        for (const f of grid.get(key(ix, iz)) ?? []) {
          const ey = origin.y + direction.y * (nearest ?? reach);
          if (f.y0 > Math.max(origin.y, ey) || f.y1 < Math.min(origin.y, ey)) continue;
          if (!ray.intersectTriangle(...f.points, false, hitPoint)) continue;
          const distance = hitPoint.distanceTo(origin);
          if (distance > 0.035 && distance <= (nearest ?? reach) && visible(f.mesh)) nearest = distance;
        }
      }
    }
    return nearest;
  }

  // A run of narrow, regularly spaced treads leaves room for the body
  // beside the treads even when there is no capsule clearance over each one.
  rungs(x, z, y, dx, dz) {
    const faces = this.grids.get(this.realm)?.get(key(cell(x), cell(z)));
    if (!faces) return null;
    const heights = [];
    for (const f of faces) {
      if (f.ny < 0.95 || f.y0 < y - 1 || f.y1 > y + 1.65 ||
          x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1) continue;
      if ((f.x1 - f.x0) * Math.abs(dx) + (f.z1 - f.z0) * Math.abs(dz) > 0.33) continue;
      if ((f.x1 - f.x0) * Math.abs(dz) + (f.z1 - f.z0) * Math.abs(dx) < 0.19) continue;
      const h = f.y1;
      if (heights.some(v => Math.abs(v - h) < 0.04) || !visible(f.mesh)) continue;
      if (this.vertical(x, z, h - 0.04, h + 0.01) !== null) heights.push(h);
    }
    heights.sort((a, b) => a - b);
    for (let i = 0; i + 2 < heights.length; i++) {
      const first = heights[i], middle = heights[i + 1], last = heights[i + 2];
      const rise = middle - first;
      if (rise >= 0.2 && rise <= 0.55 && Math.abs(last - middle - rise) < 0.07 && last > y + 0.16) {
        return heights.slice(i).find(h => h > y + 0.16) ?? null;
      }
    }
    return null;
  }

  // Slice a steep face at the height where it intersects the capsule. The
  // nearest point on that section gives the horizontal separation.
  resolve(x, z, radius, low, high) {
    const grid = this.grids.get(this.realm);
    const result = { x, z };
    if (!grid) return result;
    for (let iz = cell(z - radius); iz <= cell(z + radius); iz++) for (let ix = cell(x - radius); ix <= cell(x + radius); ix++) {
      for (const f of grid.get(key(ix, iz)) ?? []) {
        if (Math.abs(f.ny) >= FLOOR_NORMAL || f.y1 <= low || f.y0 >= high) continue;
        if (result.x < f.x0 - radius || result.x > f.x1 + radius || result.z < f.z0 - radius || result.z > f.z1 + radius) continue;
        const y = (Math.max(f.y0, low) + Math.min(f.y1, high)) * 0.5;
        const [a] = f.points;
        const side = f.nx * (result.x - a.x) + f.ny * (y - a.y) + f.nz * (result.z - a.z);
        if (side < -0.14 || side >= radius) continue;
        let ax, az, bx, bz;
        for (let i = 0; i < 3; i++) {
          const p = f.points[i], q = f.points[(i + 1) % 3];
          if ((p.y > y) === (q.y > y)) continue;
          const t = (y - p.y) / (q.y - p.y);
          const px = p.x + (q.x - p.x) * t, pz = p.z + (q.z - p.z) * t;
          if (ax === undefined) { ax = px; az = pz; }
          else { bx = px; bz = pz; }
        }
        if (bx === undefined) continue;
        const dx = bx - ax, dz = bz - az;
        const t = Math.max(0, Math.min(1, ((result.x - ax) * dx + (result.z - az) * dz) / (dx * dx + dz * dz || 1)));
        const px = ax + t * dx, pz = az + t * dz;
        const vx = result.x - px, vz = result.z - pz, distance = Math.hypot(vx, vz);
        if (distance >= radius || !visible(f.mesh)) continue;
        const n = Math.hypot(f.nx, f.nz);
        if (side < 0 || distance < 1e-5) {
          result.x = px + f.nx / n * radius;
          result.z = pz + f.nz / n * radius;
        } else {
          result.x = px + vx / distance * radius;
          result.z = pz + vz / distance * radius;
        }
      }
    }
    return result;
  }
}
