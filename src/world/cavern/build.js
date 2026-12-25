// The underground hub, built from the plan (plan.js): one closed cave shell (surface nets over the
// cave SDF), the floor that matches collision, carved stairs, the ribbed amphitheater, the bridge to the
// throat, and a little dressing. All of the static stone is ONE mesh with light baked into its vertex
// colours (lamps, shafts of daylight, ambient occlusion from the SDF) and a triplanar grain in the
// shader, so it costs one draw call and no real-time lights. Dressing is instanced (stalactites,
// mushrooms, lantern cairns, grass in the tiers), the glows are one Points cloud.
// It is built in slices (a generator) so it can grow while you are still walking around up top.
import * as THREE from 'three';
import { movableScenery } from '../../fun/physics/scenery.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { caveSDF, floorRaw, caveFloor, onStairs, PASSAGES, ROOMS, AMPH, amphHeight, bridgeFloor, BRIDGE, SPOTS, SWORD } from './plan.js';
import { fbm3, mulberry32 } from '../../core/noise.js';
import { tileableHeight, heightToGreyTexture } from '../../materials/textures.js';
import { lightShaft, glowSprite } from '../../entities/heart.js';
import { sweepGeometry, blobGeometry } from '../../geometry/sweep.js';
import { conformRing } from '../../geometry/surfaces.js';
import { getTextures, U } from '../../materials/library.js';
import { GULLET } from '../below.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const C = (r, g, b) => new THREE.Color(r, g, b);

// ---------------------------------------------------------------- the lights baked into the stone
// pos, colour (linear), intensity, range. `lantern` ones also get a little cairn with a glowing stone.
const AMBER = [1.0, 0.5, 0.2], WARMW = [1.0, 0.86, 0.68], DAY = [0.78, 0.84, 0.9];
export const LAMPS = [
  { p: [0.5, 8.5, 27.3], c: DAY, i: 1.7, r: 8 },                       // daylight down the shaft you fell through
  { p: [-3.8, 0.75, 21.4], c: AMBER, i: 1.0, r: 5.5, lantern: true },
  { p: [3.9, 0.75, 22.2], c: AMBER, i: 0.9, r: 5.5, lantern: true },
  { p: [-2.9, 0.75, 15.2], c: AMBER, i: 0.8, r: 5, lantern: true },
  { p: [2.9, 0.75, 15.8], c: AMBER, i: 0.8, r: 5, lantern: true },
  { p: [-6.2, 0.75, 8.6], c: AMBER, i: 1.0, r: 6.5, lantern: true },
  { p: [6.8, 0.75, 9.2], c: AMBER, i: 1.0, r: 6.5, lantern: true },
  { p: [-7.6, 0.75, -2.0], c: AMBER, i: 1.0, r: 6.5, lantern: true },
  { p: [7.4, 0.75, -1.6], c: AMBER, i: 1.0, r: 6.5, lantern: true },
  { p: [0.6, 0.75, -6.2], c: AMBER, i: 0.9, r: 6, lantern: true },
  { p: [2.8, 10.5, 2.0], c: WARMW, i: 1.1, r: 8.5 },                    // light through the cracks in the roof
  { p: [-5.2, 10.5, 7.2], c: WARMW, i: 0.9, r: 8 },
  { p: [8.0, 9.0, -3.0], c: WARMW, i: 0.9, r: 7.5 },
  { p: [-1.8, 8.8, -4.6], c: WARMW, i: 0.8, r: 7 },
  { p: [18.6, 2.6, 8.6], c: [0.6, 0.82, 1.0], i: 0.8, r: 5.5 },        // the sword's cold glow
  { p: [15.4, 4.2, 16.6], c: [1.0, 0.78, 0.52], i: 1.3, r: 8 },        // the KEATLAND MOTORS sign
  { p: [15.8, 2.0, 20.9], c: [1.0, 0.8, 0.6], i: 0.8, r: 5.5 },
  { p: [-14, 8.6, -11.2], c: [1.0, 0.5, 0.26], i: 1.3, r: 9.5 },       // the heart in the chimney
  { p: [-14, 0.2, -11], c: AMBER, i: 0.9, r: 5 },                       // the ceremony's candles
  { p: [-16.6, 2.4, 13.6], c: [1.0, 0.72, 0.52], i: 1.0, r: 7 },       // the photo cube
  { p: [15.4, 2.0, -13.1], c: [0.55, 0.85, 0.55], i: 0.8, r: 6.5 },    // the leaf portal
  { p: [-10.6, 0.75, 20.2], c: AMBER, i: 0.9, r: 5.5, lantern: true },  // by the log
  { p: [-2.6, 0.75, -13.0], c: AMBER, i: 0.9, r: 5.5, lantern: true },
  { p: [1.4, 0.75, -21.0], c: AMBER, i: 0.9, r: 5.5, lantern: true },
  { p: [-2.0, 0.85, -27.0], c: AMBER, i: 0.8, r: 6, lantern: true },
  { p: [2.0, 0.85, -27.0], c: AMBER, i: 0.8, r: 6, lantern: true },
  { p: [0, 1.4, -39], c: AMBER, i: 0.5, r: 9 },
  { p: [0, 4.5, -57], c: [1.0, 0.55, 0.42], i: 1.6, r: 11 },           // the throat's glow
  { p: [-19.4, 0.75, -1.8], c: AMBER, i: 0.9, r: 6, lantern: true },   // the balcony
  { p: [-44, -16, 3], c: [0.42, 0.52, 0.62], i: 1.5, r: 26 },          // the abyss: something pale far below
  { p: [-8.8, 0.75, 4.4], c: AMBER, i: 0.7, r: 5, lantern: true },
  { p: [12.6, 0.75, -6.6], c: AMBER, i: 0.7, r: 5, lantern: true },
  { p: [-9.6, 0.75, -6.9], c: AMBER, i: 0.7, r: 5, lantern: true },
];

/** Packed, tileable stone detail for the cavern (see stoneMaterial). Keeps the original R height. */
function crispStoneDetail() {
  const size = 512;
  const base = tileableHeight(size, 8, 31, 5, false);
  const grain = tileableHeight(size, 30, 57, 3, false);
  const grit = tileableHeight(size, 64, 91, 2, false);
  const crack = tileableHeight(size, 6, 13, 4, true);
  const crack2 = tileableHeight(size, 11, 29, 3, true);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(size, size);
  const sat = (v) => Math.max(0, Math.min(1, v));
  for (let i = 0; i < size * size; i++) {
    const r = sat(base[i] * 0.5 + 0.5);
    const g = sat(0.5 + grain[i] * 0.42 + grit[i] * 0.3);
    // ridged fields peak along thin lines; keep only the sharp crests
    const k1 = sat((crack[i] - 0.42) / 0.5), k2 = sat((crack2[i] - 0.5) / 0.45);
    const b = sat(Math.max(k1 * k1, k2 * k2 * 0.7));
    img.data[i * 4] = r * 255; img.data[i * 4 + 1] = g * 255; img.data[i * 4 + 2] = b * 255; img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function stoneMaterial(detailTex) {
  // baked light in the vertex colours; per pixel: a triplanar rock grain, layered strata, and a bump from
  // both (screen-space derivatives) that is lit from above and from the eye, so the stone has relief
  const m = new THREE.MeshBasicMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDetail = { value: detailTex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCW; varying vec3 vCN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ mat4 mm = modelMatrix;\n#ifdef USE_INSTANCING\n mm = modelMatrix * instanceMatrix;\n#endif\n vCW = (mm * vec4(position, 1.0)).xyz; vCN = normalize(mat3(mm) * normal); }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCW; varying vec3 vCN; uniform sampler2D uDetail;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 w = abs(vCN); w = pow(w, vec3(4.0)); w /= (w.x + w.y + w.z + 1e-4);
          // triplanar height and its gradient (two extra taps per plane, mip-filtered: no shimmer)
          vec3 q = vCW * 0.24; const float E = 0.012;
          vec3 tX = texture2D(uDetail, q.zy).rgb, tY = texture2D(uDetail, q.xz).rgb, tZ = texture2D(uDetail, q.xy).rgb;
          float hX = tX.r, hY = tY.r, hZ = tZ.r;
          vec2 gX = vec2(texture2D(uDetail, q.zy + vec2(E, 0.0)).r - hX, texture2D(uDetail, q.zy + vec2(0.0, E)).r - hX);
          vec2 gY = vec2(texture2D(uDetail, q.xz + vec2(E, 0.0)).r - hY, texture2D(uDetail, q.xz + vec2(0.0, E)).r - hY);
          vec2 gZ = vec2(texture2D(uDetail, q.xy + vec2(E, 0.0)).r - hZ, texture2D(uDetail, q.xy + vec2(0.0, E)).r - hZ);
          float d = hX * w.x + hY * w.y + hZ * w.z;
          vec3 grad = vec3(0.0, gX.y, gX.x) * w.x + vec3(gY.x, 0.0, gY.y) * w.y + vec3(gZ.x, gZ.y, 0.0) * w.z;
          vec3 fT = texture2D(uDetail, vCW.xz * 0.9 * w.y + vCW.zy * 0.9 * w.x + vCW.xy * 0.9 * w.z + 0.37).rgb; float f = fT.r;
          // strata: thin layers that wander, on walls more than floors
          float sy = vCW.y * 2.6 + d * 2.4;
          float sf = fract(sy); float strata = smoothstep(0.8, 0.97, sf) * (1.0 - w.y * 0.8);
          float sedge = (smoothstep(0.8, 0.97, sf) - smoothstep(0.97, 1.0, sf)) * (1.0 - w.y * 0.8);
          vec3 gN = normalize(vCN - grad * 7.0 + vec3(0.0, sedge * 0.5, 0.0));
          vec3 eye = normalize(cameraPosition - vCW);
          vec3 L = normalize(vec3(0.2, 0.9, 0.15) + eye * 0.6);
          float relief = clamp(1.0 + 1.1 * (dot(gN, L) - dot(vCN, L)), 0.6, 1.35);
          // crisp micro-detail (Clockwild-style layered fields): fine grain, pits and thin fractures,
          // faded with distance so far walls don't shimmer
          vec3 tM = tX * w.x + tY * w.y + tZ * w.z;
          float distC = length(cameraPosition - vCW);
          float nearK = 1.0 - smoothstep(7.0, 32.0, distC);
          float grainC = tM.g, crackC = tM.b;
          float micro = 1.0 + (grainC - 0.5) * 0.95 * (0.5 + 0.5 * nearK) + (fT.g - 0.5) * 0.22;
          micro *= 1.0 - crackC * 0.55 * (0.4 + 0.6 * nearK);
          // fine relief from the grain
          float gRelief = clamp(1.0 + (grainC - 0.5) * 0.5 * (dot(gN, L) - 0.35) * 2.0 * nearK, 0.82, 1.18);
          // damp hollows: low spots in the rock hold moisture and catch a tight highlight from the eye-side light
          float damp = smoothstep(0.52, 0.28, d) * smoothstep(0.35, 0.8, w.y * 0.6 + 0.4);
          vec3 Hv = normalize(L + eye);
          float wetSpec = pow(max(dot(gN, Hv), 0.0), 42.0) * damp * 0.55 * nearK;
          float crisp = (0.7 + 0.55 * d) * (0.9 + 0.2 * f) * (1.0 - strata * 0.22) * relief * micro * gRelief;
          // gentle contrast around the midtones so relief reads instead of a flat wash
          crisp = clamp((crisp - 1.0) * 1.28 + 1.0, 0.3, 1.8);
          diffuseColor.rgb *= crisp;
          diffuseColor.rgb *= 1.0 - damp * 0.12;
          diffuseColor.rgb += vec3(0.9, 0.86, 0.78) * wetSpec * diffuseColor.rgb; }`);
  };
  return m;
}

/** keep only position/normal/color, indexed, so everything merges into one mesh */
function prep(g) {
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); }
  if (!g.attributes.color) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
  return g;
}

/**
 * Start building. Returns a builder: step(ms) works for about `ms` and returns true when finished;
 * finish() completes synchronously. `onDone(cavern)` is called once with the result.
 */
export function cavernBuilder({ parent, quality, collision, onDone }) {
  const gen = build({ parent, quality, collision });
  let result = null;
  const step = (ms = 6) => {
    if (result) return true;
    const t0 = performance.now();
    while (performance.now() - t0 < ms) {
      const r = gen.next();
      if (r.done) { result = r.value; onDone?.(result); return true; }
    }
    return false;
  };
  return { step, finish: () => { while (!step(1e9)); return result; }, get done() { return !!result; }, get result() { return result; } };
}

function* build({ parent, quality, collision }) {
  const mobile = !!quality.mobile, D = quality.detail ?? 1;
  const rng = mulberry32(77);
  const root = new THREE.Group(); root.name = 'cavern'; parent.add(root);
  const updaters = [];

  // ------------------------------------------------------------ 1. sample the field on a grid
  const B = SPOTS.bounds, s = mobile ? 1.2 : 0.8;
  const nx = Math.ceil((B.x1 - B.x0) / s) + 1, ny = Math.ceil((B.y1 - B.y0) / s) + 1, nz = Math.ceil((B.z1 - B.z0) / s) + 1;
  const F = new Float32Array(nx * ny * nz);
  const id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) {
    const z = B.z0 + k * s;
    for (let j = 0; j < ny; j++) {
      const y = B.y0 + j * s;
      for (let i = 0; i < nx; i++) {
        const edge = i === 0 || j === 0 || k === 0 || i === nx - 1 || j === ny - 1 || k === nz - 1;
        F[id(i, j, k)] = edge ? 3 : caveSDF(B.x0 + i * s, y, z);
      }
    }
    yield;
  }
  /** trilinear field lookup (rock outside the grid) */
  const field = (x, y, z) => {
    const fx = (x - B.x0) / s, fy = (y - B.y0) / s, fz = (z - B.z0) / s;
    if (fx < 0 || fy < 0 || fz < 0 || fx >= nx - 1 || fy >= ny - 1 || fz >= nz - 1) return 3;
    const i = fx | 0, j = fy | 0, k = fz | 0, u = fx - i, v = fy - j, w = fz - k;
    const a = F[id(i, j, k)] * (1 - u) + F[id(i + 1, j, k)] * u, b = F[id(i, j + 1, k)] * (1 - u) + F[id(i + 1, j + 1, k)] * u;
    const c = F[id(i, j, k + 1)] * (1 - u) + F[id(i + 1, j, k + 1)] * u, d = F[id(i, j + 1, k + 1)] * (1 - u) + F[id(i + 1, j + 1, k + 1)] * u;
    return (a * (1 - v) + b * v) * (1 - w) + (c * (1 - v) + d * v) * w;
  };

  // ------------------------------------------------------------ light baking (shared by every stone surface)
  const lamps = LAMPS.map((l) => ({ p: V(...l.p), c: C(...l.c), i: l.i, r: l.r }));
  const tmp = V(0, 0, 0);
  const LIGHT = 0.52; // overall: pools of warm light with real dark between them
  const lightAt = (p, n, out, ao = 1, occlude = true) => {
    out.setRGB(0.024, 0.017, 0.012).multiplyScalar(ao); // warm dark ambient
    for (const L of lamps) {
      const dx = L.p.x - p.x, dy = L.p.y - p.y, dz = L.p.z - p.z, d = Math.hypot(dx, dy, dz);
      if (d > L.r * 2.2) continue;
      const ndl = Math.max(0, (n.x * dx + n.y * dy + n.z * dz) / (d + 1e-5)) * 0.85 + 0.15;
      const e = Math.min(1, (L.r * 2.2 - d) / (L.r * 0.8));
      let a = LIGHT * L.i / (1 + (d / L.r) * (d / L.r) * 3.2) * e * e;
      // does rock stand between? (two looks along the way)
      if (occlude) for (const f of [0.35, 0.7]) { if (field(p.x + dx * f, p.y + dy * f, p.z + dz * f) > 0.25) { a *= 0.12; break; } }
      out.r += L.c.r * a * ndl; out.g += L.c.g * a * ndl; out.b += L.c.b * a * ndl;
    }
    return out;
  };
  const albedoStone = (p, n, out) => {
    const k = fbm3(p.x * 0.21, p.y * 0.21, p.z * 0.21, 2) * 0.5 + 0.5;
    const band = 0.5 + 0.5 * Math.sin(p.y * 2.4 + fbm3(p.x * 0.1, p.y * 0.3, p.z * 0.1, 2) * 3);
    out.setRGB(0.36 + 0.12 * k, 0.3 + 0.08 * k, 0.24 + 0.05 * k);               // grey-brown limestone
    out.multiplyScalar(0.8 + 0.2 * band);
    // flowstone: creamy, ochre-stained, on the ceilings and the curtains
    const fl = Math.min(1, Math.max(0, (p.y - 2.8) / 2.5)) * (0.5 + 0.5 * fbm3(p.x * 0.4, p.y * 0.1, p.z * 0.4, 2) * 2);
    if (fl > 0) out.lerp(tmpC.setRGB(0.62, 0.47, 0.3), Math.min(0.7, fl));
    // dark wet streaks running down
    const st = fbm3(p.x * 1.3, p.y * 0.08, p.z * 1.3, 2); if (st > 0.25) out.multiplyScalar(1 - Math.min(0.45, (st - 0.25) * 1.6));
    // moss only on ledges that face up, in patches
    const moss = Math.max(0, n.y - 0.6) * 2.2 * Math.max(0, fbm3(p.x * 0.5, p.y * 0.5, p.z * 0.5, 2) * 2 + 0.1);
    if (moss > 0) out.lerp(tmpC.setRGB(0.17, 0.24, 0.08), Math.min(0.8, moss));
    return out;
  };
  const tmpC = new THREE.Color(), lc = new THREE.Color(), ac = new THREE.Color();
  const bake = (geo, albedo, aoFn) => {
    const P = geo.attributes.position, N = geo.attributes.normal;
    const col = new Float32Array(P.count * 3); const p = V(0, 0, 0), n = V(0, 0, 0);
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i);
      const ao = aoFn ? aoFn(p, n) : 1;
      albedo(p, n, ac); lightAt(p, n, lc, ao);
      col[i * 3] = ac.r * lc.r * ao; col[i * 3 + 1] = ac.g * lc.g * ao; col[i * 3 + 2] = ac.b * lc.b * ao;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo;
  };
  const aoShell = (p, n) => {
    const a = Math.min(1, Math.max(0, -field(p.x + n.x * 1.4, p.y + n.y * 1.4, p.z + n.z * 1.4) / 1.4));
    const b = Math.min(1, Math.max(0, -field(p.x + n.x * 3.2, p.y + n.y * 3.2, p.z + n.z * 3.2) / 3.2));
    return 0.2 + 0.8 * (a * 0.55 + b * 0.45);
  };

  // ------------------------------------------------------------ 2. the shell: surface nets
  const cx = nx - 1, cy = ny - 1, cz = nz - 1;
  const cellV = new Int32Array(cx * cy * cz).fill(-1);
  const cid = (i, j, k) => i + cx * (j + cy * k);
  const pos = [], nor = [], idx = [];
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8);
  for (let k = 0; k < cz; k++) {
    for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
      let mask = 0;
      for (let c = 0; c < 8; c++) { const v = F[id(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))]; cv[c] = v; if (v < 0) mask |= 1 << c; }
      if (mask === 0 || mask === 255) continue;
      let sx = 0, sy = 0, sz = 0, m = 0;
      for (const [a, b] of EDGES) {
        if ((cv[a] < 0) === (cv[b] < 0)) continue;
        const t = cv[a] / (cv[a] - cv[b]);
        sx += ((a & 1) + ((b & 1) - (a & 1)) * t); sy += (((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t); sz += (((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t); m++;
      }
      cellV[cid(i, j, k)] = pos.length / 3;
      pos.push(B.x0 + (i + sx / m) * s, B.y0 + (j + sy / m) * s, B.z0 + (k + sz / m) * s);
      // gradient of the cell -> normal pointing into the air
      const gx = (cv[1] + cv[3] + cv[5] + cv[7]) - (cv[0] + cv[2] + cv[4] + cv[6]);
      const gy = (cv[2] + cv[3] + cv[6] + cv[7]) - (cv[0] + cv[1] + cv[4] + cv[5]);
      const gz = (cv[4] + cv[5] + cv[6] + cv[7]) - (cv[0] + cv[1] + cv[2] + cv[3]);
      const gl = Math.hypot(gx, gy, gz) || 1; nor.push(-gx / gl, -gy / gl, -gz / gl);
    }
    if (k % 6 === 5) yield;
  }
  // faces: every grid edge that crosses the surface joins the four cells around it
  // each triangle is wound on its own (twisted quads in thin cracks would otherwise show their backs)
  const tri = (a, b, c, airX, airY, airZ) => {
    const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
    const ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az, vx = pos[c * 3] - ax, vy = pos[c * 3 + 1] - ay, vz = pos[c * 3 + 2] - az;
    const crx = uy * vz - uz * vy, cry = uz * vx - ux * vz, crz = ux * vy - uy * vx;
    if (crx * airX + cry * airY + crz * airZ >= 0) idx.push(a, b, c); else idx.push(a, c, b);
  };
  const quad = (a, b, c, d, airX, airY, airZ) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    // split along the shorter diagonal (less folding)
    const dd = (p, q) => (pos[p * 3] - pos[q * 3]) ** 2 + (pos[p * 3 + 1] - pos[q * 3 + 1]) ** 2 + (pos[p * 3 + 2] - pos[q * 3 + 2]) ** 2;
    if (dd(a, c) <= dd(b, d)) { tri(a, b, c, airX, airY, airZ); tri(a, c, d, airX, airY, airZ); }
    else { tri(a, b, d, airX, airY, airZ); tri(b, c, d, airX, airY, airZ); }
  };
  for (let k = 1; k < cz; k++) {
    for (let j = 1; j < cy; j++) for (let i = 1; i < cx; i++) {
      const f0 = F[id(i, j, k)];
      const fxp = F[id(i + 1, j, k)], fyp = F[id(i, j + 1, k)], fzp = F[id(i, j, k + 1)];
      if ((f0 < 0) !== (fxp < 0)) quad(cellV[cid(i, j - 1, k - 1)], cellV[cid(i, j, k - 1)], cellV[cid(i, j, k)], cellV[cid(i, j - 1, k)], f0 < 0 ? -1 : 1, 0, 0);
      if ((f0 < 0) !== (fyp < 0)) quad(cellV[cid(i - 1, j, k - 1)], cellV[cid(i, j, k - 1)], cellV[cid(i, j, k)], cellV[cid(i - 1, j, k)], 0, f0 < 0 ? -1 : 1, 0);
      if ((f0 < 0) !== (fzp < 0)) quad(cellV[cid(i - 1, j - 1, k)], cellV[cid(i, j - 1, k)], cellV[cid(i, j, k)], cellV[cid(i - 1, j, k)], 0, 0, f0 < 0 ? -1 : 1);
    }
    if (k % 8 === 7) yield;
  }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  shell.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  shell.setIndex(idx);
  yield;
  bake(shell, albedoStone, aoShell);
  yield;

  // ------------------------------------------------------------ 3. the floor (matches collision)
  const fs = mobile ? 0.7 : 0.5, fx0 = -23, fx1 = 26, fz0 = -63, fz1 = 31.5;
  const fnx = Math.round((fx1 - fx0) / fs) + 1, fnz = Math.round((fz1 - fz0) / fs) + 1;
  const fh = new Float32Array(fnx * fnz).fill(NaN);
  for (let k = 0; k < fnz; k++) { for (let i = 0; i < fnx; i++) { const h = floorRaw(fx0 + i * fs, fz0 + k * fs, 1.1); if (h !== null) fh[i + fnx * k] = h; } if (k % 20 === 19) yield; }
  const amphC = ROOMS.amph.c;
  const fpos = [], fnor = [], fidx = [], fmap = new Int32Array(fnx * fnz).fill(-1);
  const fv = (i, k) => { const q = i + fnx * k; if (fmap[q] < 0) { fmap[q] = fpos.length / 3; fpos.push(fx0 + i * fs, fh[q], fz0 + k * fs); fnor.push(0, 1, 0); } return fmap[q]; };
  for (let k = 0; k < fnz - 1; k++) for (let i = 0; i < fnx - 1; i++) {
    const a = fh[i + fnx * k], b = fh[i + 1 + fnx * k], c = fh[i + 1 + fnx * (k + 1)], d = fh[i + fnx * (k + 1)];
    if (Number.isNaN(a) || Number.isNaN(b) || Number.isNaN(c) || Number.isNaN(d)) continue;
    const x = fx0 + (i + 0.5) * fs, z = fz0 + (k + 0.5) * fs;
    if (Math.max(a, b, c, d) - Math.min(a, b, c, d) > 0.35) continue;            // a step edge: the stairs/tiers draw it
    if (onStairs(x, z, 0.0)) continue;
    if (Math.hypot(x - amphC[0], z - amphC[1]) < AMPH.r0 + 0.25) continue;
    if (bridgeFloor(x, z) !== null && z < BRIDGE.z1 - 0.3 && z > BRIDGE.z0 + 0.3) continue;
    const A = fv(i, k), Bv = fv(i + 1, k), Cc = fv(i + 1, k + 1), Dd = fv(i, k + 1);
    fidx.push(A, Dd, Cc, A, Cc, Bv);
  }
  const floor = new THREE.BufferGeometry();
  floor.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3)); floor.setIndex(fidx); floor.computeVertexNormals();
  yield;
  const albedoFloor = (p, n, out) => {
    const k = fbm3(p.x * 0.35, 0.5, p.z * 0.35, 3) * 0.5 + 0.5;
    out.setRGB(0.3 + 0.08 * k, 0.24 + 0.06 * k, 0.17 + 0.04 * k);
    // damp moss creeping in from the walls and in hollows
    const wall = -field(p.x, p.y + 0.9, p.z);
    const moss = Math.max(0, 1 - (wall - 0.6) / 1.6) * (0.6 + 0.6 * fbm3(p.x * 0.6, 3.3, p.z * 0.6, 2));
    out.lerp(tmpC.setRGB(0.19, 0.26, 0.09), Math.min(0.8, Math.max(0, moss)));
    // a worn path where people (and toads) walk
    return out;
  };
  bake(floor, albedoFloor, (p) => { const w = -field(p.x, p.y + 0.9, p.z); return 0.35 + 0.65 * Math.min(1, Math.max(0, (w + 0.2) / 1.8)); });
  yield;

  // ------------------------------------------------------------ 4. carved things: stairs, tiers, bridge, rims
  const arch = [];
  const plainStone = (p, n, out) => { const k = fbm3(p.x * 0.6, p.y * 0.6, p.z * 0.6, 2) * 0.5 + 0.5; out.setRGB(0.47 + 0.1 * k, 0.36 + 0.07 * k, 0.26 + 0.05 * k); if (n.y > 0.7) out.lerp(tmpC.setRGB(0.36, 0.3, 0.22), 0.3); return out; };
  // stairs: rounded slabs across each stair passage
  for (const P of PASSAGES) {
    if (!P.stairs) continue;
    const dx = P.b[0] - P.a[0], dz = P.b[1] - P.a[1], len = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
    const n = P.stairs + 1;
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n, top = P.a[2] + (P.b[2] - P.a[2]) * (Math.min(P.stairs, k) / P.stairs);
      const depth = len * (t1 - t0) + 0.12, hgt = top - Math.min(P.a[2], P.b[2]) + 0.6;
      const g = new RoundedBoxGeometry(P.w + 1.4, hgt, depth, 2, 0.1);
      g.translate(0, top - hgt / 2, 0); g.rotateY(yaw);
      const t = (t0 + t1) / 2; g.translate(P.a[0] + dx * t, 0, P.a[1] + dz * t);
      arch.push(prep(bake(g, plainStone)));
    }
  }
  yield;
  // the amphitheater: concentric ribbed tiers, grass in the grooves, a low stage
  {
    const segs = mobile ? 48 : 80, apos = [], aidx = [];
    const ring = (r0, r1, y, inset = 0) => { // a flat annulus with a rounded front lip
      const base = apos.length / 3;
      const prof = [[r1, y], [r0 + 0.12, y], [r0 + 0.03, y - 0.04], [r0, y - 0.12], [r0, y - AMPH.rise - 0.02]];
      for (let a = 0; a <= segs; a++) {
        const th = (a / segs) * Math.PI * 2, c = Math.cos(th), sN = Math.sin(th);
        for (const [r, yy] of prof) { const rr = r + 0.05 * Math.sin(th * 7 + r * 3); apos.push(amphC[0] + c * rr, yy, amphC[1] + sN * rr); }
      }
      const np = prof.length;
      for (let a = 0; a < segs; a++) for (let q = 0; q < np - 1; q++) { const i0 = base + a * np + q, i1 = i0 + np; aidx.push(i0, i1, i0 + 1, i0 + 1, i1, i1 + 1); }
    };
    ring(AMPH.r0, AMPH.r0 + 0.9, AMPH.rim + 0.012);
    for (let k = 1; k <= AMPH.n; k++) ring(AMPH.r0 - k * AMPH.tier, AMPH.r0 - (k - 1) * AMPH.tier, AMPH.rim - k * AMPH.rise);
    // the stage
    const st = new THREE.CircleGeometry(AMPH.r0 - AMPH.n * AMPH.tier + 0.05, segs); st.rotateX(-Math.PI / 2); st.translate(amphC[0], AMPH.rim - AMPH.n * AMPH.rise, amphC[1]);
    const ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.Float32BufferAttribute(apos, 3)); ag.setIndex(aidx); ag.computeVertexNormals();
    // flip winding if needed so the tiers face up
    { const nN = ag.attributes.normal; let up = 0; for (let i = 0; i < nN.count; i++) up += nN.getY(i); if (up < 0) { const ix = ag.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } ag.computeVertexNormals(); } }
    const grooveStone = (p, n, out) => {
      plainStone(p, n, out);
      const r = Math.hypot(p.x - amphC[0], p.z - amphC[1]);
      const f = ((AMPH.r0 - r) / AMPH.tier) % 1; // position across a tread: the back of each tread is the groove
      if (n.y > 0.6 && r < AMPH.r0 + 0.05 && f > 0.62) out.lerp(tmpC.setRGB(0.13, 0.19, 0.06), 0.55 + 0.35 * (fbm3(p.x * 0.9, 1, p.z * 0.9, 2) * 0.5 + 0.5));
      return out;
    };
    arch.push(prep(bake(ag, grooveStone)), prep(bake(st, (p, n, out) => out.setRGB(0.42, 0.34, 0.26))));
  }
  yield;
  // the bridge to the throat: a stone span with low rounded parapets, thick at its feet
  {
    const zs = [], prof = [[-2.75, -0.5], [-2.75, 0.3], [-2.55, 0.45], [-2.35, 0.12], [-2.2, 0.0], [2.2, 0.0], [2.35, 0.12], [2.55, 0.45], [2.75, 0.3], [2.75, -0.5]];
    const nz2 = 46, bpos = [], bidx = [];
    for (let q = 0; q <= nz2; q++) {
      const z = BRIDGE.z1 + (BRIDGE.z0 - BRIDGE.z1) * (q / nz2), y0 = bridgeFloor(0, z) ?? 0, t = q / nz2;
      const under = -0.7 - 2.2 * Math.pow(Math.abs(t - 0.5) * 2, 3);
      const pr = prof.concat([[2.2, under], [-2.2, under]]);
      for (const [x, y] of pr) bpos.push(x, y0 + (y < -0.4 ? Math.min(y, under) : y), z);
      zs.push(pr.length);
    }
    const np = zs[0];
    for (let q = 0; q < nz2; q++) for (let k = 0; k < np; k++) { const a = q * np + k, b = q * np + (k + 1) % np, c = a + np, d = b + np; bidx.push(a, b, d, a, d, c); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bpos, 3)); bg.setIndex(bidx); bg.computeVertexNormals();
    { const nN = bg.attributes.normal; let up = 0; for (let i = 0; i < nN.count; i++) if (Math.abs(bg.attributes.position.getX(i)) < 2) up += nN.getY(i); if (up < 0) { const ix = bg.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } bg.computeVertexNormals(); } }
    arch.push(prep(bake(bg, plainStone)));
  }
  // the carved stone ring around the throat (where the gullet begins)
  {
    const m0 = GULLET.getPointAt(0), tg = GULLET.getTangentAt(0);
    const nA = V(1, 0, 0), nB = tg.clone().cross(nA).normalize(), pts = [];
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; pts.push(m0.clone().addScaledVector(tg, 0.6).addScaledVector(nA, Math.cos(a) * 5.4).addScaledVector(nB, Math.sin(a) * 5.4)); }
    const rg = sweepGeometry(new THREE.CatmullRomCurve3(pts, true), { closed: true, tubular: 80, radial: 10, radius: (t) => 0.95 + 0.25 * Math.sin(t * 22), noise: 0.25, noiseScale: 0.6 });
    arch.push(prep(bake(rg, plainStone)));
  }
  // the balcony: a low parapet and a cliff face falling away into the abyss
  {
    const px = SPOTS.balconyEdgeX + 0.35, pts = [];
    for (let i = 0; i <= 12; i++) { const z = -2.6 + (7.2 * i) / 12; pts.push(V(px + 0.08 * Math.sin(i * 1.7), (floorRaw(px + 0.6, z) ?? -0.5) + 0.42, z)); }
    const pg = sweepGeometry(new THREE.CatmullRomCurve3(pts), { tubular: 40, radial: 10, radius: () => 0.42, noise: 0.12, noiseScale: 0.8, capStart: true, capEnd: true });
    arch.push(prep(bake(pg, plainStone)));
    collision.addWall?.({ x1: px, z1: -2.8, x2: px, z2: 4.8, r: 0.4 });
    const cpos = [], cidx = []; const cw = 14, ch = 12;
    for (let a = 0; a <= ch; a++) for (let b = 0; b <= cw; b++) {
      const z = -3.4 + (8.8 * b) / cw, y = -0.5 - (a / ch) * 26, x = px - 0.2 - 0.6 * fbm3(z * 0.4, y * 0.3, 1, 2) - (a / ch) * 3;
      cpos.push(x, y, z);
    }
    for (let a = 0; a < ch; a++) for (let b = 0; b < cw; b++) { const i0 = a * (cw + 1) + b; cidx.push(i0, i0 + cw + 1, i0 + 1, i0 + 1, i0 + cw + 1, i0 + cw + 2); }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cpos, 3)); cg.setIndex(cidx); cg.computeVertexNormals();
    { const nN = cg.attributes.normal; if (nN.getX(0) > 0) { const ix = cg.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } cg.computeVertexNormals(); } }
    arch.push(prep(bake(cg, albedoStone)));
  }
  // a thick, mossy bench in the landing grotto, and a little altar for the ceremony
  {
    const bg = blobGeometry(1, { detail: 3, noise: 0.18, noiseScale: 1.4, squash: [1.7, 0.42, 0.62], seed: 11 });
    bg.translate(-4.4, 0.32, 26.4); bg.computeVertexNormals();
    for (const bx of [-5.5, -4.4, -3.3]) collision.addSolid?.({ x: bx, z: 26.4, r: 0.55, top: 0.7, kind: 'bench' }); // FUN:move: sit on it, stand on it
    arch.push(prep(bake(bg, (p, n, out) => { plainStone(p, n, out); if (n.y > 0.2) out.lerp(tmpC.setRGB(0.2, 0.3, 0.09), 0.85); return out; })));
    const al = blobGeometry(0.42, { detail: 3, noise: 0.15, noiseScale: 2, squash: [1.2, 0.75, 1.0], seed: 4 });
    const ay = AMPH.rim - AMPH.n * AMPH.rise;
    al.translate(amphC[0], ay + 0.24, amphC[1]); al.computeVertexNormals();
    arch.push(prep(bake(al, plainStone)));
    collision.addObstacle({ x: amphC[0], z: amphC[1], r: 0.55, top: ay + 0.5 }); // FUN:move: you can climb the altar
    // candles on and around the altar (wax pale, flames bright enough to bloom)
    for (let q = 0; q < 7; q++) {
      const a = (q / 7) * Math.PI * 2 + 0.3, r = q === 0 ? 0 : 0.75 + (q % 2) * 0.15, h = 0.1 + rng() * 0.14;
      const x = amphC[0] + Math.cos(a) * r, z = amphC[1] + Math.sin(a) * r, y = q === 0 ? ay + 0.52 : ay;
      const wax = new THREE.CylinderGeometry(0.035, 0.04, h, 7); wax.translate(x, y + h / 2, z);
      const flame = new THREE.SphereGeometry(0.03, 6, 4); flame.scale(1, 1.9, 1); flame.translate(x, y + h + 0.05, z);
      prep(wax); prep(flame);
      const wc = wax.attributes.color.array; for (let i = 0; i < wc.length; i += 3) { wc[i] = 0.75; wc[i + 1] = 0.62; wc[i + 2] = 0.45; }
      const fc = flame.attributes.color.array; for (let i = 0; i < fc.length; i += 3) { fc[i] = 6; fc[i + 1] = 3.2; fc[i + 2] = 1.2; }
      arch.push(wax, flame);
    }
  }
  // the water channel's stone curbs (the water itself is its own glowing strip)
  const chanCurve = new THREE.CatmullRomCurve3([V(10.2, 0, -3.5), V(8.6, 0, 1.5), V(6.0, 0, 6.5), V(3.4, 0, 11.6), V(2.6, 0, 14.0)]);
  const chanY = (x, z) => (floorRaw(x, z) ?? -0.5) + 0.02;
  {
    for (const side of [-1, 1]) {
      const pts = chanCurve.getSpacedPoints(40).map((p, i, A) => { const t = A[Math.min(A.length - 1, i + 1)].clone().sub(A[Math.max(0, i - 1)]).normalize(); const sx = p.x + t.z * side * 0.36, sz = p.z - t.x * side * 0.36; return V(sx, chanY(sx, sz) + 0.03, sz); });
      arch.push(prep(bake(sweepGeometry(new THREE.CatmullRomCurve3(pts), { tubular: 80, radial: 6, radius: () => 0.09, noise: 0.03 }), plainStone)));
    }
  }
  yield;

  // ------------------------------------------------------------ one mesh for all of the stone
  // crisp stone detail, packed: R = the original rock height (same field as before), G = fine grain
  // (grit, pits), B = thin fracture lines. One texture, same triplanar taps as before.
  const detail = crispStoneDetail();
  const stoneMat = stoneMaterial(detail);
  const all = mergeGeometries([prep(shell), prep(floor), ...arch], false);
  const stone = new THREE.Mesh(all, stoneMat); stone.name = 'cavern-stone'; stone.userData.collisionManaged = true; stone.frustumCulled = false; root.add(stone);
  yield;

  // ------------------------------------------------------------ dressing (instanced)
  const basicI = () => new THREE.MeshBasicMaterial({ vertexColors: true });
  const dripMat = stoneMaterial(detail);
  const lightLevel = (p, n = V(0, 1, 0), occlude = true) => { lightAt(p, n, lc, 1, occlude); return lc; };
  // stalactites and stalagmites: irregular dripstone (lumpy lathes with rings of old flow, bent a little,
  // in clusters, flaring into the roof), the same lit grain as the rock
  const glowPts = [], glowCols = [], glowSize = [];
  {
    const drip = (seed, up) => {
      const r = mulberry32(seed), parts = [];
      const one = (len, rad, ox, oz) => {
        const prof = [], n = 10, sd = r() * 9, bx = (r() - 0.5) * 0.25, bz = (r() - 0.5) * 0.25;
        for (let i = 0; i <= n; i++) { const t = i / n; let w = rad * Math.pow(1 - t, up ? 0.55 : 0.8) * (1 + 0.2 * Math.sin(t * 15 + sd) + 0.1 * Math.sin(t * 37 + sd * 2));
          if (t < 0.15) w *= 1 + (0.15 - t) * (up ? 4 : 6); prof.push(new THREE.Vector2(Math.max(0.006, w), -t * len)); }
        const g = new THREE.LatheGeometry(prof, 8);
        const P = g.attributes.position;
        for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), t = -y / len, k = 1 + 0.35 * fbm3(x * 4 + sd, y * 2.5, z * 4, 2);
          P.setXYZ(i, x * k + bx * len * t * t + ox, y, z * k + bz * len * t * t + oz); }
        g.deleteAttribute('uv'); g.computeVertexNormals();
        colorize(g, (v, c) => { const t = Math.min(1, -v.y / len); c.setRGB(0.42 + 0.22 * t, 0.35 + 0.18 * t, 0.28 + 0.13 * t); });
        parts.push(g);
      };
      one(1, 0.2, 0, 0);
      const extra = 1 + ((r() * 3) | 0);
      for (let q = 0; q < extra; q++) { const a = r() * 6.28, d = 0.12 + r() * 0.22; one(0.35 + r() * 0.5, 0.07 + r() * 0.08, Math.cos(a) * d, Math.sin(a) * d); }
      const g = mergeGeometries(parts.map(prep), false); if (up) g.rotateX(Math.PI); return g;
    };
    const colorize = (g, fn) => { const P = g.attributes.position, c = new Float32Array(P.count * 3), col = new THREE.Color(), v = V(0, 0, 0); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); fn(v, col); c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); };
    const hangGeos = [drip(11, false), drip(23, false), drip(37, false)], upGeos = [drip(5, true), drip(19, true)];
    const N = Math.round((mobile ? 90 : 210) * Math.max(0.6, D));
    const lists = [[], [], [], [], []];
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V(1, 1, 1), P = V(0, 0, 0);
    const roomsArr = Object.values(ROOMS);
    let tries = 0, count = 0, loose = 0;
    while (count < N && tries++ < N * 30) {
      const R = roomsArr[(rng() * roomsArr.length) | 0];
      const a = rng() * Math.PI * 2, rr = Math.sqrt(rng());
      const x = R.c[0] + Math.cos(a) * R.rx * rr, z = R.c[1] + Math.sin(a) * R.rz * rr;
      const fy = floorRaw(x, z); if (fy === null) continue;
      const hang = rng() < 0.7;
      let col, li;
      if (hang) {
        let y = fy + 2.2; while (y < fy + 30 && field(x, y, z) < 0) y += 0.2;
        if (y >= fy + 30 || y - fy < 3.4) continue;
        const L = 0.5 + Math.pow(rng(), 1.6) * Math.min(3.0, (y - fy) * 0.38), w = 0.75 + rng() * 0.6;
        P.set(x, y + 0.25, z); Q.setFromAxisAngle(V(0, 1, 0), rng() * 6); S.set(L * w, L, L * w);
        col = lightLevel(V(x, y - L * 0.6, z), V(0, -0.3, 0).normalize(), false).clone().multiplyScalar(0.95); li = (rng() * 3) | 0;
      } else {
        const wall = -field(x, fy + 0.8, z); if (wall > 1.4 || wall < 0.15) continue; // only close to the walls, out of the way
        if (caveFloor(x, z) !== null) continue;
        const L = 0.35 + Math.pow(rng(), 2) * 1.6;
        P.set(x, fy - 0.1, z); Q.setFromAxisAngle(V(0, 1, 0), rng() * 6); S.set(L * (0.9 + rng() * 0.5), L, L * (0.9 + rng() * 0.5));
        // FUN:move: something to stand on: a narrow footing on its blunt upper third
        if (L > 0.45) collision.addSolid?.({ x, z, r: Math.max(0.2, 0.22 * L * Math.min(S.x, S.z)), standR: Math.max(0.28, 0.3 * L), top: fy - 0.1 + L * 0.82, kind: 'stalagmite' });
        col = lightLevel(V(x, fy + 0.5, z)).clone(); li = 3 + ((rng() * 2) | 0);
      }
      M.compose(P, Q, S); lists[li].push([M.clone(), col]); count++;
    }
    [...hangGeos, ...upGeos].forEach((geo, gi) => {
      const L = lists[gi]; if (!L.length) return;
      const im = new THREE.InstancedMesh(geo, dripMat, L.length);
      L.forEach(([m, c], i) => { im.setMatrixAt(i, m); im.setColorAt(i, c); });
      im.frustumCulled = false; im.name = 'cavern-drips-' + gi; im.userData.collisionManaged = true; root.add(im);
    });
  }
  yield;
  // fallen rock and rubble along the feet of the walls (out of the way)
  {
    const geos = [0, 1, 2].map((q) => { const g = blobGeometry(1, { detail: 1, noise: 0.35, noiseScale: 1.3, seed: 40 + q, squash: [1, 0.55 + q * 0.12, 0.85] }); g.computeVertexNormals(); prep(g); const c = g.attributes.color.array; for (let i = 0; i < c.length; i += 3) { c[i] = 0.55; c[i + 1] = 0.46; c[i + 2] = 0.36; } return g; });
    const N = mobile ? 70 : 160, lists = [[], [], []], M = new THREE.Matrix4(), Q = new THREE.Quaternion();
    let tries = 0, count = 0, loose = 0;
    while (count < N && tries++ < N * 40) {
      const x = -22 + rng() * 47, z = -48 + rng() * 79;
      const fy = floorRaw(x, z, 0.8); if (fy === null) continue;
      const wall = -field(x, fy + 0.6, z); if (wall > 1.3 || wall < 0.0) continue;
      if (caveFloor(x, z) !== null && rng() < 0.85) continue;
      const sc = 0.12 + Math.pow(rng(), 2.2) * 0.7;
      M.compose(V(x, fy + sc * 0.15, z), Q.setFromEuler(new THREE.Euler(rng() * 0.6, rng() * 6, rng() * 0.6)), V(sc, sc, sc));
      if (loose < 3 && z > -19 && wall < 0.9 && sc > 0.19) {
        const m = new THREE.Mesh(geos[count % 3], dripMat);
        M.decompose(m.position, m.quaternion, m.scale);
        root.add(m);
        movableScenery(m, 'cavern-rubble-' + loose++, Math.max(.5, sc * 6), sc > .4 ? 24 : 0, { surface: 'stone', roll: 'round' });
        count++;
        continue;
      }
      if (sc > 0.22) collision.addSolid?.({ x, z, r: sc * 0.8, top: fy + sc * (0.15 + (0.55 + (count % 3) * 0.12) * 0.85), kind: 'rubble' }); // FUN:move: rocks to climb on
      lists[count % 3].push([M.clone(), lightLevel(V(x, fy + 0.4, z)).clone()]); count++;
    }
    lists.forEach((L, gi) => { const im = new THREE.InstancedMesh(geos[gi], dripMat, L.length); L.forEach(([m, c], i) => { im.setMatrixAt(i, m); im.setColorAt(i, c); }); im.frustumCulled = false; im.name = 'cavern-rubble-' + gi; im.userData.collisionManaged = true; root.add(im); });
  }
  // small warm lights: a little oil-lamp flame where each lamp's light comes from, and candles tucked in
  // niches up the walls, so the dark recedes in points of warm light
  {
    const ls = LAMPS.filter((l) => l.lantern);
    const dish = new THREE.CylinderGeometry(0.09, 0.05, 0.06, 9); dish.translate(0, 0.03, 0); prep(dish);
    { const c = dish.attributes.color.array; for (let i = 0; i < c.length; i += 3) { c[i] = 0.4; c[i + 1] = 0.26; c[i + 2] = 0.16; } }
    const im = new THREE.InstancedMesh(dish, basicI(), ls.length), M = new THREE.Matrix4();
    ls.forEach((l, i) => {
      const y = floorRaw(l.p[0], l.p[2], 0.6) ?? l.p[1] - 0.75;
      M.makeTranslation(l.p[0], y, l.p[2]); im.setMatrixAt(i, M); im.setColorAt(i, lightLevel(V(l.p[0], y + 0.3, l.p[2])).clone().multiplyScalar(0.6).addScalar(0.05));
      glowPts.push(l.p[0], y + 0.13, l.p[2]); glowCols.push(1.0, 0.48, 0.14); glowSize.push(0.32);
      glowPts.push(l.p[0], y + 0.11, l.p[2]); glowCols.push(1.0, 0.75, 0.4); glowSize.push(0.08);
    });
    im.frustumCulled = false; im.name = 'cavern-lamps'; root.add(im);
    const NC = mobile ? 40 : 80; let tries = 0, n = 0; const roomsArr = Object.values(ROOMS);
    while (n < NC && tries++ < NC * 30) {
      const R = roomsArr[(rng() * roomsArr.length) | 0], a = rng() * Math.PI * 2, y = R.f + 0.8 + rng() * 4.5;
      let x = R.c[0], z = R.c[1], d = 0; while (d < 20 && field(x, y, z) < 0) { d += 0.15; x = R.c[0] + Math.cos(a) * d; z = R.c[1] + Math.sin(a) * d; }
      if (d >= 20 || d < 2) continue;
      x -= Math.cos(a) * 0.25; z -= Math.sin(a) * 0.25;
      const k = 0.7 + rng() * 0.5; glowPts.push(x, y, z); glowCols.push(1.0 * k, 0.5 * k, 0.16 * k); glowSize.push(0.16 + rng() * 0.14); n++;
    }
  }
  // grass in the amphitheater's grooves
  {
    const blade = new THREE.BufferGeometry();
    const bp = [], bc = [];
    for (let b = 0; b < 5; b++) { const a = (b / 5) * Math.PI * 2 + 0.4, h = 0.12 + (b % 3) * 0.05, ox = Math.cos(a) * 0.03, oz = Math.sin(a) * 0.03, lx = Math.cos(a) * 0.08, lz = Math.sin(a) * 0.08;
      bp.push(ox - oz * 0.6, 0, oz + ox * 0.6, ox + oz * 0.6, 0, oz - ox * 0.6, lx, h, lz); bc.push(0.12, 0.2, 0.05, 0.12, 0.2, 0.05, 0.42, 0.55, 0.2); }
    blade.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); blade.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3)); blade.computeVertexNormals(); prep(blade);
    const N = mobile ? 160 : 360, im = new THREE.InstancedMesh(blade, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), N);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V(1, 1, 1), P = V(0, 0, 0);
    for (let i = 0; i < N; i++) {
      const k = (rng() * (AMPH.n + 1)) | 0, r = AMPH.r0 - k * AMPH.tier + 0.08 + rng() * 0.16, a = rng() * Math.PI * 2;
      const x = amphC[0] + Math.cos(a) * r, z = amphC[1] + Math.sin(a) * r, y = amphHeight(r - 0.3) + (k === 0 ? 0.012 : 0);
      P.set(x, y, z); Q.setFromAxisAngle(V(0, 1, 0), rng() * 6); S.setScalar(0.7 + rng() * 0.9); M.compose(P, Q, S); im.setMatrixAt(i, M);
      im.setColorAt(i, lightLevel(V(x, y + 0.3, z)).clone().multiplyScalar(1.6).addScalar(0.06));
    }
    im.frustumCulled = false; im.name = 'cavern-grass'; im.userData.collisionManaged = true; root.add(im);
  }
  yield;
  // glows: lanterns, a few mushrooms, the shaft's dust (one Points cloud, gently flickering)
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(glowPts, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(glowCols, 3));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(glowSize, 1));
    const spr = glowSprite(0xffffff, 1, 1).material.map;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uMap: { value: spr }, uTime: U.time, uScale: { value: innerHeight * 0.5 } },
      vertexShader: /* glsl */`attribute float aSize; attribute vec3 color; varying vec3 vC; uniform float uTime; uniform float uScale;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float f = 0.85 + 0.15 * sin(uTime * 7.0 + position.x * 13.0) * sin(uTime * 3.1 + position.z * 7.0);
          vC = color * f * exp(-0.03 * -mv.z); gl_PointSize = aSize * f * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */`uniform sampler2D uMap; varying vec3 vC; void main(){ float a = texture2D(uMap, gl_PointCoord).r; gl_FragColor = vec4(vC * a * 0.55, 1.0); }`,
    });
    const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.name = 'cavern-glows'; root.add(pts);
    updaters.push(() => { mat.uniforms.uScale.value = innerHeight * 0.5; });
  }
  // the water channel: a shallow strip of slow, faintly glowing water
  {
    const pts = chanCurve.getSpacedPoints(60), wpos = [], wuv = [], widx = [];
    pts.forEach((p, i) => { const t = pts[Math.min(pts.length - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
      for (const sd of [-1, 1]) { const x = p.x + t.z * sd * 0.3, z = p.z - t.x * sd * 0.3; wpos.push(x, chanY(x, z) + 0.035, z); wuv.push(sd * 0.5 + 0.5, i / 6); } });
    for (let i = 0; i < pts.length - 1; i++) { const a = i * 2; widx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(wuv, 2)); wg.setIndex(widx);
    const wm = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]), fog: true, side: THREE.DoubleSide,
      vertexShader: /* glsl */`varying vec2 vUv; #include <fog_pars_vertex>
        void main(){ vUv = uv; vec3 transformed = position; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition; #include <fog_vertex> }`.replace(/#include <(\w+)>/g, '\n#include <$1>\n'),
      fragmentShader: /* glsl */`varying vec2 vUv; uniform float uTime; #include <fog_pars_fragment>
        void main(){ float e = 1.0 - pow(abs(vUv.x - 0.5) * 2.0, 3.0);
          float r = 0.5 + 0.5 * sin(vUv.y * 9.0 - uTime * 1.6 + sin(vUv.x * 7.0 + uTime) * 0.8);
          vec3 c = mix(vec3(0.02, 0.025, 0.02), vec3(0.16, 0.13, 0.07), r * 0.6 + 0.2) * e; // dark water, amber glints
          gl_FragColor = vec4(c, 1.0); #include <fog_fragment> }`.replace(/#include <(\w+)>/g, '\n#include <$1>\n'),
    });
    const w = new THREE.Mesh(wg, wm); w.name = 'cavern-water'; root.add(w);
    updaters.push((dt, t) => { wm.uniforms.uTime.value = t; });
  }
  // shafts of light: down the shaft you fell through, and through two cracks in the hall's roof
  {
    const shafts = [
      lightShaft({ from: V(0.55, 14.5, 27.4), to: V(0.1, -0.2, 24.8), r0: 0.6, r1: 1.9, color: 0xd8e4ff, intensity: 0.14 }),
      lightShaft({ from: V(3.3, 14, 1.7), to: V(1.8, -0.6, 3.4), r0: 0.6, r1: 2.2, color: 0xffd8a0, intensity: 0.12 }),
      lightShaft({ from: V(-5.4, 13, 7.4), to: V(-4.4, -0.6, 6.4), r0: 0.45, r1: 1.8, color: 0xffd0a0, intensity: 0.1 }),
      lightShaft({ from: V(8.4, 13, -3.4), to: V(7.2, -0.6, -2.2), r0: 0.35, r1: 1.4, color: 0xffd8a8, intensity: 0.09 }),
      lightShaft({ from: V(-2, 12.5, -4.9), to: V(-1.2, -0.6, -3.6), r0: 0.3, r1: 1.2, color: 0xffd8a8, intensity: 0.08 }),
      lightShaft({ from: V(-14, 15, -11.4), to: V(-14, -1, -11), r0: 0.9, r1: 2.6, color: 0xffc890, intensity: 0.08 }),
    ];
    shafts.forEach((m) => root.add(m));
  }
  // the photo cube's and ceremony's floor rings (amber runes, brighten with the ceremony)
  {
    const T = getTextures();
    const runeMat = new THREE.MeshBasicMaterial({ map: T.runesAmber, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(0.4, 0.27, 0.15), fog: true });
    const ay = AMPH.rim - AMPH.n * AMPH.rise;
    const rr = new THREE.Mesh(conformRing({ cx: amphC[0], cz: amphC[1], r0: 1.15, r1: 1.55, height: () => ay, uRepeat: 2, segs: 64 }), runeMat); rr.renderOrder = 2; root.add(rr);
    updaters.push(() => { const k = 0.4 + U.ritual.value * 1.1 + U.heartbeat.value * 0.15; runeMat.color.setRGB(0.4 * k, 0.27 * k, 0.15 * k); });
  }

  // ------------------------------------------------------------ collision: stalagmites in reach
  const stats = { shellVerts: pos.length / 3, shellTris: idx.length / 3, floorTris: fidx.length / 3, tris: all.index.count / 3 };
  return {
    root, stats, field, lamps: LAMPS,
    update(dt, t) { for (const u of updaters) u(dt, t); },
    dispose() { root.traverse((o) => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach((m) => m.dispose()); }); root.parent?.remove(root); },
  };
}
