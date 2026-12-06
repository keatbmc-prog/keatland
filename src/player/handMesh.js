// The first-person hand as ONE continuous skinned surface: a coarse quad cage, box-modelled (a palm block, a
// tube extruded per finger and for the thumb, the forearm lofted back from the wrist), with bone weights painted
// on the cage, then two levels of Catmull-Clark subdivision. Subdivision is linear, so the weights are smoothed
// exactly like the positions: every knuckle, finger joint and the wrist gets a soft two-bone blend, and there
// are no joint spheres or overlapping primitives anywhere on the skin.
// Arm space: wrist at the origin, fingers towards -Z, the elbow at +Z, palm facing -Y (a right hand, thumb at -X).
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// x / z of each knuckle (the arc of the knuckle line: the middle finger reaches furthest), phalanx lengths, a
// base radius, and a small splay (x per unit of length) so neighbouring fingers part a little beyond the web
const WX = 1.08; // overall breadth of the hand (x) relative to the modelled proportions
export const HAND_FINGERS = [
  { x: -0.0262, z: -0.0875, L: [0.0372, 0.0228, 0.0193], R: 0.0091, sp: -0.035 }, // index
  { x: -0.0080, z: -0.0905, L: [0.0414, 0.0260, 0.0202], R: 0.0095, sp: -0.008 }, // middle
  { x: 0.0098, z: -0.0875, L: [0.0381, 0.0246, 0.0193], R: 0.0089, sp: 0.020 }, // ring
  { x: 0.0262, z: -0.0815, L: [0.0302, 0.0182, 0.0174], R: 0.0078, sp: 0.055 }, // pinky
].map((f) => ({ ...f, x: f.x * WX, R: f.R * WX }));
const KY = -0.0015; // the fingers' centre line, a little below the back of the hand
export const HAND_THUMB = { t0: V(-0.03 * WX, -0.012, -0.022), dir: V(-0.42, -0.34, -0.84).normalize(), L: [0.038, 0.029, 0.024] };
// bone order (the animation code addresses these by index): 0 elbow, 1 wrist, then knuckle / middle / distal
// per finger (2..13), then the thumb's three (14..16)
export const NB = 17;
export const fingerBones = (i) => [2 + i * 3, 3 + i * 3, 4 + i * 3];
export const THUMB_BONES = [14, 15, 16];
export const fingerDir = (f) => V(f.sp, 0, -1).normalize();

/** the skeleton: [name, parentIndex, modelSpacePosition] in the order above */
export function handBoneSpec() {
  const spec = [['elbow', -1, V(0, 0.004, 0.30)], ['wrist', 0, V(0, 0, 0)]];
  HAND_FINGERS.forEach((f) => {
    const d = fingerDir(f), k = V(f.x, KY, f.z), m = k.clone().addScaledVector(d, f.L[0]), di = m.clone().addScaledVector(d, f.L[1]);
    const i = spec.length; spec.push(['k', 1, k], ['m', i, m], ['d', i + 1, di]);
  });
  const T = HAND_THUMB, t1 = T.t0.clone().addScaledVector(T.dir, T.L[0]), t2 = t1.clone().addScaledVector(T.dir, T.L[1]);
  const ti = spec.length; spec.push(['t0', 1, T.t0.clone()], ['t1', ti, t1], ['t2', ti + 1, t2]);
  return spec;
}

// ---------------------------------------------------------------------------------------- the cage
class Cage {
  constructor() { this.p = []; this.w = []; this.f = []; }
  v(p, wts) { const w = new Float32Array(NB); for (const k in wts) w[k] = wts[k]; this.p.push(p.clone()); this.w.push(w); return this.p.length - 1; }
  /** a quad, wound counter-clockwise as seen from outside (`out`: a rough outward direction) */
  quad(a, b, c, d, out) {
    const P = this.p, n = new THREE.Vector3().subVectors(P[c], P[a]).cross(new THREE.Vector3().subVectors(P[d], P[b]));
    this.f.push(n.dot(out) >= 0 ? [a, b, c, d] : [a, d, c, b]);
  }
  /** loft a closed loop of vertices through rings: ring(r, j) -> position of vertex j on ring r; side walls
   *  between consecutive rings, then the last ring closed with a single cap quad (loops of 4) */
  loft(loop, rings, axisAt, cap = true) {
    let cur = loop;
    rings.forEach((rg, r) => {
      const nxt = cur.map((_, j) => this.v(rg.pos(j), rg.w));
      const c = axisAt(r);
      for (let j = 0; j < cur.length; j++) {
        const a = cur[j], b = cur[(j + 1) % cur.length], a2 = nxt[j], b2 = nxt[(j + 1) % cur.length];
        const mid = this.p[a].clone().add(this.p[b]).add(this.p[a2]).add(this.p[b2]).multiplyScalar(0.25);
        const ax = c.dir, out = mid.clone().sub(c.c); out.addScaledVector(ax, -out.dot(ax));
        this.quad(a, b, b2, a2, out);
      }
      cur = nxt;
    });
    if (cap && cur.length === 4) this.quad(cur[0], cur[1], cur[2], cur[3], axisAt(rings.length - 1).dir);
    return cur;
  }
}

function buildCage() {
  const C = new Cage(), W1 = { 1: 1 };
  // ---- the palm block: x boundaries between the finger columns, two layers (palmar / dorsal), four z rows
  const zRow = [-0.004, -0.032, -0.060, null]; // the last row follows the knuckle arc
  const xb = [ // [iz][ix]
    [-0.0290, -0.0130, 0.0000, 0.0130, 0.0280],
    [-0.0360, -0.0165, 0.0005, 0.0165, 0.0345],
    [-0.0395, -0.0185, 0.0005, 0.0185, 0.0372],
    [-0.0352, -0.0171, 0.0009, 0.0180, 0.0342],
  ];
  const F = HAND_FINGERS;
  const kz = (ix) => (ix === 0 ? F[0].z : ix === 4 ? F[3].z : (F[ix - 1].z + F[ix].z) / 2);
  const G = [];
  for (let ix = 0; ix <= 4; ix++) { G[ix] = [[], []]; for (let iy = 0; iy <= 1; iy++) for (let iz = 0; iz <= 3; iz++) {
    const x = xb[iz][ix] * WX, u = x / (0.036 * WX);
    let y, z;
    if (iy === 1) { // the back of the hand: domed across, lower at the wrist edge
      y = iz === 0 ? 0.0150 - 0.0040 * (x / (0.029 * WX)) ** 2 : 0.0113 + 0.0032 * (1 - u * u) - (iz === 3 ? 0.0016 : 0);
      z = iz === 3 ? kz(ix) + 0.0060 : zRow[iz];
    } else { // the palm: thenar / hypothenar heels low, a shallow hollow in the middle, the pads under the knuckles
      const hollow = 0.0024 * Math.max(0, 1 - (x / (0.022 * WX)) ** 2);
      y = iz === 0 ? -0.0170 + 0.0030 * (x / (0.029 * WX)) ** 2 : iz === 1 ? -0.0186 + hollow : iz === 2 ? -0.0166 + hollow : -0.0128;
      if (ix === 4 && (iz === 1 || iz === 2)) y = -0.0172; // the heel of the hand under the little finger
      z = iz === 3 ? kz(ix) - 0.0065 : zRow[iz];
    }
    G[ix][iy][iz] = C.v(V(x, y, z), W1);
  } }
  for (let ix = 0; ix < 4; ix++) for (let iz = 0; iz < 3; iz++) {
    C.quad(G[ix][1][iz], G[ix + 1][1][iz], G[ix + 1][1][iz + 1], G[ix][1][iz + 1], V(0, 1, 0));
    C.quad(G[ix][0][iz], G[ix + 1][0][iz], G[ix + 1][0][iz + 1], G[ix][0][iz + 1], V(0, -1, 0));
  }
  C.quad(G[0][0][2], G[0][1][2], G[0][1][3], G[0][0][3], V(-1, 0, 0)); // iz 0-2: the thumb (and its web) grows from here
  for (let iz = 0; iz < 3; iz++) C.quad(G[4][0][iz], G[4][1][iz], G[4][1][iz + 1], G[4][0][iz + 1], V(1, 0, 0));

  // ---- the fingers: one tube per column of the knuckle face; rings bracket each joint, so the blend is tight
  const CC = 1.07; // Catmull-Clark pulls a square ring in to ~0.93 of its half-width: grow the cage to suit
  F.forEach((f, i) => {
    const [kb, mb, db] = fingerBones(i), d = fingerDir(f), e1 = d.clone().cross(V(0, 1, 0)).normalize(), K = V(f.x, KY, f.z), R = f.R * CC;
    const Lt = f.L[0] + f.L[1] + f.L[2];
    // [s (top, bottom: the first ring is slanted, the knuckle on top, the web below), half-width, top, bottom, weights]
    const st = [
      [0.0035, 0.0100, 0.0081 * CC / 1.07, 0.0118, 0.0104, { 1: 0.5, [kb]: 0.5 }], // over the knuckle head / the palm pad
      [0.0165, 0.0165, R * 0.95, R * 0.90, R * 0.92, { [kb]: 1 }], // past the web
      [f.L[0] - 0.0045, f.L[0] - 0.0045, R * 0.95, R * 0.90, R * 0.86, { [kb]: 1 }],
      [f.L[0] + 0.0045, f.L[0] + 0.0045, R * 0.94, R * 0.89, R * 0.84, { [mb]: 1 }], // a faint ridge over the middle knuckle
      [f.L[0] + f.L[1] - 0.0038, f.L[0] + f.L[1] - 0.0038, R * 0.88, R * 0.81, R * 0.79, { [mb]: 1 }],
      [f.L[0] + f.L[1] + 0.0038, f.L[0] + f.L[1] + 0.0038, R * 0.86, R * 0.79, R * 0.77, { [db]: 1 }],
      [Lt - 0.0068, Lt - 0.0068, R * 0.82, R * 0.68, R * 0.80, { [db]: 1 }], // the nail flatter on top, the pad full below
      [Lt - 0.0012, Lt - 0.0016, R * 0.52, R * 0.40, R * 0.50, { [db]: 1 }], // the tip
    ];
    const loop = [G[i][0][3], G[i + 1][0][3], G[i + 1][1][3], G[i][1][3]], sg = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    C.loft(loop, st.map(([sTop, sBot, w, ht, hb, wt]) => ({ w: wt, pos: (j) => { const [ox, oy] = sg[j]; const s = oy > 0 ? sTop : sBot; return K.clone().addScaledVector(d, s).addScaledVector(e1, ox * w).add(V(0, oy > 0 ? ht : -hb, 0)); } })),
      (r) => ({ c: K.clone().addScaledVector(d, (st[r][0] + st[r][1]) / 2), dir: d }));
  });

  // ---- the thumb: grown out of the palm's radial side near the wrist; its first ring is the thenar mass
  {
    const T = HAND_THUMB, d = T.dir, q = new THREE.Quaternion().setFromUnitVectors(V(-1, 0, 0), d);
    const e1b = V(0, 0, -1).applyQuaternion(q), e2b = V(0, 1, 0).applyQuaternion(q);
    const [b0, b1, b2] = THUMB_BONES, L0 = T.L[0], L1 = T.L[1], Lt = L0 + L1 + T.L[2];
    // [s from t0, half-width (e1), half-height (e2), roll about the axis, weights]
    const st = [
      // the first two rings blend from an outward copy of the palm's side loop into the tube, so they can never
      // cross back into the palm (the thenar mass and the web to the index)
      [0.004, 0.0200, 0.0130, 0.22, { 1: 0.6, [b0]: 0.4 }, 0.0060, 0.30, 0.0075],
      [0.019, 0.0165, 0.0122, 0.40, { 1: 0.2, [b0]: 0.8 }, 0.0040, 0.70, 0.0130],
      [L0 - 0.0042, 0.0116, 0.0102, 0.66, { [b0]: 1 }, 0.0015],
      [L0 + 0.0042, 0.0104, 0.0096, 0.80, { [b1]: 1 }],
      [L0 + L1 - 0.0036, 0.0097, 0.0087, 0.85, { [b1]: 1 }],
      [L0 + L1 + 0.0036, 0.0097, 0.0085, 0.85, { [b2]: 1 }],
      [Lt - 0.0064, 0.0090, 0.0074, 0.85, { [b2]: 1 }],
      [Lt - 0.0013, 0.0056, 0.0046, 0.85, { [b2]: 1 }],
    ];
    const loop = [G[0][0][0], G[0][0][1], G[0][0][2], G[0][1][2], G[0][1][1], G[0][1][0]], sg = [[-1, -1], [0, -1.08], [1, -1], [1, 1], [0, 1.08], [-1, 1]]; // e1 = forward (-Z), e2 = up
    const outward = V(-1, 0.3, 0).normalize(); // t0 (the CMC joint) is inside the palm: the first rings sit just outside its edge
    const loopP = loop.map((i) => C.p[i].clone()), side = V(-1, -0.15, -0.35).normalize();
    const edgeX = xb[2][0] * WX - 0.0016; // the thumb's inner side may not cross the palm's radial edge (no pleat in the web)
    const tip = C.loft(loop, st.map(([s, w, h, roll, wt, lean = 0, blend = 1, off = 0], r) => {
      const rq = new THREE.Quaternion().setFromAxisAngle(d, roll), e1 = e1b.clone().applyQuaternion(rq), e2 = e2b.clone().applyQuaternion(rq), c = T.t0.clone().addScaledVector(d, s).addScaledVector(outward, lean);
      return { w: wt, pos: (j) => { const [ox, oy] = sg[j]; const tube = c.clone().addScaledVector(e1, ox * w * 1.07).addScaledVector(e2, oy * h * 1.07).addScaledVector(outward, -lean * 0.6 * (1 - ox) / 2);
        let q = tube;
        if (blend < 1) q = loopP[j].clone().addScaledVector(side, off).lerp(tube, blend);
        if (r <= 3 && q.z < -0.004) q.x = Math.min(q.x, edgeX - (r === 0 ? 0 : 0.0012 * r));
        return q; } };
    }), (r) => ({ c: T.t0.clone().addScaledVector(d, st[r][0]), dir: d }), false);
    C.quad(tip[0], tip[1], tip[4], tip[5], d); C.quad(tip[1], tip[2], tip[3], tip[4], d); // the tip: two cap quads
  }

  // ---- the forearm: the wrist face lofted back through elliptical rings (ten verts round), capped in the sleeve
  {
    const rings = [ // z, half-width, half-height, centre y, weights (the wrist blends over the first two rings)
      [0.012, 0.0262, 0.0180, 0.0005, { 0: 0.5, 1: 0.5 }],
      [0.036, 0.0286, 0.0206, 0.0010, { 0: 1 }],
      [0.090, 0.0330, 0.0252, 0.0018, { 0: 1 }],
      [0.170, 0.0374, 0.0294, 0.0028, { 0: 1 }],
      [0.250, 0.0402, 0.0322, 0.0036, { 0: 1 }],
      [0.320, 0.0410, 0.0330, 0.0040, { 0: 1 }],
    ];
    const comp = 1 / 0.94; // a ten-sided ring's limit curve sits at ~0.94 of it
    let cur = [[0, 1, 2, 3, 4].map((ix) => G[ix][0][0]), [0, 1, 2, 3, 4].map((ix) => G[ix][1][0])];
    const ang = (ix, iy) => { const a = Math.PI - (ix + 0.5) * Math.PI / 5; return iy ? a : -a; };
    rings.forEach(([z, a, b, yc, wt]) => {
      const nxt = [0, 1].map((iy) => [0, 1, 2, 3, 4].map((ix) => C.v(V(Math.cos(ang(ix, iy)) * a * comp, yc + Math.sin(ang(ix, iy)) * b * comp, z), wt)));
      const axisC = V(0, yc, z), side = (p, q, p2, q2) => { const m = C.p[p].clone().add(C.p[q]).multiplyScalar(0.5); const o = m.sub(axisC); o.z = 0; C.quad(p, q, q2, p2, o); };
      for (let ix = 0; ix < 4; ix++) { side(cur[0][ix], cur[0][ix + 1], nxt[0][ix], nxt[0][ix + 1]); side(cur[1][ix], cur[1][ix + 1], nxt[1][ix], nxt[1][ix + 1]); }
      side(cur[0][0], cur[1][0], nxt[0][0], nxt[1][0]); side(cur[0][4], cur[1][4], nxt[0][4], nxt[1][4]);
      cur = nxt;
    });
    for (let ix = 0; ix < 4; ix++) C.quad(cur[0][ix], cur[0][ix + 1], cur[1][ix + 1], cur[1][ix], V(0, 0, 1));
  }
  orient(C);
  return C;
}

/** make every quad's winding agree with its neighbours (flood fill over shared edges), then face outwards
 *  (positive enclosed volume): the per-quad "outward" hints above are only a first guess */
function orient(C) {
  const F = C.f, byEdge = new Map(), key = (a, b) => (a < b ? a + ',' + b : b + ',' + a);
  F.forEach((f, i) => { for (let k = 0; k < 4; k++) { const e = key(f[k], f[(k + 1) & 3]); (byEdge.get(e) || byEdge.set(e, []).get(e)).push(i); } });
  const done = new Uint8Array(F.length), queue = [0]; done[0] = 1;
  const dirOf = (f, a, b) => { for (let k = 0; k < 4; k++) if (f[k] === a && f[(k + 1) & 3] === b) return true; return false; };
  while (queue.length) {
    const i = queue.pop(), f = F[i];
    for (let k = 0; k < 4; k++) {
      const a = f[k], b = f[(k + 1) & 3];
      for (const j of byEdge.get(key(a, b))) if (!done[j]) { if (dirOf(F[j], a, b)) F[j].reverse(); done[j] = 1; queue.push(j); }
    }
  }
  let vol = 0; const P = C.p;
  for (const f of F) for (const [a, b, c] of [[f[0], f[1], f[2]], [f[0], f[2], f[3]]]) vol += P[a].dot(new THREE.Vector3().crossVectors(P[b], P[c]));
  if (vol < 0) F.forEach((f) => f.reverse());
}

// ---------------------------------------------------------------------------------------- subdivision
/** one Catmull-Clark step on a closed quad mesh; positions and the bone weights are refined the same way */
function ccStep(P, Wt, Fc) {
  const n = P.length / 3, m = Fc.length / 4;
  const eKey = new Map(), ea = [], eb = [], ef0 = [], ef1 = [], fe = new Int32Array(m * 4);
  for (let f = 0; f < m; f++) for (let k = 0; k < 4; k++) {
    const a = Fc[f * 4 + k], b = Fc[f * 4 + ((k + 1) & 3)], key = a < b ? a * n + b : b * n + a;
    let e = eKey.get(key);
    if (e === undefined) { e = ea.length; eKey.set(key, e); ea.push(a); eb.push(b); ef0.push(f); ef1.push(-1); } else ef1[e] = f;
    fe[f * 4 + k] = e;
  }
  const nE = ea.length, N = n + nE + m, P2 = new Float64Array(N * 3), W2 = new Float32Array(N * NB);
  const fo = n + nE;
  for (let f = 0; f < m; f++) { // face points
    for (let k = 0; k < 4; k++) { const v = Fc[f * 4 + k]; for (let c = 0; c < 3; c++) P2[(fo + f) * 3 + c] += P[v * 3 + c] * 0.25; for (let b = 0; b < NB; b++) W2[(fo + f) * NB + b] += Wt[v * NB + b] * 0.25; }
  }
  for (let e = 0; e < nE; e++) { // edge points
    const a = ea[e], b = eb[e], f0 = ef0[e], f1 = ef1[e], o = n + e;
    if (f1 < 0) { for (let c = 0; c < 3; c++) P2[o * 3 + c] = (P[a * 3 + c] + P[b * 3 + c]) / 2; for (let k = 0; k < NB; k++) W2[o * NB + k] = (Wt[a * NB + k] + Wt[b * NB + k]) / 2; continue; }
    for (let c = 0; c < 3; c++) P2[o * 3 + c] = (P[a * 3 + c] + P[b * 3 + c] + P2[(fo + f0) * 3 + c] + P2[(fo + f1) * 3 + c]) / 4;
    for (let k = 0; k < NB; k++) W2[o * NB + k] = (Wt[a * NB + k] + Wt[b * NB + k] + W2[(fo + f0) * NB + k] + W2[(fo + f1) * NB + k]) / 4;
  }
  // vertex points: (Q + 2R + (n - 3) S) / n
  const Q = new Float64Array(n * 3), Rr = new Float64Array(n * 3), QW = new Float32Array(n * NB), RW = new Float32Array(n * NB), nf = new Int32Array(n), ne = new Int32Array(n);
  for (let f = 0; f < m; f++) for (let k = 0; k < 4; k++) { const v = Fc[f * 4 + k]; nf[v]++; for (let c = 0; c < 3; c++) Q[v * 3 + c] += P2[(fo + f) * 3 + c]; for (let b = 0; b < NB; b++) QW[v * NB + b] += W2[(fo + f) * NB + b]; }
  for (let e = 0; e < nE; e++) for (const v of [ea[e], eb[e]]) { ne[v]++; for (let c = 0; c < 3; c++) Rr[v * 3 + c] += (P[ea[e] * 3 + c] + P[eb[e] * 3 + c]) / 2; for (let b = 0; b < NB; b++) RW[v * NB + b] += (Wt[ea[e] * NB + b] + Wt[eb[e] * NB + b]) / 2; }
  for (let v = 0; v < n; v++) {
    const k = ne[v];
    for (let c = 0; c < 3; c++) P2[v * 3 + c] = (Q[v * 3 + c] / nf[v] + 2 * Rr[v * 3 + c] / k + (k - 3) * P[v * 3 + c]) / k;
    for (let b = 0; b < NB; b++) W2[v * NB + b] = (QW[v * NB + b] / nf[v] + 2 * RW[v * NB + b] / k + (k - 3) * Wt[v * NB + b]) / k;
  }
  const F2 = new Int32Array(m * 16);
  for (let f = 0; f < m; f++) for (let k = 0; k < 4; k++) {
    const o = (f * 4 + k) * 4;
    F2[o] = Fc[f * 4 + k]; F2[o + 1] = n + fe[f * 4 + k]; F2[o + 2] = fo + f; F2[o + 3] = n + fe[f * 4 + ((k + 3) & 3)];
  }
  return { P: P2, W: W2, F: F2, boundary: ef1.filter((x) => x < 0).length };
}

// ---------------------------------------------------------------------------------------- colour
// muted, warm, much less orange than before; the palm a touch lighter and rosier, knuckles and tips a little warmer
export const SKIN = new THREE.Color(0xd5a891);
const WARM = new THREE.Color(0xc98d7c), PALM = new THREE.Color(0xe0b4a2), NAILC = new THREE.Color(0xe9cbc0), CREASE = 0.9;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** the hand surface: an indexed BufferGeometry with position, normal, color, skinIndex, skinWeight (bind pose) */
export function buildHandSurface({ levels = 2 } = {}) {
  const t0 = performance.now();
  const C = buildCage();
  let P = new Float64Array(C.p.length * 3), Wt = new Float32Array(C.p.length * NB), Fc = new Int32Array(C.f.length * 4);
  C.p.forEach((p, i) => { P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z; Wt.set(C.w[i], i * NB); });
  C.f.forEach((f, i) => Fc.set(f, i * 4));
  let boundary = 0;
  for (let l = 0; l < levels; l++) { const r = ccStep(P, Wt, Fc); P = r.P; Wt = r.W; Fc = r.F; if (l === 0) boundary = r.boundary; }
  const n = P.length / 3, m = Fc.length / 4;
  const pos = new Float32Array(P), idx = new Uint32Array(m * 6);
  const dist2 = (a, b) => (pos[a * 3] - pos[b * 3]) ** 2 + (pos[a * 3 + 1] - pos[b * 3 + 1]) ** 2 + (pos[a * 3 + 2] - pos[b * 3 + 2]) ** 2;
  for (let f = 0; f < m; f++) { // split each quad along its shorter diagonal
    const [a, b, c, d] = Fc.subarray(f * 4, f * 4 + 4), o = f * 6;
    if (dist2(a, c) <= dist2(b, d)) idx.set([a, b, c, a, c, d], o); else idx.set([a, b, d, b, c, d], o);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? idx : new Uint16Array(idx), 1));
  g.computeVertexNormals();
  // the four strongest bones per vertex, renormalised
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), order = [...Array(NB).keys()];
  for (let v = 0; v < n; v++) {
    const w = Wt.subarray(v * NB, v * NB + NB); order.sort((a, b) => w[b] - w[a]);
    let s = 0; for (let k = 0; k < 4; k++) s += Math.max(0, w[order[k]]);
    for (let k = 0; k < 4; k++) { si[v * 4 + k] = order[k]; sw[v * 4 + k] = s > 0 ? Math.max(0, w[order[k]]) / s : k === 0 ? 1 : 0; }
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  // colour: which part a vertex belongs to is read off its weights; distances along the finger from the bind pose
  const col = new Float32Array(n * 3), nrm = g.attributes.normal, c = new THREE.Color(), p = new THREE.Vector3(), q = new THREE.Vector3();
  const T = HAND_THUMB, tq = new THREE.Quaternion().setFromUnitVectors(V(-1, 0, 0), T.dir), tUp = V(0, 1, 0).applyQuaternion(tq).applyQuaternion(new THREE.Quaternion().setFromAxisAngle(T.dir, 0.85));
  for (let v = 0; v < n; v++) {
    p.fromBufferAttribute(g.attributes.position, v); const ny = nrm.getY(v), w = Wt.subarray(v * NB, v * NB + NB);
    c.copy(SKIN);
    if (w[0] > 0.02) c.multiplyScalar(0.975 + Math.min(0.32, p.z) * 0.16); // the forearm, a hair lighter towards the elbow
    if (ny < 0) c.lerp(PALM, 0.32 * Math.min(1, -ny * 1.3)); // the palm side
    let fi = -1, fw = 0; for (let i = 0; i < 4; i++) { const [a, b, d] = fingerBones(i); const s = w[a] + w[b] + w[d]; if (s > fw) { fw = s; fi = i; } }
    const tw = w[14] + w[15] + w[16];
    if (fi >= 0 && fw > 0.3 && fw >= tw) {
      const f = HAND_FINGERS[fi], d = fingerDir(f), K = V(f.x, KY, f.z), s = q.copy(p).sub(K).dot(d), lat = q.copy(p).sub(K).addScaledVector(d, -s).x;
      const L0 = f.L[0], L1 = f.L[1], Lt = L0 + L1 + f.L[2];
      if (ny > 0.25) c.lerp(WARM, 0.16 * Math.exp(-(((s - 0.002) / 0.008) ** 2)) + 0.07 * Math.exp(-(((s - L0) / 0.005) ** 2))); // knuckles
      c.lerp(WARM, 0.14 * ss(Lt - 0.012, Lt, s)); // fingertips
      if (ny > 0.35) { // the nail: a paler, rosier plate on the last phalanx
        const nail = ss(L0 + L1 + f.L[2] * 0.38, L0 + L1 + f.L[2] * 0.52, s) * (1 - ss(Lt - 0.0025, Lt - 0.0005, s)) * (1 - ss(f.R * 0.45, f.R * 0.7, Math.abs(lat))) * ss(0.35, 0.6, ny);
        c.lerp(NAILC, 0.62 * nail);
      }
      if (ny < -0.3) { const k = Math.min(1, -ny * 1.4); for (const sj of [0.0175, L0, L0 + L1]) c.multiplyScalar(1 - (1 - CREASE) * k * Math.exp(-(((s - sj) / 0.0022) ** 2))); } // faint joint creases
    } else if (tw > 0.3) {
      const s = q.copy(p).sub(T.t0).dot(T.dir), Lt = T.L[0] + T.L[1] + T.L[2], up = new THREE.Vector3(nrm.getX(v), ny, nrm.getZ(v)).dot(tUp);
      c.lerp(WARM, 0.12 * ss(Lt - 0.012, Lt, s) + 0.06 * Math.exp(-(((s - T.L[0]) / 0.006) ** 2)));
      if (up > 0.35) c.lerp(NAILC, 0.6 * ss(T.L[0] + T.L[1] + T.L[2] * 0.36, T.L[0] + T.L[1] + T.L[2] * 0.5, s) * (1 - ss(Lt - 0.0025, Lt - 0.0005, s)) * ss(0.35, 0.6, up));
      if (up < -0.3) c.multiplyScalar(1 - (1 - CREASE) * Math.exp(-(((s - T.L[0] - T.L[1]) / 0.0024) ** 2)));
    }
    col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.userData.handStats = { cageVerts: C.p.length, cageQuads: C.f.length, openEdges: boundary, verts: n, tris: m * 2, bakeMs: +(performance.now() - t0).toFixed(1) };
  return g;
}
