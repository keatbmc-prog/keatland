// Environmental contamination bleed-through around Understory Hub portals.
// Each linked realm visibly spills across the surrounding cavern floor and walls:
//   - Clockwild (NW rotunda alcove): alpine maple roots creeping from the arch onto the floor
//     and climbing the flanking rock walls, fractured granite, moss/lichen, dark-teal tarn seepage,
//     grass/fern blades, seasonal maple leaves & drifting pollen.
//   - Big Waters (SW rotunda alcove): dark waterlogged seepage wicking up the walls, pale mineral
//     water-line crust, overflowing rippling teal-amber sink water with golden skylight caustics,
//     smooth wet river stones, weathered walnut driftwood splinters & rising aqua/gold mist.
//   - Jungle / Leaf portal (hall-leaf pocket): damp humus, creeping knuckled vines & roots climbing
//     from the floor up the passage flanks, broadleaf jungle fronds & drifting emerald spores.
//   - Moss Log (Encounters): subtle damp mossy humus tint on the floor around its mouth.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { caveSDF, floorRaw, SPOTS } from './cavern/plan.js';
import { fbm3 } from '../core/noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function smoothstep(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

const _tmp = new THREE.Color();

/**
 * Baked vertex-color biome staining for cavern walls and floor (called from cavern/build.js).
 * Adds 0 draw calls and 0 textures while grounding each portal alcove in its realm's palette.
 */
export function portalBleedTint(p, n, out, isFloor = false) {
  const yFloor = -0.5;
  const h = p.y - yFloor;

  // 1. Clockwild (NW rotunda alcove): alpine moss, damp peat, pale granite lichen, warm autumn bounce
  {
    const dx = p.x - (-50.3), dz = p.z - 10.7;
    const d = Math.hypot(dx, dz);
    if (d < 8.4) {
      const n1 = fbm3(p.x * 0.42 + 1.3, p.y * 0.36, p.z * 0.42 - 0.7, 2) * 0.5 + 0.5;
      const n2 = fbm3(p.x * 0.95 - 4.1, p.y * 0.85, p.z * 0.95 + 2.2, 2) * 0.5 + 0.5;
      const radial = 1 - smoothstep(1.2, 8.2, d + (n1 - 0.5) * 1.8);
      if (radial > 0.001) {
        if (isFloor) {
          const peat = (1 - smoothstep(0.6, 3.8, d + (n2 - 0.5) * 0.9)) * 0.58;
          out.lerp(_tmp.setRGB(0.18, 0.14, 0.08), peat);
          const moss = radial * smoothstep(0.28, 0.74, n1 * 0.75 + n2 * 0.25) * 0.72;
          out.lerp(_tmp.setRGB(0.15, 0.26, 0.08), moss);
          const clover = radial * smoothstep(0.55, 0.88, n2) * 0.3;
          out.lerp(_tmp.setRGB(0.27, 0.34, 0.11), clover);
        } else {
          const wallH = 1 - smoothstep(0.4, 5.2 + n1 * 1.8, h);
          const moss = radial * wallH * smoothstep(0.32, 0.72, n1 * 0.65 + Math.max(0, n.y) * 0.55) * 0.68;
          out.lerp(_tmp.setRGB(0.16, 0.25, 0.09), moss);
          const lichen = radial * (1 - smoothstep(1.0, 6.2, h)) * smoothstep(0.6, 0.86, n2) * 0.36;
          out.lerp(_tmp.setRGB(0.42, 0.45, 0.35), lichen);
          const warm = radial * smoothstep(0.8, 3.8, h) * (1 - smoothstep(4.5, 7.8, h)) * 0.24;
          out.lerp(_tmp.setRGB(0.52, 0.38, 0.21), warm);
        }
      }
    }
  }

  // 2. Big Waters (SW rotunda alcove): dark wet seepage, mineral tide-line crust, cool aqua + golden sheen
  {
    const dx = p.x - (-50.3), dz = p.z - (-8.7);
    const d = Math.hypot(dx, dz);
    if (d < 8.4) {
      const n1 = fbm3(p.x * 0.48 - 2.7, p.y * 0.4, p.z * 0.48 + 3.1, 2) * 0.5 + 0.5;
      const n2 = fbm3(p.x * 1.1 + 5.2, p.y * 0.9, p.z * 1.1 - 1.4, 2) * 0.5 + 0.5;
      const radial = 1 - smoothstep(1.0, 8.2, d + (n1 - 0.5) * 1.7);
      if (radial > 0.001) {
        if (isFloor) {
          const wet = radial * smoothstep(0.18, 0.72, n1 + 0.28) * 0.78;
          out.lerp(_tmp.setRGB(0.07, 0.13, 0.16), wet);
          const rim = smoothstep(2.4, 4.2, d) * (1 - smoothstep(4.2, 6.2, d)) * smoothstep(0.45, 0.8, n2) * 0.36;
          out.lerp(_tmp.setRGB(0.45, 0.54, 0.56), rim);
        } else {
          const wickH = 1.7 + (n1 - 0.5) * 0.95;
          const wet = radial * (1 - smoothstep(wickH - 0.45, wickH + 0.35, h)) * 0.74;
          out.lerp(_tmp.setRGB(0.08, 0.16, 0.2), wet);
          const band = Math.exp(-Math.pow((h - wickH) / 0.38, 2)) * radial * (0.45 + 0.55 * n2) * 0.48;
          out.lerp(_tmp.setRGB(0.55, 0.65, 0.67), band);
          const aqua = radial * smoothstep(0.6, 2.8, h) * (1 - smoothstep(4.8, 8.0, h)) * 0.36;
          out.lerp(_tmp.setRGB(0.24, 0.42, 0.48), aqua);
        }
      }
    }
  }

  // 3. Jungle / Leaf portal (hall-leaf pocket): deep damp humus, creeping emerald moss, faint mint flecks
  {
    const dx = p.x - 13.8, dz = p.z - (-11.4);
    const d = Math.hypot(dx, dz);
    if (d < 8.6) {
      const n1 = fbm3(p.x * 0.45 + 6.1, p.y * 0.35, p.z * 0.45 + 2.4, 2) * 0.5 + 0.5;
      const n2 = fbm3(p.x * 1.15, p.y * 1.15, p.z * 1.15, 2) * 0.5 + 0.5;
      const radial = 1 - smoothstep(1.2, 8.4, d + (n1 - 0.5) * 1.6);
      if (radial > 0.001) {
        if (isFloor) {
          out.lerp(_tmp.setRGB(0.11, 0.13, 0.07), radial * 0.52);
          const moss = radial * smoothstep(0.3, 0.75, n1) * 0.65;
          out.lerp(_tmp.setRGB(0.11, 0.25, 0.1), moss);
        } else {
          const wallH = 1 - smoothstep(0.5, 5.8 + n1 * 1.5, h);
          const moss = radial * wallH * smoothstep(0.28, 0.72, n1) * 0.68;
          out.lerp(_tmp.setRGB(0.1, 0.24, 0.11), moss);
          const bio = (1 - smoothstep(0.8, 4.6, d)) * wallH * smoothstep(0.68, 0.9, n2) * 0.32;
          out.lerp(_tmp.setRGB(0.18, 0.52, 0.34), bio);
        }
      }
    }
  }

  // 4. Moss Log (Encounters): subtle damp mossy humus around the log mouth
  if (isFloor) {
    const dLog = Math.hypot(p.x - SPOTS.log.x, p.z - SPOTS.log.z);
    if (dLog < 4.2) {
      const k = (1 - smoothstep(0.8, 4.2, dLog)) * 0.45;
      out.lerp(_tmp.setRGB(0.15, 0.21, 0.09), k);
    }
  }
}

// ---------------------------------------------------------------- geometry helpers

const _c = new THREE.Color();

function paint(geo, color, { jitter = 0.1, bark = 0, seed = 1, mossTop = 0, mossColor = 0x395820 } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal'].includes(name)) g.deleteAttribute(name);
  const p = g.attributes.position, n = g.attributes.normal;
  const col = new Float32Array(p.count * 3);
  const base = new THREE.Color(color);
  const mCol = new THREE.Color(mossColor);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ny = n ? n.getY(i) : 0.5;
    _c.copy(base);
    const nv = fbm3(x * 2.4 + seed, y * 2.4, z * 2.4 - seed, 2) * 0.5 + 0.5;
    let k = 1 + (nv - 0.5) * jitter * 2;
    if (bark > 0) {
      const ridge = Math.sin(x * 16 + z * 16 + nv * 4.5 + y * 5.0);
      k *= 1 + ridge * 0.15 * bark;
    }
    if (mossTop > 0 && ny > 0.25) {
      const mt = smoothstep(0.25, 0.82, ny) * smoothstep(0.28, 0.72, nv) * mossTop;
      _c.lerp(mCol, mt);
    }
    col[i * 3] = Math.min(1, Math.max(0, _c.r * k));
    col[i * 3 + 1] = Math.min(1, Math.max(0, _c.g * k));
    col[i * 3 + 2] = Math.min(1, Math.max(0, _c.b * k));
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function rootTube(points, r0, r1, { tubular = 28, radial = 7, lump = 0.18, seed = 1, keepAirClearance = 0 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.5);
  // If climbing a rock wall, project dense center samples out of rock so the tube never dips behind the surface-nets mesh
  let finalCurve = curve;
  if (keepAirClearance > 0) {
    const dense = [];
    const N = 16;
    for (let i = 0; i <= N; i++) {
      const p = curve.getPointAt(i / N);
      const sd = caveSDF(p.x, p.y, p.z);
      if (sd > -keepAirClearance) {
        const n = sdfNormal(p.x, p.y, p.z);
        p.addScaledVector(n, sd + keepAirClearance);
      }
      dense.push(p);
    }
    finalCurve = new THREE.CatmullRomCurve3(dense, false, 'catmullrom', 0.5);
  }
  const geo = new THREE.TubeGeometry(finalCurve, tubular, 1, radial, false);
  const p = geo.attributes.position;
  const c = V(0, 0, 0), v = V(0, 0, 0);
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    finalCurve.getPointAt(t, c);
    const taper = THREE.MathUtils.lerp(r0, r1, Math.pow(t, 0.85));
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      v.fromBufferAttribute(p, idx).sub(c);
      const a = (j / radial) * Math.PI * 2;
      const n = fbm3(c.x * 2.2 + seed, c.y * 2.2 + t * 3.0, c.z * 2.2, 2);
      const rad = taper * (1 + n * lump + Math.sin(a * 3 + t * 9 + seed) * 0.08);
      v.multiplyScalar(Math.max(0.004, rad)).add(c);
      p.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/** Smooth organic river-worn stone (indexed SphereGeometry -> smooth vertex normals) or faceted granite. */
function sculptStone(pos, rx, ry, rz, { smooth = false, rough = 0.22, flat = 0.38, seed = 1, yaw = 0 } = {}) {
  const geo = smooth ? new THREE.SphereGeometry(1, 14, 10) : new THREE.IcosahedronGeometry(1, 2);
  const p = geo.attributes.position;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
  const v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = fbm3(v.x * 2.0 + seed, v.y * 2.0 - seed * 0.5, v.z * 2.0 + seed * 0.3, 2);
    const s = 1 + n * rough;
    v.set(v.x * rx * s, v.y * ry * s, v.z * rz * s);
    if (v.y < 0) v.y *= (1 - flat * 0.5);
    v.applyQuaternion(q).add(pos);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function sdfNormal(x, y, z) {
  const e = 0.14;
  const gx = caveSDF(x + e, y, z) - caveSDF(x - e, y, z);
  const gy = caveSDF(x, y + e, z) - caveSDF(x, y - e, z);
  const gz = caveSDF(x, y, z + e) - caveSDF(x, y, z - e);
  const l = Math.hypot(gx, gy, gz) || 1;
  return V(-gx / l, -gy / l, -gz / l);
}

/** March from an air point along dir until caveSDF crosses 0 (exact cavern shell wall). */
function snapWall(ox, oy, oz, dx, dy, dz, maxDist = 7.5) {
  const len = Math.hypot(dx, dy, dz) || 1;
  const ux = dx / len, uy = dy / len, uz = dz / len;
  let prevT = 0;
  if (caveSDF(ox, oy, oz) >= 0) return null;
  for (let t = 0.25; t <= maxDist; t += 0.25) {
    if (caveSDF(ox + ux * t, oy + uy * t, oz + uz * t) >= 0) {
      let lo = prevT, hi = t;
      for (let it = 0; it < 7; it++) {
        const mid = (lo + hi) * 0.5;
        if (caveSDF(ox + ux * mid, oy + uy * mid, oz + uz * mid) >= 0) hi = mid;
        else lo = mid;
      }
      const hitT = (lo + hi) * 0.5;
      const hx = ox + ux * hitT, hy = oy + uy * hitT, hz = oz + uz * hitT;
      return { p: V(hx, hy, hz), n: sdfNormal(hx, hy, hz), dist: hitT };
    }
    prevT = t;
  }
  return null;
}

/** Build a floor-conforming organic seepage puddle mesh that never floats or pokes through walls. */
function buildSeepageGeo({ cx, cz, rx, rz, yaw, floorAt, seed = 1, rings = 9, segs = 40, lift = 0.025 }) {
  const cY = Math.cos(yaw), sY = Math.sin(yaw);
  const pos = [], uvs = [], idx = [];
  const cy = floorAt(cx, cz);
  pos.push(cx, cy + lift, cz);
  uvs.push(0, 0);

  const maxR = new Float32Array(segs);
  for (let j = 0; j < segs; j++) {
    const th = (j / segs) * Math.PI * 2;
    const lobe = 1
      + 0.22 * Math.sin(th * 2 + seed * 1.7)
      + 0.14 * Math.cos(th * 3 - seed * 2.3)
      + 0.08 * Math.sin(th * 5 + seed * 0.9);
    const lx = Math.cos(th) * rx * lobe;
    const lz = Math.sin(th) * rz * lobe;
    const wx = lx * cY + lz * sY;
    const wz = -lx * sY + lz * cY;
    let frac = 1.0;
    for (let s = 0.2; s <= 1.0; s += 0.1) {
      const px = cx + wx * s, pz = cz + wz * s;
      const py = floorAt(px, pz);
      if (caveSDF(px, py + 0.35, pz) > -0.15) { frac = Math.max(0.18, s - 0.06); break; }
    }
    maxR[j] = frac;
  }
  const smR = new Float32Array(segs);
  for (let j = 0; j < segs; j++) {
    const a = maxR[(j - 1 + segs) % segs], b = maxR[j], c = maxR[(j + 1) % segs];
    smR[j] = a * 0.25 + b * 0.5 + c * 0.25;
  }

  for (let r = 1; r <= rings; r++) {
    const u = r / rings;
    for (let j = 0; j < segs; j++) {
      const th = (j / segs) * Math.PI * 2;
      const lobe = 1
        + 0.22 * Math.sin(th * 2 + seed * 1.7)
        + 0.14 * Math.cos(th * 3 - seed * 2.3)
        + 0.08 * Math.sin(th * 5 + seed * 0.9);
      const scale = u * smR[j];
      const lx = Math.cos(th) * rx * lobe * scale;
      const lz = Math.sin(th) * rz * lobe * scale;
      const wx = cx + lx * cY + lz * sY;
      const wz = cz - lx * sY + lz * cY;
      const fy = floorAt(wx, wz);
      const yOff = lift * (1 - 0.55 * u * u);
      pos.push(wx, fy + yOff, wz);
      uvs.push(u, th / (Math.PI * 2));
    }
  }

  for (let j = 0; j < segs; j++) {
    const j2 = (j + 1) % segs;
    idx.push(0, 1 + j2, 1 + j);
  }
  for (let r = 1; r < rings; r++) {
    const row0 = 1 + (r - 1) * segs;
    const row1 = 1 + r * segs;
    for (let j = 0; j < segs; j++) {
      const j2 = (j + 1) % segs;
      idx.push(row0 + j, row0 + j2, row1 + j2);
      idx.push(row0 + j, row1 + j2, row1 + j);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Sculpted curved organic grass/fern frond blade. */
function makeFrondGeo() {
  const pos = [], idx = [];
  const segs = 5;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const w = 0.095 * Math.sin(Math.pow(t, 0.72) * Math.PI) * (1 - 0.15 * t) + 0.008 * (1 - t);
    const y = t * 0.42 - t * t * 0.08;
    const z = t * t * 0.24;
    const midLift = 0.018 * Math.sin(t * Math.PI);
    pos.push(-w, y, z);
    pos.push(0, y + midLift, z - 0.01);
    pos.push(w, y, z);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 3, b = a + 3;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
    idx.push(a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Sculpted lobed maple leaf geometry. */
function makeLeafGeo() {
  const pts = [
    [0, 0, 0],
    [-0.045, 0.006, 0.02], [-0.075, 0.014, 0.055], [-0.032, 0.009, 0.068],
    [-0.048, 0.016, 0.11], [0, 0.012, 0.145], [0.048, 0.016, 0.11],
    [0.032, 0.009, 0.068], [0.075, 0.014, 0.055], [0.045, 0.006, 0.02],
  ];
  const pos = [0, 0.005, 0.058];
  for (const [x, y, z] of pts) pos.push(x, y, z);
  const idx = [];
  for (let i = 1; i < pts.length; i++) idx.push(0, i, i + 1);
  idx.push(0, pts.length, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function makePortalBasis(spot) {
  const cx = spot.x, cz = spot.z;
  const facing = Math.atan2(spot.toward[0] - cx, spot.toward[1] - cz);
  const front = V(Math.sin(facing), 0, Math.cos(facing));
  const right = V(Math.cos(facing), 0, -Math.sin(facing));
  return { cx, cz, facing, front, right };
}

const CW_WATER_VERT = "varying vec2 vUv; varying vec3 vWorld;\nvoid main() {\n  vUv = uv;\n  vec4 wp = modelMatrix * vec4(position, 1.0);\n  vWorld = wp.xyz;\n  gl_Position = projectionMatrix * viewMatrix * wp;\n}";
const CW_WATER_FRAG = "varying vec2 vUv; varying vec3 vWorld;\nuniform float uTime;\nvoid main() {\n  float r = vUv.x;\n  float ang = vUv.y * 6.283185;\n  float t = uTime * 0.65;\n  float rip = sin(r * 18.0 - t * 2.1 + sin(ang * 3.0) * 0.9) * 0.5 + 0.5;\n  float rip2 = sin(vWorld.x * 5.0 + vWorld.z * 4.4 - t * 1.4) * 0.5 + 0.5;\n  float caust = pow(rip * 0.55 + rip2 * 0.45, 2.4);\n  vec3 deep = vec3(0.015, 0.055, 0.075);\n  vec3 mid  = vec3(0.045, 0.145, 0.175);\n  vec3 glint = vec3(0.32, 0.50, 0.56);\n  vec3 col = mix(deep, mid, (1.0 - r * 0.65) * 0.7 + caust * 0.3);\n  col += glint * pow(caust, 2.8) * 0.42 * (1.0 - r * 0.55);\n  float edge = 1.0 - smoothstep(0.66, 1.0, r);\n  float wetRim = smoothstep(0.58, 0.86, r) * (1.0 - smoothstep(0.86, 1.0, r));\n  col = mix(col, vec3(0.03, 0.055, 0.035), wetRim * 0.55);\n  gl_FragColor = vec4(col, edge * 0.86);\n}";
const BW_WATER_FRAG = "varying vec2 vUv; varying vec3 vWorld;\nuniform float uTime;\nvoid main() {\n  float r = vUv.x;\n  float ang = vUv.y * 6.283185;\n  float t = uTime * 0.85;\n  float w1 = sin(r * 24.0 - t * 2.5 + sin(ang * 2.0) * 0.6) * 0.5 + 0.5;\n  float w2 = sin(vWorld.x * 5.4 - vWorld.z * 5.0 + t * 1.7) * 0.5 + 0.5;\n  float w3 = sin(vWorld.x * 3.3 + vWorld.z * 6.6 - t * 1.2) * 0.5 + 0.5;\n  float caust = pow(w2 * w3, 1.55);\n  vec3 deep = vec3(0.015, 0.06, 0.08);\n  vec3 teal = vec3(0.055, 0.175, 0.21);\n  vec3 gold = vec3(0.68, 0.52, 0.28);\n  vec3 col = mix(deep, teal, (1.0 - r * 0.55) * 0.68 + caust * 0.36);\n  col += gold * pow(caust, 2.2) * 0.42 * (1.0 - r * 0.45);\n  col += vec3(0.38, 0.56, 0.62) * pow(w1, 4.5) * 0.24 * (1.0 - r * 0.5);\n  float foamNoise = sin(ang * 11.0 + vWorld.x * 3.4) * 0.5 + 0.5;\n  float foam = smoothstep(0.76, 0.89, r) * (1.0 - smoothstep(0.91, 1.0, r)) * (0.4 + 0.6 * foamNoise);\n  col = mix(col, vec3(0.34, 0.44, 0.46), foam * 0.48);\n  float edge = 1.0 - smoothstep(0.74, 1.0, r);\n  gl_FragColor = vec4(col, clamp(edge * 0.88 + foam * 0.2, 0.0, 0.92));\n}";
const MOTE_VERT = "attribute vec3 color; attribute float aPhase; attribute float aSize;\nuniform float uTime;\nvarying vec3 vCol; varying float vAlpha;\nvoid main() {\n  vec3 p = position;\n  float t = uTime * 0.45 + aPhase;\n  p.x += sin(t * 1.1 + aPhase) * 0.22;\n  p.z += cos(t * 0.9 - aPhase) * 0.22;\n  p.y += sin(t * 0.75 + aPhase * 1.7) * 0.18;\n  vec4 mv = modelViewMatrix * vec4(p, 1.0);\n  gl_Position = projectionMatrix * mv;\n  gl_PointSize = clamp((aSize * 260.0) / max(1.0, -mv.z), 1.5, 10.0);\n  vCol = color;\n  vAlpha = 0.32 + 0.32 * sin(t * 1.6 + aPhase);\n}";
const MOTE_FRAG = "varying vec3 vCol; varying float vAlpha;\nvoid main() {\n  vec2 d = gl_PointCoord - 0.5;\n  float r = dot(d, d) * 4.0;\n  if (r > 1.0) discard;\n  float glow = pow(1.0 - r, 2.2);\n  gl_FragColor = vec4(vCol * glow * vAlpha * 0.75, glow * vAlpha);\n}";

export function buildPortalBleed({ parent, ground, time, detail = 1 }) {
  const root = new THREE.Group();
  root.name = 'portal-bleed';
  parent.add(root);

  const floorAt = (x, z) => {
    const h = floorRaw(x, z, 0.9);
    if (h !== null) return h;
    const g = ground ? ground(x, z) : null;
    return g !== null && g !== undefined ? g : -0.5;
  };

  const mattePieces = [];
  const wetPieces = [];
  const frondInstances = [];
  const leafInstances = [];
  const motePos = [];
  const moteCol = [];
  const motePhase = [];
  const moteSize = [];

  const pushFrond = (x, y, z, yaw, tilt, sx, sy, sz, hex) => {
    const m = new THREE.Matrix4().compose(
      V(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, 0, 'YXZ')),
      V(sx, sy, sz),
    );
    frondInstances.push({ m, c: new THREE.Color(hex) });
  };
  const pushLeaf = (x, y, z, yaw, tiltX, tiltZ, sc, hex) => {
    const m = new THREE.Matrix4().compose(
      V(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, yaw, tiltZ, 'YXZ')),
      V(sc, sc, sc),
    );
    leafInstances.push({ m, c: new THREE.Color(hex) });
  };

  // =========================================================================
  // 1. CLOCKWILD PORTAL BLEED (NW rotunda alcove)
  // =========================================================================
  {
    const R = rng(4091);
    const B = makePortalBasis(SPOTS.clockwild);
    const alcC = V(-50.0, 0.4, 10.5);

    // 1a. Sculpted floor roots radiating outward from the portal's maple feet (clear of center walkway)
    const floorRootSpecs = [
      { s0: -1.15, a0: 0.15, s1: -2.6, a1: 1.5, s2: -3.2, a2: 3.1, r0: 0.11, r1: 0.022 },
      { s0: -1.05, a0: 0.35, s1: -1.9, a1: 1.9, s2: -2.3, a2: 3.8, r0: 0.095, r1: 0.018 },
      { s0: -1.25, a0: -0.1, s1: -2.9, a1: 0.6, s2: -3.9, a2: 1.9, r0: 0.085, r1: 0.02 },
      { s0: -0.95, a0: 0.5, s1: -1.45, a1: 1.55, s2: -1.65, a2: 2.75, r0: 0.07, r1: 0.016 },
      { s0: 1.15, a0: 0.15, s1: 2.55, a1: 1.45, s2: 3.15, a2: 3.2, r0: 0.11, r1: 0.022 },
      { s0: 1.05, a0: 0.35, s1: 1.85, a1: 1.95, s2: 2.25, a2: 3.9, r0: 0.09, r1: 0.018 },
      { s0: 1.25, a0: -0.15, s1: 2.85, a1: 0.55, s2: 3.8, a2: 1.8, r0: 0.085, r1: 0.02 },
      { s0: 0.95, a0: 0.55, s1: 1.45, a1: 1.65, s2: 1.6, a2: 2.85, r0: 0.07, r1: 0.016 },
    ];
    for (let k = 0; k < floorRootSpecs.length; k++) {
      const sp = floorRootSpecs[k];
      const pts = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6, u = 1 - t;
        const side = u * u * sp.s0 + 2 * u * t * sp.s1 + t * t * sp.s2 + Math.sin(t * 7 + k * 2.1) * 0.14 * t;
        const along = u * u * sp.a0 + 2 * u * t * sp.a1 + t * t * sp.a2 + Math.cos(t * 6 + k) * 0.1 * t;
        const wx = B.cx + B.right.x * side + B.front.x * along;
        const wz = B.cz + B.right.z * side + B.front.z * along;
        const fy = floorAt(wx, wz);
        const rad = THREE.MathUtils.lerp(sp.r0, sp.r1, t);
        const archBump = Math.sin(t * Math.PI * 2.3 + k) * 0.04 * (1 - t);
        pts.push(V(wx, fy + rad * 0.35 + Math.max(0, archBump), wz));
      }
      const g = rootTube(pts, sp.r0, sp.r1, { tubular: 20, radial: 6, lump: 0.22, seed: 10 + k * 7 });
      mattePieces.push(paint(g, k % 2 ? 0x5c3e2a : 0x6f4b32, { bark: 0.9, jitter: 0.12, seed: 10 + k, mossTop: 0.55, mossColor: 0x35501d }));
    }

    // 1b. Grounded wall-climbing maple roots: every root starts anchored at the floor/portal base and climbs
    // continuously up the alcove rock wall with positive air clearance so it never breaks into floating segments.
    const wallRootSpecs = [
      { footSide: -1.1, ang0: -0.42, ang1: -1.05, h1: 3.1, r0: 0.11, r1: 0.022 },
      { footSide: -1.25, ang0: -0.68, ang1: -1.45, h1: 2.7, r0: 0.095, r1: 0.02 },
      { footSide: -1.4, ang0: -1.0, ang1: -1.75, h1: 2.2, r0: 0.085, r1: 0.018 },
      { footSide: 1.1, ang0: 0.42, ang1: 1.05, h1: 3.1, r0: 0.11, r1: 0.022 },
      { footSide: 1.25, ang0: 0.68, ang1: 1.45, h1: 2.7, r0: 0.095, r1: 0.02 },
      { footSide: 1.4, ang0: 1.0, ang1: 1.75, h1: 2.2, r0: 0.085, r1: 0.018 },
    ];
    for (let k = 0; k < wallRootSpecs.length; k++) {
      const sp = wallRootSpecs[k];
      // Start anchored right at the floor beside the portal foot
      const fx0 = B.cx + B.right.x * sp.footSide - B.front.x * 0.15;
      const fz0 = B.cz + B.right.z * sp.footSide - B.front.z * 0.15;
      const pts = [V(fx0, floorAt(fx0, fz0) - 0.04, fz0)];
      for (let i = 1; i <= 9; i++) {
        const t = i / 9;
        const ang = THREE.MathUtils.lerp(sp.ang0, sp.ang1, t) + Math.sin(t * 5.0 + k * 1.7) * 0.09;
        const h = Math.pow(t, 1.15) * sp.h1;
        const dx = -B.front.x * Math.cos(ang) + B.right.x * Math.sin(ang);
        const dz = -B.front.z * Math.cos(ang) + B.right.z * Math.sin(ang);
        const hit = snapWall(alcC.x, -0.5 + Math.max(0.18, h), alcC.z, dx, 0, dz, 7.2);
        if (hit) {
          const rad = THREE.MathUtils.lerp(sp.r0, sp.r1, t);
          pts.push(hit.p.clone().addScaledVector(hit.n, 0.15 + rad * 0.45));
        }
      }
      if (pts.length >= 5) {
        const g = rootTube(pts, sp.r0, sp.r1, { tubular: 26, radial: 6, lump: 0.2, seed: 80 + k * 11, keepAirClearance: 0.16 });
        mattePieces.push(paint(g, k % 2 ? 0x563926 : 0x69462f, { bark: 0.9, jitter: 0.12, seed: 80 + k, mossTop: 0.65, mossColor: 0x3a591f }));
      }
    }

    // 1c. Fractured alpine granite stones & mossy boulders flanking the roots & tarn rim
    const graniteSpecs = [
      [-1.75, 1.05, 0.42, 0.28, 0.36], [-2.55, 1.85, 0.36, 0.22, 0.31], [-2.95, 2.75, 0.48, 0.3, 0.38],
      [-1.45, 2.25, 0.24, 0.15, 0.22], [-3.4, 1.1, 0.44, 0.32, 0.36], [-2.1, 3.6, 0.32, 0.19, 0.28],
      [1.75, 1.05, 0.4, 0.26, 0.34], [2.5, 1.9, 0.38, 0.24, 0.32], [2.95, 2.8, 0.46, 0.29, 0.36],
      [1.45, 2.3, 0.25, 0.15, 0.22], [3.35, 1.15, 0.42, 0.3, 0.34], [2.15, 3.55, 0.3, 0.18, 0.26],
      [-1.95, 0.35, 0.35, 0.24, 0.3], [1.95, 0.35, 0.36, 0.25, 0.3],
    ];
    for (let k = 0; k < graniteSpecs.length; k++) {
      const [side, along, rx, ry, rz] = graniteSpecs[k];
      const wx = B.cx + B.right.x * side + B.front.x * along;
      const wz = B.cz + B.right.z * side + B.front.z * along;
      const fy = floorAt(wx, wz);
      const g = sculptStone(V(wx, fy + ry * 0.38, wz), rx, ry, rz, { smooth: false, rough: 0.26, flat: 0.45, seed: 200 + k * 5, yaw: R() * 6.28 });
      mattePieces.push(paint(g, k % 3 === 0 ? 0x8b8c87 : 0x9fa09b, { jitter: 0.1, seed: 200 + k, mossTop: 0.62, mossColor: 0x3b5920 }));
    }

    // 1d. Alpine tarn seepage puddle
    const cwPuddleGeo = buildSeepageGeo({
      cx: B.cx + B.front.x * 1.95, cz: B.cz + B.front.z * 1.95,
      rx: 1.65, rz: 1.35, yaw: B.facing, floorAt, seed: 3.1, rings: 8, segs: 36, lift: 0.025,
    });
    const cwWaterMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uTime: time },
      vertexShader: CW_WATER_VERT,
      fragmentShader: CW_WATER_FRAG,
    });
    const cwPuddle = new THREE.Mesh(cwPuddleGeo, cwWaterMat);
    cwPuddle.renderOrder = 2;
    cwPuddle.name = 'clockwild-tarn-seepage';
    root.add(cwPuddle);

    // 1e. Sculpted grass/fern blades & seasonal maple leaves
    const nCWFronds = Math.round(92 * Math.max(0.55, detail));
    const cwGrassCols = [0x3b6023, 0x4b7429, 0x2f4f1d, 0x5c7c2e, 0x6b7c32];
    for (let i = 0; i < nCWFronds; i++) {
      const sideSign = i % 2 === 0 ? -1 : 1;
      const along = 0.2 + R() * 4.4;
      const minSide = along > 1.1 ? 1.15 : 0.95;
      const side = sideSign * (minSide + R() * 2.5);
      const wx = B.cx + B.right.x * side + B.front.x * along;
      const wz = B.cz + B.right.z * side + B.front.z * along;
      const fy = floorAt(wx, wz);
      if (caveSDF(wx, fy + 0.35, wz) > -0.1) continue;
      const sc = 0.65 + R() * 0.95;
      pushFrond(wx, fy - 0.01, wz, R() * 6.28, 0.08 + R() * 0.36, sc * 0.75, sc * (0.85 + R() * 0.5), sc, cwGrassCols[(R() * cwGrassCols.length) | 0]);
    }

    const nCWLeaves = Math.round(105 * Math.max(0.55, detail));
    const mapleCols = [0xc95a2b, 0xd88b32, 0x8d3a24, 0x567d2e, 0x769838, 0xd99aa8];
    for (let i = 0; i < nCWLeaves; i++) {
      const along = 0.4 + R() * 4.8;
      const side = (R() - 0.5) * 6.2;
      const wx = B.cx + B.right.x * side + B.front.x * along;
      const wz = B.cz + B.right.z * side + B.front.z * along;
      const fy = floorAt(wx, wz);
      if (caveSDF(wx, fy + 0.3, wz) > -0.12) continue;
      const sc = 0.85 + R() * 0.85;
      pushLeaf(wx, fy + 0.022, wz, R() * 6.28, (R() - 0.5) * 0.2, (R() - 0.5) * 0.2, sc, mapleCols[(R() * mapleCols.length) | 0]);
    }

    const nCWMotes = Math.round(44 * Math.max(0.6, detail));
    const cwMoteCols = [new THREE.Color(0xf4d28a), new THREE.Color(0xf3b7c2), new THREE.Color(0xbce08c)];
    for (let i = 0; i < nCWMotes; i++) {
      const along = 0.4 + R() * 4.6;
      const side = (R() - 0.5) * 5.2;
      const wx = B.cx + B.right.x * side + B.front.x * along;
      const wz = B.cz + B.right.z * side + B.front.z * along;
      const fy = floorAt(wx, wz);
      motePos.push(wx, fy + 0.35 + R() * 2.8, wz);
      const mc = cwMoteCols[(R() * cwMoteCols.length) | 0];
      moteCol.push(mc.r, mc.g, mc.b);
      motePhase.push(R() * 6.28);
      moteSize.push(0.055 + R() * 0.045);
    }
  }

  // =========================================================================
  // 2. BIG WATERS PORTAL BLEED (SW rotunda alcove)
  // =========================================================================
  {
    const R = rng(7123);
    const B = makePortalBasis(SPOTS.bigWaters);

    // 2a. Main overflowing seepage pool + two smaller side puddles hugging floorAt
    const bwMainGeo = buildSeepageGeo({
      cx: B.cx + B.front.x * 2.15, cz: B.cz + B.front.z * 2.15,
      rx: 2.15, rz: 1.75, yaw: B.facing + 0.12, floorAt, seed: 8.4, rings: 9, segs: 42, lift: 0.026,
    });
    const bwSideL = buildSeepageGeo({
      cx: B.cx + B.front.x * 1.15 - B.right.x * 1.9, cz: B.cz + B.front.z * 1.15 - B.right.z * 1.9,
      rx: 1.05, rz: 0.85, yaw: B.facing - 0.5, floorAt, seed: 12.1, rings: 6, segs: 28, lift: 0.022,
    });
    const bwSideR = buildSeepageGeo({
      cx: B.cx + B.front.x * 1.25 + B.right.x * 1.95, cz: B.cz + B.front.z * 1.25 + B.right.z * 1.95,
      rx: 1.0, rz: 0.82, yaw: B.facing + 0.6, floorAt, seed: 16.7, rings: 6, segs: 28, lift: 0.022,
    });
    const bwPuddleMerged = mergeGeometries([bwMainGeo, bwSideL, bwSideR], false);
    bwMainGeo.dispose(); bwSideL.dispose(); bwSideR.dispose();

    const bwWaterMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uTime: time },
      vertexShader: CW_WATER_VERT,
      fragmentShader: BW_WATER_FRAG,
    });
    const bwPuddle = new THREE.Mesh(bwPuddleMerged, bwWaterMat);
    bwPuddle.renderOrder = 2;
    bwPuddle.name = 'bigwaters-seepage';
    root.add(bwPuddle);

    // 2b. Smooth wet river-worn dark basalt stones (smooth indexed sphere normals, glossy wet material)
    const bwStoneSpecs = [
      [-1.55, 0.95, 0.36, 0.19, 0.29], [-2.35, 1.75, 0.42, 0.22, 0.34], [-2.75, 2.65, 0.32, 0.17, 0.27],
      [-1.75, 2.85, 0.25, 0.13, 0.21], [-3.15, 0.85, 0.45, 0.26, 0.36], [-2.25, 3.6, 0.28, 0.14, 0.23],
      [-1.25, 1.55, 0.19, 0.1, 0.16], [-2.95, 1.9, 0.22, 0.12, 0.19],
      [1.55, 0.95, 0.35, 0.18, 0.28], [2.4, 1.8, 0.4, 0.21, 0.33], [2.8, 2.7, 0.34, 0.18, 0.28],
      [1.8, 2.9, 0.24, 0.12, 0.2], [3.2, 0.9, 0.44, 0.25, 0.35], [2.3, 3.55, 0.27, 0.14, 0.22],
      [1.3, 1.6, 0.18, 0.1, 0.15], [2.95, 1.95, 0.23, 0.12, 0.18],
      [-1.85, 0.2, 0.33, 0.19, 0.28], [1.85, 0.2, 0.34, 0.2, 0.29],
    ];
    for (let k = 0; k < bwStoneSpecs.length; k++) {
      const [side, along, rx, ry, rz] = bwStoneSpecs[k];
      const wx = B.cx + B.right.x * side + B.front.x * along;
      const wz = B.cz + B.right.z * side + B.front.z * along;
      const fy = floorAt(wx, wz);
      const g = sculptStone(V(wx, fy + ry * 0.34, wz), rx, ry, rz, { smooth: true, rough: 0.12, flat: 0.52, seed: 300 + k * 7, yaw: R() * 6.28 });
      wetPieces.push(paint(g, k % 3 === 0 ? 0x26353a : 0x1e2a2e, { jitter: 0.08, seed: 300 + k, mossTop: 0.22, mossColor: 0x5c7578 }));
    }

    // 2c. Weathered water-worn walnut driftwood splinters half-submerged at puddle edges (echoing the RV frame)
    const driftSpecs = [
      [-1.35, 2.1, -1.95, 2.55, 0.045, 0.02],
      [1.45, 1.95, 2.15, 2.45, 0.042, 0.018],
      [-1.65, 3.1, -1.15, 3.55, 0.036, 0.016],
      [1.6, 3.05, 1.15, 3.5, 0.038, 0.016],
      [-2.1, 1.25, -2.55, 1.65, 0.04, 0.02],
    ];
    for (let k = 0; k < driftSpecs.length; k++) {
      const [s0, a0, s1, a1, r0, r1] = driftSpecs[k];
      const pts = [];
      for (let i = 0; i <= 4; i++) {
        const t = i / 4;
        const side = THREE.MathUtils.lerp(s0, s1, t) + Math.sin(t * Math.PI) * 0.08;
        const along = THREE.MathUtils.lerp(a0, a1, t);
        const wx = B.cx + B.right.x * side + B.front.x * along;
        const wz = B.cz + B.right.z * side + B.front.z * along;
        const fy = floorAt(wx, wz);
        pts.push(V(wx, fy + r0 * 0.45 + Math.sin(t * Math.PI) * 0.018, wz));
      }
      const g = rootTube(pts, r0, r1, { tubular: 12, radial: 6, lump: 0.16, seed: 410 + k * 7 });
      wetPieces.push(paint(g, 0x4b3828, { bark: 0.7, jitter: 0.1, seed: 410 + k }));
    }

    // 2d. Subtle low wet aquatic algae/moss tufts tucked at the damp stone & wall margins
    const nBWFronds = Math.round(32 * Math.max(0.55, detail));
    const bwAlgaeCols = [0x1e4a44, 0x265950, 0x1a3e3a];
    for (let i = 0; i < nBWFronds; i++) {
      const sideSign = i % 2 === 0 ? -1 : 1;
      const along = 0.4 + R() * 3.8;
      const side = sideSign * (1.45 + R() * 2.1);
      const wx = B.cx + B.right.x * side + B.front.x * along;
      const wz = B.cz + B.right.z * side + B.front.z * along;
      const fy = floorAt(wx, wz);
      if (caveSDF(wx, fy + 0.35, wz) > -0.1) continue;
      const sc = 0.45 + R() * 0.5;
      pushFrond(wx, fy - 0.01, wz, R() * 6.28, 0.35 + R() * 0.35, sc * 0.9, sc * 0.55, sc * 0.85, bwAlgaeCols[(R() * bwAlgaeCols.length) | 0]);
    }

    // 2e. Rising cool-aqua mist & golden sunlit spray motes
    const nBWMotes = Math.round(52 * Math.max(0.6, detail));
    const bwMoteCols = [new THREE.Color(0x7fd8e6), new THREE.Color(0xa6edf2), new THREE.Color(0xf6cf88)];
    for (let i = 0; i < nBWMotes; i++) {
      const along = 0.4 + R() * 4.5;
      const side = (R() - 0.5) * 5.0;
      const wx = B.cx + B.right.x * side + B.front.x * along;
      const wz = B.cz + B.right.z * side + B.front.z * along;
      const fy = floorAt(wx, wz);
      motePos.push(wx, fy + 0.25 + R() * 2.7, wz);
      const mc = bwMoteCols[(R() * bwMoteCols.length) | 0];
      moteCol.push(mc.r, mc.g, mc.b);
      motePhase.push(R() * 6.28);
      moteSize.push(0.06 + R() * 0.055);
    }
  }

  // =========================================================================
  // 3. JUNGLE / LEAF PORTAL BLEED (hall-leaf pocket)
  // =========================================================================
  {
    const R = rng(9217);
    const B = makePortalBasis(SPOTS.leaf);

    // 3a. Floor-creeping jungle roots & vines flanking the passage (central |side| < 1.35m stays clear)
    const leafFloorSpecs = [
      { s0: -1.65, a0: 0.2, s1: -2.15, a1: 2.2, s2: -2.55, a2: 4.8, r0: 0.11, r1: 0.025 },
      { s0: -1.8, a0: 0.5, s1: -2.5, a1: 1.9, s2: -2.9, a2: 3.7, r0: 0.09, r1: 0.02 },
      { s0: -1.5, a0: 1.2, s1: -1.85, a1: 3.2, s2: -2.1, a2: 5.5, r0: 0.075, r1: 0.018 },
      { s0: 1.65, a0: 0.2, s1: 2.15, a1: 2.2, s2: 2.55, a2: 4.8, r0: 0.11, r1: 0.025 },
      { s0: 1.8, a0: 0.5, s1: 2.5, a1: 1.9, s2: 2.9, a2: 3.7, r0: 0.09, r1: 0.02 },
      { s0: 1.5, a0: 1.2, s1: 1.85, a1: 3.2, s2: 2.1, a2: 5.5, r0: 0.075, r1: 0.018 },
    ];
    for (let k = 0; k < leafFloorSpecs.length; k++) {
      const sp = leafFloorSpecs[k];
      const pts = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6, u = 1 - t;
        const side = u * u * sp.s0 + 2 * u * t * sp.s1 + t * t * sp.s2 + Math.sin(t * 7 + k) * 0.16 * t;
        const along = u * u * sp.a0 + 2 * u * t * sp.a1 + t * t * sp.a2;
        const wx = B.cx + B.right.x * side + B.front.x * along;
        const wz = B.cz + B.right.z * side + B.front.z * along;
        const fy = floorAt(wx, wz);
        const rad = THREE.MathUtils.lerp(sp.r0, sp.r1, t);
        pts.push(V(wx, fy + rad * 0.4 + Math.max(0, Math.sin(t * 9 + k) * 0.05), wz));
      }
      const g = rootTube(pts, sp.r0, sp.r1, { tubular: 20, radial: 6, lump: 0.24, seed: 500 + k * 7 });
      mattePieces.push(paint(g, k % 2 ? 0x2a331d : 0x354023, { bark: 0.85, jitter: 0.12, seed: 500 + k, mossTop: 0.7, mossColor: 0x2a5a26 }));
    }

    // 3b. Grounded wall-climbing jungle vines: start anchored at the floor edge and climb continuously up the passage walls
    const leafWallSpecs = [
      { side: -1, a0: 0.7, a1: 3.8, h1: 3.3, r0: 0.085, r1: 0.018 },
      { side: -1, a0: 2.0, a1: 5.2, h1: 2.7, r0: 0.075, r1: 0.016 },
      { side: 1, a0: 0.7, a1: 3.8, h1: 3.3, r0: 0.085, r1: 0.018 },
      { side: 1, a0: 2.0, a1: 5.2, h1: 2.7, r0: 0.075, r1: 0.016 },
    ];
    for (let k = 0; k < leafWallSpecs.length; k++) {
      const sp = leafWallSpecs[k];
      const ox0 = B.cx + B.front.x * sp.a0 + B.right.x * (sp.side * 1.85);
      const oz0 = B.cz + B.front.z * sp.a0 + B.right.z * (sp.side * 1.85);
      const pts = [V(ox0, floorAt(ox0, oz0) - 0.04, oz0)];
      for (let i = 1; i <= 8; i++) {
        const t = i / 8;
        const along = THREE.MathUtils.lerp(sp.a0, sp.a1, t);
        const h = Math.pow(t, 1.1) * sp.h1 + Math.sin(t * 4.5 + k) * 0.16;
        const ox = B.cx + B.front.x * along;
        const oz = B.cz + B.front.z * along;
        const hit = snapWall(ox, -0.5 + Math.max(0.2, h), oz, B.right.x * sp.side, 0, B.right.z * sp.side, 6.0);
        if (hit) {
          const rad = THREE.MathUtils.lerp(sp.r0, sp.r1, t);
          pts.push(hit.p.clone().addScaledVector(hit.n, 0.16 + rad * 0.45));
        }
      }
      if (pts.length >= 5) {
        const g = rootTube(pts, sp.r0, sp.r1, { tubular: 24, radial: 6, lump: 0.2, seed: 560 + k * 9, keepAirClearance: 0.16 });
        mattePieces.push(paint(g, 0x26381c, { bark: 0.8, jitter: 0.12, seed: 560 + k, mossTop: 0.72, mossColor: 0x2d6832 }));
      }
    }

    // 3c. Mossy jungle stones along the passage flanks
    const leafStones = [
      [-1.95, 1.4, 0.38, 0.24, 0.32], [-2.3, 3.1, 0.42, 0.26, 0.34], [-2.05, 4.7, 0.34, 0.2, 0.28], [-1.8, 0.4, 0.32, 0.22, 0.28],
      [1.95, 1.4, 0.36, 0.23, 0.3], [2.3, 3.2, 0.4, 0.25, 0.33], [2.05, 4.8, 0.32, 0.19, 0.27], [1.8, 0.4, 0.34, 0.22, 0.28],
    ];
    for (let k = 0; k < leafStones.length; k++) {
      const [side, along, rx, ry, rz] = leafStones[k];
      const wx = B.cx + B.right.x * side + B.front.x * along;
      const wz = B.cz + B.right.z * side + B.front.z * along;
      const fy = floorAt(wx, wz);
      const g = sculptStone(V(wx, fy + ry * 0.36, wz), rx, ry, rz, { smooth: true, rough: 0.22, flat: 0.45, seed: 610 + k * 5, yaw: R() * 6.28 });
      mattePieces.push(paint(g, 0x3b3a30, { jitter: 0.1, seed: 610 + k, mossTop: 0.85, mossColor: 0x285422 }));
    }

    // 3d. Broadleaf jungle fronds flanking the portal mouth & passage edges
    const nLeafFronds = Math.round(78 * Math.max(0.55, detail));
    const jCols = [0x1f5524, 0x296b2c, 0x18421d, 0x347c36, 0x2e6e3e];
    for (let i = 0; i < nLeafFronds; i++) {
      const sideSign = i % 2 === 0 ? -1 : 1;
      const along = 0.25 + R() * 5.6;
      const side = sideSign * (1.45 + R() * 1.9);
      const wx = B.cx + B.right.x * side + B.front.x * along;
      const wz = B.cz + B.right.z * side + B.front.z * along;
      const fy = floorAt(wx, wz);
      if (caveSDF(wx, fy + 0.35, wz) > -0.1) continue;
      const sc = 0.9 + R() * 1.15;
      pushFrond(wx, fy - 0.01, wz, R() * 6.28, 0.15 + R() * 0.4, sc * 1.25, sc * 1.15, sc * 1.1, jCols[(R() * jCols.length) | 0]);
    }

    // 3e. Drifting emerald jungle spores
    const nJMotes = Math.round(42 * Math.max(0.6, detail));
    const jMoteCols = [new THREE.Color(0x52ff9a), new THREE.Color(0x8effb8), new THREE.Color(0x3ad878)];
    for (let i = 0; i < nJMotes; i++) {
      const along = 0.3 + R() * 6.0;
      const side = (R() - 0.5) * 4.4;
      const wx = B.cx + B.right.x * side + B.front.x * along;
      const wz = B.cz + B.right.z * side + B.front.z * along;
      const fy = floorAt(wx, wz);
      motePos.push(wx, fy + 0.35 + R() * 3.0, wz);
      const mc = jMoteCols[(R() * jMoteCols.length) | 0];
      moteCol.push(mc.r, mc.g, mc.b);
      motePhase.push(R() * 6.28);
      moteSize.push(0.055 + R() * 0.05);
    }
  }

  // =========================================================================
  // 4. MERGE STATIC MESHES + INSTANCED FLORA + COMBINED MOTES
  // =========================================================================
  if (mattePieces.length) {
    const merged = mergeGeometries(mattePieces, false);
    mattePieces.forEach((g) => g.dispose());
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02 });
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = 'portal-bleed-organic';
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  if (wetPieces.length) {
    const merged = mergeGeometries(wetPieces, false);
    wetPieces.forEach((g) => g.dispose());
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.08 });
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = 'portal-bleed-wet';
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  if (frondInstances.length) {
    const frondGeo = makeFrondGeo();
    const frondMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.02, side: THREE.DoubleSide });
    const inst = new THREE.InstancedMesh(frondGeo, frondMat, frondInstances.length);
    inst.name = 'portal-bleed-fronds';
    for (let i = 0; i < frondInstances.length; i++) {
      inst.setMatrixAt(i, frondInstances[i].m);
      inst.setColorAt(i, frondInstances[i].c);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    root.add(inst);
  }

  if (leafInstances.length) {
    const leafGeo = makeLeafGeo();
    const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.76, metalness: 0.0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const inst = new THREE.InstancedMesh(leafGeo, leafMat, leafInstances.length);
    inst.name = 'portal-bleed-leaves';
    for (let i = 0; i < leafInstances.length; i++) {
      inst.setMatrixAt(i, leafInstances[i].m);
      inst.setColorAt(i, leafInstances[i].c);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    root.add(inst);
  }

  if (motePos.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(motePos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(moteCol, 3));
    geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(motePhase, 1));
    geo.setAttribute('aSize', new THREE.Float32BufferAttribute(moteSize, 1));
    const moteMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: time },
      vertexShader: MOTE_VERT,
      fragmentShader: MOTE_FRAG,
    });
    const pts = new THREE.Points(geo, moteMat);
    pts.name = 'portal-bleed-motes';
    pts.frustumCulled = false;
    root.add(pts);
  }

  return { group: root, update() {} };
}
