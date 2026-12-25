// The Clockwild portal: a threshold of two twisted maple roots that rise out of the cave floor and
// knot together overhead, braced by fractured granite boulders, over a shallow dark-teal alpine tarn.
// A single-draw GLSL aperture looks out onto Clockwild's lake, its island maple and the seasons
// passing over it (blossom, summer green, autumn ember, winter aurora). All static stone, root and
// bark is merged into one vertex-coloured mesh, so the whole threshold costs three draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(hash3(ix, iy, iz), hash3(ix + 1, iy, iz), sx), l(hash3(ix, iy + 1, iz), hash3(ix + 1, iy + 1, iz), sx), sy),
    l(l(hash3(ix, iy, iz + 1), hash3(ix + 1, iy, iz + 1), sx), l(hash3(ix, iy + 1, iz + 1), hash3(ix + 1, iy + 1, iz + 1), sx), sy),
    sz);
}

const _c = new THREE.Color();
/** bake a geometry into a flat, vertex-coloured piece ready for merging */
function paint(geo, color, { bark = 0, jitter = 0.08, seed = 1, surfaceKind = bark > 0 ? 0 : 1 } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  const col = new Float32Array(p.count * 3);
  const base = new THREE.Color(color);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    _c.copy(base);
    let k = 1 + (vnoise(x * 5.3 + seed, y * 5.3, z * 5.3) - 0.5) * jitter * 2;
    if (bark > 0) {
      // lengthwise bark ridges following the root, broken up along its length
      const around = Math.atan2(n.getZ(i), n.getX(i));
      const ridge = Math.sin(around * 9 + vnoise(x * 2.1, y * 1.3 + seed, z * 2.1) * 5.0 + uv.getY(i) * 3.0);
      k *= 1 + ridge * 0.16 * bark + (vnoise(x * 18, y * 6 + seed, z * 18) - 0.5) * 0.22 * bark;
    }
    k *= 0.84 + 0.16 * THREE.MathUtils.smoothstep(y, -0.05, 0.55);
    col[i * 3] = _c.r * k; col[i * 3 + 1] = _c.g * k; col[i * 3 + 2] = _c.b * k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const kind = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) kind[i * 2] = surfaceKind;
  g.setAttribute('uv', new THREE.BufferAttribute(kind, 2));
  return g;
}

/** a tapering tube along a curve, with a lumpy organic radius */
function rootTube(points, r0, r1, { tubular = 40, radial = 9, lump = 0.16, seed = 1, twist = 0 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((q) => new THREE.Vector3(...q)), false, 'catmullrom', 0.5);
  const geo = new THREE.TubeGeometry(curve, tubular, 1, radial, false);
  const p = geo.attributes.position;
  const c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    curve.getPointAt(t, c);
    const taper = THREE.MathUtils.lerp(r0, r1, Math.pow(t, 0.85));
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      v.fromBufferAttribute(p, idx).sub(c);
      const a = (j / radial) * Math.PI * 2 + twist * t;
      const lobe = 1 + lump * Math.sin(a * 3 + t * 9 + seed) + lump * 0.6 * (vnoise(t * 7 + seed, Math.cos(a) * 1.7, Math.sin(a) * 1.7) - 0.5) * 2;
      v.multiplyScalar(taper * lobe).add(c);
      p.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/** fractured granite boulder: subdivided icosahedron pushed by noise and sliced by fracture planes */
function boulder(rand, radius, squash = 0.72) {
  const geo = new THREE.IcosahedronGeometry(1, 3); // smoother, less faceted granite silhouettes
  const p = geo.attributes.position;
  const seed = rand() * 20;
  const planes = [];
  const cuts = 1 + Math.floor(rand() * 2);
  for (let k = 0; k < cuts; k++) {
    const n = new THREE.Vector3(rand() - 0.5, rand() * 0.6 - 0.1, rand() - 0.5).normalize();
    planes.push([n, 0.62 + rand() * 0.2]);
  }
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = vnoise(v.x * 1.6 + seed, v.y * 1.6, v.z * 1.6) - 0.5;
    const n2 = vnoise(v.x * 4.1, v.y * 4.1 + seed, v.z * 4.1) - 0.5;
    let r = 1 + n * 0.34 + n2 * 0.12;
    for (const [pn, d] of planes) { const s = v.dot(pn); if (s > d) r *= d / s; }
    v.multiplyScalar(r);
    p.setXYZ(i, v.x * radius, v.y * radius * squash, v.z * radius);
  }
  geo.computeVertexNormals();
  return geo;
}

const VS = `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const APERTURE_FS = `
varying vec2 vUv;
uniform float uTime;
uniform float uNear;
float h21(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
void main() {
  // organic doorway: straight-ish sides rising into a rounded crown, open down to the ground
  vec2 p = vec2((vUv.x - 0.5) * 2.0, (vUv.y - 0.5) * 2.0);
  float wob = 0.025 * sin(p.y * 7.0 + 1.3) + 0.015 * sin(p.y * 13.0 - 0.4);
  float archY = 0.30;
  float d;
  if (p.y > archY) {
    vec2 q = vec2(p.x / 0.90, (p.y - archY) / (0.97 - archY));
    d = length(q) - 1.0 - wob * 1.5;
  } else {
    float halfW = 0.90 - 0.10 * smoothstep(-0.2, -1.0, p.y);
    d = abs(p.x) - halfW - wob;
  }
  d = max(d, -1.0 - p.y);
  float inside = smoothstep(0.015, -0.03, d);
  if (inside < 0.004) discard;
  float rim = smoothstep(-0.2, -0.01, d) * inside;
  float t = uTime;

  // slow seasonal drift: 0.5 spring blossom, 1.5 summer, 2.5 autumn, 3.5 winter aurora
  float season = fract(t / 96.0) * 4.0;
  float wSpring = max(0.0, 1.0 - min(abs(season - 0.5), 4.0 - abs(season - 0.5)) / 1.1);
  float wSummer = max(0.0, 1.0 - abs(season - 1.5) / 1.1);
  float wAutumn = max(0.0, 1.0 - abs(season - 2.5) / 1.1);
  float wWinter = max(0.0, 1.0 - min(abs(season - 3.5), 4.0 - abs(season - 3.5)) / 1.1);

  float horizon = -0.12;
  vec3 skyLow = vec3(0.80, 0.66, 0.64) * wSpring + vec3(0.62, 0.76, 0.80) * wSummer + vec3(0.86, 0.56, 0.32) * wAutumn + vec3(0.22, 0.28, 0.42) * wWinter;
  vec3 skyHigh = vec3(0.30, 0.46, 0.70) * wSpring + vec3(0.18, 0.42, 0.74) * wSummer + vec3(0.30, 0.34, 0.58) * wAutumn + vec3(0.04, 0.06, 0.17) * wWinter;
  vec3 col = mix(skyLow, skyHigh, smoothstep(horizon, 1.0, p.y));
  float aur = (0.5 + 0.5 * sin(p.x * 5.0 + sin(p.x * 2.3 + t * 0.25) * 2.0 + t * 0.3)) * smoothstep(0.05, 0.55, p.y) * smoothstep(1.05, 0.6, p.y);
  col += vec3(0.18, 0.62, 0.52) * aur * wWinter * 0.55 + vec3(0.34, 0.22, 0.55) * aur * aur * wWinter * 0.35;
  vec2 sg = p * 22.0;
  float star = step(0.965, h21(floor(sg))) * smoothstep(0.35, 0.0, length(fract(sg) - 0.5));
  col += vec3(0.9) * star * wWinter * smoothstep(0.1, 0.4, p.y);

  // far granite peaks
  float ridge = 0.16 + 0.17 * fbm(vec2(p.x * 1.9 + 3.0, 0.5)) + 0.06 * fbm(vec2(p.x * 6.0, 2.0));
  float peaks = smoothstep(ridge + 0.01, ridge - 0.01, p.y) * step(horizon, p.y + 0.001);
  vec3 peakCol = mix(vec3(0.22, 0.25, 0.33), vec3(0.46, 0.49, 0.56), smoothstep(ridge - 0.12, ridge, p.y));
  peakCol = mix(peakCol, vec3(0.80, 0.82, 0.88), wWinter * smoothstep(ridge - 0.1, ridge, p.y) * 0.7);
  peakCol = mix(peakCol, skyLow, 0.25);
  col = mix(col, peakCol, peaks);
  col = mix(col, vec3(0.92, 0.93, 0.95), peaks * smoothstep(ridge - 0.045, ridge, p.y) * (0.55 + 0.45 * wWinter));

  // lake
  float inLake = smoothstep(horizon + 0.006, horizon - 0.006, p.y);
  float depth = clamp((horizon - p.y) / (horizon + 1.0), 0.0, 1.0);
  float ripple = fbm(vec2(p.x * 6.0, (p.y - horizon) * 26.0 - t * 0.35));
  float ripple2 = fbm(vec2(p.x * 13.0 + t * 0.1, (p.y - horizon) * 40.0 - t * 0.5));
  vec3 lakeFar = mix(skyLow, vec3(0.08, 0.28, 0.34), 0.72);
  vec3 lakeNear = vec3(0.02, 0.10, 0.14);
  vec3 lake = mix(lakeFar, lakeNear, smoothstep(0.0, 0.8, depth));
  lake += (ripple - 0.5) * 0.10 + (ripple2 - 0.5) * 0.05;
  lake = mix(lake, vec3(0.55, 0.66, 0.72), wWinter * 0.25 * smoothstep(0.2, 1.0, depth));
  lake += skyLow * exp(-abs(p.x) * 2.2) * 0.10 * (1.0 - depth);
  col = mix(col, lake, inLake);

  // island and the maple
  float isl = length(vec2(p.x / 0.34, (p.y - horizon + 0.015) / 0.055));
  float island = smoothstep(1.02, 0.92, isl) * step(p.y, horizon + 0.05);
  col = mix(col, vec3(0.30, 0.31, 0.30), island);
  float trunk = smoothstep(0.022, 0.010, abs(p.x + 0.01 * sin(p.y * 9.0))) * step(horizon - 0.01, p.y) * step(p.y, 0.30);
  vec2 cp = vec2(p.x / 0.40, (p.y - 0.38) / 0.29);
  float ca = atan(cp.y, cp.x);
  float crownR = 1.0 + 0.10 * sin(ca * 6.0 + 0.7) + 0.06 * sin(ca * 11.0);
  float crown = smoothstep(crownR, crownR - 0.12, length(cp)) * smoothstep(-0.95, -0.55, cp.y + 0.2 * abs(cp.x));
  vec3 leaf = vec3(0.95, 0.66, 0.72) * wSpring + vec3(0.30, 0.52, 0.22) * wSummer + vec3(0.86, 0.36, 0.12) * wAutumn + vec3(0.20, 0.17, 0.18) * wWinter;
  float leafShade = 0.70 + 0.34 * fbm(p * 9.0) + 0.16 * (fbm(p * 34.0) - 0.5);
  // clustered blossom/leaf clumps along the crown edge, so the canopy isn't a flat blob
  float clumps = fbm(vec2(ca * 5.0, length(cp) * 6.0));
  float edgeBand = smoothstep(crownR - 0.34, crownR - 0.05, length(cp));
  leafShade += (clumps - 0.5) * 0.42 * edgeBand;
  leafShade *= mix(1.0, 0.78, smoothstep(-0.2, -0.75, cp.y));
  col = mix(col, vec3(0.20, 0.13, 0.09), trunk);
  col = mix(col, leaf * leafShade, crown);
  float branch = smoothstep(0.012, 0.004, abs(abs(p.x) - (p.y - 0.2) * 0.55)) * step(0.2, p.y) * step(p.y, 0.5);
  col = mix(col, vec3(0.16, 0.11, 0.09), branch * wWinter * 0.8);
  float refl = step(p.y, horizon - 0.01) * smoothstep(0.30, 0.0, abs(p.x)) * smoothstep(0.42, 0.0, horizon - p.y);
  col = mix(col, leaf * 0.45 + lakeNear, refl * 0.35 * (0.6 + 0.4 * ripple));

  // drifting seasonal particles: petals, leaves, snow
  float drift = 0.0;
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    vec2 g = p * vec2(6.0, 7.0) + vec2(sin(t * 0.5 + fk * 2.0) * 0.6 + fk * 3.3, t * (0.22 + fk * 0.07));
    vec2 id = floor(g), f = fract(g) - 0.5;
    float rn = h21(id + fk * 17.0);
    drift += smoothstep(0.13, 0.02, length(f * vec2(1.0, 0.7))) * step(0.86, rn);
  }
  vec3 driftCol = vec3(1.0, 0.78, 0.82) * wSpring + vec3(0.75, 0.85, 0.45) * wSummer * 0.5 + vec3(0.95, 0.52, 0.18) * wAutumn + vec3(0.95, 0.97, 1.0) * wWinter;
  col += driftCol * drift * 0.7;

  // soft seasonal rim where the view meets the roots
  vec3 rimCol = vec3(0.95, 0.62, 0.70) * wSpring + vec3(0.55, 0.80, 0.55) * wSummer + vec3(0.95, 0.55, 0.25) * wAutumn + vec3(0.35, 0.85, 0.78) * wWinter;
  col += rimCol * rim * (0.22 + 0.18 * uNear);
  // the hub renders with ACES exposure 2.1: keep the view rich instead of washed out
  // crisper view: lift local contrast and saturation so the lake, peaks and maple read cleanly
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(lum), col, 1.22);
  col = clamp((col - 0.5) * 1.16 + 0.5, 0.0, 1.2);
  col *= 0.44 * (0.92 + 0.10 * uNear);
  gl_FragColor = vec4(col, inside * 0.97);
}`;

const TARN_FS = `
varying vec2 vUv;
uniform float uTime;
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float ang = atan(p.y, p.x);
  float r = length(p) / (1.0 + 0.05 * sin(ang * 3.0 + 0.8) + 0.035 * sin(ang * 7.0));
  if (r > 1.0) discard;
  float t = uTime;
  float rings = 0.0;
  for (int k = 0; k < 2; k++) {
    float ph = fract(t / 4.6 + float(k) * 0.5);
    rings += exp(-abs(r - ph * 1.05) * 22.0) * (1.0 - ph) * 0.5;
  }
  float shimmer = 0.5 + 0.5 * sin(p.x * 17.0 + sin(p.y * 9.0 + t * 0.7) * 2.0 + t * 1.1) * sin(p.y * 21.0 - t * 0.8);
  vec3 col = mix(vec3(0.10, 0.32, 0.35), vec3(0.025, 0.10, 0.13), smoothstep(0.1, 1.0, r));
  col += vec3(0.35, 0.62, 0.62) * shimmer * 0.07;
  float glint = pow(shimmer, 9.0) * (0.55 + 0.45 * sin(p.x * 41.0 - p.y * 33.0 + t * 1.7));
  col += vec3(0.75, 0.92, 0.95) * max(glint, 0.0) * 0.22;
  float fres = smoothstep(0.55, 1.0, r);
  col += vec3(0.30, 0.55, 0.58) * fres * 0.18;
  col += vec3(0.55, 0.80, 0.78) * rings * 0.45;
  float season = fract(t / 96.0) * 4.0;
  col += mix(vec3(0.20, 0.08, 0.10), vec3(0.06, 0.16, 0.16), 0.5 + 0.5 * sin(season * 1.5708)) * 0.25;
  float edge = smoothstep(1.0, 0.86, r);
  gl_FragColor = vec4(col * 0.55, edge * 0.92);
}`;

export function buildClockwildPortal({ parent, base, facing, ground, time }) {
  const root = new THREE.Group();
  root.name = 'clockwild-portal';
  root.userData.collisionManaged = true;
  const y0 = ground ? (ground(base.x, base.z) ?? base.y) : base.y;
  root.position.set(base.x, y0, base.z);
  root.rotation.y = facing;
  parent.add(root);

  const rand = rng(7717);
  const pieces = [];
  const bark = 0x7a5238, barkDark = 0x64432c;
  const granite = 0xa3a29d, graniteDark = 0x868784;

  // 1. Two twisted maple roots rising from the floor and knotting overhead into an arch
  const leftRoot = [
    [-1.42, -0.10, 0.42], [-1.12, -0.04, 0.18], [-0.92, 0.22, 0.02], [-0.86, 0.78, -0.06],
    [-0.80, 1.36, -0.02], [-0.62, 1.86, 0.05], [-0.28, 2.16, 0.02], [0.08, 2.22, -0.06], [0.30, 2.08, -0.02],
  ];
  const rightRoot = [
    [1.40, -0.10, -0.40], [1.12, -0.04, -0.16], [0.93, 0.24, 0.0], [0.88, 0.80, 0.06],
    [0.80, 1.38, 0.02], [0.60, 1.88, -0.05], [0.26, 2.18, -0.02], [-0.10, 2.24, 0.06], [-0.34, 2.10, 0.02],
  ];
  pieces.push(paint(rootTube(leftRoot, 0.21, 0.085, { seed: 1.3, lump: 0.17, twist: 2.2 }), bark, { bark: 1, seed: 2 }));
  pieces.push(paint(rootTube(rightRoot, 0.21, 0.085, { seed: 4.1, lump: 0.17, twist: -2.0 }), barkDark, { bark: 1, seed: 5 }));

  // smaller roots creeping out along the ground from each foot
  const creepers = [
    [[-0.98, 0.02, 0.08], [-1.30, -0.02, 0.34], [-1.62, -0.06, 0.30], [-1.86, -0.10, 0.52]],
    [[-0.96, 0.02, 0.02], [-1.22, -0.03, -0.26], [-1.50, -0.08, -0.40]],
    [[0.98, 0.02, -0.06], [1.30, -0.02, -0.32], [1.64, -0.06, -0.26], [1.84, -0.10, -0.50]],
    [[0.96, 0.02, 0.0], [1.20, -0.03, 0.28], [1.52, -0.08, 0.40]],
  ];
  creepers.forEach((pts, i) => pieces.push(paint(rootTube(pts, 0.10, 0.025, { tubular: 16, radial: 7, seed: i * 2.7, lump: 0.2 }), i % 2 ? barkDark : bark, { bark: 1, seed: 7 + i })));

  // slim roots curling off the crown, like maple branches
  pieces.push(paint(rootTube([[0.18, 2.14, 0.0], [0.42, 2.36, 0.06], [0.70, 2.40, -0.02], [0.86, 2.26, -0.08]], 0.055, 0.014, { tubular: 14, radial: 6, lump: 0.12 }), bark, { bark: 1, seed: 11 }));
  pieces.push(paint(rootTube([[-0.22, 2.16, 0.02], [-0.40, 2.40, -0.04], [-0.62, 2.50, 0.02]], 0.045, 0.012, { tubular: 12, radial: 6, lump: 0.12 }), barkDark, { bark: 1, seed: 12 }));

  // 2. Fractured granite: boulders at the feet, a broken ring around the tarn, scattered shards
  const rocks = [
    [-1.12, -0.02, 0.10, 0.40, 0.70], [1.12, -0.02, -0.08, 0.42, 0.66],
    [-1.46, -0.04, -0.30, 0.26, 0.62], [1.48, -0.04, 0.30, 0.27, 0.60],
    [-0.78, -0.03, 0.92, 0.22, 0.55], [0.86, -0.03, 0.98, 0.20, 0.58],
    [-1.02, -0.04, 1.22, 0.17, 0.5], [1.08, -0.04, 1.26, 0.16, 0.5],
    [0.02, -0.05, 1.62, 0.19, 0.48], [-0.40, -0.05, 1.52, 0.13, 0.5], [0.46, -0.05, 1.50, 0.12, 0.5],
    [-1.70, -0.05, 0.62, 0.15, 0.5], [1.72, -0.05, -0.62, 0.15, 0.5],
  ];
  rocks.forEach(([x, y, z, r, sq], i) => {
    const g = boulder(rand, r, sq);
    g.rotateY(rand() * Math.PI * 2);
    g.rotateX((rand() - 0.5) * 0.3);
    g.translate(x, y + r * sq * 0.35, z);
    pieces.push(paint(g, i % 3 === 0 ? graniteDark : granite, { jitter: 0.10, seed: 20 + i }));
  });

  // tarn bed: a shallow dark stone dish under the water
  const bed = new THREE.CylinderGeometry(1.0, 1.08, 0.07, 28, 1);
  bed.scale(1.12, 1, 0.86);
  bed.translate(0, -0.025, 0.92);
  pieces.push(paint(bed, 0x3a3d3e, { jitter: 0.08, seed: 40, surfaceKind: 0.5 }));

  const solid = mergeGeometries(pieces, false);
  pieces.forEach((g) => g.dispose());
  const solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.02 });
  // crisp surface micro-detail in the shader (no extra draw calls): maple bark gets fine lengthwise
  // fissures and cross-grain, granite gets speckled crystals, fracture grain and a faint cool sheen.
  solidMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vKp; varying vec3 vKn; varying float vKk;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKp = (modelMatrix * vec4(position, 1.0)).xyz; vKn = normalize(mat3(modelMatrix) * normal); vKk = uv.x;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vKp; varying vec3 vKn; varying float vKk;
        float kHash(vec3 p){ p = fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        float kNoise(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
          return mix(mix(mix(kHash(i),kHash(i+vec3(1,0,0)),f.x),mix(kHash(i+vec3(0,1,0)),kHash(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(kHash(i+vec3(0,0,1)),kHash(i+vec3(1,0,1)),f.x),mix(kHash(i+vec3(0,1,1)),kHash(i+vec3(1,1,1)),f.x),f.y),f.z); }
        float kFbm(vec3 p){ return 0.55*kNoise(p) + 0.28*kNoise(p*2.07+3.1) + 0.17*kNoise(p*4.3+7.7); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float kRough = 0.9;
        {
          vec3 n = normalize(vKn);
          float barkK = 1.0 - smoothstep(0.0, 0.45, vKk);
          float granK = smoothstep(0.55, 1.0, vKk);
          float fade = 1.0 - smoothstep(4.0, 18.0, length(cameraPosition - vKp));
          float fib = kFbm(vec3(vKp.x*26.0 + vKp.z*26.0, vKp.y*3.2, vKp.z*26.0 - vKp.x*9.0));
          float fiss = smoothstep(0.40, 0.30, fib);
          float cross = smoothstep(0.62, 0.74, kNoise(vec3(vKp.x*9.0, vKp.y*30.0, vKp.z*9.0)));
          float barkTone = 1.0 + (fib - 0.5) * 0.7 * (0.45 + 0.55*fade) - fiss * 0.38 * (0.4 + 0.6*fade) - cross * 0.18 * fade;
          float sp = kNoise(vKp*70.0);
          float speck = smoothstep(0.62, 0.78, sp) - smoothstep(0.36, 0.22, sp);
          float gg = kFbm(vKp*14.0);
          float granTone = 1.0 + speck * 0.26 * (0.4 + 0.6*fade) + (gg - 0.5) * 0.42;
          float tone = mix(1.0, barkTone, barkK);
          tone = mix(tone, granTone, granK);
          diffuseColor.rgb *= tone;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 0.97, 1.04), granK * smoothstep(0.62, 0.8, sp) * 0.6);
          kRough = mix(0.92, 0.62 + 0.2 * gg, granK);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = kRough;');
  };
  const solidMesh = new THREE.Mesh(solid, solidMat);
  solidMesh.name = 'clockwild-portal-stone-roots';
  solidMesh.castShadow = solidMesh.receiveShadow = true;
  root.add(solidMesh);

  // 3. Shallow dark-teal alpine tarn in front of the threshold
  const tarnMat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: TARN_FS, transparent: true, depthWrite: false, uniforms: { uTime: time } });
  const tarn = new THREE.Mesh(new THREE.CircleGeometry(1.0, 40), tarnMat);
  tarn.rotation.x = -Math.PI / 2;
  tarn.scale.set(1.06, 0.80, 1);
  tarn.position.set(0, 0.018, 0.92);
  tarn.renderOrder = 3;
  root.add(tarn);

  // 4. Aperture: the view into Clockwild
  const apMat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: APERTURE_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: time, uNear: { value: 0 } } });
  const aperture = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 2.10), apMat);
  aperture.position.set(0, 1.03, 0.0);
  aperture.renderOrder = 4;
  root.add(aperture);

  const center = new THREE.Vector3(base.x, y0, base.z);
  const front = new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing));
  const right = new THREE.Vector3(front.z, 0, -front.x);
  const stand = center.clone().addScaledVector(front, 3.4);
  stand.y = ground ? (ground(stand.x, stand.z) ?? y0) : y0;
  const standYaw = facing + Math.PI;

  const tmp = new THREE.Vector3();
  const local = (p) => {
    tmp.subVectors(p, center);
    return { side: tmp.dot(right), along: tmp.dot(front) };
  };

  function update(dt, t, playerPos) {
    if (playerPos) {
      const d = playerPos.distanceTo(center);
      const target = THREE.MathUtils.clamp(1 - (d - 1.5) / 5.0, 0, 1);
      apMat.uniforms.uNear.value += (target - apMat.uniforms.uNear.value) * Math.min(1, dt * 4);
    }
  }

  return { root, center, front, stand, standYaw, local, update };
}
