// A hole in the top of a rock. A poke goes in and, more often than not, something in there holds the
// finger for a moment before letting go with a pop. A pat over it: it breathes out, slowly, warm.
import * as THREE from 'three';
import { onWall, stoneMat, lumpy, vcMat, mergeLocal } from './kit.js';

export function makeHole({ anchor, quality, sounds, ground, collision, rng = Math.random }) {
  const mob = !!quality?.mobile, H = 0.8, R = 0.44;
  const group = new THREE.Group(); group.name = 'oddity:hole';
  // the rock: a lumpy, slightly tapered drum against the wall, flat on top
  const g = lumpy(new THREE.CylinderGeometry(R * 0.72, R, H, mob ? 9 : 13, 3), 0.11, 31, (v) => v.y > H / 2 - 1e-3 && Math.hypot(v.x, v.z) < 0.2);
  g.translate(0, H / 2, 0);
  const rock = new THREE.Mesh(g, stoneMat(quality, 0x8a7662)); rock.userData.still = true; group.add(rock);
  // the hole: a dark mouth with a soft rim that tightens and loosens
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.045, mob ? 10 : 16), new THREE.MeshBasicMaterial({ color: 0x050302 }));
  mouth.rotation.x = -Math.PI / 2; mouth.position.set(0.03, H + 0.004, 0.06);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, mob ? 5 : 7, mob ? 12 : 18), stoneMat(quality, 0x3a2e26));
  rim.rotation.x = -Math.PI / 2; rim.position.copy(mouth.position);
  group.add(mouth, rim); const gap = mergeLocal([mouth, rim], vcMat(quality), group, mouth.position.clone()); // the dark mouth and its soft rim: one mesh, scaled as it tightens
  // stand it on the floor a hand off the wall, turned to face out
  onWall(group, anchor, R + 0.06); group.rotation.set(0, Math.atan2(anchor.nx, anchor.nz), 0);
  const fl = ground(group.position.x, group.position.z); group.position.y = (fl ?? anchor.floor) - 0.04;
  collision?.addObstacle({ x: group.position.x, z: group.position.z, r: R * 0.9 });
  group.updateMatrixWorld(true);
  const at = gap.getWorldPosition(new THREE.Vector3());

  let grip = 0, gripT = 0, breathe = 0, lastHeld = false;
  const self = {
    kind: 'hole', group, at, r: 0.32, reach: 2.3,
    state: { held: 0, breaths: 0, holding: false },
    style: () => (rng() < 0.7 ? 'poke' : 'pat'),
    target(style) {
      if (style === 'pat') return { pat: true, at: (o) => o.copy(at), onSlap: () => { breathe = 1; self.state.breaths++; sounds.breath(at); } };
      const catches = rng() < 0.75 || !lastHeld; // usually; never twice in a row without
      lastHeld = catches;
      return {
        hold: catches ? 0.8 + rng() * 0.9 : 0,
        onPoke: () => { if (catches) { self.state.holding = true; self.state.held++; grip = 1; sounds.suck(at); } else sounds.tick(at); },
        onRelease: () => { self.state.holding = false; grip = 0; gripT = 0.25; sounds.pop(at); },
      };
    },
    update(dt, t) {
      gripT = Math.max(0, gripT - dt); breathe = Math.max(0, breathe - dt * 0.6);
      const s = grip ? 0.72 + 0.04 * Math.sin(t * 19) : 1 + gripT * 1.2 + 0.25 * Math.sin(breathe * Math.PI) ; // tight on the finger, loose after
      const k = grip ? 0.72 + 0.04 * Math.sin(t * 19) : s; gap.scale.set(k, 1 + (grip ? 0.3 : 0), k);
    },
  };
  return self;
}
