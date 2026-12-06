// Init-time helpers for placing things in the cavern. Do not call these in a per-frame loop
// except for a cheap inAir / floorY sample; wallPoint marches the SDF.
import { caveSDF, caveFloor, floorRaw } from '../../world/cavern/plan.js';

export { caveSDF, caveFloor, floorRaw };

export function floorY(x, z) { return floorRaw(x, z); }

export function inAir(x, y, z) { return caveSDF(x, y, z) < 0; }

/** March from `from` along `dir` up to `maxD` metres; return the air→rock crossing and its normal, or null. */
export function wallPoint(from, dir, maxD = 12) {
  const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
  const dx = dir.x / len, dy = dir.y / len, dz = dir.z / len;
  let x = from.x, y = from.y, z = from.z;
  let prev = caveSDF(x, y, z);
  const step = 0.12;
  for (let d = step; d <= maxD; d += step) {
    const nx = from.x + dx * d, ny = from.y + dy * d, nz = from.z + dz * d;
    const s = caveSDF(nx, ny, nz);
    if (prev < 0 && s >= 0) {
      const t = prev / (prev - s || 1e-9);
      const px = x + (nx - x) * t, py = y + (ny - y) * t, pz = z + (nz - z) * t;
      const e = 0.04;
      const gx = caveSDF(px + e, py, pz) - caveSDF(px - e, py, pz);
      const gy = caveSDF(px, py + e, pz) - caveSDF(px, py - e, pz);
      const gz = caveSDF(px, py, pz + e) - caveSDF(px, py, pz - e);
      const nl = Math.hypot(gx, gy, gz) || 1;
      return { point: { x: px, y: py, z: pz }, normal: { x: gx / nl, y: gy / nl, z: gz / nl } };
    }
    x = nx; y = ny; z = nz; prev = s;
  }
  return null;
}
