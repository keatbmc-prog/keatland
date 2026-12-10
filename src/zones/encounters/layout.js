// The Encounters woods: one place for the plan (terrain, the farm pond, the creek, the oak mott, the
// juniper brakes, the limestone ledges, the pasture fence) so the biome, the critters and collision
// agree. Local coordinates: x east, z south, y up; world = EN + local.
import * as THREE from 'three';
import { fbm3 } from '../../core/noise.js';
import { V, mulberry } from './kit.js';

export const EN = new THREE.Vector3(900, -300, 0);
export const RB = 42; // walkable radius (wobbly)
export const boundR = (a) => RB * (1 + 0.06 * Math.sin(a * 3 + 0.4) + 0.05 * Math.sin(a * 5 + 1.3));
export const POND = { x: 14, z: -12, r: 8.5, level: -0.62 };
export const pondR = (a) => POND.r * (1 + 0.12 * Math.sin(a * 2 + 0.6) + 0.07 * Math.sin(a * 5 + 2));
export const ARRIVAL = { x: 0, z: 33, yaw: 0 }; // facing north (-z)
export const STUMP = { x: 3.2, z: 29.5 };
export const GROTTO = { x: 4.4, z: -9.5 }; // the toad grotto on the pond's west shore
export const KING = { x: 6.6, z: -12.2 }; // the toad king's stone, at the water
export const OUTCROP = { x: -25, z: -3 };
export const MEADOW = { x: 14, z: 17 };
export const MOTT = { x: -6, z: 4 };
export const DEPARTURE = new THREE.CatmullRomCurve3(
  [[15, 17], [20, 14], [22, 9], [23.5, 3], [27.5, -1.4], [34, -2], [41, -5], [49, -5]]
    .map(([x, z]) => V(x, 0, z))
);
const trailPoints = DEPARTURE.getSpacedPoints(100);
export function trailDistance(x, z) {
  if (x < 10 || z > 22 || z < -13) return Infinity;
  let distance = Infinity;
  for (const p of trailPoints) distance = Math.min(distance, (x - p.x) ** 2 + (z - p.z) ** 2);
  return Math.sqrt(distance);
}
export const walkableGround = (x, z) => Math.hypot(x, z) <= boundR(Math.atan2(z, x)) || trailDistance(x, z) < 5.4;

// the creek: out of the pond's south-west lip, winding off the south-west edge
export const CREEK = new THREE.CatmullRomCurve3([[8.5, -5.5], [5, 0], [-1, 6], [-8, 9], [-13, 15], [-18, 22], [-26, 27], [-36, 30]].map(([x, z]) => V(x, 0, z)));
const creekPts = CREEK.getSpacedPoints(160);
export function creekDist(x, z) { let m = 1e9, k = 0; for (let i = 0; i < creekPts.length; i++) { const p = creekPts[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < m) { m = d; k = i; } } return { d: Math.sqrt(m), t: k / (creekPts.length - 1) }; }
export const CREEK_W = 1.4;

function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
/** local terrain height */
export function hAt(x, z) {
  let h = 0.55 * fbm3(x * 0.045, 0.3, z * 0.045, 3) + 0.12 * fbm3(x * 0.25, 1.7, z * 0.25, 2);
  const r = Math.hypot(x, z), a = Math.atan2(z, x);
  h += 2.6 * smooth(RB * 0.78, RB * 1.25, r) * (0.7 + 0.3 * Math.sin(a * 4)); // hills close the woods in
  const dp = Math.hypot(x - POND.x, z - POND.z) / pondR(Math.atan2(z - POND.z, x - POND.x));
  h -= 1.55 * (1 - smooth(0.55, 1.12, dp)); // the pond basin
  const c = creekDist(x, z); h -= 0.42 * (1 - smooth(CREEK_W * 0.35, CREEK_W * 1.25, c.d)) * smooth(0.0, 0.05, c.t); // the creek bed
  const dO = Math.hypot(x - OUTCROP.x, z - OUTCROP.z); h += 0.9 * (1 - smooth(4, 10, dO)); // the limestone rise
  return h;
}
export const inPond = (x, z, margin = 0) => Math.hypot(x - POND.x, z - POND.z) < pondR(Math.atan2(z - POND.z, x - POND.x)) - margin;
export const pondEdgeR = (a) => pondR(a) * 0.86; // where the water meets the bank (the basin profile)

/** the fixed features (deterministic), shared by the biome builder and the critter placer */
export function features(detail = 1) {
  const rng = mulberry(77);
  const F = { oaks: [], junipers: [], logs: [], rocks: [], posts: [], snag: null, grotto: [], webs: [], flowers: [], ledges: [] };
  const clear = (x, z, r) => {
    if (Math.hypot(x - ARRIVAL.x, z - ARRIVAL.z) < 5 + r || Math.hypot(x - STUMP.x, z - STUMP.z) < 2 + r) return false;
    if (Math.abs(x - ARRIVAL.x) < 5 + r && z > ARRIVAL.z - 16 && z < ARRIVAL.z + 2) return false; // the first sightline, from the log into the woods
    if (Math.hypot(x - POND.x, z - POND.z) < pondR(Math.atan2(z - POND.z, x - POND.x)) + 1.2 + r) return false;
    if (creekDist(x, z).d < CREEK_W + 0.8 + r) return false;
    if (Math.hypot(x - GROTTO.x, z - GROTTO.z) < 3.5 + r) return false;
    return true;
  };
  const far = (list, x, z, d) => list.every((o) => Math.hypot(o.x - x, o.z - z) > d + (o.r || 0));
  // live oaks: the mott, plus a few scattered
  for (const [x, z, s] of [[-6, 4, 1.15], [-11, -1, 0.95], [-2, -2.5, 0.9], [-10, 9, 0.85], [-1.5, 10.5, 0.8], [6, 24, 0.85], [-17, 18, 0.9], [20, 5, 0.8], [-20, -16, 0.95], [27, -6, 0.75]]) F.oaks.push({ x, z, s, r: 0.32 * s, seed: rng() * 100 });
  // junipers: brakes on the north-west and round the rim, a few in the open
  const nJ = Math.round(70 + 60 * detail);
  for (let t = 0; F.junipers.length < nJ && t < 6000; t++) {
    const a = rng() * Math.PI * 2, rr = boundR(a) * (0.62 + 0.42 * Math.pow(rng(), 0.6));
    let x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (rng() < 0.3) { x = -18 + (rng() - 0.5) * 22; z = -18 + (rng() - 0.5) * 18; } // the north-west brake
    const s = 0.7 + rng() * 0.75;
    if (!clear(x, z, 0.8) || !far(F.oaks, x, z, 3.2) || !far(F.junipers, x, z, 1.6 * s)) continue;
    if (Math.hypot(x - MEADOW.x, z - MEADOW.z) < 9) continue;
    if (Math.hypot(x - OUTCROP.x, z - OUTCROP.z) < 5) continue;
    F.junipers.push({ x, z, s, r: 0.22 * s, seed: rng() * 100 });
  }
  // fallen logs (deadwood) and the snag standing in the pond
  for (const [x, z, a, L] of [[-9, -17, 0.6, 5], [-15, 7, 2.1, 4], [11, 3, 1.2, 3.6]]) F.logs.push({ x, z, a, L, r: 0.32 });
  F.snag = { x: POND.x + 3.2, z: POND.z - 2.4 };
  // limestone: the outcrop ledges, the grotto ring, and loose rocks
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + 0.3; F.ledges.push({ x: OUTCROP.x + Math.cos(a) * (2 + rng() * 3), z: OUTCROP.z + Math.sin(a) * (2 + rng() * 3.5), s: 0.9 + rng() * 0.9 }); }
  for (let i = 0; i < 9; i++) { const a = -1.2 + i / 8 * 2.9; F.grotto.push({ x: GROTTO.x + Math.cos(a + Math.PI) * 2.6, z: GROTTO.z + Math.sin(a + Math.PI) * 2.2, s: 0.38 + rng() * 0.32 }); }
  for (let t = 0; F.rocks.length < 22 && t < 800; t++) { const x = (rng() - 0.5) * 70, z = (rng() - 0.5) * 70; if (Math.hypot(x, z) > RB * 0.85 || !clear(x, z, 0.5) || !far(F.oaks, x, z, 2) || !far(F.junipers, x, z, 1)) continue; F.rocks.push({ x, z, s: 0.25 + rng() * 0.55 }); }
  // pond-edge rocks (wet)
  for (let i = 0; i < 6; i++) { const a = 1.9 + i * 0.55; F.rocks.push({ x: POND.x + Math.cos(a) * pondEdgeR(a) * 1.05, z: POND.z + Math.sin(a) * pondEdgeR(a) * 1.05, s: 0.35 + rng() * 0.3, wet: true }); }
  // the pasture fence along the east rim
  for (let i = 0; i < 9; i++) { const z = 2 + i * 3.1; F.posts.push({ x: 27.5 + Math.sin(i * 0.7) * 0.6 - i * 0.18, z, r: 0.12 }); }
  // orb webs strung between juniper/oak pairs near the paths
  const trees = [...F.oaks, ...F.junipers.filter((j) => Math.hypot(j.x, j.z) < 30)];
  for (let i = 0; i < trees.length && F.webs.length < 4; i += 7) { const a = trees[i]; const b = trees.filter((o) => o !== a).sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z))[0]; const d = Math.hypot(b.x - a.x, b.z - a.z); if (d > 2.6 && d < 6) F.webs.push({ a, b }); }
  // the wildflower patch in the meadow
  for (let i = 0; i < 40; i++) { const a = rng() * 6.283, r = Math.sqrt(rng()) * 5; F.flowers.push({ x: MEADOW.x - 6 + Math.cos(a) * r, z: MEADOW.z - 3 + Math.sin(a) * r * 0.8, c: i % 3 }); }
  // Trees along the extension keep the clearing around the departure arch small.
  for (let i = 0; i < 8; i++) {
    const [x, z] = [[38, -8], [40, -0.5], [43, -9], [44, -0.7], [47, -9], [47, -1.1], [51, -9], [52, -1.4]][i];
    F.junipers.push({ x, z, s: 1.05 + rng() * 0.35, seed: rng() * 100 });
  }
  return F;
}
