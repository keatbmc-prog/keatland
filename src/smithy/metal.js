// A piece of steel you can actually forge: a bar made of rings along its length. Every ring has its own
// width, thickness, edge thickness (each side), bend, temperature, polish and temper colour, so where you
// heat it and where you hit it is what changes. Not metallurgy: a toy that behaves the way it looks.
//   strike(ring, side, mode, power)  hot: flattens + widens + draws out around the blow; near an end it tapers
//                                    a point; off the face of the anvil it bends; on one edge it thins that edge
//                                    (a bevel). Cold: nothing moves (it rings, the caller sparks).
//   heatStep(dt, env)                forge / water / air, per ring, with a little conduction along the bar
//   grind(weights, side, dt)         takes the scale off (shine), thins the edge facing the belt, warms it
// The mesh is one indexed BufferGeometry (rings x 8 + two caps) on a shared-program material whose colour,
// roughness, metalness and glow come from per-vertex heat / polish / temper attributes.
import * as THREE from 'three';

export const RING_FIELDS = ['ds', 'w', 't', 'eL', 'eR', 'bend', 'temp', 'polish', 'temperC', 'holes', 'hardness', 'damage'];
const woodMaterial = new THREE.MeshStandardMaterial({ color: 0x90603a, roughness: 0.85, flatShading: true });
let nextId = 0;
const newId = () => globalThis.crypto?.randomUUID?.() ?? `work-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${nextId++}`;

const K = 8; // vertices per ring
export const KINDS = {
  wood: { length: 0.36, w: 0.035, t: 0.031, n: 26 },
  bar: { length: 0.36, w: 0.024, t: 0.022, n: 26 },                        // square stock
  flat: { length: 0.4, w: 0.034, t: 0.01, n: 26 },                         // flat bar
  spike: { length: 0.3, w: 0.019, t: 0.019, n: 24, head: true, point: true }, // a railroad spike
  file: { length: 0.34, w: 0.03, t: 0.0075, n: 26, tang: true, worn: true },   // an old file
};

const _v = new THREE.Vector3(), _c = new THREE.Vector3();

function heatMaterial(quality) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0.5, envMapIntensity: 0.9 });
  m.customProgramCacheKey = () => 'smithy-steel';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aHeat; attribute float aPolish; attribute float aTemper; varying float vHeat; varying float vPolish; varying float vTemper; varying vec3 vSP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = aHeat; vPolish = aPolish; vTemper = aTemper; vSP = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vHeat; varying float vPolish; varying float vTemper; varying vec3 vSP;
        float shash(vec3 p) { return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        vec3 blackbody(float h) { // 0 = 480 C (a dull red in the dark) .. 1 = ~1300 C (yellow-white)
          vec3 c = mix(vec3(0.22, 0.012, 0.0), vec3(0.85, 0.07, 0.01), smoothstep(0.0, 0.3, h));
          c = mix(c, vec3(1.0, 0.36, 0.04), smoothstep(0.25, 0.55, h));
          c = mix(c, vec3(1.0, 0.72, 0.28), smoothstep(0.5, 0.8, h));
          return mix(c, vec3(1.0, 0.95, 0.78), smoothstep(0.8, 1.0, h));
        }
        vec3 temper(float t) { // straw, bronze, purple, blue (a polished face that got hot)
          vec3 c = mix(vec3(0.62, 0.6, 0.55), vec3(0.78, 0.62, 0.3), smoothstep(0.05, 0.3, t));
          c = mix(c, vec3(0.55, 0.32, 0.18), smoothstep(0.3, 0.55, t));
          c = mix(c, vec3(0.35, 0.18, 0.4), smoothstep(0.55, 0.75, t));
          return mix(c, vec3(0.16, 0.24, 0.55), smoothstep(0.75, 1.0, t));
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float mott = shash(vSP * 900.0) * 0.5 + shash(vSP * 230.0) * 0.5;
        vec3 scaleC = vec3(0.075, 0.07, 0.068) * (0.75 + 0.5 * mott);
        vec3 steelC = mix(vec3(0.6, 0.61, 0.64), temper(vTemper), step(0.01, vTemper) * smoothstep(0.4, 0.9, vPolish));
        diffuseColor.rgb = mix(scaleC, steelC * (0.92 + 0.08 * mott), vPolish);
        diffuseColor.rgb *= 1.0 - 0.6 * smoothstep(0.0, 0.4, vHeat); // hot steel is all glow, no reflection`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.86, 0.2, vPolish);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(0.3, 1.0, vPolish);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float hk = smoothstep(0.0, 0.06, vHeat);
        totalEmissiveRadiance += blackbody(vHeat) * hk * (1.6 + 2.6 * vHeat);`);
  };
  return m;
}
let MAT = null;
export const steelMaterial = (quality) => (MAT ||= heatMaterial(quality));

export class Workpiece {
  constructor(kind = 'bar', { quality, name } = {}) {
    const k = KINDS[kind] ?? KINDS.bar; this.kind = kind; this.spec = k;
    this.id = newId();
    this.material = kind === 'wood' ? 'wood' : 'steel';
    this.components = [];
    this.heatCredit = false;
    const n = this.n = k.n, R = n + 1;
    this.ds = new Float32Array(n).fill(k.length / n);
    this.w = new Float32Array(R).fill(k.w); this.t = new Float32Array(R).fill(k.t);
    this.eL = new Float32Array(R).fill(1); this.eR = new Float32Array(R).fill(1);
    this.bend = new Float32Array(R); this.temp = new Float32Array(R).fill(22);
    this.polish = new Float32Array(R).fill(k.worn ? 0.35 : 0.08); this.temperC = new Float32Array(R);
    if (k.head) for (let i = 0; i < 3; i++) { this.w[i] = k.w * (i < 2 ? 1.9 : 1.3); this.t[i] = k.t * (i < 2 ? 0.75 : 1); }
    if (k.point) for (let i = 0; i < 4; i++) { const j = n - i, f = (4 - i) / 4; this.w[j] *= 1 - 0.75 * f; this.t[j] *= 1 - 0.3 * f; }
    if (k.tang) for (let i = 0; i < 7; i++) { const f = (7 - i) / 7; this.w[i] *= 1 - 0.55 * f; this.t[i] *= 1 + 0.25 * f; }
    this.holes = new Float32Array(n);
    this.hardness = new Float32Array(R).fill(this.material === 'wood' ? 0.16 : 0.35);
    this.damage = new Float32Array(R);
    this.hardened = false; this.strikes = 0; this.ground = 0;
    // geometry: R rings of K verts + 2 cap centres
    const nv = R * K + 2;
    const g = this.geometry = new THREE.BufferGeometry();
    this.pos = new Float32Array(nv * 3); this.aHeat = new Float32Array(nv); this.aPol = new Float32Array(nv); this.aTmp = new Float32Array(nv);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aHeat', new THREE.BufferAttribute(this.aHeat, 1));
    g.setAttribute('aPolish', new THREE.BufferAttribute(this.aPol, 1));
    g.setAttribute('aTemper', new THREE.BufferAttribute(this.aTmp, 1));
    this.centers = Array.from({ length: R }, () => new THREE.Vector3());
    this.mesh = new THREE.Mesh(g, this.material === 'wood' ? woodMaterial : steelMaterial(quality)); this.mesh.castShadow = true; this.mesh.name = name ?? 'steel:' + kind;
    this.mesh.userData.workpiece = this;
    this.reindex(); this.rebuild(-1); this.writeAttrs(true);
    this.mass = this.volume() * (this.material === 'wood' ? 690 : 7850);
  }
  volume(from = 0, to = this.n) {
    let v = 0;
    for (let i = from; i < to; i++) {
      v += this.ds[i] * (this.w[i] * this.t[i] + this.w[i + 1] * this.t[i + 1]) * 0.43 * (this.holes[i] >= 1 ? 0.39 : 1);
    }
    return v;
  }
  reindex() {
    const idx = [], n = this.n, c0 = (n + 1) * K, c1 = c0 + 1;
    for (let i = 0; i < n; i++) {
      const hole = this.holes[i] >= 1;
      for (let j = 0; j < K; j++) {
        if (hole && (j === 1 || j === 5)) continue;
        const a = i * K + j, b = i * K + (j + 1) % K, c = b + K, d = a + K;
        idx.push(a, d, b, b, d, c);
      }
      if (!hole) continue;
      const a = i * K, b = a + K;
      idx.push(a+1, b+1, a+6, b+1, b+6, a+6, a+2, a+5, b+2, b+2, a+5, b+5);
      if (!(this.holes[i - 1] >= 1)) idx.push(a+1, a+5, a+2, a+1, a+6, a+5);
      if (!(this.holes[i + 1] >= 1)) idx.push(b+1, b+2, b+5, b+1, b+5, b+6);
    }
    for (let j = 0; j < K; j++) idx.push(c0, j, (j + 1) % K, c1, n*K + (j + 1) % K, n*K + j);
    this.geometry.setIndex(idx);
  }
  bore(i, power) {
    i = THREE.MathUtils.clamp(i, 1, this.n - 2);
    if (this.holes[i] >= 1 || this.w[i] < 0.008 || this.t[i] < 0.004) return false;
    const before = this.volume();
    this.holes[i] = Math.min(1, this.holes[i] + power);
    if (this.holes[i] >= 1) {
      this.mass *= this.volume() / before;
      this.reindex(); this.rebuild(i);
    } else {
      this.polish[i] = Math.min(1, this.polish[i] + 0.18); this.writeAttrs(true);
    }
    return true;
  }
  shave(i) {
    if (this.material !== 'wood' || this.w[i] <= 0.012) return false;
    const before = this.volume();
    for (let j = Math.max(0, i - 3); j <= Math.min(this.n, i + 3); j++) {
      const f = 1 - (4 - Math.abs(i - j)) * 0.035;
      this.w[j] = Math.max(0.011, this.w[j] * f);
      this.t[j] = Math.max(0.009, this.t[j] * (1 - (1 - f) * 0.68));
    }
    this.mass *= this.volume() / before;
    this.rebuild(i);
    return true;
  }
  isLoop() {
    return this.centers[0].distanceTo(this.centers[this.n]) < Math.max(this.w[0], this.w[this.n]) * 1.65 &&
      Math.abs(this.bend.reduce((a, b) => a + b, 0)) > 4.7;
  }
  get length() { let s = 0; for (let i = 0; i < this.n; i++) s += this.ds[i]; return s; }
  get maxTemp() { let m = 0; for (let i = 0; i <= this.n; i++) if (this.temp[i] > m) m = this.temp[i]; return m; }
  hottest() { let m = 0, k = 0; for (let i = 0; i <= this.n; i++) if (this.temp[i] > m) { m = this.temp[i]; k = i; } return k; }

  /** recompute the vertices from the ring state; ring `anchor` stays where it was (so blows grow the bar both ways) */
  rebuild(anchor = Math.floor(this.n / 2)) {
    const R = this.n + 1, C = this.centers, prev = anchor >= 0 ? C[anchor].clone() : null;
    // the centre line lies in the local XZ plane (the bar's flat), bends (sweeps) accumulating along it; y = thickness
    let x = 0, z = 0, a = 0; const tx = this._tx ||= new Float32Array(R), tz = this._tz ||= new Float32Array(R);
    for (let i = 0; i < R; i++) {
      a += this.bend[i];
      C[i].set(x, 0, z); tx[i] = Math.cos(a); tz[i] = Math.sin(a);
      if (i < this.n) { x += Math.cos(a) * this.ds[i]; z += Math.sin(a) * this.ds[i]; }
    }
    // keep the anchor ring still; first build: centre the bar on its middle ring
    const sh = prev ? prev.sub(C[anchor]) : C[Math.floor(this.n / 2)].clone().negate();
    for (const c of C) c.add(sh);
    const P = this.pos;
    for (let i = 0; i < R; i++) {
      const hw = this.w[i] / 2, ht = this.t[i] / 2, er = this.eR[i] * 0.55, el = this.eL[i] * 0.55;
      const nx = -tz[i], nz = tx[i]; // across the bar (+ = the eR edge)
      const cs = [[hw, ht * er], [hw * 0.72, ht], [-hw * 0.72, ht], [-hw, ht * el], [-hw, -ht * el], [-hw * 0.72, -ht], [hw * 0.72, -ht], [hw, -ht * er]];
      for (let j = 0; j < K; j++) { const [s, yy] = cs[j], o = (i * K + j) * 3; P[o] = C[i].x + nx * s; P[o + 1] = yy; P[o + 2] = C[i].z + nz * s; }
    }
    const e0 = R * K * 3, e1 = e0 + 3;
    P[e0] = C[0].x - tx[0] * 0.002; P[e0 + 1] = 0; P[e0 + 2] = C[0].z - tz[0] * 0.002;
    P[e1] = C[this.n].x + tx[this.n] * 0.002; P[e1 + 1] = 0; P[e1 + 2] = C[this.n].z + tz[this.n] * 0.002;
    const g = this.geometry; g.attributes.position.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
    this.syncBody();
  }
  /** after a shape change: the physics box follows the new bounding box */
  syncBody() {
    const b = this.body; if (!b) return;
    const bb = this.geometry.boundingBox.clone(), total = this.components.reduce((sum, c) => {
      bb.union(c.piece.geometry.boundingBox.clone().applyMatrix4(c.piece.mesh.matrix));
      return sum + c.piece.mass;
    }, this.mass);
    b.mass = Math.max(0.015, total);
    bb.getSize(b.half).multiplyScalar(0.5); bb.getCenter(b.offset);
    b.half.x = Math.max(b.half.x, 0.012); b.half.y = Math.max(b.half.y, 0.012); b.half.z = Math.max(b.half.z, 0.012);
    if (!b.held) b.syncFromObject(); else b.updateExt();
  }
  writeAttrs(force = false) {
    const R = this.n + 1; let ch = force;
    for (let i = 0; i < R; i++) {
      const h = Math.max(0, Math.min(1.1, (this.temp[i] - 480) / 820)), p = this.polish[i], tc = this.temperC[i];
      const o = i * K;
      if (!ch && Math.abs(this.aHeat[o] - h) < 0.004 && Math.abs(this.aPol[o] - p) < 0.004 && Math.abs(this.aTmp[o] - tc) < 0.004) continue;
      ch = true; for (let j = 0; j < K; j++) { this.aHeat[o + j] = h; this.aPol[o + j] = p; this.aTmp[o + j] = tc; }
    }
    if (!ch) return;
    const cE = R * K;
    this.aHeat[cE] = this.aHeat[0]; this.aHeat[cE + 1] = this.aHeat[this.n * K]; this.aPol[cE] = this.aPol[0]; this.aPol[cE + 1] = this.aPol[this.n * K]; this.aTmp[cE] = this.aTmp[0]; this.aTmp[cE + 1] = this.aTmp[this.n * K];
    const a = this.geometry.attributes; a.aHeat.needsUpdate = true; a.aPolish.needsUpdate = true; a.aTemper.needsUpdate = true;
  }
  /** world position of ring i */
  ringWorld(i, out = new THREE.Vector3()) { return out.copy(this.centers[Math.max(0, Math.min(this.n, i))]).applyMatrix4(this.mesh.matrixWorld); }
  /** the ring nearest to a world point, and how far across the bar it is (-1 = the eL edge .. +1 = the eR edge) */
  nearest(worldP) {
    this.mesh.updateMatrixWorld(); const inv = new THREE.Matrix4().copy(this.mesh.matrixWorld).invert();
    const lp = _v.copy(worldP).applyMatrix4(inv); let best = 0, bd = Infinity;
    for (let i = 0; i <= this.n; i++) { const d = _c.copy(this.centers[i]).sub(lp).setY(0).lengthSq(); if (d < bd) { bd = d; best = i; } }
    const tx = this._tx[best], tz = this._tz[best], dx = lp.x - this.centers[best].x, dz = lp.z - this.centers[best].z;
    const across = dx * -tz + dz * tx;
    const side = THREE.MathUtils.clamp(across / Math.max(0.004, this.w[best] / 2), -1.5, 1.5);
    return { ring: best, side, dist: Math.sqrt(bd) };
  }
  plasticAt(i) { return THREE.MathUtils.clamp((this.temp[i] - 560) / 480, 0, 1); }

  /**
   * a hammer blow at ring i. side: where across the face it landed (-1 = the eL edge .. +1 = the eR edge);
   * mode: 'face' (on the anvil's face), 'horn' (over the horn: it sweeps into a curve), 'soft' (wood, dirt: barely);
   * power 0..1. Returns { moved, plastic } (moved = the shape changed).
   */
  strike(i, side = 0, mode = 'face', power = 1) {
    const n = this.n, pl = this.material === 'steel' ? this.plasticAt(i) : 0;
    if (this.material === 'wood') return { moved: false, plastic: 0 };
    this.temp[i] = Math.max(22, this.temp[i] - 6); this.strikes++;
    if (pl < 0.04 || (mode === 'soft' && pl < 0.3)) {
      this.damage[i] = Math.min(1, this.damage[i] + 0.08 * power);
      return { moved: false, plastic: pl };
    }
    const before = [this.w[i], this.t[i], this.ds[Math.min(i, n - 1)], this.bend[i], this.eL[i], this.eR[i]];
    const k = 0.2 * power * pl * (mode === 'soft' ? 0.25 : 1), sig = 1.7;
    const nearEnd = Math.min(i, n - i) / n < 0.16, endDir = i < n / 2 ? -1 : 1;
    const sweep = side >= 0 ? -1 : 1; // the struck edge stretches, so the bar curves away from it
    for (let j = 0; j <= n; j++) {
      const g = Math.exp(-((j - i) ** 2) / (2 * sig * sig)); if (g < 0.02) continue;
      this.hardness[j] = Math.max(0.28, this.hardness[j] - k * g * 0.4);
      if (mode === 'horn') { // over the horn: a sweep (in the plane of the flat) and a little squash
        this.bend[j] = THREE.MathUtils.clamp(this.bend[j] + sweep * k * 0.45 * g, -0.85, 0.85);
        this.t[j] = Math.max(0.0035, this.t[j] * (1 - k * 0.3 * g));
        if (j < n) this.ds[j] = Math.min(0.12, this.ds[j] * (1 + k * 0.1 * g));
        continue;
      }
      if (nearEnd && (j - i) * endDir >= -2) { // drawing a point: narrower and thinner toward the end it is near
        const f = THREE.MathUtils.clamp(0.4 + ((j - i) * endDir) / 4, 0.3, 1.3);
        this.w[j] = Math.max(0.0025, this.w[j] * (1 - k * 0.85 * f * g));
        this.t[j] = Math.max(0.0028, this.t[j] * (1 - k * 0.3 * f * g));
        if (j < n) this.ds[j] = Math.min(0.12, this.ds[j] * (1 + k * 0.55 * g));
        continue;
      }
      // the face of the hammer on the face of the anvil: thinner, wider, longer
      this.t[j] = Math.max(0.0035, this.t[j] * (1 - k * g));
      this.w[j] = Math.min(0.085, this.w[j] * (1 + k * 0.5 * g));
      if (j < n) this.ds[j] = Math.min(0.12, this.ds[j] * (1 + k * 0.42 * g));
      // on an edge: that edge goes thin (the start of a bevel) and the blade begins to curve away from it
      if (Math.abs(side) > 0.42) {
        const e = k * 1.7 * g * Math.min(1, Math.abs(side));
        if (side > 0) this.eR[j] = Math.max(0.06, this.eR[j] * (1 - e)); else this.eL[j] = Math.max(0.06, this.eL[j] * (1 - e));
        this.bend[j] = THREE.MathUtils.clamp(this.bend[j] + sweep * k * 0.05 * g, -0.85, 0.85);
      }
    }
    for (let j = 0; j <= n; j++) this.polish[j] *= 0.9; // fresh scale
    this.rebuild(i); this.writeAttrs(true);
    const after = [this.w[i], this.t[i], this.ds[Math.min(i, n - 1)], this.bend[i], this.eL[i], this.eR[i]];
    return { moved: after.some((v, j) => Math.abs(v - before[j]) > 0.00008), plastic: pl };
  }

  /**
   * one tick of heat. env(i, worldPos) -> { forge: 0..1 | 0, water: bool }. Returns { steam, inWater, hot }.
   * Only does the work when it is warm or near a heat source (the caller checks distance).
   */
  heatStep(dt, env) {
    const n = this.n, T = this.temp;
    let steam = 0, inWater = 0, any = false, cooled = 0, forged = 0;
    if (this.material === 'wood') return { steam, inWater, hot: false, cooled, forged };
    this.mesh.updateMatrixWorld();
    for (let i = 0; i <= n; i++) {
      const p = this.ringWorld(i, _c), e = env(i, p);
      let t = T[i];
      if (e.forge > 0) { const Tf = 900 + 430 * e.forge; t += (Tf - t) * (0.16 + 0.42 * e.forge) * dt; if (t > 800) { forged++; this.hardness[i] = Math.max(0.28, this.hardness[i] - dt * 0.3); } if (t > 660) this.polish[i] = Math.max(0, this.polish[i] - dt * 0.35); }
      else if (e.water) { inWater++; if (t > 100) steam += (t - 100) / 900; if (t > 730) { this.hardened = true; cooled++; this.hardness[i] = Math.max(this.hardness[i], 0.82); } t += (22 - t) * 3.2 * dt; }
      else t += (22 - t) * (0.011 + t * 0.000021) * Math.pow(0.02 / Math.max(0.005, this.t[i]), 0.4) * dt; // a thin tip goes dark first
      T[i] = t; if (t > 60) any = true;
    }
    // a little conduction along the bar
    for (let i = 1; i < n; i++) T[i] += (T[i - 1] + T[i + 1] - 2 * T[i]) * Math.min(0.3, 0.9 * dt);
    this.writeAttrs();
    return { steam, inWater, hot: any, cooled, forged };
  }

  /** the belt (or the stone): weights per ring (0..1, contact), side +1/-1 = that edge to the belt, 0 = a flat; rate 1 = belt */
  grind(weights, side, dt, rate = 1) {
    if (this.material !== 'steel') return 0;
    const before = this.volume();
    let change = 0;
    for (let i = 0; i <= this.n; i++) {
      const g = weights[i]; if (!g) continue; const finish = this.polish[i], edge = this.eR[i] + this.eL[i], thick = this.t[i];
      this.polish[i] = Math.min(1, this.polish[i] + dt * 1.7 * g * rate);
      if (side > 0) this.eR[i] = Math.max(0.05, this.eR[i] - dt * 0.55 * g * rate);
      else if (side < 0) this.eL[i] = Math.max(0.05, this.eL[i] - dt * 0.55 * g * rate);
      else this.t[i] = Math.max(Math.min(0.004, thick), thick * (1 - dt * 0.05 * g * rate));
      if (rate >= 1 && this.temp[i] < 340) this.temp[i] = Math.min(340, this.temp[i] + dt * 95 * g);
      change += this.polish[i] - finish + edge - (this.eR[i] + this.eL[i]) + 50 * (thick - this.t[i]);
      if (this.polish[i] > 0.5) this.temperC[i] = Math.max(this.temperC[i], THREE.MathUtils.clamp((this.temp[i] - 190) / 140, 0, 1));
    }
    if (change > 0) { this.mass *= this.volume() / before; this.ground += dt; this.rebuild(this.n >> 1); this.writeAttrs(true); }
    return change;
  }
  /** everything back to plain stock (a fresh bar from the rack) */
  reset() {
    const k = this.spec, n = this.n;
    this.ds.fill(k.length / n); this.w.fill(k.w); this.t.fill(k.t); this.eL.fill(1); this.eR.fill(1); this.bend.fill(0); this.temp.fill(22); this.polish.fill(k.worn ? 0.35 : 0.08); this.temperC.fill(0);
    if (k.head) for (let i = 0; i < 3; i++) { this.w[i] = k.w * (i < 2 ? 1.9 : 1.3); this.t[i] = k.t * (i < 2 ? 0.75 : 1); }
    if (k.point) for (let i = 0; i < 4; i++) { const j = n - i, f = (4 - i) / 4; this.w[j] *= 1 - 0.75 * f; this.t[j] *= 1 - 0.3 * f; }
    if (k.tang) for (let i = 0; i < 7; i++) { const f = (7 - i) / 7; this.w[i] *= 1 - 0.55 * f; this.t[i] *= 1 + 0.25 * f; }
    this.holes.fill(0); this.damage.fill(0); this.hardness.fill(this.material === 'wood' ? 0.16 : 0.35); this.reindex();
    this.hardened = false; this.strikes = 0; this.ground = 0; this.rebuild(Math.floor(n / 2)); this.mass = this.volume() * (this.material === 'wood' ? 690 : 7850); this.syncBody(); this.writeAttrs(true);
  }
  /** a small signature of the shape (tests): thickness / width / length per ring */
  shape() { return { length: +this.length.toFixed(4), t: Array.from(this.t, (v) => +v.toFixed(4)), w: Array.from(this.w, (v) => +v.toFixed(4)), eL: Array.from(this.eL, (v) => +v.toFixed(3)), eR: Array.from(this.eR, (v) => +v.toFixed(3)), bend: Array.from(this.bend, (v) => +v.toFixed(3)) }; }
}
