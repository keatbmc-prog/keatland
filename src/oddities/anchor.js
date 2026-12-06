// Where an oddity sits: march from a floor point toward a wall at a given height until the cave's rock
// starts (the same signed distance field the stone mesh is grown from), then read the wall's normal there.
// Pure and deterministic (no THREE), so placements are plain config: { from: [x, z], dir: [dx, dz], h }.
import { caveSDF, floorRaw } from '../world/cavern/plan.js';

/** -> { x, y, z (the wall surface), nx, ny, nz (unit normal, out of the rock), floor (visible floor at `from`) } or null */
export function wallAnchor({ from, dir, h = 1.2, maxD = 14 }, sdf = caveSDF, floor = floorRaw) {
  const [x0, z0] = from, L = Math.hypot(dir[0], dir[1]) || 1, dx = dir[0] / L, dz = dir[1] / L;
  const f = floor(x0, z0); if (f === null || f === undefined) return null;
  const y = f + h;
  let s = 0; for (; s < maxD; s += 0.05) if (sdf(x0 + dx * s, y, z0 + dz * s) > 0) break;
  if (s >= maxD) return null;
  let a = Math.max(0, s - 0.05), b = s; // refine the crossing
  for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (sdf(x0 + dx * m, y, z0 + dz * m) > 0) b = m; else a = m; }
  const x = x0 + dx * b, z = z0 + dz * b, e = 0.08;
  let nx = sdf(x + e, y, z) - sdf(x - e, y, z), ny = sdf(x, y + e, z) - sdf(x, y - e, z), nz = sdf(x, y, z + e) - sdf(x, y, z - e);
  nx = -nx; ny = -ny; nz = -nz; // the field rises into rock: the normal points out, into the air
  ny *= 0.35; // keep things facing mostly sideways (the wall's lumps would tilt them oddly)
  const n = Math.hypot(nx, ny, nz) || 1;
  return { x, y, z, nx: nx / n, ny: ny / n, nz: nz / n, floor: f };
}
