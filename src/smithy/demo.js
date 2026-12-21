// The cinder smith: ring the bell by the forge and a smith made of banked coals gathers himself out of
// the embers on his stool and works a piece of flat bar, start to finish, with no words: into the fire
// (he cranks the blower), onto the anvil (the tip drawn to a point, the edge beveled, you can watch it
// move), into the quench, onto the belt, and he leaves it on the workbench for you. Then he sits back down
// and burns out. Ring again while he works and he stops, looks at you, and goes.
// His blows are real blows (the same strike as yours) on a real bar (the same steel, heated by the same fire).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { blobGeometry } from '../geometry/sweep.js';
import { Workpiece } from './metal.js';
import { SM, SPOTS, W } from './layout.js';
import { hammerGeometry, tongsGeometry } from './work.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const GHOST_VS = `attribute vec3 color; varying vec3 vC; varying vec3 vW; varying vec3 vN; varying vec3 vV;
void main(){ vC = color; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const GHOST_FS = `varying vec3 vC; varying vec3 vW; varying vec3 vN; varying vec3 vV; uniform float uTime; uniform float uFade; uniform float uHeat;
float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
void main(){
  vec3 p = vW * 7.0 + vec3(0.0, -uTime * 0.25, 0.0);
  float n = n3(p) * 0.6 + n3(p * 2.3) * 0.3 + n3(p * 5.1) * 0.1;
  float crack = smoothstep(0.06, 0.0, abs(n - 0.5)) * (0.7 + 0.3 * sin(uTime * 3.0 + vW.y * 9.0));
  float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.5);
  float light = 0.35 + 0.65 * max(0.0, dot(normalize(vN), normalize(vec3(-0.5, 0.4, -0.6))));
  vec3 col = vC * light * 0.55 + vec3(1.0, 0.42, 0.08) * crack * (0.9 + uHeat) + vec3(1.0, 0.55, 0.2) * fres * 0.5;
  float a = uFade * (0.85 + 0.15 * fres);
  float burn = smoothstep(uFade - 0.15, uFade, n);
  if (burn > 0.5 && uFade < 0.999) discard;
  col += vec3(1.0, 0.6, 0.2) * smoothstep(uFade - 0.25, uFade - 0.05, n) * step(uFade, 0.999) * 2.0;
  gl_FragColor = vec4(col, a);
}`;

function tint(g, hex, j = 0.1) { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = 1 + (Math.sin(i * 12.9) * 0.5) * j; a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
const strip = (g) => { const ng = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(ng.attributes)) if (!['position', 'normal', 'color'].includes(k)) ng.deleteAttribute(k); if (!ng.attributes.normal) ng.computeVertexNormals(); return ng; };
const blob = (r, x, y, z, o) => { const g = blobGeometry(r, o); g.translate(x, y, z); return g; };

function bodyGeometry() {
  const P = [];
  P.push(tint(blob(0.25, 0, 1.18, 0, { detail: 3, noise: 0.16, squash: [1.15, 1.55, 0.82], seed: 31 }), 0x2a2420));       // chest and belly
  P.push(tint(blob(0.13, 0, 1.69, 0.02, { detail: 3, noise: 0.2, squash: [0.92, 1.1, 1.0], seed: 32 }), 0x2e2622));        // head
  P.push(tint(blob(0.1, 0, 1.58, 0.1, { detail: 2, noise: 0.35, squash: [1.1, 1.3, 0.7], seed: 33 }), 0x1c1816));          // beard
  P.push(tint(blob(0.12, 0, 1.79, -0.01, { detail: 2, noise: 0.25, squash: [1.25, 0.55, 1.2], seed: 34 }), 0x1a1614));     // a soft cap
  for (const s of [-1, 1]) P.push(tint(blob(0.1, s * 0.22, 1.43, -0.01, { detail: 2, noise: 0.2, squash: [1.1, 0.8, 1.0], seed: 35 + s }), 0x2a2420)); // shoulders
  const robe = new THREE.CylinderGeometry(0.21, 0.3, 0.95, 14, 6, true); const rp = robe.attributes.position;
  for (let i = 0; i < rp.count; i++) { const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), a = Math.atan2(z, x); const k = 1 + Math.sin(a * 5 + y * 3) * 0.05 * (0.5 - y); rp.setXYZ(i, x * k, y, z * k); }
  robe.computeVertexNormals(); robe.translate(0, 0.55, 0); P.push(tint(robe, 0x221c18));
  const apron = new THREE.PlaneGeometry(0.42, 0.95, 6, 10); const ap = apron.attributes.position; // leather apron: curved over the belly
  for (let i = 0; i < ap.count; i++) { const x = ap.getX(i), y = ap.getY(i); ap.setZ(i, 0.235 - x * x * 1.1 + Math.max(0, 0.25 - Math.abs(y - 0.2)) * 0.25 + Math.sin(y * 9 + x * 4) * 0.008); }
  apron.computeVertexNormals(); apron.translate(0, 0.86, 0); P.push(tint(apron, 0x4a3020, 0.25));
  return mergeGeometries(P.map(strip));
}
function armGeometry() {
  const a = new THREE.CylinderGeometry(0.055, 0.042, 0.62, 8, 4); a.translate(0, -0.31, 0); const hand = blob(0.055, 0, -0.64, 0.01, { detail: 2, noise: 0.25, squash: [1, 1.2, 0.8], seed: 40 });
  return mergeGeometries([strip(tint(a, 0x2a2420)), strip(tint(hand, 0x2e2622))]);
}

export function buildDemo({ site, root, quality, stations: S, work, fx, sounds, time, camera }) {
  const mob = !!quality.mobile;
  const mat = new THREE.ShaderMaterial({ vertexShader: GHOST_VS, fragmentShader: GHOST_FS, transparent: true, uniforms: { uTime: time, uFade: { value: 0 }, uHeat: { value: 0.5 } } });
  const ghost = new THREE.Group(); ghost.name = 'smithy:cinder-smith'; ghost.visible = false; root.add(ghost); // (in world space, at the origin: positions below are world positions)
  const body = new THREE.Mesh(bodyGeometry(), mat); ghost.add(body);
  const arms = [-1, 1].map((s) => { const m = new THREE.Mesh(armGeometry(), mat); m.position.set(s * 0.25, 1.44, 0); ghost.add(m); return m; }); // [right, left] (he faces +z: his right is -x)
  const hammer = new THREE.Mesh(hammerGeometry(), work.toolMaterial), tongs = new THREE.Mesh(tongsGeometry(), work.toolMaterial);
  hammer.visible = tongs.visible = false; root.add(hammer, tongs);
  const stool = SPOTS.smithStool;
  const st = { on: false, t: 0, step: -1, fade: 0, runs: 0, leaving: false, wp: null, strikes: 0 };

  // ---- where things go (local metres)
  const P = {
    stool: V(stool.x, 0, stool.z + 0.25), forge: V(-3.9, 0, -2.45), anvil: V(-1.55, 0, -1.86), quench: V(-3.0, 0, -0.42), grinder: V(3.35, 0, -3.02), bench: V(4.42, 0, -0.85),
  };
  const ROT = { z: (s) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0)), negX: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0)), down: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2)), posX: new THREE.Quaternion() };
  // a bar pose = where ring 0 (the end in the tongs) sits, and the bar's orientation (local +x along the bar)
  const POSE = {
    carry: () => ({ at: ghost.localToWorld(V(-0.05, 0.98, 0.42)).sub(SM), q: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ghost.rotation.y).multiply(ROT.z(1)) }),
    forge: () => ({ at: V(-3.9, 0.875, -3.12), q: ROT.z(-1) }),
    anvil: () => ({ at: V(-1.2, 0.8 + 0.006, -1.15), q: ROT.negX }),
    quench: () => ({ at: V(-3.0, 0.82, -1.05), q: ROT.down }),
    grind: (u) => ({ at: V(3.38 - u * 0.22, 1.17, -3.635), q: ROT.negX }),
    bench: () => ({ at: V(5.45, 0.9 + 0.006, -1.05), q: ROT.z(1) }),
  };
  const _q = new THREE.Quaternion(), _p = new THREE.Vector3();
  function placeBar(pose, k = 1) {
    const wp = st.wp; if (!wp) return; const m = wp.mesh;
    const tq = pose.q, tp = pose.at;
    if (k < 1) { m.quaternion.slerp(tq, k); _p.copy(tp).add(SM); } else { m.quaternion.copy(tq); _p.copy(tp).add(SM); }
    const c0 = wp.centers[0].clone().applyQuaternion(m.quaternion); const target = _p.clone().sub(c0);
    if (k < 1) m.position.lerp(target, k); else m.position.copy(target);
    m.updateMatrixWorld();
  }
  // tongs from the bar's held end back toward his left hand; the left arm reaches the reins
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), up = V(0, 1, 0);
  function holdTongs() {
    const wp = st.wp; if (!wp) { tongs.visible = false; return; }
    const jaw = wp.ringWorld(0, _a).clone(), sh = ghost.localToWorld(V(0.25, 1.44, 0.05));
    const dir = jaw.clone().sub(sh); dir.y = Math.max(dir.y, -0.5); dir.normalize();
    const hand = jaw.clone().addScaledVector(dir, -0.47);
    _m.lookAt(hand, jaw, up); tongs.quaternion.setFromRotationMatrix(_m); tongs.position.copy(hand); tongs.visible = true; // lookAt(eye, target): -Z toward the jaw
    reach(arms[1], hand);
  }
  function reach(arm, target) {
    const l = ghost.worldToLocal(target.clone()).sub(arm.position); const len = l.length();
    arm.quaternion.setFromUnitVectors(V(0, -1, 0), l.normalize()); arm.scale.y = THREE.MathUtils.clamp(len / 0.64, 0.7, 1.5);
  }
  let swing = null; // { t, ring, side }
  function hammerAt(pt, raise) { // the hammer's face on pt (a world point), raised by 'raise' radians about his right
    const fwd = V(Math.sin(ghost.rotation.y), 0, Math.cos(ghost.rotation.y));
    _m.lookAt(pt.clone().addScaledVector(fwd, 0.31), pt, up); hammer.quaternion.setFromRotationMatrix(_m);
    const grip = pt.clone().addScaledVector(fwd, -0.31).addScaledVector(up, 0.055);
    if (raise) { const right = V(-fwd.z, 0, fwd.x).negate(); const q = new THREE.Quaternion().setFromAxisAngle(right, raise); hammer.quaternion.premultiply(q); grip.addScaledVector(up, raise * 0.25); grip.addScaledVector(fwd, -raise * 0.12); }
    hammer.position.copy(grip); hammer.visible = true; reach(arms[0], grip);
  }
  const restHammer = () => { const g = ghost.localToWorld(V(-0.3, 0.86, 0.12)); hammer.position.copy(g); hammer.quaternion.setFromEuler(new THREE.Euler(Math.PI / 2, ghost.rotation.y, 0)); hammer.visible = true; reach(arms[0], g); };
  const restArm = (arm, side) => { arm.quaternion.setFromEuler(new THREE.Euler(0.15, 0, side * 0.12)); arm.scale.y = 1; };

  // ---- walking
  let from = null, to = null, walkT = 0, walkDur = 1;
  const walkTo = (p) => { from = V(ghost.position.x, 0, ghost.position.z).sub(SM).setY(0); to = p.clone(); walkT = 0; walkDur = Math.max(0.6, from.distanceTo(to) / 1.1); };
  const face = (yaw, dt) => { let d = yaw - ghost.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); ghost.rotation.y += d * Math.min(1, dt * 6); };
  const yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

  // the strikes: four to draw the tip, five down one edge for the bevel, then a few to even it
  const plan = (n) => [[n - 1, 0], [n - 2, 0], [n, 0], [n - 1, 0], [n - 4, 0.85], [n - 7, 0.85], [n - 10, 0.85], [n - 13, 0.85], [n - 16, 0.85], [n - 6, 0], [n - 11, 0], [n - 3, 0.85]];
  // a scene is: [duration, enter(), update(u, dt, t)]
  const steps = [
    [1.8, () => { ghost.visible = true; ghost.position.copy(SM).add(P.stool); ghost.rotation.y = 0; st.wp = new Workpiece('flat', { quality }); st.wp.demo = true; root.add(st.wp.mesh); work.pieces.push(st.wp); sounds.ghost(ghost.position); fx.embers(P.stool.clone().setY(0.7), 40, 0.4); },
      (u) => { st.fade = u; placeBar(POSE.carry()); holdTongs(); restHammer(); }],
    [0, () => walkTo(P.forge), null],
    [-1, null, (u, dt) => { placeBar(POSE.carry()); holdTongs(); restHammer(); }],                            // walking (until he gets there)
    [6.5, () => { st.crankT = 0; }, (u, dt) => { face(Math.PI, dt); placeBar(POSE.forge(), Math.min(1, u * 8)); holdTongs(); st.crankT -= dt; if (st.crankT < 0) { st.crankT = 1.3; S.crankIt(); } reach(arms[0], SM.clone().add(V(SPOTS.bellows.x + 0.1, 1.0, SPOTS.bellows.z + 0.25))); hammer.visible = false; }],
    [0, () => walkTo(P.anvil), null],
    [-1, null, () => { placeBar(POSE.carry()); holdTongs(); restHammer(); }],
    [8.0, () => { st.strikes = 0; st.plan = plan(st.wp.n); }, (u, dt, t) => {
      face(0, dt); placeBar(POSE.anvil(), Math.min(1, u * 10)); holdTongs();
      const T = u * 8.0; const i = Math.floor((T - 0.5) / 0.6);
      if (i >= 0 && i < st.plan.length) {
        const k = (T - 0.5) - i * 0.6, [ring, side] = st.plan[i], wp = st.wp;
        const pt = wp.ringWorld(Math.min(wp.n, ring), _b).clone(); pt.y += wp.t[Math.min(wp.n, ring)] / 2; pt.z += side * wp.w[Math.min(wp.n, ring)] * 0.35;
        const raise = k < 0.36 ? 1.1 * Math.sin((k / 0.36) * Math.PI / 2) : k < 0.44 ? 1.1 * (1 - (k - 0.36) / 0.08) : 0;
        hammerAt(pt, raise);
        if (k >= 0.44 && st.strikes === i) { st.strikes++; work.applyStrike({ kind: 'bar', wp, ring: Math.min(wp.n, ring), side: -side, mode: 'face', point: pt }, 1.15); }
      } else restHammer();
    }],
    [0, () => walkTo(P.quench), null],
    [-1, null, () => { placeBar(POSE.carry()); holdTongs(); restHammer(); }],
    [3.0, null, (u, dt) => { face(Math.PI, dt); const k = Math.min(1, u * 4); const pq = POSE.quench(); if (u > 0.75) pq.at.y += (u - 0.75) * 1.4; placeBar(pq, k); holdTongs(); restHammer(); }],
    [0, () => walkTo(P.grinder), null],
    [-1, null, () => { placeBar(POSE.carry()); holdTongs(); restHammer(); }],
    [5.0, () => { S.toggleGrinder(true); }, (u, dt) => {
      face(Math.PI, dt); const g = u < 0.12 ? null : POSE.grind(Math.min(1, (u - 0.12) / 0.8) * 1.0); hammer.visible = false;
      if (g) { placeBar(g, Math.min(1, (u - 0.12) * 12)); const wp = st.wp, wts = new Float32Array(wp.n + 1); let any = 0, gi = 0; for (let i = 0; i <= wp.n; i++) { wts[i] = S.grindAt(wp.ringWorld(i, _a)); if (wts[i]) { any++; gi = i; } } if (any) { wp.grind(wts, 1, dt, 1); const sp = wp.ringWorld(gi, _a).clone().sub(SM); sp.z = -3.6; fx.grind(sp, _b.set(0, -0.55, 1).normalize(), mob ? 2 : 4); } work.demoLoad = any ? Math.min(1, any / 5) : 0; }
      else placeBar(POSE.carry());
      holdTongs(); reach(arms[0], st.wp.ringWorld(st.wp.n, _a).clone().add(V(0, 0.04, 0)));
      if (u > 0.95 && S.grinderOn) { S.toggleGrinder(false); work.demoLoad = 0; }
    }],
    [0, () => walkTo(P.bench), null],
    [-1, null, () => { placeBar(POSE.carry()); holdTongs(); restHammer(); }],
    [2.0, null, (u, dt) => { face(Math.PI / 2, dt); placeBar(POSE.bench(), Math.min(1, u * 3)); holdTongs(); restHammer(); if (u > 0.6 && st.wp) { const wp = st.wp; st.wp = null; tongs.visible = false; work.adopt(wp); sounds.clang(wp.mesh.position, 0.4); } }],
    [0, () => walkTo(P.stool), null],
    [-1, null, () => { restHammer(); restArm(arms[1], 1); tongs.visible = false; }],
    [3.2, () => { sounds.ghost(ghost.position); }, (u, dt) => { face(0, dt); hammer.visible = false; restArm(arms[0], -1); restArm(arms[1], 1); ghost.position.y = SM.y - u * 0.3; st.fade = 1 - u; if (Math.random() < 0.3) fx.embers(P.stool.clone().setY(0.6 + Math.random() * 0.8), 2, 0.3); }],
  ];

  function begin() {
    if (st.on) { leave(); return; }
    st.on = true; st.step = -1; st.runs++; next();
  }
  function next() {
    st.step++; st.t = 0;
    if (st.step >= steps.length) { end(); return; }
    const [d, enter] = steps[st.step]; enter?.(); if (d === 0) next();
  }
  function leave() { // rung again mid-work: he stops, looks at you, and goes; the piece is left where it is
    if (!st.on || st.leaving) return; st.leaving = true; st.t = 0; sounds.ghost(ghost.position);
    if (S.grinderOn) S.toggleGrinder(false); work.demoLoad = 0;
  }
  function end() {
    st.on = false; st.leaving = false; st.step = -1; ghost.visible = false; hammer.visible = tongs.visible = false; st.fade = 0; mat.uniforms.uFade.value = 0; ghost.position.y = SM.y;
    if (st.wp) { const wp = st.wp; st.wp = null; work.adopt(wp); }
  }
  let shrugT = 0;
  function shrug() { shrugT = 0.9; }
  function raiseShoulders(k) {
    arms[0].position.y = arms[1].position.y = 1.44 + k * 0.09;
    body.position.y = k * 0.025;
    for (const [i, arm] of arms.entries()) arm.rotateZ((i === 0 ? -1 : 1) * k * 0.43);
  }
  function update(dt, t) {
    const shrugging = shrugT > 0;
    shrugT = Math.max(0, shrugT - dt);
    const k = Math.sin(Math.PI * shrugT / 0.9);
    if (!st.on) {
      if (!shrugging) return;
      ghost.visible = shrugT > 0;
      ghost.position.copy(P.stool).add(SM); ghost.rotation.y = 0;
      mat.uniforms.uFade.value = Math.min(0.8, k * 2.8);
      restArm(arms[0], -1); restArm(arms[1], 1); raiseShoulders(k);
      return;
    }
    raiseShoulders(0);
    mat.uniforms.uHeat.value = 0.3 + S.intensity() * 0.7;
    if (st.leaving) {
      st.t += dt; const cam = camera.position.clone().sub(SM); face(yawTo(V(ghost.position.x - SM.x, 0, ghost.position.z - SM.z), cam), dt);
      st.fade = Math.max(0, 1 - Math.max(0, st.t - 0.9) / 1.4); mat.uniforms.uFade.value = st.fade;
      if (st.wp && st.t > 0.6 && !st.dropped) { st.dropped = true; const wp = st.wp; st.wp = null; tongs.visible = false; work.adopt(wp); }
      if (st.t > 2.4) { st.dropped = false; end(); }
      return;
    }
    const s = steps[st.step]; if (!s) return; const [d, , fn] = s;
    st.t += dt;
    if (d < 0) { // walking
      walkT += dt; const u = Math.min(1, walkT / walkDur), k = u * u * (3 - 2 * u); const p = from.clone().lerp(to, k);
      ghost.position.set(SM.x + p.x, SM.y + Math.abs(Math.sin(walkT * 6)) * 0.03, SM.z + p.z); face(yawTo(from, to), dt * 1.5);
      fn?.(u, dt, t); if (u >= 1) next();
    } else { fn?.(Math.min(1, st.t / d), dt, t); if (st.t >= d) next(); }
    mat.uniforms.uFade.value = st.fade;
    if (shrugging && st.on) raiseShoulders(k);
  }
  S.onBell = begin;
  return { ghost, state: st, begin, leave, update, shrug, get active() { return st.on; } };
}
