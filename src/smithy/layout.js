// The Smithy's plan: one place for where things stand, so the build, the collision, the physics surfaces,
// the forging stations and the demonstration agree. Local metres: +x to the right as you face the back
// wall, +z out of the open front of the bay (toward the woods), y = 0 the dirt floor.
// The shop is a lean-to bay under rusty corrugated tin, salvaged garage door panels for windbreaks,
// a dirt floor, the woods at dusk outside. Far from everything else in the shared scene.
import * as THREE from 'three';

export const SM = new THREE.Vector3(-420, -200, 520); // the bay's floor centre, in world space
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** local -> world */
export const W = (x, y, z) => new THREE.Vector3(SM.x + x, SM.y + y, SM.z + z);

export const BAY = { x0: -6.2, x1: 6.2, z0: -4.6, z1: 4.6, back: 3.7, front: 2.75 }; // tin walls on three sides; roof slopes back (high) to front
export const APRON = { z1: 7.6, x0: -6.4, x1: 6.6 }; // the packed dirt outside the open front, where the woods begin

export const SPOTS = {
  forge: { x: -3.9, z: -3.55, bed: { x0: -4.25, x1: -3.55, z0: -3.85, z1: -3.25, y: 0.8 }, top: 0.86 },
  bellows: { x: -5.35, z: -3.45, handle: V(-5.3, 1.32, -2.85) },
  anvil: { x: -1.55, z: -1.15, face: { x0: -1.86, x1: -1.24, z0: -1.235, z1: -1.065, y: 0.8 }, horn: { x0: -1.24, x1: -0.96, z0: -1.2, z1: -1.1, y: 0.76 } },
  toolTable: { x0: -0.95, x1: -0.25, z0: -2.15, z1: -1.65, y: 0.74 },
  quench: { x: -3.0, z: -1.05, r: 0.29, rim: 0.78, water: 0.68, bottom: 0.14 },
  shelf: { x0: -0.2, x1: 1.6, z0: -4.45, z1: -4.05, y: 0.56 },
  grinder: { x: 2.95, z: -3.95, bench: { x0: 2.2, x1: 3.7, z0: -4.5, z1: -3.6, y: 0.9 }, platen: V(2.95, 1.17, -3.66), normal: V(0, 0, 1) },
  bench: { x0: 4.95, x1: 5.95, z0: -3.2, z1: 1.3, y: 0.9 },
  whetstone: V(5.3, 0.95, -0.35),
  smithStool: { x: -2.35, z: -4.0 },
  bell: V(-2.95, 1.62, -4.25),
  bulb: V(0.6, 2.55, -1.0),
  gallery: { x: -6.05, z0: -0.4, z1: 4.0, y0: 0.95, y1: 2.3 }, // the handmade works wall: the left wall's front half
  display: { x: 6.08, z0: -3.1, z1: 1.2, y0: 1.25, y1: 2.35 },  // finished pieces on the pegboard over the bench
  stone: { x: 4.5, z: 6.35, yaw: Math.PI + 0.42 }, // the other half of the sword's stone: the way back
};
export const ARRIVAL = { pos: W(3.75, 0, 5.05), yaw: 0.36 }; // just out of the stone, looking into the bay

/** the shop's walkable floor (null outside it); the quench drum is a hole in it (its own bottom) */
export function smithyFloor(x, z) {
  const lx = x - SM.x, lz = z - SM.z;
  if (lz < BAY.z0 + 0.08 || lz > APRON.z1) return null;
  if (lz < BAY.z1 - 0.1 ? (lx < BAY.x0 + 0.08 || lx > BAY.x1 - 0.08) : (lx < APRON.x0 || lx > APRON.x1)) return null;
  const q = SPOTS.quench; if (Math.hypot(lx - q.x, lz - q.z) < q.r) return null;
  return SM.y;
}
