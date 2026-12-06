// The cavern's incidental oddities (mission section 03): a small registry of reusable pieces placed by
// config (./config.js). Each piece is a factory returning
//   { kind, group, at (world hotspot), r (aim radius), reach, style() -> 'poke'|'slap'|'pat',
//     target(style) -> fpBody reach target { onPoke?, hold?, onRelease?, onSlap?, pat?, at? }, update(dt, t, camera) }
// The hand finds them through aim(camera): whatever oddity the view ray passes close to, within arm's
// reach. Nothing here shows text, gives anything, or opens anything.
import * as THREE from 'three';
import { floorRaw } from '../world/cavern/plan.js';
import { wallAnchor } from './anchor.js';
import { vcMat, bakeStill } from './kit.js';
import { ODDITIES } from './config.js';
import { oddSounds } from './sounds.js';
import { createGrabbables } from './grabbable.js';
import { makeHole } from './hole.js';
import { makeEye } from './eye.js';
import { makeKnocker } from './knocker.js';
import { makeDispenser } from './dispenser.js';

export const ODDITY_KINDS = { hole: makeHole, eye: makeEye, knocker: makeKnocker, dispenser: makeDispenser };

export function buildOddities({ scene, quality, collision, getAudio, physics = null, config = ODDITIES, rng = Math.random }) {
  const root = new THREE.Group(); root.name = 'oddities'; scene.add(root);
  const ground = (x, z) => floorRaw(x, z);
  const sounds = oddSounds(getAudio);
  const grabbables = createGrabbables({ scene: root, collision, ground, quality, physics });
  const list = [];
  for (const c of config) {
    const make = ODDITY_KINDS[c.kind], anchor = make && wallAnchor(c);
    if (!anchor) { console.warn('oddity: no wall for', c); continue; }
    const o = make({ anchor, quality, sounds, ground, collision, grabbables, rng });
    root.add(o.group); list.push(o);
  }
  bakeStill(list.map((o) => o.group), root, vcMat(quality)); // everything that does not move: one draw call (the lane's phone budget is 6)
  const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector3();
  const WAKE = 18 * 18; // further than this, an oddity does not tick at all
  return {
    root, list, grabbables,
    byKind: (k) => list.find((o) => o.kind === k),
    /** the oddity under the view ray within reach, as a gesture: { kind, style, target } (or null) */
    aim(camera) {
      camera.getWorldPosition(_o); camera.getWorldDirection(_d);
      let best = null, bestT = Infinity;
      for (const o of list) {
        _v.copy(o.at).sub(_o); const t = _v.dot(_d);
        if (t < 0.15 || t > o.reach || t > bestT) continue;
        if (_v.addScaledVector(_d, -t).length() > o.r) continue;
        best = o; bestT = t;
      }
      if (!best) return null;
      const s = best.style();
      return { kind: best.kind, style: s === 'pat' ? 'slap' : s, target: best.target(s) };
    },
    update(dt, t, camera) {
      grabbables.update(dt);
      for (const o of list) if (o.at.distanceToSquared(camera.position) < WAKE) o.update(dt, t, camera);
    },
  };
}
