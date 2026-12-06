// The first-person body: a sculpted right hand + forearm in the lower-right of the view, and the rest of
// you (torso, hips, legs, feet, the left arm) below the camera for when you look down. Keaten's colours
// (green open shirt, navy trousers, plum shoes), rounded lathe / capsule / blob forms, no boxes.
//
// Cheap by construction: each half is ONE rigidly skinned mesh (all parts merged, vertex-coloured, one
// toon material), so the whole body is two draw calls on every device.
//  - the hand is parented to the camera and drawn last with a fresh depth buffer, so it never sinks into
//    walls or clips the near plane; it is placed from screen-space anchors, so it sits in the lower right
//    in landscape and tucks in towards the centre in portrait (clear of the touch interact ring).
//  - the body follows the player's feet and yaw, strides with the walk / run cycle, and stays behind the
//    camera's near plane even when you look straight down.
// Motion: idle breathing, walk bob / run swing, a weighty lag when you turn, a poke or a slap on interact,
// and a clean tuck away during transitions, scripted rides and while seated.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { toonify } from '../story/style/toon.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** piecewise ease between keys [[k, v], ...] (k ascending): smoothstep within each span */
function keyed(k, keys) {
  if (k <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [k1, v1] = keys[i];
    if (k <= k1) { const [k0, v0] = keys[i - 1]; const u = (k - k0) / (k1 - k0); return v0 + (v1 - v0) * u * u * (3 - 2 * u); }
  }
  return keys[keys.length - 1][1];
}
// the two interact gestures: duration (s) and the moment of contact (fraction of the gesture)
// The slap is timed in seconds: wind-up, the whip (accelerating into the target), a held beat, recovery.
export const SLAP = { windup: 0.1, whip: 0.07, hold: 0.045, recover: 0.145 };
SLAP.hit = SLAP.windup + SLAP.whip; SLAP.dur = SLAP.hit + SLAP.hold + SLAP.recover;
// a slow, tender rest on a hooded congregant's head: ease in, settle on the crown, stay, then lift away
export const PAT = { approach: 0.5, rest: 1.05, recover: 0.45 };
PAT.hit = PAT.approach; PAT.dur = PAT.approach + PAT.rest + PAT.recover; // 2.00 s; the hit is the moment the palm settles
export const GESTURES = { poke: { dur: 0.32, hit: 0.42 }, slap: { dur: SLAP.dur, hit: SLAP.hit / SLAP.dur }, pat: { dur: PAT.dur, hit: PAT.hit / PAT.dur } };
/** the pat at `t` seconds: j = how far the hand is toward the hood (0..1), press = the barely-there settle (0..1), stroke = a slow tiny pass during the rest */
function patPose(t) {
  const { approach, rest, recover } = PAT;
  if (t < approach) { const u = t / approach; return { j: 1 - Math.pow(1 - u, 3), press: 0, stroke: 0 }; } // eases in, slows as it nears
  if (t < approach + rest) {
    const u = (t - approach) / rest;
    const press = 1 - Math.pow(1 - Math.min(1, u / 0.18), 2); // settles in, then holds
    return { j: 1, press, stroke: Math.sin(u * Math.PI) * 0.35 }; // one slow, small stroke over the rest
  }
  const u = Math.min(1, (t - approach - rest) / recover);
  const e = u * u * (3 - 2 * u);
  return { j: 1 - e, press: 1 - e, stroke: 0 }; // lifts and drifts away
}
// pose targets [cocked, impact] (rest = 0): hand offsets in metres (rx, ry as fractions of the anchor), pivot / wrist / finger angles in rad
export const SLAP_POSE = {
  land: { rx: [0.05, 0.85, 0.0], ry: [0.25, 0.4, 0.10, 0.02], rz: [0.07, -0.11], pRx: [0.95, 0.55], pRy: [-0.25, 0.45], pRz: [-0.5, -0.22] },
  portrait: { rx: [0.04, 0.9, 0.0], ry: [0.25, 0.4, 0.10, 0.02], rz: [0.05, -0.11], pRx: [0.95, 0.55], pRy: [-0.25, 0.45], pRz: [-0.55, -0.25] },
  wR: [0.45, -0.3], wY: [-0.14, 0.12], fl: [-0.12, 0.04],
};
const ease = (u) => u * u * (3 - 2 * u);
/** the slap's timeline at `t` seconds: w = how far the hand is out of its rest pose (0..1), h = how far the swing has
 *  gone from the cocked pose to the impact pose (0..1, a little over 1 on the follow-through), flick = a short wrist kick */
function slapPose(t) {
  const { windup, whip, hold, recover, hit } = SLAP;
  if (t < windup) return { w: 1 - Math.pow(1 - t / windup, 2.2), h: 0, flick: 0 };          // fast out of the blocks, settles into the cock
  if (t < hit) { const u = (t - windup) / whip; return { w: 1, h: Math.pow(u, 2.2), flick: 0 }; } // accelerates all the way into the target
  const a = t - hit;
  const over = a < 0.03 ? 0.18 * (1 - Math.pow(1 - a / 0.03, 2)) : 0.18 * (1 - ease(Math.min(1, (a - 0.03) / 0.04))); // follow-through, then it lands
  const flick = a < 0.05 ? Math.sin(Math.PI * a / 0.05) : 0;
  if (a < hold) return { w: 1, h: 1 + over, flick };
  const r = Math.min(1, (a - hold) / recover);
  return { w: 1 - (1 - Math.pow(1 - r, 2)), h: 1, flick: 0 }; // quick off the target, easing into rest
}
const SKIN = new THREE.Color(0xe8a070), SHIRT = new THREE.Color(0x8fb83a), SLEEVE = new THREE.Color(0x7aa830), PANTS = new THREE.Color(0x3a5590), SHOE = new THREE.Color(0xc43c5c), SHOE_TONGUE = new THREE.Color(0xf0d8c8), SHOE_COLLAR = new THREE.Color(0x2c0c24), SOLE = new THREE.Color(0xefe4cc), BELT = new THREE.Color(0x2a1e14), NAIL = new THREE.Color(0xf2c2a0);

/** a part: geometry (already in bind-pose model space), the bone it rides, a colour (or a colour fn of position) */
function rigidSkinned(parts, bones, material) {
  const geos = parts.map(({ geo, bone, color }) => {
    let g = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const n = g.attributes.position.count, col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), p = new THREE.Vector3(), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(g.attributes.position, i);
      if (typeof color === 'function') color(p, c); else c.copy(color);
      col.set([c.r, c.g, c.b], i * 3); si[i * 4] = bone; sw[i * 4] = 1;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    return g;
  });
  const geo = mergeGeometries(geos, false); geos.forEach((g) => g.dispose());
  const mesh = new THREE.SkinnedMesh(geo, material);
  mesh.add(bones[0]); mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
  return mesh;
}
/** bones from [name, parentIndex, modelSpacePosition]: local positions are derived from the parents */
function makeBones(spec) {
  const bones = [];
  spec.forEach(([name, parent, pos]) => {
    const b = new THREE.Bone(); b.name = name; b.userData.mp = pos.clone();
    if (parent >= 0) { b.position.copy(pos).sub(bones[parent].userData.mp); bones[parent].add(b); } else b.position.copy(pos);
    bones.push(b);
  });
  return bones;
}
/** a tapered, slightly muscled limb between two points (lathe), radius r0 at a, r1 at b */
function limb(a, b, r0, r1, { seg = 12, rings = 8, bulge = 0.08, flat = 1 } = {}) {
  const L = a.distanceTo(b), pts = [];
  // rounded (elliptical) end caps, not cone points: a pointed pole shades as a dark star seen end-on
  const C = 5;
  for (let i = 0; i < C; i++) { const a = (i / C) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.0005, r0 * Math.sin(a)), -r0 * 0.7 * Math.cos(a))); }
  for (let i = 0; i <= rings; i++) { const t = i / rings; pts.push(new THREE.Vector2(Math.max(0.001, (r0 + (r1 - r0) * t) * (1 + bulge * Math.sin(t * Math.PI))), t * L)); }
  for (let i = C - 1; i >= 0; i--) { const a = (i / C) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.0005, r1 * Math.sin(a)), L + r1 * 0.7 * Math.cos(a))); }
  const g = new THREE.LatheGeometry(pts, seg);
  g.scale(1, 1, flat);
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  g.applyQuaternion(q); g.translate(a.x, a.y, a.z); return g;
}
const ball = (p, r, sx = 1, sy = 1, sz = 1, seg = 12) => { const g = new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.7 | 0)); g.scale(sx, sy, sz); g.translate(p.x, p.y, p.z); return g; };
function capsuleAlong(a, b, r, seg = 8) {
  const L = a.distanceTo(b), g = new THREE.CapsuleGeometry(r, Math.max(0.001, L), 3, seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()));
  const m = a.clone().add(b).multiplyScalar(0.5); g.translate(m.x, m.y, m.z); return g;
}

const CEIL = { value: 0.5 }; // the rig's brightness ceiling (kept under the realm's bloom threshold, see setRealm)
function toonSkin() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, emissive: 0x000000 });
  // keep the rig readable next to strong lights (the hub sword): highlights roll off smoothly towards a
  // ceiling below the bloom threshold instead of burning out to white
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uKlCeil = CEIL;
    sh.fragmentShader = 'uniform float uKlCeil;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      { float klM = max(max(gl_FragColor.r, gl_FragColor.g), gl_FragColor.b);
        float klC = uKlCeil, klS = klM > klC ? (klC + (1.0 - exp(-(klM - klC) * 2.5)) * 0.1) / klM : 1.0;
        gl_FragColor.rgb *= klS; }`);
  };
  return toonify(m, { rim: 0xffb08a, rimK: 0.22, rimP: 2.6, bands: 3, soft: 1.0, sat: 1.12, shade: 0x5a3a7a, shadeK: 0.3 });
}

/** a sculpted sneaker round the ankle point A (toe towards -Z): a cream rubber sole with a bevelled edge, a
 *  padded upper that rises from a low toe box to the heel counter, a tongue, and a dark padded collar */
function sneaker(A, side) {
  const L = 0.27, heelZ = A.z + 0.065, out = [];
  // footprint (x lateral, y = distance forward from the heel): round heel, wide ball, round toe
  const halfW = (t) => (0.031 + 0.017 * Math.sin(Math.PI * Math.min(1, t * 1.25)) ** 0.7) * (t > 0.8 ? Math.sqrt(Math.max(0, 1 - ((t - 0.8) / 0.2) ** 2)) * 0.85 + 0.15 : 1);
  const foot = (scale) => { const sh = new THREE.Shape(), N = 18, pts = [];
    for (let i = 0; i <= N; i++) { const t = i / N; pts.push([halfW(t) * scale + side * 0.004 * Math.sin(Math.PI * t), t * L * scale + L * (1 - scale) * 0.5]); }
    for (let i = N; i >= 0; i--) { const t = i / N; pts.push([-halfW(t) * scale + side * 0.004 * Math.sin(Math.PI * t), t * L * scale + L * (1 - scale) * 0.5]); }
    sh.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(([x, y]) => sh.lineTo(x, y)); return sh; };
  const place = (g) => { g.rotateX(-Math.PI / 2); g.translate(A.x, 0, heelZ); return g; }; // shape y -> forward (-Z), extrude depth -> up (no mirroring, so the faces stay outward)
  const sole = new THREE.ExtrudeGeometry(foot(1.0), { depth: 0.012, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.007, bevelSegments: 3, curveSegments: 4 });
  place(sole); sole.translate(0, 0.008, 0); out.push({ geo: sole, color: (p, c) => c.copy(SOLE).multiplyScalar(p.y < 0.006 ? 0.8 : 1) });
  let up = new THREE.ExtrudeGeometry(foot(0.9), { depth: 0.01, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.018, bevelSegments: 6, curveSegments: 4 });
  place(up); up.translate(0, 0.026, 0); up.deleteAttribute('uv'); up.deleteAttribute('normal'); up = mergeVertices(up, 1e-5);
  // squash the pillow into a shoe: low toe box, rising over the instep to the heel counter, flat underneath
  const pa = up.attributes.position, base = 0.026;
  for (let i = 0; i < pa.count; i++) { const y = pa.getY(i); if (y <= base + 0.012) { pa.setY(i, Math.max(y, 0.014)); continue; } const t = THREE.MathUtils.clamp((heelZ - pa.getZ(i)) / L, 0, 1);
    const h = THREE.MathUtils.lerp(1.15, 0.5, THREE.MathUtils.smoothstep(t, 0.25, 0.95)); pa.setY(i, base + 0.012 + (y - base - 0.012) * h); }
  up.computeVertexNormals();
  out.push({ geo: up, color: (p, c) => { const t = (heelZ - p.z) / L; const top = p.y > 0.075 - t * 0.035 && Math.abs(p.x - A.x) < 0.02 && t > 0.3 && t < 0.62; c.copy(top ? SHOE_TONGUE : SHOE); if (t > 0.86) c.multiplyScalar(1.12); } });
  const collar = new THREE.TorusGeometry(0.038, 0.011, 8, 20); collar.rotateX(Math.PI / 2); collar.scale(1, 1, 1.2); collar.translate(A.x, 0.1, A.z + 0.02);
  out.push({ geo: collar, color: SHOE_COLLAR });
  return out;
}

// ------------------------------------------------------------------------------------------ the hand
// Arm space: wrist at the origin, fingers towards -Z, the elbow at +Z, palm facing -Y.
const FINGERS = [ // x at the knuckle, lengths of the three phalanges, radius
  { x: -0.026, L: [0.040, 0.026, 0.021], r: 0.0102 }, // index
  { x: -0.0085, L: [0.044, 0.029, 0.022], r: 0.0105 }, // middle
  { x: 0.009, L: [0.041, 0.027, 0.021], r: 0.0100 }, // ring
  { x: 0.025, L: [0.032, 0.021, 0.018], r: 0.0090 }, // pinky
];
function buildHand() {
  const spec = [['elbow', -1, V(0, 0.004, 0.30)], ['wrist', 0, V(0, 0, 0)]];
  const fb = []; // per finger: [knuckle, middle, distal] bone indices
  for (const f of FINGERS) {
    const k = V(f.x, -0.002, -0.084 - Math.abs(f.x + 0.008) * 0.25);
    const m = k.clone().add(V(0, 0, -f.L[0])), d = m.clone().add(V(0, 0, -f.L[1]));
    const i = spec.length; spec.push(['k', 1, k], ['m', i, m], ['d', i + 1, d]); fb.push([i, i + 1, i + 2]);
  }
  const tDir = V(-0.42, -0.34, -0.84).normalize();
  const t0 = V(-0.03, -0.012, -0.022), t1 = t0.clone().addScaledVector(tDir, 0.038), t2 = t1.clone().addScaledVector(tDir, 0.03);
  const ti = spec.length; spec.push(['t0', 1, t0], ['t1', ti, t1], ['t2', ti + 1, t2]);
  const bones = makeBones(spec);
  const parts = [];
  // forearm: tapered, a little flattened, with the shirt sleeve rolled up past the elbow
  parts.push({ geo: limb(V(0, 0, 0.012), V(0, 0.004, 0.33), 0.029, 0.041, { seg: 18, rings: 10, bulge: 0.14, flat: 0.82 }), bone: 0, color: (p, c) => c.copy(SKIN).multiplyScalar(0.96 + p.z * 0.25) });
  const roll = new THREE.TorusGeometry(0.047, 0.016, 10, 22); roll.scale(1, 0.86, 1); roll.translate(0, 0.004, 0.25); parts.push({ geo: roll, bone: 0, color: SLEEVE });
  parts.push({ geo: limb(V(0, 0.004, 0.25), V(0, 0.006, 0.42), 0.05, 0.058, { seg: 16, rings: 4, bulge: 0.05, flat: 0.86 }), bone: 0, color: SHIRT });
  // wrist and the curved palm (domed back of the hand, a fleshy heel and thumb pad)
  parts.push({ geo: limb(V(0, 0.001, 0.035), V(0, 0.002, -0.07), 0.03, 0.046, { seg: 18, rings: 8, bulge: -0.06, flat: 0.5 }), bone: 1, color: SKIN });
  parts.push({ geo: ball(V(0, 0.001, 0.014), 0.0315, 1, 0.79, 1.5, 16), bone: 1, color: SKIN }); // the wrist joint: covers the forearm's end when the hand bends
  parts.push({ geo: ball(V(0, 0.002, -0.045), 0.05, 0.96, 0.36, 0.98, 18), bone: 1, color: SKIN });
  parts.push({ geo: ball(V(0.008, -0.01, -0.03), 0.04, 0.95, 0.38, 0.8, 14), bone: 1, color: (p, c) => c.copy(SKIN).multiplyScalar(0.94) });
  parts.push({ geo: ball(V(-0.03, -0.013, -0.028), 0.022, 1.0, 0.75, 1.3, 12), bone: 1, color: SKIN });
  // fingers: tapered phalanges with round knuckles and little nails
  FINGERS.forEach((f, i) => {
    const [kb, mb, db] = fb[i]; const k = bones[kb].userData.mp, m = bones[mb].userData.mp, d = bones[db].userData.mp, tip = d.clone().add(V(0, 0, -f.L[2]));
    parts.push({ geo: ball(k, f.r * 1.22, 1, 0.9, 1, 10), bone: 1, color: (p, c) => c.copy(SKIN).multiplyScalar(1.03) });
    parts.push({ geo: capsuleAlong(k, m, f.r), bone: kb, color: SKIN });
    parts.push({ geo: capsuleAlong(m, d, f.r * 0.93), bone: mb, color: SKIN });
    parts.push({ geo: capsuleAlong(d, tip, f.r * 0.85), bone: db, color: SKIN });
    parts.push({ geo: ball(tip.clone().add(V(0, f.r * 0.55, f.r * 0.6)), f.r * 0.7, 1, 0.35, 1.2, 8), bone: db, color: NAIL });
  });
  parts.push({ geo: capsuleAlong(t0, t1, 0.0125), bone: ti, color: SKIN });
  parts.push({ geo: capsuleAlong(t1, t2, 0.0115), bone: ti + 1, color: SKIN });
  parts.push({ geo: capsuleAlong(t2, t2.clone().addScaledVector(tDir, 0.024), 0.0105), bone: ti + 2, color: SKIN });
  const mat = toonSkin();
  mat.transparent = true; mat.opacity = 1; // drawn after everything else (see FirstPersonBody)
  const mesh = rigidSkinned(parts, bones, mat);
  return { mesh, bones, fb, ti, mat };
}

// ------------------------------------------------------------------------------------------ the body
// Model space: feet at y = 0, facing -Z (the player's forward at yaw 0); the torso sits a little behind
// the camera so looking down shows the chest, belly, belt, legs and shoes, never the inside of you.
function buildBody() {
  const Z = 0.36, LZ = Z - 0.16; // how far behind the eye the spine sits (the legs stand a little forward of it)
  const spec = [
    ['pelvis', -1, V(0, 0.95, Z)], ['spine', 0, V(0, 1.02, Z)],
    ['hipL', 0, V(-0.1, 0.92, LZ)], ['kneeL', 2, V(-0.105, 0.5, LZ - 0.05)], ['ankleL', 3, V(-0.11, 0.09, LZ - 0.1)],
    ['hipR', 0, V(0.1, 0.92, LZ)], ['kneeR', 5, V(0.105, 0.5, LZ - 0.05)], ['ankleR', 6, V(0.11, 0.09, LZ - 0.1)],
    ['shL', 1, V(-0.22, 1.33, Z + 0.03)], ['elL', 8, V(-0.24, 1.07, Z + 0.03)],
    ['shR', 1, V(0.22, 1.33, Z + 0.03)], ['elR', 10, V(0.24, 1.07, Z + 0.03)],
  ];
  const bones = makeBones(spec), P = (i) => bones[i].userData.mp;
  const parts = [];
  // torso: a smooth lathe (belly, chest, round shoulders), the open shirt shows a V of skin at the chest
  const prof = new THREE.SplineCurve([[0.155, 0], [0.165, 0.12], [0.158, 0.26], [0.172, 0.38], [0.18, 0.44], [0.13, 0.5], [0.06, 0.52]].map(([r, y]) => new THREE.Vector2(r, y))).getPoints(22);
  prof.unshift(new THREE.Vector2(0.001, 0)); prof.push(new THREE.Vector2(0.001, 0.52));
  const torso = new THREE.LatheGeometry(prof, 28); torso.scale(1.02, 0.95, 0.56); torso.translate(0, 0.92, Z);
  parts.push({ geo: torso, bone: 1, color: (p, c) => { return c.copy(SHIRT).multiplyScalar(0.9 + 0.12 * Math.min(1, (p.y - 0.92) / 0.5)); } });
  parts.push({ geo: (() => { const g = new THREE.TorusGeometry(0.162, 0.022, 8, 32); g.rotateX(Math.PI / 2); g.scale(1.02, 1, 0.58); g.translate(0, 0.94, Z); return g; })(), bone: 0, color: BELT });
  parts.push({ geo: ball(V(0, 0.88, (Z + LZ) / 2 - 0.01), 0.17, 1.0, 0.62, 0.95, 18), bone: 0, color: PANTS });
  for (const [h, k, a, s] of [[2, 3, 4, -1], [5, 6, 7, 1]]) {
    parts.push({ geo: limb(P(h), P(k), 0.085, 0.062, { seg: 14, rings: 8, bulge: 0.1, flat: 0.92 }), bone: h, color: PANTS });
    parts.push({ geo: ball(P(k), 0.06, 1, 0.95, 1.0, 14), bone: h, color: PANTS });
    parts.push({ geo: limb(P(k), P(a), 0.062, 0.048, { seg: 14, rings: 8, bulge: 0.12, flat: 0.95 }), bone: k, color: PANTS });
    // the shoe: a rounded lozenge, toe forward (-Z), a pale sole line
    for (const sp of sneaker(P(a), s)) parts.push({ ...sp, bone: a });
    const cuff = new THREE.TorusGeometry(0.05, 0.013, 8, 20); cuff.rotateX(Math.PI / 2); cuff.translate(P(a).x, 0.14, P(a).z); // the trouser hem
    parts.push({ geo: cuff, bone: k, color: (p, c) => c.copy(PANTS).multiplyScalar(0.8) });
  }
  for (const [sh, el, s] of [[8, 9, -1], [10, 11, 1]]) {
    parts.push({ geo: ball(P(sh), 0.072, 1, 1, 1, 14), bone: 1, color: SHIRT });
    parts.push({ geo: limb(P(sh), P(el), 0.06, 0.048, { seg: 12, rings: 6, bulge: 0.1 }), bone: sh, color: SHIRT });
    const hand = P(el).clone().add(V(s * 0.005, -0.27, -0.02));
    parts.push({ geo: limb(P(el), hand, 0.045, 0.033, { seg: 12, rings: 6, bulge: 0.12 }), bone: el, color: SKIN });
    parts.push({ geo: ball(hand.clone().add(V(0, -0.05, 0)), 0.045, 0.62, 1.15, 0.95, 12), bone: el, color: SKIN });
  }
  const mat = toonSkin();
  const mesh = rigidSkinned(parts, bones, mat);
  return { mesh, bones, mat };
}

export class FirstPersonBody {
  static SLAP_POSE = SLAP_POSE;
  constructor({ scene, camera, player, quality }) {
    this.camera = camera; this.player = player; this.quality = quality;
    // ---- the hand (camera space)
    const H = this.hand = buildHand();
    this.handRoot = new THREE.Group(); this.handRoot.name = 'fp:hand';
    this.handPivot = new THREE.Group(); this.handRoot.add(this.handPivot); this.handPivot.add(H.mesh);
    H.mesh.renderOrder = 1e6;
    // drawn last (it is in the transparent list with the highest render order): clear depth first so the
    // world never cuts into the hand, and the hand never sinks into a wall you are standing against
    H.mesh.onBeforeRender = (renderer) => renderer.clearDepth();
    camera.add(this.handRoot);
    // ---- the body (world space, follows the feet)
    const B = this.body = buildBody();
    this.bodyRoot = new THREE.Group(); this.bodyRoot.name = 'fp:body'; this.bodyRoot.add(B.mesh);
    scene.add(this.bodyRoot);
    this.bones = Object.fromEntries(B.bones.map((b) => [b.name, b]));
    // state
    this.t = 0; this.vis = 0; this.bodyVis = 0; this.reachT = -1; this.reachKind = ''; this.style = 'poke'; this.pat = false; this.onSlap = null; this.patAim = null; this._patAt = new THREE.Vector3(); this._patJ = 0; this._qPat = new THREE.Quaternion(); this._qRest = new THREE.Quaternion(); this._qCam = new THREE.Quaternion(); this._vF = new THREE.Vector3(); this._vX = new THREE.Vector3(); this._vY = new THREE.Vector3(); this._vZ = new THREE.Vector3(); this._mPat = new THREE.Matrix4();
    this.onImpact = null; // (style) => void: the moment the finger / palm lands (sound)
    this.nudge = 0; this._camQ = new THREE.Quaternion(); this._nudged = null;
    this.lag = new THREE.Vector2(); this.prevYaw = null; this.prevPitch = 0; this.step = 0;
    this.hidden = false; this.realmStyle = '';
    this.onHit = null; // FUN:physics: (style) => void, on the impact frame of poke AND slap
    this.grip = 0; this._grip = 0; this.spread = 0; // 0..1: holding something (src/physics/): the fingers close round it
  }

  /**
   * the interact gesture: `style` 'poke' (index finger jab, small things) or 'slap' (open-hand swat, big
   * things and creatures); anything else picks one at random. A second call while the first is still
   * on its way in is ignored (no double fire from E + click or ring + tap).
   * `contact`: what the hand meets ('action' for a real interactable, 'wall' / 'floor' / 'obstacle' for a
   * surface that does nothing, null for thin air: then there is no impact nudge and no sound).
   * Returns false when the press was ignored.
   */
  reach(kind = '', style = null, { contact = 'action', target = null } = {}) {
    if (this.busyReaching) return false;
    this.style = style === 'poke' || style === 'slap' ? style : Math.random() < 0.5 ? 'poke' : 'slap';
    // target: something that reacts to a slap { pat?: true (the hand pats it instead), onSlap?: () => void (called on the impact frame) }
    this.pat = this.style === 'slap' && !!target?.pat; this.onSlap = this.style === 'slap' ? target?.onSlap ?? null : null; this.onHit = target?.onHit ?? null; this.patAim = this.pat ? target?.at ?? null : null;
    // a poke target may react on contact (onPoke) and hold the finger out for `hold` seconds (a little tug), then onRelease
    const pk = this.style === 'poke'; this.onPoke = pk ? target?.onPoke ?? null : null; this.onRelease = pk ? target?.onRelease ?? null : null; this.holdLeft = pk ? Math.max(0, target?.hold ?? 0) : 0; this.holding = false;
    this.reachT = 0; this.reachKind = kind; this._hitDone = false; this.contact = contact;
    this.lastGesture = { kind, style: this.style, contact, pat: this.pat, n: (this.lastGesture?.n ?? 0) + 1 };
    return true;
  }
  /** holding something (src/fun/physics): { grip: 0..1 curl, spread: 0..1 } or null; anchor is ignored (the rig is being rebuilt) */
  setHold(spec) { this.grip = spec?.grip ?? 0; this.spread = spec?.spread ?? 0; }
  /** the hand is still on its way out: a second press now is ignored */
  get busyReaching() { return this.reachT >= 0 && (this.reachT < 0.5 || this.holding); }
  get reaching() { return this.reachT >= 0 && this.reachT < 0.8; }

  /** per-realm look: a touch of warm fill in the dark hub, toon rims in the bright story realm */
  setRealm(r) {
    const story = r === 'story' || r === 'works';
    CEIL.value = story ? 0.7 : 0.5; // bloom thresholds: story 0.82, works 0.85, everywhere else 0.62
    for (const m of [this.hand.mat, this.body.mat]) {
      const u = m.userData.toon; if (!u) continue;
      u.uRimK.value = (story ? 0.42 : 0.18) * (m === this.body.mat ? 0.4 : 1); u.uRim.value.set(story ? (r === 'works' ? 0x30e8ff : 0xff7ad8) : 0xffa070);
      u.uSat.value = story ? 1.25 : 1.05; u.uShadeK.value = (story ? 0.35 : 0.2) * (m === this.body.mat ? 0.45 : 1); // less violet in the trousers' shadows
      m.emissive.set(story ? 0x000000 : 0x160a04);
    }
  }

  update(dt, { show = true, bodyShow = show } = {}) {
    const P = this.player, cam = this.camera; this.t += dt; const t = this.t;
    const sp = Math.hypot(P.vel.x, P.vel.z), walk = Math.min(1, sp / 3.8), run = THREE.MathUtils.smoothstep(sp, 4.2, 7.0);
    // ---- visibility: slide away (down and out) instead of popping
    const lookDown = THREE.MathUtils.smoothstep(-P.pitch, 0.75, 1.15); // looking at your feet: the body's own arms take over
    const want = show && P.enabled ? 1 - lookDown : 0;
    this.vis += (want - this.vis) * Math.min(1, dt * (want > this.vis ? 5 : 9));
    this.handRoot.visible = this.vis > 0.01;
    this.bodyVis += ((bodyShow && P.enabled ? 1 : 0) - this.bodyVis) * Math.min(1, dt * 10);
    this.bodyRoot.visible = this.bodyVis > 0.5;

    // ---- turn lag: the hand trails a little behind fast turns, then springs back
    let dy = this.prevYaw === null ? 0 : P.yaw - this.prevYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const dp = P.pitch - this.prevPitch; this.prevYaw = P.yaw; this.prevPitch = P.pitch;
    this.lag.x += THREE.MathUtils.clamp(dy, -0.2, 0.2) * 0.9; this.lag.y += THREE.MathUtils.clamp(dp, -0.2, 0.2) * 0.9;
    this.lag.multiplyScalar(Math.exp(-dt * 7));

    if (this.handRoot.visible) this.updateHand(dt, t, walk, run);
    else if (this.reachT >= 0) { this.reachT = -1; this.holding = false; this.holdLeft = 0; this.onRelease?.(); this.onRelease = null; } // tucked away: no gesture (a held finger lets go)
    if (this.bodyRoot.visible) this.updateBody(dt, t, walk, run, sp);
    this.cameraNudge(dt);
  }

  /** a small, quickly fading tilt of the view on contact. The player rewrites the camera each frame it
   *  moves; when it does not (paused, rides), the previous nudge is taken off first, so nothing accumulates. */
  cameraNudge(dt) {
    const cam = this.camera;
    if (this._nudged && cam.quaternion.equals(this._camQ)) cam.quaternion.multiply(this._nudged.invert());
    this._nudged = null;
    this.nudge = Math.max(0, this.nudge - dt * 7);
    if (this.nudge <= 0.001) return;
    const n = this.nudge * this.nudge, slap = this.style === 'slap';
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-n * (slap ? 0.012 : 0.006), n * (slap ? -0.011 : 0), n * (slap ? -0.018 : 0.002))); // the slap's kick is about a degree, gone in ~150 ms
    cam.quaternion.multiply(q); cam.updateMatrixWorld();
    this._nudged = q; this._camQ.copy(cam.quaternion);
  }

  updateHand(dt, t, walk, run) {
    const P = this.player, cam = this.camera, H = this.hand;
    // screen-space anchor: lower right in landscape; nearer the centre (clear of the ring) in portrait
    const a = cam.aspect, portrait = a < 1, d = portrait ? 0.52 : 0.42, tv = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const touch = !!this.quality?.touch; // touch screens keep the lower-right corner for the interact ring
    const nx = portrait ? 0.16 : touch ? 0.3 : 0.5, ny = portrait ? -0.56 : -0.56; // portrait: the forearm rises from below centre, left of the ring
    // walk bob (figure eight, in step with the camera bob) and a bigger, looser swing when running
    const b = P.bob, amp = walk * 0.012 + run * 0.02;
    const breathe = Math.sin(t * 1.6) * 0.004, sway = Math.sin(t * 0.7) * 0.003;
    const bx = Math.cos(b) * amp + sway, by = -Math.abs(Math.sin(b)) * amp * 1.3 + breathe;
    // the interact gesture (poke or slap), towards the middle of the view where the target is
    let rz = 0, ry = 0, rx = 0, wristP = 0, pRx = 0, pRy = 0, pRz = 0, wR = 0, wY = 0;
    let poke = 0, flat = 0, fl = 0, splay = 0; // hand shapes: index out + fist, or an open flat palm
    const ax = nx * d * tv * a, ay = ny * d * tv; // the anchor (the view centre is at 0, 0)
    if (this.reachT >= 0) {
      const G = GESTURES[this.pat ? 'pat' : this.style];
      // a held poke (something has the finger): the jab stays out at its peak until the hold runs out
      this.holding = this.holdLeft > 0 && this._hitDone && this.reachT >= 0.5;
      if (this.holding) { this.holdLeft -= dt; if (this.holdLeft <= 0) { this.holding = false; this.onRelease?.(); this.onRelease = null; } }
      else this.reachT += dt / G.dur;
      const k = this.reachT;
      if (!this._hitDone && k >= G.hit) { this._hitDone = true; if (this.contact) { this.nudge = this.pat ? 0 : 1; this.onImpact?.(this.pat ? 'pat' : this.style, this.contact); this.onSlap?.(); this.onPoke?.(); this.onHit?.(this.style); } } // thin air: no bump, no sound
      if (k >= 1) { this.reachT = -1; this._patJ = 0; }
      else if (this.pat) {
        // a slow, tender rest: the hand drifts in from below and the side, palm down, fingers relaxed
        // and slightly spread, settles on the crown and stays, then lifts away. Depth follows the look
        // so the palm sits on the hood instead of looming in front of a half-metre figure; the forearm
        // tucks toward the lower right so the sleeve is mostly out of the way.
        const s = patPose(k * G.dur);
        flat = 0.72 * s.j; splay = 0.45 * s.j; // loosely straight, a little spread, not stiff
        // prefer the real crown (camera space) so the palm sits on the hood, not at the view centre
        let tx = 0, ty = 0, tz = -1.6;
        if (this.patAim) {
          const at = typeof this.patAim === 'function' ? this.patAim(this._patAt) : this._patAt.copy(this.patAim);
          // pull the wrist back toward you and a little down so the palm and fingers reach the crown
          // and the sleeve sits off the figure, not on it
          cam.getWorldDirection(this._vF);
          this._vX.copy(this._vF).multiplyScalar(-1); this._vX.y -= 0.4; this._vX.normalize();
          at.addScaledVector(this._vX, 0.08);
          cam.worldToLocal(at);
          tx = at.x; ty = at.y; tz = at.z;
        } else {
          const along = P.pitch < -0.12 ? (P.eye - 0.45) / Math.sin(Math.max(0.12, -P.pitch)) : 1.5;
          tz = -Math.max(0.75, Math.min(2.5, along - 0.05));
        }
        const sideIn = Math.pow(s.j, 1.35), upIn = Math.pow(s.j, 1.2);
        rx = (tx - ax) * sideIn + 0.01 * s.stroke;
        ry = (ty - ay) * upIn - 0.002 * s.press;
        rz = (tz + d) * s.j - 0.008 * s.press;
        // rotation is applied after the rest euler: a world-space palm-down (see below)
        wR = -0.08 * s.j; this._patJ = s.j;
      } else if (this.style === 'poke') {
        // a hair back, a fast jab out to the centre, a beat, back
        const jab = keyed(k, [[0, 0], [0.14, -0.12], [0.42, 1], [0.56, 0.96], [1, 0]]);
        poke = keyed(k, [[0, 0], [0.16, 1], [0.78, 1], [1, 0]]);
        rx = -ax * 0.3 * jab; ry = -ay * 0.22 * jab + 0.012 * jab; rz = -0.1 * jab;
        if (this.holding) { const tug = Math.sin(t * 23) * Math.sin(t * 7.3); rz += 0.012 + 0.01 * tug; rx += 0.004 * Math.sin(t * 17); } // pulling against it
        wristP = 0.1 * Math.max(0, jab); pRz = (portrait ? -0.55 : -0.22) * poke; wR = -0.06 * poke; // portrait: turned to show the finger in profile
      } else {
        // a hard forward palm slap: a quick cocked wind-up (hand drawn back and up, palm turned to the target),
        // a whip down and across with the palm leading (the wrist cocks first, the hand flicks through), a hard
        // stop on the target with a hair of overshoot, a held beat, then a fast recovery
        const s = slapPose(k * G.dur);
        const cock = s.w * (1 - s.h), hit = s.w * s.h; // blend of the cocked pose and the impact pose over the rest pose
        const lerpPose = (c, i) => c * cock + i * hit;
        flat = keyed(k, [[0, 0], [0.1, 1], [0.8, 1], [1, 0]]);
        const Q = SLAP_POSE, o = portrait ? Q.portrait : Q.land;
        rx = lerpPose(Math.abs(ax) * o.rx[0] + o.rx[2], -ax * o.rx[1]); // out to the side on the cock, in to the target on the hit
        ry = lerpPose(o.ry[2] - ay * o.ry[0], o.ry[3] - ay * o.ry[1]); // up and back, then down across the view
        rz = lerpPose(o.rz[0], o.rz[1]); // drawn back towards the eye, then driven forward
        pRx = lerpPose(...o.pRx); pRy = lerpPose(...o.pRy); pRz = lerpPose(...o.pRz); // fingers up and the palm faced forward; sweeps across, rolled in so the palm leads
        wR = lerpPose(...Q.wR); wY = lerpPose(...Q.wY); // the wrist cocks back, then flicks through the target
        fl = lerpPose(...Q.fl) + s.flick * 0.25; // the fingers trail on the whip, then snap flat at the impact
        splay = hit * 0.6;
      }
    }
    const tuck = 1 - this.vis; // slides down and out of the frame
    this.handRoot.position.set(nx * d * tv * a + bx + rx + this.lag.x * 0.08 + tuck * 0.05, ny * d * tv + by + ry - this.lag.y * 0.06 - tuck * 0.32, -d + rz);
    // the forearm comes in from the lower right (landscape) or from below (portrait)
    this.handRoot.rotation.set(0, 0, 0);
    this.handPivot.rotation.order = 'YXZ';
    this.handPivot.rotation.set((portrait ? 0.88 : 0.55) - wristP + pRx + this.lag.y * 0.5 + Math.sin(b) * amp * 2, (portrait ? 0.12 : touch ? 0.08 : 0.3) + pRy + this.lag.x * 0.6, (portrait ? 0.38 : 0.3) + pRz + Math.cos(b) * amp * 3);
    // the pat: lay the palm flat on the hood (palm faces world down, fingers toward the far side, sleeve back toward you)
    if (this.pat && this.reachT >= 0 && this._patJ > 0) {
      cam.getWorldDirection(this._vF); this._vF.y = 0; if (this._vF.lengthSq() < 1e-6) this._vF.set(0, 0, -1); else this._vF.normalize();
      this._vF.applyAxisAngle(this._vY.set(0, 1, 0), 0.12); // a little to the left, a natural right-hand rest
      this._vZ.copy(this._vF).negate(); this._vZ.y -= 0.12; this._vZ.normalize(); // sleeve slightly down, back toward you
      this._vY.set(0, 1, 0); this._vX.crossVectors(this._vY, this._vZ).normalize(); this._vZ.crossVectors(this._vX, this._vY).normalize();
      this._qPat.setFromRotationMatrix(this._mPat.makeBasis(this._vX, this._vY, this._vZ));
      cam.getWorldQuaternion(this._qCam); this._qPat.premultiply(this._qCam.invert());
      this._qRest.setFromEuler(this.handPivot.rotation);
      this.handPivot.quaternion.copy(this._qRest).slerp(this._qPat, this._patJ);
    }
    // the wrist and the fingers: relaxed curl and a slow idle flex; the poke (index out, the rest curled
    // into the palm, thumb over them) and the slap (straight, slightly spread, thumb alongside)
    const wrist = H.bones[1]; wrist.rotation.set(-0.12 + Math.sin(t * 1.1) * 0.03 - wristP * 0.6 + wR, 0.06 + wY, 0);
    this._grip += (this.grip - this._grip) * Math.min(1, dt * 10); const gr = this._grip; splay += this.spread * gr * 0.5;
    const relax = (this.camera.aspect < 1 ? 0.24 : 0.42) + Math.sin(t * 0.9) * 0.04; // portrait: a looser, more open hand reads better end-on
    H.fb.forEach(([k, m, d2], i) => {
      const base = relax + i * 0.06;
      const pokeC = i === 0 ? -0.04 : 1.25 + i * 0.05; // the index straight, the others in a soft fist
      let c = THREE.MathUtils.lerp(base, pokeC, poke); c = THREE.MathUtils.lerp(c, -0.06, flat) + fl; c = THREE.MathUtils.lerp(c, 0.95 + i * 0.06, gr * (1 - flat));
      const mid = i === 0 ? 1.15 : THREE.MathUtils.lerp(1.15, 1.5, poke), dist = i === 0 ? 0.9 : THREE.MathUtils.lerp(0.9, 1.1, poke);
      H.bones[k].rotation.set(-c, 0, (i - 1.5) * 0.04 * (1 + flat * 1.5 + splay) - (i === 0 ? 0.05 * poke : 0)); H.bones[m].rotation.x = -c * mid; H.bones[d2].rotation.x = -c * dist;
    });
    const tc = 0.25 + poke * 0.35 - flat * 0.15; H.bones[H.ti].rotation.set(-0.4 * poke, tc * 0.6 * (1 - poke) - 0.5 * poke, -tc * 0.3); // poke: folded across the curled fingers H.bones[H.ti + 1].rotation.x = -tc * 0.5; H.bones[H.ti + 2].rotation.x = -tc * 0.6;
  }

  updateBody(dt, t, walk, run, sp) {
    const P = this.player, Bn = this.bones;
    this.bodyRoot.position.copy(P.position); this.bodyRoot.rotation.set(0, P.yaw, 0);
    // stride from the same phase as the camera bob (one step per half cycle)
    const ph = P.bob, sw = walk * 0.42 + run * 0.32, lean = run * 0.12 + walk * 0.03;
    const sL = Math.sin(ph), sR = -sL;
    Bn.hipL.rotation.x = sL * sw; Bn.hipR.rotation.x = sR * sw;
    Bn.kneeL.rotation.x = -Math.max(0, Math.sin(ph + 1.2)) * (walk * 0.7 + run * 0.6);
    Bn.kneeR.rotation.x = -Math.max(0, Math.sin(ph + 1.2 + Math.PI)) * (walk * 0.7 + run * 0.6);
    Bn.ankleL.rotation.x = -Bn.hipL.rotation.x * 0.3; Bn.ankleR.rotation.x = -Bn.hipR.rotation.x * 0.3;
    Bn.spine.rotation.set(-lean + Math.sin(t * 1.6) * 0.01, sL * walk * 0.05, 0);
    Bn.pelvis.position.y = Bn.pelvis.userData.mp.y - Math.abs(Math.sin(ph)) * walk * 0.025;
    // arms swing against the legs; elbows bend more when running
    Bn.shL.rotation.set(-sL * (walk * 0.35 + run * 0.4), 0, -0.08); Bn.shR.rotation.set(-sR * (walk * 0.35 + run * 0.4), 0, 0.08);
    Bn.elL.rotation.x = -(0.15 + run * 0.9); Bn.elR.rotation.x = -(0.15 + run * 0.9);
  }
}
