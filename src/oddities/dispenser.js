// A worn stone nub in the wall with a dark slot above it. Poke it: it sinks, something grinds behind the
// rock, and a small wooden stool drops out of the slot. They land where they land (on each other, too),
// and stay. When there is no more room, the button goes in and the mechanism only rattles.
// The stool itself is handed to the grabbable physics through the adapter (./grabbable.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { onWall, stoneMat, lumpy } from './kit.js';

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

export function makeDispenser({ anchor, quality, sounds, grabbables, rng = Math.random }) {
  const mob = !!quality?.mobile;
  const group = onWall(new THREE.Group(), anchor, -0.02); group.name = 'oddity:dispenser';
  const boss = new THREE.Mesh(lumpy(new THREE.CylinderGeometry(0.11, 0.14, 0.12, mob ? 8 : 12), 0.02, 3), stoneMat(quality, 0x4a3e33));
  boss.rotation.x = Math.PI / 2; boss.userData.still = true; group.add(boss);
  const button = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.06, mob ? 8 : 14), stoneMat(quality, 0x8a7a64));
  button.rotation.x = Math.PI / 2; group.add(button);
  // the slot, higher up: a lip of stone round a dark opening
  const lip = new THREE.Mesh(lumpy(new THREE.BoxGeometry(0.62, 0.2, 0.12, 2, 1, 1), 0.03, 9), stoneMat(quality, 0x463a30));
  lip.position.set(0, 0.62, 0); lip.userData.still = true; group.add(lip);
  const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.1), new THREE.MeshBasicMaterial({ color: 0x030202 }));
  slot.position.set(0, 0.62, 0.062); slot.userData.still = true; group.add(slot);
  group.updateMatrixWorld(true);
  const at = group.localToWorld(new THREE.Vector3(0, 0, 0.09));
  const mouth = group.localToWorld(new THREE.Vector3(0, 0.52, 0.24));
  const outDir = new THREE.Vector3(anchor.nx, 0, anchor.nz).normalize();

  let press = 0, cool = 0, drop = -1;
  const _p = new THREE.Vector3(), _v = new THREE.Vector3();
  const self = {
    kind: 'dispenser', group, at, r: 0.2, reach: 2.3,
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
      button.position.z = 0.07 - 0.035 * Math.min(1, press * 1.6);
      if (drop >= 0) {
        drop -= dt;
        if (drop < 0) {
          _p.copy(mouth); _p.x += (rng() - 0.5) * 0.16; _p.z += (rng() - 0.5) * 0.16;
          _v.copy(outDir).multiplyScalar(1.7 + rng() * 0.6); _v.x += (rng() - 0.5) * 0.7; _v.z += (rng() - 0.5) * 0.7; _v.y = 0.9; // out past the curl of the floor into the wall
          const h = grabbables.spawn(STOOL_KIND, _p, _v, rng() * Math.PI * 2);
          if (h) { self.state.dispensed++; if (grabbables.backend === 'fallback') h.onRest = () => sounds.clatter(h.obj.position); }
          else { self.state.empty++; sounds.rattle(at); }
        }
      }
    },
  };
  return self;
}
