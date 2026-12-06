// An eye in the wall. When someone comes near it pushes out of the rock and follows them; it blinks.
// A poke: it squeezes shut and withdraws, and sulks in there a while. A slap: it slams shut, shudders,
// goes in, and comes straight back out with a tiny pupil. Poke the closed socket and it opens on you.
import * as THREE from 'three';
import { onWall, stoneMat, lumpy } from './kit.js';

const IN = -0.17, OUT = 0.06;
export function makeEye({ anchor, quality, sounds, rng = Math.random }) {
  const mob = !!quality?.mobile, seg = mob ? 12 : 22, R = 0.09;
  const group = onWall(new THREE.Group(), anchor, 0); group.name = 'oddity:eye';
  const socket = new THREE.Mesh(lumpy(new THREE.TorusGeometry(0.13, 0.06, mob ? 6 : 9, mob ? 12 : 18), 0.03, 7), stoneMat(quality, 0x463a30));
  socket.position.z = 0.0; group.add(socket);
  const dark = new THREE.Mesh(new THREE.CircleGeometry(0.13, mob ? 10 : 16), new THREE.MeshBasicMaterial({ color: 0x040302 }));
  dark.position.z = -0.05; group.add(dark);
  const push = new THREE.Group(); push.position.z = IN; group.add(push);
  const ball = new THREE.Group(); push.add(ball);
  const sclera = new THREE.Mesh(new THREE.SphereGeometry(R, seg, Math.round(seg * 0.75)), stoneMat(quality, 0xd8cdb8, { emissive: 0x2a2018, ...(mob ? {} : { roughness: 0.25 }) }));
  const iris = new THREE.Mesh(new THREE.CircleGeometry(0.042, mob ? 12 : 20), new THREE.MeshBasicMaterial({ color: 0x6a7a2a }));
  iris.position.z = R + 0.001;
  const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.02, mob ? 10 : 16), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  pupil.position.z = R + 0.002;
  ball.add(sclera, iris, pupil);
  const lidMat = stoneMat(quality, 0x6a5444);
  const lidU = new THREE.Mesh(new THREE.SphereGeometry(R * 1.1, seg, Math.round(seg / 2), 0, Math.PI * 2, 0, Math.PI / 2), lidMat);
  const lidL = new THREE.Mesh(new THREE.SphereGeometry(R * 1.1, seg, Math.round(seg / 2), 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lidMat);
  push.add(lidU, lidL);
  group.updateMatrixWorld(true);
  const at = group.localToWorld(new THREE.Vector3(0, 0, OUT));

  const _c = new THREE.Vector3();
  let z = IN, open = 0, yaw = 0, pitch = 0, blinkIn = 2 + rng() * 4, blink = 0, sulk = 0, shudder = 0, back = 0, small = 0;
  const self = {
    kind: 'eye', group, at, r: 0.24, reach: 2.4,
    state: { out: false, pokes: 0, slaps: 0, get z() { return z; }, get open() { return open; } },
    style: () => (z < (IN + OUT) / 2 ? 'poke' : rng() < 0.6 ? 'poke' : 'slap'),
    target(style) {
      if (style === 'slap') return { onSlap: () => { self.state.slaps++; shudder = 0.45; sulk = 0; back = 1.1; small = 6; open = 0; sounds.squelch(at, false); } };
      return { onPoke: () => {
        self.state.pokes++;
        if (z < (IN + OUT) / 2 && sulk <= 0) { sulk = -3; open = 0.2; sounds.squelch(at, true); } // the closed socket: it opens on you, and stays a while
        else { sulk = 5 + rng() * 4; open = 0; sounds.squelch(at, false); }
      } };
    },
    update(dt, t, cam) {
      _c.copy(cam.position); group.worldToLocal(_c);
      const d = _c.length(), near = d < 7 && _c.z > 0.4;
      if (sulk > 0) sulk -= dt; else if (sulk < 0) sulk = Math.min(0, sulk + dt);
      back = Math.max(0, back - dt); small = Math.max(0, small - dt); shudder = Math.max(0, shudder - dt);
      const want = shudder > 0 ? false : back > 0 ? back < 0.4 : sulk > 0 ? false : sulk < 0 || near;
      const was = self.state.out; self.state.out = want;
      if (want && !was && back <= 0) sounds.squelch(at, true);
      z += ((want ? OUT : IN) - z) * Math.min(1, dt * (want ? (back > 0 ? 9 : 2.2) : 7));
      // lids: open when out, blink now and then, slam on a slap
      blinkIn -= dt; if (blinkIn <= 0) { blink = 0.16; blinkIn = 2.5 + rng() * 5; }
      blink = Math.max(0, blink - dt);
      const openWant = want && z > OUT - 0.05 && blink <= 0 ? 1 : 0;
      open += (openWant - open) * Math.min(1, dt * (openWant ? 6 : 22));
      lidU.rotation.x = -1.25 * open; lidL.rotation.x = 1.0 * open;
      // gaze: follow the visitor, a little behind
      const ty = THREE.MathUtils.clamp(Math.atan2(_c.x, _c.z), -0.9, 0.9), tp = THREE.MathUtils.clamp(Math.atan2(_c.y, Math.hypot(_c.x, _c.z)), -0.7, 0.7);
      const k = Math.min(1, dt * 5); yaw += (ty - yaw) * k; pitch += (tp - pitch) * k;
      ball.rotation.set(-pitch, yaw, 0, 'YXZ');
      pupil.scale.setScalar(small > 0 ? 0.45 : 1 + 0.08 * Math.sin(t * 0.9));
      push.position.set(shudder > 0 ? Math.sin(t * 80) * 0.008 : 0, shudder > 0 ? Math.cos(t * 67) * 0.006 : 0, z);
    },
  };
  return self;
}
