// Shared bits for the Encounters zone: vertex-coloured part builders (merged into one mesh per
// creature), the creature material (one shader program for every critter; per-critter uniforms drive
// a body wave for snakes / fish / larvae and a wing flap for birds and moths), and canvas text.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const C = (c) => (c instanceof THREE.Color ? c : new THREE.Color(c));
// the project's accents: rose, plum, mauve, amber
export const PAL = { rose: 0xff7aa8, plum: 0x5a2a4a, mauve: 0xb07a9a, amber: 0xffb050, moss: 0x5f7a3a, bark: 0x4a382c, limestone: 0xc9bca0 };

/**
 * Finish a part: vertex colours (a colour or fn(pos, normal, out)), wave weight aW (x sway along z)
 * and flap weight aF (y lift by |x|). Keeps position / normal / uv only, indexed.
 */
export function part(g, color, { w = 0, f = 0 } = {}) {
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  if (!g.index) { const n = g.attributes.position.count, idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new THREE.BufferAttribute(idx, 1)); }
  const n = g.attributes.position.count, col = new Float32Array(n * 3), aw = new Float32Array(n), af = new Float32Array(n);
  const p = new THREE.Vector3(), nn = new THREE.Vector3(), out = new THREE.Color();
  const fixed = typeof color === 'function' ? null : C(color);
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(g.attributes.position, i); nn.fromBufferAttribute(g.attributes.normal, i);
    const c = fixed || color(p, nn, out) || out;
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    aw[i] = typeof w === 'function' ? w(p) : w; af[i] = typeof f === 'function' ? f(p) : f;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aW', new THREE.BufferAttribute(aw, 1)); g.setAttribute('aF', new THREE.BufferAttribute(af, 1));
  return g;
}
export function mergeParts(parts) {
  const ok = parts.filter(Boolean).map((g) => { if (g.index && g.index.array instanceof Uint16Array) g.setIndex(new THREE.BufferAttribute(new Uint32Array(g.index.array), 1)); return g; });
  const m = mergeGeometries(ok, false); ok.forEach((g) => g.dispose()); return m;
}
/** an ellipsoid at p, radii r*[sx, sy, sz], optional euler */
export function ell(p, r, sx = 1, sy = 1, sz = 1, { seg = 12, rot = null } = {}) {
  const g = new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7))); g.scale(sx, sy, sz);
  if (rot) g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)));
  g.translate(p.x, p.y, p.z); return g;
}
/** a capsule from a to b */
export function cap(a, b, r, seg = 6) {
  const L = a.distanceTo(b), g = new THREE.CapsuleGeometry(r, Math.max(0.0005, L), 2, seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()));
  const m = a.clone().add(b).multiplyScalar(0.5); g.translate(m.x, m.y, m.z); return g;
}
/** a cone from base a (radius r) to tip b */
export function cone(a, b, r, seg = 6) {
  const L = a.distanceTo(b), g = new THREE.ConeGeometry(r, L, seg, 1); g.translate(0, L / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize())); g.translate(a.x, a.y, a.z); return g;
}
/** a tapered tube through points; radius(t) with t 0..1; rounded ends */
export function tube(points, radius, { seg = 48, radial = 8, closed = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(points, closed);
  const frames = curve.computeFrenetFrames(seg, closed), pos = [], idx = [], P = new THREE.Vector3(), N = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg; curve.getPointAt(t, P); const r = radius(t);
    for (let j = 0; j <= radial; j++) { const a = (j / radial) * Math.PI * 2; N.set(0, 0, 0).addScaledVector(frames.normals[i], Math.cos(a)).addScaledVector(frames.binormals[i], Math.sin(a)); pos.push(P.x + N.x * r, P.y + N.y * r, P.z + N.z * r); }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** the creature material: per-critter uniforms (wave, flap, glow); every clone shares one program */
export function critterMaterial({ rim = 0xff7aa8, rimK = 0.35, roughness = 0.5, emissive = 0x000000 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness: 0, emissive });
  m.userData.u = { uT: { value: 0 }, uWave: { value: 0 }, uFreq: { value: 6 }, uFlap: { value: 0 }, uT2: { value: 0 }, uRim: { value: new THREE.Color(rim) }, uRimK: { value: rimK }, uGlow: { value: 0 } };
  hookCritter(m); return m;
}
function hookCritter(m) {
  m.customProgramCacheKey = () => 'kl-critter';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aW; attribute float aF; uniform float uT, uWave, uFreq, uFlap, uT2;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.x += aW * uWave * sin(transformed.z * uFreq - uT);
      transformed.y += aF * abs(transformed.x) * uFlap * sin(uT2);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform float uRimK, uGlow;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float fr = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0); totalEmissiveRadiance += uRim * (fr * uRimK + uGlow); }`);
  };
}
export function cloneCritterMaterial(base) {
  const m = base.clone(); m.userData = { u: {} };
  for (const [k, v] of Object.entries(base.userData.u)) m.userData.u[k] = { value: v.value?.clone ? v.value.clone() : v.value };
  hookCritter(m); return m;
}

/** a canvas texture with text, for handwritten labels */
export function textTexture(lines, { w = 512, h = 160, font = 'Caveat', size = 56, color = '#3a2418', bg = null, align = 'center' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color;
  const L = lines.filter(Boolean); const lh = h / Math.max(1, L.length);
  L.forEach((s, i) => { const sz = i === 0 ? size : size * 0.72; g.font = `${sz}px ${font}, cursive`; let ss = sz; while (g.measureText(s).width > w * 0.92 && ss > 14) { ss -= 2; g.font = `${ss}px ${font}, cursive`; } g.fillText(s, align === 'center' ? w / 2 : 16, lh * (i + 0.5)); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function mulberry(seed) { let a = seed >>> 0; return () => { a += 0x6d2b79f5; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** smoothstep that also accepts a falling edge (a > b), unlike THREE.MathUtils.smoothstep */
export const sstep = (x, a, b) => (a < b ? THREE.MathUtils.smoothstep(x, a, b) : 1 - THREE.MathUtils.smoothstep(x, b, a));
