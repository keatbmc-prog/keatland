// A freestanding stone podium, waist high, standing out in the landing grotto: a worn stone button in its
// shaft and a dark slot in the capital above it. Poke the button: it sinks, something grinds inside, and a
// small wooden stool tumbles out of the slot onto the floor beside the podium. They land where they land
// (on each other, too), and stay. When there is no more room, the button goes in and it only rattles.
// The stool itself is handed to the grabbable physics through the adapter (./grabbable.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stoneMat, lumpy } from './kit.js';

export const STOOL = { r: 0.2, h: 0.45 };
/** what the physics is told about it: a small box the size of the seat and legs */
export const STOOL_KIND = { name: 'stool', make: (q) => makeStool(q), shape: { type: 'box', hx: 0.2, hy: 0.225, hz: 0.2, r: STOOL.r, h: STOOL.h }, mass: 1 };
let stoolGeo = null, stoolMat = null;
/** one small three-legged stool (shared geometry / material, so many cost one program) */
export function makeStool(quality) {
  if (!stoolGeo) {
    const mob = !!quality?.mobile, s = mob ? 8 : 14, parts = [];
    const seat = new THREE.CylinderGeometry(STOOL.r, STOOL.r * 0.96, 0.045, s); seat.translate(0, STOOL.h - 0.0225, 0); parts.push(seat);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2, leg = new THREE.CylinderGeometry(0.017, 0.022, STOOL.h - 0.04, mob ? 5 : 7);
      leg.rotateZ(0.12); leg.rotateY(-a); leg.translate(Math.cos(a) * STOOL.r * 0.66, (STOOL.h - 0.04) / 2, Math.sin(a) * STOOL.r * 0.66); parts.push(leg);
    }
    stoolGeo = mergeGeometries(parts.map((p) => p.toNonIndexed()), false); stoolGeo.computeVertexNormals();
    stoolMat = stoneMat(quality, 0x7a5232);
  }
  const m = new THREE.Mesh(stoolGeo, stoolMat); m.name = 'stool'; m.userData.grabbable = { kind: 'stool', ...STOOL };
  return m;
}

const PODIUM = { out: 1.7, h: 0.95, r: 0.4, stand: 0.3 }; // how far from the wall it stands, how tall, its footprint
export function makeDispenser({ anchor, quality, sounds, grabbables, collision, ground, rng = Math.random }) {
  const mob = !!quality?.mobile, seg = mob ? 10 : 16;
  // stand it out from the wall on the floor (walk it back toward the wall if the floor ends first)
  let d = PODIUM.out, px = anchor.x + anchor.nx * d, pz = anchor.z + anchor.nz * d, fy = ground?.(px, pz);
  while ((fy === null || fy === undefined) && d > 0.6) { d -= 0.2; px = anchor.x + anchor.nx * d; pz = anchor.z + anchor.nz * d; fy = ground?.(px, pz); }
  if (fy === null || fy === undefined) fy = anchor.floor;
  const yaw = Math.atan2(anchor.nx, anchor.nz); // local +Z faces out into the grotto
  const group = new THREE.Group(); group.name = 'oddity:dispenser'; group.position.set(px, fy, pz); group.rotation.y = yaw;
  const still = (geo, color, y) => { const m = new THREE.Mesh(lumpy(geo, 0.025, 11 + Math.round(y * 10)), stoneMat(quality, color)); m.position.y = y; m.userData.still = true; group.add(m); return m; };
  still(new THREE.CylinderGeometry(0.34, 0.38, 0.14, seg), 0x7d6d5b, 0.07);       // plinth
  still(new THREE.CylinderGeometry(0.235, 0.27, 0.64, seg, 3), 0x8f7e69, 0.46);   // the worn shaft
  still(new THREE.CylinderGeometry(0.35, 0.27, 0.16, seg), 0x86745f, 0.84);       // capital, wider than the shaft
  still(new THREE.CylinderGeometry(0.37, 0.35, 0.05, seg), 0x76664f, 0.935);      // lid
  const boss = still(new THREE.CylinderGeometry(0.1, 0.12, 0.07, mob ? 8 : 12), 0xa38f77, 0.5); boss.rotation.x = Math.PI / 2; boss.position.z = 0.25; // a ring of stone round the button
  const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.075), new THREE.MeshBasicMaterial({ color: 0x030202 }));
  slot.position.set(0, 0.84, 0.352); slot.userData.still = true; group.add(slot);
  const button = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.06, mob ? 8 : 14), stoneMat(quality, 0x8a7a64));
  button.rotation.x = Math.PI / 2; button.position.set(0, 0.5, 0.3); group.add(button);
  group.updateMatrixWorld(true);
  const at = group.localToWorld(new THREE.Vector3(0, 0.5, 0.34));
  const mouth = group.localToWorld(new THREE.Vector3(0, 0.78, 0.5)); // just in front of the slot
  const outDir = new THREE.Vector3(anchor.nx, 0, anchor.nz).normalize();
  collision?.addObstacle({ x: px, z: pz, r: PODIUM.r, standR: PODIUM.stand, top: fy + PODIUM.h, kind: 'podium' });

  let press = 0, cool = 0, drop = -1;
  const _p = new THREE.Vector3(), _v = new THREE.Vector3();
  const self = {
    kind: 'dispenser', group, at, r: 0.2, reach: 2.3, podium: { x: px, z: pz, y: fy, yaw },
    state: { presses: 0, dispensed: 0, empty: 0, get press() { return press; } },
    style: () => 'poke',
    target(style) {
      if (style === 'slap') return { onSlap: () => { press = Math.max(press, 0.3); } }; // a slap barely moves it
      return { onPoke: () => {
        self.state.presses++; press = 1;
        if (cool > 0) return; cool = 1.1;
        if (grabbables.canSpawn()) { sounds.clunk(at); drop = 0.75; } else { self.state.empty++; sounds.rattle(at); }
      } };
    },
    update(dt) {
      cool = Math.max(0, cool - dt); press = Math.max(0, press - dt * 2.2);
      button.position.z = 0.31 - 0.035 * Math.min(1, press * 1.6);
      if (drop >= 0) {
        drop -= dt;
        if (drop < 0) {
          _p.copy(mouth); _p.x += (rng() - 0.5) * 0.1; _p.z += (rng() - 0.5) * 0.1;
          _v.copy(outDir).multiplyScalar(1.3 + rng() * 0.7); _v.x += (rng() - 0.5) * 1.0; _v.z += (rng() - 0.5) * 1.0; _v.y = 0.7; // out of the slot, onto the floor beside the podium
          const h = grabbables.spawn(STOOL_KIND, _p, _v, rng() * Math.PI * 2);
          if (h) { self.state.dispensed++; }
          else { self.state.empty++; sounds.rattle(at); }
        }
      }
    },
  };
  return self;
}
