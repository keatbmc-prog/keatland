// A patch of different stone in the wall, and something behind it. Slap it and, after a moment, it knocks
// back: as many times as you slapped (give or take one, now and then). Poke it: one tiny tick. Sometimes it
// says nothing at all, and answers much later, when you have stopped waiting.
import * as THREE from 'three';
import { onWall, stoneMat, lumpy, vcMat } from './kit.js';

export function makeKnocker({ anchor, quality, sounds, rng = Math.random }) {
  const mob = !!quality?.mobile;
  const group = onWall(new THREE.Group(), anchor, -0.03); group.name = 'oddity:knocker';
  // a shallow, flattened dome of paler stone, sunk into the wall so the cave's own lumps can't swallow it
  const g = lumpy(new THREE.SphereGeometry(0.32, mob ? 9 : 14, mob ? 6 : 9), 0.05, 11);
  g.scale(1, 0.78, 0.22);
  const patch = new THREE.Mesh(g, stoneMat(quality, 0x6e6252)); group.add(patch); // the one animated part: its own mesh
  group.updateMatrixWorld(true);
  const at = group.localToWorld(new THREE.Vector3(0, 0, 0.07));

  let count = 0, win = 0, queue = [], late = 0, pulse = 0, lateN = 0;
  const answer = (n, delay, kind = 'knock') => { for (let i = 0; i < n; i++) queue.push({ t: delay + i * (0.26 + rng() * 0.06), kind }); };
  const self = {
    kind: 'knocker', group, at, r: 0.34, reach: 2.4,
    state: { knocks: 0, ticks: 0, get pending() { return queue.length + (win > 0 ? count : 0); } },
    style: () => (rng() < 0.75 ? 'slap' : 'poke'),
    target(style) {
      if (style === 'slap') return { onSlap: () => { count++; win = 1.5; pulse = 0.12; } };
      return { onPoke: () => { if (!queue.length && win <= 0) answer(1, 0.8 + rng() * 0.5, 'tick'); } };
    },
    update(dt, t, cam) {
      if (win > 0) {
        win -= dt;
        if (win <= 0) { // the slaps are over: it decides what to say
          const r = rng();
          if (r < 0.12) { late = 5 + rng() * 4; lateN = count; } // nothing... for now
          else answer(r > 0.85 ? count + 1 : count, 0.3 + rng() * 0.4);
          count = 0;
        }
      }
      if (late > 0) { late -= dt; if (late <= 0) answer(Math.max(1, lateN), 0); }
      for (let i = queue.length - 1; i >= 0; i--) {
        const q = queue[i]; q.t -= dt;
        if (q.t <= 0) { queue.splice(i, 1); if (q.kind === 'tick') { self.state.ticks++; sounds.tick(at); pulse = Math.max(pulse, 0.05); } else { self.state.knocks++; sounds.knock(at); pulse = 0.18; } }
      }
      pulse = Math.max(0, pulse - dt);
      const k = pulse > 0 ? Math.sin(pulse * 60) * pulse * 0.25 : 0;
      patch.position.z = k * 0.2; patch.scale.setScalar(1 + k * 0.4);
    },
  };
  return self;
}
