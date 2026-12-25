// The underground hub's spatial plan: one signed distance field of cave air (negative = air, positive =
// rock) built from a handful of rooms, passages and shafts, plus the walkable floor that matches it.
// The shell mesh (build.js) is the zero surface of caveSDF(); collision uses caveFloor(), which only
// lets you stand where the floor exists AND the rock is at least a body width away, so the walls you see
// are the walls you meet. Everything is analytic and deterministic: no stored meshes.
import { fbm3, noise3 } from '../../core/noise.js';

// ---------------------------------------------------------------- the plan (metres, hub world coordinates)
// rooms: ellipsoid pockets of air. f = floor height, H = ceiling height above the floor.
export const ROOMS = {
  landing: { c: [0, 24], rx: 6.5, rz: 6.2, f: 0, H: 6.5 },          // where you get up after the fall
  hall: { c: [0, 3], rx: 14, rz: 11, f: -0.5, H: 13 },               // the main cavern
  sword: { c: [18, 8], rx: 4.6, rz: 4.6, f: 1.0, H: 7 },             // a raised ledge: the sword in the stone
  car: { c: [15.2, 20.2], rx: 5.6, rz: 5.8, f: -0.3, H: 7 },         // the stone alcove the car never left
  amph: { c: [-14, -11], rx: 6.8, rz: 6.8, f: -0.5, H: 9 },          // the little amphitheater (the ceremony)
  cube: { c: [-16, 13], rx: 6.2, rz: 6.2, f: -0.3, H: 8 },           // the photo cube's pocket
  log: { c: [-13.5, 22], rx: 5.8, rz: 5.2, f: -0.2, H: 6 },          // the mossy log's pocket
  // the portal wing: the old balcony abyss, floored into a rotunda with alcoves around its rim
  rotunda: { c: [-39, 1], rx: 12.5, rz: 11.5, f: -0.5, H: 15 },       // the portal rotunda (west of the balcony passage)
  alcClockwild: { c: [-50, 10.5], rx: 5.0, rz: 4.8, f: -0.5, H: 8.5 }, // NW alcove: the Clockwild portal
  alcBigWaters: { c: [-50, -8.5], rx: 5.0, rz: 4.8, f: -0.5, H: 8.5 }, // SW alcove: the Big Waters portal
  alcWest: { c: [-56.5, 1], rx: 4.8, rz: 4.8, f: -0.5, H: 8 },        // far west spare alcove
  alcNorth: { c: [-37, 17], rx: 4.6, rz: 4.4, f: -0.5, H: 8 },        // north spare alcove
  alcSouth: { c: [-37, -15], rx: 4.6, rz: 4.4, f: -0.5, H: 8 },       // south spare alcove
  leaf: { c: [13.5, -11], rx: 5.8, rz: 5.8, f: -0.5, H: 10 },        // the leaf portal's pocket
};
// passages: capsules between two floor points, w = width, H = clear height; stairs = quantised steps
export const PASSAGES = [
  { a: [0, 19.2, 0], b: [0, 13.4, -0.5], w: 5.0, H: 5.5, stairs: 3, name: 'landing-hall' },
  { a: [11.2, 4.6, -0.5], b: [15.2, 6.8, 1.0], w: 3.8, H: 6, stairs: 6, name: 'hall-sword' },
  { a: [7.5, 10.5, -0.5], b: [12.2, 16.2, -0.3], w: 6.8, H: 8, name: 'hall-car' },
  { a: [-7.6, -4.2, -0.5], b: [-10.2, -7.2, -0.5], w: 5.2, H: 7, name: 'hall-amph' },
  { a: [-8.8, 9.0, -0.5], b: [-12.0, 11.4, -0.3], w: 5.2, H: 7, name: 'hall-cube' },
  { a: [-4.8, 23.6, 0], b: [-9.0, 22.6, -0.2], w: 4.6, H: 5, name: 'landing-log' },
  { a: [7.8, -4.0, -0.5], b: [10.8, -7.6, -0.5], w: 5.2, H: 9, name: 'hall-leaf' },
  { a: [0, -6.5, -0.5], b: [-2.6, -13.5, -0.25], w: 4.8, H: 7, name: 'north-1' },
  { a: [-2.6, -13.5, -0.25], b: [-0.8, -20.5, 0], w: 4.6, H: 7, name: 'north-2' },
  { a: [-0.8, -20.5, 0], b: [0, -27.2, 0], w: 4.6, H: 7, name: 'north-3' },
  { a: [-11.5, 1, -0.5], b: [-29.5, 1, -0.5], w: 7.0, H: 10, name: 'balcony' },           // the way west into the portal rotunda
  { a: [-47.0, 7.9, -0.5], b: [-49.6, 10.2, -0.5], w: 5.0, H: 7, name: 'rotunda-clockwild' },
  { a: [-47.0, -5.9, -0.5], b: [-49.6, -8.2, -0.5], w: 5.0, H: 7, name: 'rotunda-bigwaters' },
  { a: [-50.0, 1, -0.5], b: [-55.5, 1, -0.5], w: 4.8, H: 7, name: 'rotunda-west' },
  { a: [-37.6, 10.8, -0.5], b: [-37.1, 16.2, -0.5], w: 4.6, H: 7, name: 'rotunda-north' },
  { a: [-37.6, -8.8, -0.5], b: [-37.1, -14.2, -0.5], w: 4.6, H: 7, name: 'rotunda-south' },
];
// air only (no floor): the abyss beyond the balcony, the chasm under the bridge, the throat's chamber,
// the shaft you fell down, the chimney over the ceremony
const AIR = [
  { kind: 'cap', a: [-19, 1, 1], b: [-28, 1, 1], r: 4.2 },                  // the balcony opening into the portal rotunda
  { kind: 'ell', c: [0, -6, -38.5], r: [8, 22, 13.5] },                    // the chasm under the bridge
  { kind: 'ell', c: [0, 4, -55], r: [7.5, 7.5, 6.5] },                     // the throat chamber
  { kind: 'cap', a: [0.4, 4, 27.2], b: [0.6, 15.5, 27.6], r: 1.25 },       // the shaft you fell down
  { kind: 'cap', a: [-14, 6, -11], b: [-14, 15, -11.5], r: 3.0 },          // the chimney over the ceremony
  { kind: 'cap', a: [2.5, 9, 2], b: [3.5, 17, 1.5], r: 1.4 },              // a crack of light in the hall roof
  { kind: 'cap', a: [-5, 9, 7], b: [-5.5, 16, 7.5], r: 1.1 },              // another
  { kind: 'cap', a: [7.5, 8, -2.5], b: [8.5, 15, -3.5], r: 0.9 },           // and two thin ones
  { kind: 'cap', a: [-1.5, 8, -4], b: [-2, 14, -5], r: 0.8 },
];
// columns: where a stalactite met its stalagmite, long ago (rock, with flared feet and heads)
export const COLUMNS = [[-10.4, 5.6, 1.0], [10.9, 0.6, 1.15], [5.2, -7.6, 0.8], [-6.4, -8.6, 0.85], [-17.5, 18.5, 0.7], [11.6, -14.5, 0.75]];
// the bridge over the chasm and the slope into the throat (unchanged from the old hub)
export const BRIDGE = { x0: -2.4, x1: 2.4, z0: -50, z1: -27 };
export function bridgeFloor(x, z) {
  const b = BRIDGE; if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return null;
  const t = (z - b.z1) / (b.z0 - b.z1); return 0.35 * Math.sin(t * Math.PI) - 0.1 * t;
}
export function mawFloor(x, z) {
  if (Math.abs(x) > 3.6 || z > -49 || z < -62) return null;
  return -0.1 - (Math.max(0, -z - 52)) * 0.18;
}
// the amphitheater's ribbed tiers
export const AMPH = { c: ROOMS.amph.c, rim: -0.5, r0: 5.6, tier: 0.8, rise: 0.22, n: 4 };
export const amphStage = () => AMPH.r0 - AMPH.n * AMPH.tier; // radius of the flat stage in the middle
export function amphHeight(r) { if (r >= AMPH.r0) return AMPH.rim; const k = Math.min(AMPH.n, Math.ceil((AMPH.r0 - r) / AMPH.tier)); return AMPH.rim - AMPH.rise * k; }

// ---------------------------------------------------------------- SDF
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
function sdEll(px, py, pz, cx, cy, cz, rx, ry, rz) {
  const x = (px - cx) / rx, y = (py - cy) / ry, z = (pz - cz) / rz;
  return (Math.sqrt(x * x + y * y + z * z) - 1) * Math.min(rx, ry, rz);
}
function segT(px, pz, ax, az, bx, bz) { const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1e-9; return Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / L2)); }
function sdCap3(px, py, pz, a, b, r) {
  const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], L2 = ex * ex + ey * ey + ez * ez;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * ex + (py - a[1]) * ey + (pz - a[2]) * ez) / L2));
  return Math.hypot(px - a[0] - ex * t, py - a[1] - ey * t, pz - a[2] - ez * t) - r;
}
const roomList = Object.values(ROOMS);
/** cave air: < 0 inside the air, > 0 inside the rock (approximately metres) */
export function caveSDF(x, y, z) {
  let d = 1e9;
  for (const R of roomList) {
    const cy = R.f + R.H * 0.3;
    d = smin(d, sdEll(x, y, z, R.c[0], cy, R.c[1], R.rx, R.H * 0.74, R.rz), 2.4);
  }
  for (const P of PASSAGES) {
    const t = segT(x, z, P.a[0], P.a[1], P.b[0], P.b[1]);
    const cx = P.a[0] + (P.b[0] - P.a[0]) * t, cz = P.a[1] + (P.b[1] - P.a[1]) * t, f = P.a[2] + (P.b[2] - P.a[2]) * t;
    const hx = Math.hypot(x - cx, z - cz) / (P.w * 0.62), hy = (y - (f + P.H * 0.38)) / (P.H * 0.72);
    d = smin(d, (Math.sqrt(hx * hx + hy * hy) - 1) * Math.min(P.w * 0.62, P.H * 0.72), 2.0);
  }
  for (const A of AIR) {
    const s = A.kind === 'ell' ? sdEll(x, y, z, A.c[0], A.c[1], A.c[2], A.r[0], A.r[1], A.r[2]) : sdCap3(x, y, z, A.a, A.b, A.r);
    d = smin(d, s, 2.6);
  }
  for (const [cx, cz, r] of COLUMNS) {
    const fl = Math.max(0, 1.6 - Math.abs(y - 0.3)) * 0.55 + Math.max(0, y - 6) * 0.25; // flared at the foot and into the roof
    const w = r * (1 + 0.18 * Math.sin(y * 1.7 + cx) + 0.1 * Math.sin(y * 4.1 + cz)) + fl;
    d = Math.max(d, -(Math.hypot(x - cx, z - cz) - w));
  }
  // rock: lumpy, layered. Above head height: proud shelves of harder strata and flowstone curtains
  // (vertical ridges) hanging from the roofs; below it the walls stay as they were (collision)
  const n = fbm3(x * 0.13, y * 0.13, z * 0.13, 3) * 1.25 + fbm3(x * 0.45 + 7, y * 0.45, z * 0.45, 2) * 0.3;
  const band = 0.12 * Math.sin(y * 2.4 + n * 2.0);
  let r = d + n * 0.8 + band;
  const hi = Math.min(1, Math.max(0, (y - 2.6) / 1.4));
  if (hi > 0 && r > -2.5 && r < 2.5) {
    const yy = y * 0.62 + n * 0.7, fr = yy - Math.floor(yy);
    const shelf = fr > 0.72 ? (fr - 0.72) / 0.28 : 0;                          // a sawtooth: shelves with sharp tops
    const rid = 1 - Math.abs(noise3(x * 0.85, y * 0.07, z * 0.85));            // stretched downward: curtains
    const drape = rid * rid * rid * (0.55 + 0.35 * fbm3(x * 0.3, 1.7, z * 0.3, 2));
    r += hi * (0.32 * shelf + 0.75 * drape);
  }
  return r;
}

// ---------------------------------------------------------------- floor
function inRoom(R, x, z, grow = 0) {
  const dx = (x - R.c[0]) / (R.rx * 0.9 + grow), dz = (z - R.c[1]) / (R.rz * 0.9 + grow);
  return dx * dx + dz * dz <= 1;
}
const bump = (x, z) => 0.06 * Math.sin(x * 1.3 + Math.sin(z * 0.7) * 2) * Math.sin(z * 1.1 + 0.4) + 0.04 * Math.sin(x * 3.1 - z * 2.3);
/**
 * Raw floor height (no clearance check), or null outside every floor region. `grow` widens the regions
 * (the visible floor tucks a metre under the walls). Also returns which kind of floor it is.
 */
export function floorRaw(x, z, grow = 0) {
  let h = null;
  for (const key in ROOMS) {
    const R = ROOMS[key];
    if (!inRoom(R, x, z, grow)) continue;
    let y = R.f;
    if (key === 'amph') y = amphHeight(Math.hypot(x - R.c[0], z - R.c[1]));
    else y += bump(x, z);
    if (key === 'sword') { const ds = Math.hypot(x - SWORD.x, z - SWORD.z); y += 0.4 * (1 - smooth(1.2, 3.4, ds)); }
    if (h === null || y > h) h = y;
  }
  for (const P of PASSAGES) {
    const t = segT(x, z, P.a[0], P.a[1], P.b[0], P.b[1]);
    const cx = P.a[0] + (P.b[0] - P.a[0]) * t, cz = P.a[1] + (P.b[1] - P.a[1]) * t;
    if (Math.hypot(x - cx, z - cz) > P.w * 0.5 + grow) continue;
    let y;
    if (P.stairs) { const k = Math.min(P.stairs, Math.floor(t * (P.stairs + 1))); y = P.a[2] + (P.b[2] - P.a[2]) * (k / P.stairs); }
    else y = P.a[2] + (P.b[2] - P.a[2]) * t + bump(x, z);
    if (h === null || y > h) h = y;
  }
  const bf = bridgeFloor(x, z); if (bf !== null && (h === null || bf > h)) h = bf;
  const mf = mawFloor(x, z); if (mf !== null && (h === null || mf > h)) h = mf;
  return h;
}
/** stairs passages: which one (if any) a point is on (the visible floor skips these; build.js lays steps) */
export function onStairs(x, z, pad = 0) {
  for (const P of PASSAGES) {
    if (!P.stairs) continue;
    const t = segT(x, z, P.a[0], P.a[1], P.b[0], P.b[1]);
    const cx = P.a[0] + (P.b[0] - P.a[0]) * t, cz = P.a[1] + (P.b[1] - P.a[1]) * t;
    if (t > 0.02 && t < 0.98 && Math.hypot(x - cx, z - cz) < P.w * 0.5 + pad) return P;
  }
  return null;
}
/** walkable floor height (collision), or null: the floor must exist and the rock must be a body width away */
export function caveFloor(x, z) {
  const h = floorRaw(x, z);
  if (h === null) return null;
  if (bridgeFloor(x, z) !== null && Math.abs(bridgeFloor(x, z) - h) < 1e-6) return h; // the bridge: open air both sides, by design
  if (caveSDF(x, h + 1.1, z) > -0.55) return null;
  return h;
}
// ---------------------------------------------------------------- FUN:move: physical freedom (mission 01)
// The walkable floor above is the "intended" one. caveGround() adds, for a body that asks for it, the rest
// of the rock: the floor tucked under the walls where a slimmer or lower body still fits (squeezing,
// crouching, crawling), and the top of any lump, shelf or bulge of the shell itself that is flat enough to
// stand on. caveCeiling() finds the rock overhead (auto-crouch, crawl, head bonks, room over a ledge).
// Both stay inside the cave's footprint and its height band, so the other realms are never touched.
const SHELL_SLOPE = 0.62;                  // the surface normal's y must be at least this (about 52 degrees)
const inCave = (x, z, y) => y > -6 && y < 24 && floorRaw(x, z, 1.6) !== null;
/** does a body (r = radius, h = the lowest height it may take) fit standing at (x, h0, z)? */
export function bodyFits(x, h0, z, body) {
  const r = body.r, H = body.h;
  if (caveSDF(x, h0 + H * 0.5, z) > -(r + 0.05)) return false;   // the body's middle
  if (caveSDF(x, h0 + 0.22, z) > -r * 0.6) return false;         // the feet
  return caveSDF(x, h0 + H - 0.05, z) < -0.06;                    // the head
}
/** the highest air-over-rock surface at (x, z) between minY and maxY, or null */
export function shellTop(x, z, maxY, minY) {
  const dy = 0.15;
  let air = caveSDF(x, maxY, z) < 0;
  for (let y = maxY - dy; y >= minY; y -= dy) {
    const a = caveSDF(x, y, z) < 0;
    if (air && !a) { let lo = y, hi = y + dy; for (let k = 0; k < 4; k++) { const m = (lo + hi) / 2; if (caveSDF(x, m, z) < 0) hi = m; else lo = m; } return hi; }
    air = a;
  }
  return null;
}
function shellFlat(x, y, z) {
  const e = 0.12, gx = caveSDF(x + e, y, z) - caveSDF(x - e, y, z), gy = caveSDF(x, y + e, z) - caveSDF(x, y - e, z), gz = caveSDF(x, y, z + e) - caveSDF(x, y, z - e);
  return -gy / (Math.hypot(gx, gy, gz) || 1) > SHELL_SLOPE; // (the field grows into the rock: up is -grad)
}
/**
 * The cave's ground for a moving body: the intended floor wherever it exists, else (when the caller passes
 * maxY and a body) the tucked floor or the shell's own surfaces, if the body fits there. Called as a
 * CollisionWorld ground provider g(x, z, maxY, body); with only (x, z) it is exactly caveFloor().
 */
export function caveGround(x, z, maxY, body) {
  const h0 = caveFloor(x, z);
  if (h0 !== null || maxY === undefined || !body || !inCave(x, z, maxY)) return h0;
  let best = null;
  const hr = floorRaw(x, z, 0.9);
  if (hr !== null && hr <= maxY && bodyFits(x, hr, z, body)) best = hr;
  const lo = Math.max(maxY - 2.6, (hr ?? floorRaw(x, z, 1.6)) + 0.12);
  if (maxY > lo) {
    const ys = shellTop(x, z, maxY, lo);
    if (ys !== null && (best === null || ys > best) && shellFlat(x, ys, z) && bodyFits(x, ys, z, body)) best = ys;
  }
  return best;
}
/** the rock overhead: absolute y of the first rock above (x, yFrom, z) within maxH, Infinity if none, null outside the cave */
export function caveCeiling(x, z, yFrom, maxH = 3) {
  if (!inCave(x, z, yFrom)) return null;
  for (let s = 0.3; s < maxH; s += 0.12) if (caveSDF(x, yFrom + s, z) > -0.08) return yFrom + s;
  return Infinity;
}
export function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

// ---------------------------------------------------------------- where things are
export const SWORD = { x: 18.6, z: 8.6 };
export const SPOTS = {
  spawn: [0, 25.2], spawnYaw: 0,                       // facing -Z: down the stairs into the hall
  ritual: [-14, -11],
  cube: [-16.6, 13.6], cubeStandToward: [-11.6, 11.2],
  car: { x: 15.8, z: 20.9, yaw: -2.39 },               // nose out of the alcove, toward the hall
  carPylon: { x: -2.6, z: 3.4, s: 0.62, yaw: Math.PI - 0.6 }, // the KEATLAND MOTORS pylon, by the car's nose (car-local)
  leaf: { x: 15.4, z: -13.1, toward: [9.5, -6.5] },
  bigWaters: { x: -51.3, z: -9.6, toward: [-39, 1] },                  // SW alcove of the portal rotunda, facing its centre
  clockwild: { x: -51.3, z: 11.6, toward: [-39, 1] },                  // NW alcove of the portal rotunda, facing its centre
  rotunda: [-39, 1],
  log: { x: -9.6, z: 22.3, toward: [-4, 23.4] },       // the log's mouth; it runs back into the pocket
  heart: [-14, 10.6, -11.2],
  abyss: [-44, 6, 1], balconyEdgeX: -21,                               // (legacy: the abyss is now the floored portal rotunda)
  bounds: { x0: -66, x1: 26, y0: -30, y1: 40, z0: -64, z1: 32 },
};
