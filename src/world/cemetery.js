// The cemetery meadow where you arrive: a small, wet, foggy country graveyard (after Keaten's photos -
// pale fog, wet green grass, dark headstones and flat markers, a black bench with a wooden cross and
// flowers, an old plot of three weathered stones under mossy firs, a chain-link fence, trees that are
// only grey shapes). Physically about 36 m across; the fog makes it endless. Everything repeated is
// instanced. The open grave does not exist until the moment you fall into it (see openGrave()).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mulberry32, fbm3 } from '../core/noise.js';
import { blobGeometry, sweepGeometry } from '../geometry/sweep.js';
import { U } from '../materials/library.js';
import { buildSign } from './graveSign.js';
import { tileableHeight, heightToNormalTexture, canvasTexture } from '../materials/textures.js';

export const CEM = new THREE.Vector3(-700, 0, 0);
export const CEM_SPAWN = { x: 0, z: 7.5, yaw: 0.12 };   // local; facing north, into the stones
export const CEM_R = 56;                                  // walkable radius (the fog hides the edge): room for the 4x arrival walk (~40 m) in any direction
export const CEM_WALK = 2.4;                              // m/s: a calm walk, the most you move here (no running)
/** the signs standing in the cemetery (more can be added: short lines, wood or stone; yaw defaults to facing the spawn) */
export const CEM_SIGNS = [
  { at: [-0.4, 4.2], kind: 'headstone', lines: ['slow your', '|r0ll', 'theres a', '|h0le'] },
];
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** local ground height (gentle swells) */
export function cemHeight(lx, lz) {
  return 0.22 * Math.sin(lx * 0.21 + 0.6) * Math.sin(lz * 0.17 - 0.3) + 0.12 * fbm3(lx * 0.12, 0.7, lz * 0.12, 2) + 0.03 * Math.sin(lx * 1.3 + lz * 0.9);
}

function colorize(g, fn) {
  const p = g.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color(), v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v, col, i); c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
function clean(g) { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); if (!g.attributes.normal) g.computeVertexNormals(); if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); } return g; }

// a hole in the ground (and the grass), only once the grave opens: shared uniforms
const HOLE = { uHole: { value: new THREE.Vector4(0, 0, 0, 0) }, uHoleDir: { value: new THREE.Vector2(0, 1) } };
function holeMaterial(m, { sway = false } = {}) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHole = HOLE.uHole; sh.uniforms.uHoleDir = HOLE.uHoleDir; sh.uniforms.uTime = U.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHW; uniform vec4 uHole; uniform vec2 uHoleDir; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${sway ? `{ vec3 ip = vec3(0.0);
          #ifdef USE_INSTANCING
            ip = instanceMatrix[3].xyz;
          #endif
          float h = max(0.0, position.y); float w = sin(uTime * 1.3 + ip.x * 0.4 + ip.z * 0.3) * 0.5 + sin(uTime * 2.7 + ip.x * 1.7) * 0.2;
          transformed.x += w * h * h * 0.9; transformed.z += w * h * h * 0.4;
          #ifdef USE_INSTANCING
            vec3 wp = (modelMatrix * vec4(ip, 1.0)).xyz; vec2 dd = wp.xz - uHole.xy;
            vec2 q = vec2(dot(dd, uHoleDir), dot(dd, vec2(uHoleDir.y, -uHoleDir.x)));
            if (uHole.z > 0.0 && abs(q.x) < uHole.z + 0.12 && abs(q.y) < uHole.w + 0.12) transformed *= 0.0;
          #endif
        }` : ''}`)
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n{ vec4 hw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n hw = instanceMatrix * hw;\n#endif\n vHW = (modelMatrix * hw).xyz; }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHW; uniform vec4 uHole; uniform vec2 uHoleDir;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (uHole.z > 0.0) { vec2 dd = vHW.xz - uHole.xy; vec2 q = vec2(dot(dd, uHoleDir), dot(dd, vec2(uHoleDir.y, -uHoleDir.x))); if (abs(q.x) < uHole.z && abs(q.y) < uHole.w) discard; }`);
  };
  m.customProgramCacheKey = () => 'hole' + (sway ? 's' : '');
  return m;
}

export function buildCemetery({ scene, quality, collision }) {
  const mobile = !!quality.mobile, rng = mulberry32(1931), xr = mulberry32(2718); // (xr: the extension, so the original layout stays as it was)
  const root = new THREE.Group(); root.name = 'cemetery'; root.position.copy(CEM); scene.add(root);
  const ground = (lx, lz) => cemHeight(lx, lz);
  const W = (lx, lz) => V(CEM.x + lx, CEM.y + ground(lx, lz), CEM.z + lz);
  const obstacles = [];
  const ob = (lx, lz, r) => { const o = { x: CEM.x + lx, z: CEM.z + lz, r, navigationOnly: true }; obstacles.push(o); collision.addObstacle(o); };

  // ------------------------------------------------------------ the ground
  const seg = mobile ? 96 : 150;
  const gg = new THREE.PlaneGeometry(130, 130, seg, seg); gg.rotateX(-Math.PI / 2);
  { const p = gg.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i))); gg.computeVertexNormals(); }
  colorize(gg, (v, c) => {
    const k = fbm3(v.x * 0.18, 1.3, v.z * 0.18, 3) * 0.5 + 0.5, wet = fbm3(v.x * 0.5 + 9, 2.1, v.z * 0.5, 2);
    c.setRGB(0.42 + 0.2 * k, 0.5 + 0.22 * k, 0.36 + 0.14 * k); // (times the lawn texture)
    if (wet > 0.15) c.multiplyScalar(0.72); // darker, wetter hollows
  });
  const lawnTex = canvasTexture(512, 512, (ctx, W, H) => {
    ctx.fillStyle = '#5f7a3c'; ctx.fillRect(0, 0, W, H);
    const r = mulberry32(77);
    for (let i = 0; i < 9000; i++) { const x = r() * W, y = r() * H, l = 3 + r() * 7, a = r() * 6.28, g = 70 + r() * 80; ctx.strokeStyle = `rgba(${g * 0.55 | 0},${g | 0},${g * 0.32 | 0},${0.35 + r() * 0.4})`; ctx.lineWidth = 1 + r(); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke(); }
    for (let i = 0; i < 90; i++) { ctx.fillStyle = `rgba(40,30,20,${0.08 + r() * 0.1})`; ctx.beginPath(); ctx.arc(r() * W, r() * H, 2 + r() * 6, 0, 6.28); ctx.fill(); } // bare, wet patches
  }, { repeat: [58, 58] });
  const groundMat = holeMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, map: lawnTex }));
  const groundMesh = new THREE.Mesh(gg, groundMat); groundMesh.name = 'cem-ground'; groundMesh.receiveShadow = false; root.add(groundMesh);
  const floorFn = (x, z) => { const lx = x - CEM.x, lz = z - CEM.z; if ((lx * lx) / (CEM_R * CEM_R) + (lz * lz) / ((CEM_R - 1) * (CEM_R - 1)) > 1) return null; return CEM.y + ground(lx, lz); };
  collision.addGround(floorFn);

  // ------------------------------------------------------------ grass: a mown, wet lawn - short clumpy tufts of
  // thin blades in mixed greens, longer where the mower can't reach (round the stones, the trees, the fence)
  const longAt = [];
  {
    const mk = (nb, hMin, hMax, spread, seedK) => {
      const bp = [], bc = [];
      for (let b = 0; b < nb; b++) {
        const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * spread, h = hMin + rng() * (hMax - hMin), lean = 0.2 + rng() * 0.55, w = 0.004 + rng() * 0.004;
        const ox = Math.cos(a) * rr, oz = Math.sin(a) * rr, la = rng() * Math.PI * 2, tx = Math.cos(la) * lean * h, tz = Math.sin(la) * lean * h;
        const px = -Math.sin(la) * w, pz = Math.cos(la) * w;
        bp.push(ox - px, 0, oz - pz, ox + px, 0, oz + pz, ox + tx, h, oz + tz);
        const g = 0.75 + rng() * 0.5, dry = rng() < 0.12 ? 1 : 0;
        bc.push(0.06 * g, 0.12 * g, 0.03 * g, 0.06 * g, 0.12 * g, 0.03 * g, (0.2 + 0.14 * dry) * g, (0.34 + 0.04 * dry) * g, (0.1 + 0.03 * dry) * g);
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3));
      geo.computeVertexNormals(); { const n = geo.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.25, 1, n.getZ(i) * 0.25); } // soft, sky-lit blades
      return geo;
    };
    const mat = holeMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { sway: true });
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V(1, 1, 1), P = V(0, 0, 0), col = new THREE.Color();
    const fill = (geo, N, place, name, rg = rng) => {
      const im = new THREE.InstancedMesh(geo, mat, N);
      for (let i = 0; i < N; i++) { const [x, z, s, sy] = place(i); P.set(x, ground(x, z) - 0.01, z); Q.setFromAxisAngle(V(0, 1, 0), rg() * 6); S.set(s, s * sy, s); M.compose(P, Q, S); im.setMatrixAt(i, M); const k = 0.82 + rg() * 0.36; col.setRGB(k * (0.95 + rg() * 0.1), k, k * (0.9 + rg() * 0.15)); im.setColorAt(i, col); }
      im.frustumCulled = false; im.name = name; root.add(im); return im;
    };
    // the lawn: lots of low clumps, densest near where you stand
    const lawn = mk(14, 0.035, 0.085, 0.09);
    fill(lawn, mobile ? 9000 : 24000, () => { const a = rng() * Math.PI * 2, r = Math.pow(rng(), 0.75) * 25; return [Math.cos(a) * r, Math.sin(a) * r, 0.7 + rng() * 0.8, 0.7 + rng() * 0.7]; }, 'cem-grass');
    // the far lawn: the same tufts, thinner and patchy, out to the edge of the walk (one more draw call)
    fill(lawn, mobile ? 2400 : 5200, () => { const a = xr() * Math.PI * 2, r = 20 + Math.sqrt(xr()) * 36; const patch = fbm3(Math.cos(a) * r * 0.09, 4.2, Math.sin(a) * r * 0.09, 2); return [Math.cos(a) * r, Math.sin(a) * r, patch > 0.05 ? 1.0 + xr() * 0.9 : 0.6 + xr() * 0.5, 0.7 + xr() * 0.7]; }, 'cem-grass-far', xr);
    root.userData.longGrass = (pts) => {
      const tall = mk(12, 0.1, 0.24, 0.07);
      fill(tall, Math.min(pts.length, mobile ? 700 : 1600), (i) => { const [x, z] = pts[i % pts.length]; const a = rng() * 6.28, r = rng() * 0.25; return [x + Math.cos(a) * r, z + Math.sin(a) * r, 0.7 + rng() * 0.7, 0.8 + rng() * 0.6]; }, 'cem-grass-long');
    };
  }

  // ------------------------------------------------------------ headstones and markers: weathered, sculpted
  // Outlines with chipped, uneven edges and soft bevels; a shared stone texture + normal map gives the
  // pitted, lichened faces; vertex colours add damp at the foot and streaks down from the top.
  const stoneTex = (() => {
    const T = 256, h = tileableHeight(T, 6, 17, 5, false), h2 = tileableHeight(T, 22, 5, 3, false);
    const map = canvasTexture(T, T, (ctx) => {
      const img = ctx.createImageData(T, T);
      for (let i = 0; i < T * T; i++) {
        const v = h[i] * 0.5 + 0.5, f = h2[i] * 0.5 + 0.5;
        let r = 150 + 40 * v + 25 * f, g = 150 + 38 * v + 25 * f, b = 146 + 34 * v + 22 * f;
        if (h[(i * 7) % (T * T)] > 0.55) { r = r * 0.8 + 210 * 0.2; g = g * 0.8 + 205 * 0.2; b = b * 0.8 + 150 * 0.2; } // pale lichen
        if (f < 0.18) { r *= 0.7; g *= 0.74; b *= 0.68; }                                                         // pits
        img.data[i * 4] = r; img.data[i * 4 + 1] = g; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }, { repeat: [1, 1] });
    const hn = new Float32Array(T * T); for (let i = 0; i < T * T; i++) hn[i] = h[i] * 0.6 + h2[i] * 0.4;
    return { map, normal: heightToNormalTexture(hn, T, 3.2, [1, 1]) };
  })();
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex.map, normalMap: stoneTex.normal, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.9, metalness: 0, vertexColors: true });
  const outline = (kind, srng) => {
    // a closed outline in metres, base at y = -0.12 (sunk into the turf)
    const pts = [], jit = kind === 'old' ? 0.016 : 0.008, N = 56;
    const push = (x, y) => pts.push([x, y]);
    if (kind === 'tablet') { const w = 0.27 + srng() * 0.05, h = 0.48 + srng() * 0.16; push(-w, -0.12); push(w, -0.12); for (let i = 0; i <= N / 2; i++) { const a = (i / (N / 2)) * Math.PI; push(Math.cos(a) * w, h + Math.sin(a) * w * 0.62); } }
    else if (kind === 'shoulder') { const w = 0.3, h = 0.55 + srng() * 0.1; push(-w, -0.12); push(w, -0.12); push(w, h); for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; push(w - 0.07 + Math.cos(a) * 0.07, h + Math.sin(a) * 0.07); } for (let i = 0; i <= 16; i++) { const t = i / 16, x = (0.5 - t) * 2 * (w - 0.08); push(x, h + 0.07 + 0.13 * Math.cos((t - 0.5) * Math.PI)); } for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 + i / 8 * Math.PI / 2; push(-w + 0.07 + Math.cos(a) * 0.07, h + Math.sin(a) * 0.07); } }
    else if (kind === 'gothic') { const w = 0.24, h = 0.55 + srng() * 0.12; push(-w, -0.12); push(w, -0.12); push(w, h); for (let i = 1; i <= 12; i++) { const t = i / 12; push(w * (1 - t) + 0.006 * Math.sin(t * 9), h + 0.3 * Math.sin(t * Math.PI / 2)); } for (let i = 1; i <= 12; i++) { const t = i / 12; push(-w * t, h + 0.3 * Math.cos(t * Math.PI / 2)); } }
    else { const w = 0.34, h = 0.32 + srng() * 0.08; push(-w, -0.12); push(w, -0.12); for (let i = 0; i <= N / 2; i++) { const a = (i / (N / 2)) * Math.PI; push(Math.cos(a) * w, h + Math.sin(a) * w * 0.8); } }
    // weather it: jitter, and a couple of chips out of the edges
    const chips = [srng(), srng()].map((c) => [c, 0.02 + srng() * 0.035]);
    const sh = new THREE.Shape();
    pts.forEach(([x, y], i) => {
      const t = i / pts.length; let d = (srng() - 0.5) * jit + jit * 0.8 * Math.sin(t * 40 + kind.length);
      for (const [c, s] of chips) { const dt = Math.abs(t - c); if (dt < 0.03 && y > 0) d -= s * (1 - dt / 0.03); }
      const cx = x * (1 + d * 3), cy = y > 0 ? y + d : y; i ? sh.lineTo(cx, cy) : sh.moveTo(cx, cy);
    });
    return sh;
  };
  const sculpt = (kind, srng) => {
    let g;
    if (kind === 'marker') { g = new RoundedBoxGeometry(0.62, 0.1, 0.36, 3, 0.035); g.translate(0, -0.01, 0); }
    else {
      const depth = kind === 'old' ? 0.17 : 0.09 + srng() * 0.04;
      g = new THREE.ExtrudeGeometry(outline(kind, srng), { depth, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.02, bevelSegments: 3, curveSegments: 6, steps: 1 });
      g.translate(0, 0, -depth / 2);
      const p = g.attributes.position; // a little taper and twist: hand-cut, settled
      const tw = (srng() - 0.5) * 0.06; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - Math.max(0, y) * 0.06; const x = p.getX(i) * k, z = p.getZ(i); p.setXYZ(i, x * Math.cos(tw * y) - z * Math.sin(tw * y), y, x * Math.sin(tw * y) + z * Math.cos(tw * y)); }
    }
    // texture space: metres across the face
    const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * 1.6 + p.getZ(i) * 0.8, p.getY(i) * 1.6);
    g.computeVertexNormals();
    colorize(g, (v, c) => {
      c.setRGB(1, 1, 1);
      const streak = fbm3(v.x * 9, 0.3, v.z * 3, 2); if (streak > 0.1) c.multiplyScalar(1 - Math.min(0.35, (streak - 0.1) * 1.2)); // rain streaks
      if (v.y < 0.1) c.lerp(new THREE.Color(0.32, 0.4, 0.2), 0.7 * (1 - Math.max(0, v.y + 0.05) / 0.15));       // damp moss at the foot
    });
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k);
    return g;
  };
  const KINDS = ['tablet', 'tablet', 'shoulder', 'gothic', 'old', 'marker'];
  const srng = mulberry32(404);
  const VARIANTS = [];
  for (const k of KINDS) for (let v = 0; v < (k === 'marker' ? 1 : 2); v++) VARIANTS.push({ kind: k, geo: sculpt(k, srng) });
  const lists = VARIANTS.map(() => []);
  const tones = [[0.36, 0.37, 0.37], [0.58, 0.58, 0.56], [0.72, 0.71, 0.67], [0.22, 0.22, 0.23], [0.5, 0.48, 0.44]]; // dark granite .. pale limestone
  const place = (vi, lx, lz, yaw, sc = 1, tilt = 0, roll = 0, rg = rng) => {
    const kind = VARIANTS[vi].kind;
    const y = ground(lx, lz) - (kind === 'marker' ? 0.035 : 0.0);
    const m = new THREE.Matrix4().compose(V(lx, y, lz), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, roll, 'YXZ')), V(sc, sc, sc));
    const t = tones[(rg() * tones.length) | 0], j = 0.9 + rg() * 0.2;
    lists[vi].push({ m, c: new THREE.Color(t[0] * j, t[1] * j, t[2] * j) });
    if (kind !== 'marker') { ob(lx, lz, 0.36 * sc); for (let q = 0; q < 6; q++) longAt.push([lx + (rg() - 0.5) * 0.8, lz + (rg() - 0.5) * 0.5]); }
  };
  const spawnClear = (x, z) => Math.hypot(x - CEM_SPAWN.x, z - CEM_SPAWN.z) > 3.2;
  const flowersAt = [];
  // loose rows, mostly facing the same way, some missing, some leaning, flat markers between
  const byKind = (k) => VARIANTS.map((v, i) => (v.kind === k ? i : -1)).filter((i) => i >= 0);
  const pick = () => { const r = rng(), k = r < 0.38 ? 'tablet' : r < 0.58 ? 'shoulder' : r < 0.68 ? 'gothic' : r < 0.75 ? 'old' : 'marker'; const L2 = byKind(k); return L2[(rng() * L2.length) | 0]; };
  for (let row = 0; row < 8; row++) {
    const z0 = -15 + row * 3.4;
    for (let x = -16; x <= 16; x += 1.7 + rng() * 0.9) {
      const lx = x + (rng() - 0.5) * 0.6, lz = z0 + (rng() - 0.5) * 0.8;
      if (Math.hypot(lx, lz) > 23 || rng() < 0.28 || !spawnClear(lx, lz)) continue;
      if (Math.hypot(lx + 9, lz + 9) < 4.5 || Math.hypot(lx - 6.5, lz + 5.5) < 2.6) continue; // the old plot, the bench
      const vi = pick(), kind = VARIANTS[vi].kind;
      place(vi, lx, lz, Math.PI + (rng() - 0.5) * 0.25, 0.85 + rng() * 0.35, kind === 'marker' ? 0 : (rng() - 0.5) * 0.14, kind === 'marker' ? 0 : (rng() - 0.5) * 0.08);
      if (kind !== 'marker' && rng() < 0.3) flowersAt.push([lx + (rng() - 0.5) * 0.3, lz + 0.3]);
      if (kind === 'marker' && rng() < 0.3) flowersAt.push([lx + 0.25, lz]);
    }
  }
  // the old plot: three weathered rounded stones in a clearing under tall mossy firs
  const oldV = VARIANTS.findIndex((v) => v.kind === 'old');
  place(oldV, -10.4, -8.6, Math.PI - 0.1, 1.0, -0.07, 0.03); place(oldV + 1, -9.0, -8.9, Math.PI + 0.05, 0.92, 0.05, -0.02); place(oldV, -7.6, -8.5, Math.PI + 0.12, 1.05, -0.1, 0.05);
  // the far ground (beyond the first graves): sparse and uneven - a few loose plots where the old rows trail off, lone stones,
  // wide gaps of plain grass between them. (Its own random stream, so the graves up by the spawn are as they were.)
  {
    const near = (lx, lz, m = 0.7) => obstacles.some((o) => Math.hypot(o.x - CEM.x - lx, o.z - CEM.z - lz) < o.r + m);
    const inside = (lx, lz) => Math.hypot(lx / (CEM_R - 3), lz / (CEM_R - 4)) < 1;
    const one = (lx, lz, yaw, sc) => { if (!inside(lx, lz) || !spawnClear(lx, lz) || near(lx, lz)) return false; const vi = pick2(); const kind = VARIANTS[vi].kind;
      place(vi, lx, lz, yaw, sc, kind === 'marker' ? 0 : (xr() - 0.5) * 0.2, kind === 'marker' ? 0 : (xr() - 0.5) * 0.1, xr); if (kind !== 'marker' && xr() < 0.2) flowersAt.push([lx + (xr() - 0.5) * 0.3, lz + 0.3]); return true; };
    const pick2 = () => { const r = xr(), k = r < 0.34 ? 'tablet' : r < 0.52 ? 'shoulder' : r < 0.64 ? 'gothic' : r < 0.78 ? 'old' : 'marker'; const L2 = byKind(k); return L2[(xr() * L2.length) | 0]; };
    const plots = mobile ? 7 : 11;
    for (let c = 0; c < plots; c++) {
      // plots sit in a ring-ish band out from the rows, never evenly: random angle, random distance, random size
      const a = xr() * Math.PI * 2, r = 19 + xr() * 31, cx = Math.cos(a) * r, cz = Math.sin(a) * r * 0.95;
      const rad = 2 + xr() * 4.5, n = 3 + Math.floor(xr() * (mobile ? 6 : 9)), yaw0 = Math.PI + (xr() - 0.5) * 1.4, rowy = xr() < 0.5;
      for (let i = 0; i < n; i++) {
        let lx, lz;
        if (rowy) { const u = (i / Math.max(1, n - 1) - 0.5) * rad * 2, v = (xr() - 0.5) * 0.9; lx = cx + Math.cos(yaw0) * u - Math.sin(yaw0) * v; lz = cz - Math.sin(yaw0) * u - Math.cos(yaw0) * v; }
        else { const q = xr() * 6.28, d = Math.sqrt(xr()) * rad; lx = cx + Math.cos(q) * d; lz = cz + Math.sin(q) * d; }
        if (xr() < 0.22) continue; one(lx, lz, yaw0 + (xr() - 0.5) * 0.5, 0.85 + xr() * 0.4);
      }
    }
    for (let i = 0, lone = mobile ? 12 : 22; i < lone; i++) { const a = xr() * Math.PI * 2, r = 16 + xr() * 38; one(Math.cos(a) * r, Math.sin(a) * r * 0.95, xr() * 6.28, 0.8 + xr() * 0.5); }
  }
  VARIANTS.forEach((v, t) => {
    const Ls = lists[t]; if (!Ls.length) return;
    const im = new THREE.InstancedMesh(v.geo, stoneMat, Ls.length);
    Ls.forEach((o, i) => { im.setMatrixAt(i, o.m); im.setColorAt(i, o.c); });
    im.castShadow = false; im.name = 'cem-stones-' + t; root.add(im);
  });

  // ------------------------------------------------------------ the bench with the wooden cross and flowers
  {
    const parts = [], black = (g) => clean(colorize(g, (v, c) => c.setRGB(0.025, 0.025, 0.028)));
    for (let s = 0; s < 4; s++) { const g = new RoundedBoxGeometry(1.55, 0.035, 0.09, 1, 0.012); g.translate(0, 0.45, -0.14 + s * 0.1); parts.push(black(g)); }
    for (let s = 0; s < 3; s++) { const g = new RoundedBoxGeometry(1.55, 0.08, 0.025, 1, 0.01); g.translate(0, 0.62 + s * 0.12, -0.24 - s * 0.012); g.rotateX(0.0); parts.push(black(g)); }
    for (const sx of [-0.7, 0.7]) {
      const leg = new THREE.CatmullRomCurve3([V(sx, 0, 0.18), V(sx, 0.25, 0.12), V(sx, 0.45, 0.05), V(sx, 0.47, -0.2), V(sx, 0.3, -0.22), V(sx, 0, -0.2)]);
      parts.push(black(sweepGeometry(leg, { tubular: 24, radial: 6, radius: () => 0.025 })));
      const back = new THREE.CatmullRomCurve3([V(sx, 0.45, -0.22), V(sx, 0.7, -0.25), V(sx, 0.9, -0.28)]);
      parts.push(black(sweepGeometry(back, { tubular: 10, radial: 6, radius: () => 0.022 })));
      const arm = new THREE.CatmullRomCurve3([V(sx, 0.62, -0.24), V(sx * 1.03, 0.66, 0.0), V(sx * 1.03, 0.6, 0.15)]);
      parts.push(black(sweepGeometry(arm, { tubular: 10, radial: 6, radius: () => 0.022 })));
    }
    // the wooden cross beside it
    const wood = (g) => clean(colorize(g, (v, c) => { const k = 0.5 + 0.5 * Math.sin(v.y * 40 + v.x * 13); c.setRGB(0.2 + 0.05 * k, 0.12 + 0.03 * k, 0.06); }));
    { const a = new RoundedBoxGeometry(0.08, 1.15, 0.06, 1, 0.015); a.translate(1.15, 0.5, -0.1); parts.push(wood(a)); const b = new RoundedBoxGeometry(0.5, 0.07, 0.06, 1, 0.015); b.translate(1.15, 0.82, -0.1); parts.push(wood(b)); }
    const bench = new THREE.Mesh(mergeGeometries(parts, false), new THREE.MeshLambertMaterial({ vertexColors: true }));
    const bx = 6.5, bz = -5.5; bench.position.set(bx, ground(bx, bz), bz); bench.rotation.y = -0.4; bench.name = 'cem-bench'; root.add(bench);
    ob(bx, bz, 0.95); ob(bx + 1.05, bz - 0.5, 0.25);
    flowersAt.push([bx + 0.95, bz - 0.25], [bx + 1.3, bz - 0.45], [bx - 0.2, bz + 0.35]);
  }

  // ------------------------------------------------------------ flowers: little bunches at some stones
  {
    const parts = [];
    for (let q = 0; q < 6; q++) {
      const a = q * 1.1, r = 0.04 + (q % 3) * 0.035, h = 0.18 + (q % 2) * 0.08;
      const st = new THREE.CylinderGeometry(0.006, 0.006, h, 3); st.translate(Math.cos(a) * r, h / 2, Math.sin(a) * r);
      parts.push(clean(colorize(st, (v, c) => c.setRGB(0.12, 0.25, 0.06))));
      const bl = new THREE.IcosahedronGeometry(0.035, 0); bl.translate(Math.cos(a) * r, h + 0.01, Math.sin(a) * r);
      parts.push(clean(colorize(bl, (v, c) => c.setRGB(1, 1, 1))));
    }
    const fg = mergeGeometries(parts, false);
    const pal = [0xf2efe8, 0xe8b4c4, 0xf0d060, 0xc8403a, 0x9a7ac8, 0xf6f2f0];
    const im = new THREE.InstancedMesh(fg, new THREE.MeshLambertMaterial({ vertexColors: true }), flowersAt.length);
    flowersAt.forEach(([x, z], i) => {
      im.setMatrixAt(i, new THREE.Matrix4().compose(V(x, ground(x, z), z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rng() * 6), V(1, 1, 1).multiplyScalar(0.9 + rng() * 0.5)));
      const c = new THREE.Color(pal[(rng() * pal.length) | 0]); im.setColorAt(i, c);
    });
    // (the instance tint multiplies the stems as well; the palette is pale, so they stay a dark green)
    im.name = 'cem-flowers'; root.add(im);
  }

  // ------------------------------------------------------------ trees: tall mossy evergreens and broad soft canopies.
  // Foliage is alpha-cut cards painted with needle sprays / leaf clusters (cheap, ragged real silhouettes), wrapped
  // round a dark inner core, with spherical normals so each canopy shades as one volume; the fog turns them grey.
  {
    const prepT = (g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); return g; };
    const bark = (g, mossTo) => colorize(g, (v, c) => { const k = fbm3(v.x * 5, v.y * 1.2, v.z * 5, 2) * 0.5 + 0.5; c.setRGB(0.13 + 0.05 * k, 0.11 + 0.04 * k, 0.09 + 0.03 * k); if (v.y < mossTo && fbm3(v.x * 3, v.y * 0.8, v.z * 3, 2) > -0.15) c.lerp(new THREE.Color(0.2, 0.3, 0.12), 0.75); });
    const tr = mulberry32(77);
    // painted foliage
    const sprayTex = canvasTexture(256, 128, (x, w, h) => {
      x.clearRect(0, 0, w, h); x.lineCap = 'round';
      const stem = (u) => h / 2 + Math.sin(u * 3.1) * 4;
      for (let pass = 0; pass < 2; pass++) for (let u = 6; u < w - 4; u += 5) {
        const t = u / w, env = Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.05)) * (h * 0.46), y0 = stem(u);
        for (const sd of [-1, 1]) {
          const L = env * (0.55 + tr() * 0.5), ang = (0.55 + tr() * 0.5) * sd, ex = u + Math.cos(ang) * L * 0.7, ey = y0 + Math.sin(ang) * L;
          const g = 38 + tr() * 40 | 0; x.strokeStyle = `rgb(${g * 0.55 | 0},${g + 20 | 0},${g * 0.6 | 0})`; x.lineWidth = 1.4;
          x.beginPath(); x.moveTo(u, y0); x.quadraticCurveTo(u + (ex - u) * 0.3, y0 + (ey - y0) * 0.7, ex, ey); x.stroke();
          for (let k = 0; k < 9; k++) { const q = k / 9, nx = u + (ex - u) * q, ny = y0 + (ey - y0) * q, nl = 3 + tr() * 4, na = ang + (tr() - 0.5) * 1.6;
            const gg = 50 + tr() * 70 | 0; x.strokeStyle = `rgb(${gg * 0.5 | 0},${gg + 25 | 0},${gg * 0.55 | 0})`; x.lineWidth = 1.1 + pass * 0.4;
            x.beginPath(); x.moveTo(nx, ny); x.lineTo(nx + Math.cos(na) * nl, ny + Math.sin(na) * nl); x.stroke(); }
        }
      }
      x.strokeStyle = 'rgb(48,38,28)'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, stem(0)); for (let u = 0; u < w * 0.9; u += 8) x.lineTo(u, stem(u)); x.stroke();
    }, { wrap: false });
    const leafTex = canvasTexture(256, 256, (x, w, h) => {
      x.clearRect(0, 0, w, h);
      for (let i = 0; i < 1400; i++) {
        const a = tr() * 6.283, rr = Math.sqrt(tr()) * (w * 0.44) * (0.8 + 0.25 * Math.sin(a * 3 + 1) + 0.15 * Math.sin(a * 7)), px = w / 2 + Math.cos(a) * rr, py = h / 2 + Math.sin(a) * rr;
        const lit = 0.65 + 0.35 * (1 - py / h) + (tr() - 0.5) * 0.3, g = 70 * lit + tr() * 30;
        x.fillStyle = `rgb(${g * 0.55 | 0},${g + 15 | 0},${g * 0.45 | 0})`;
        x.beginPath(); x.ellipse(px, py, 3 + tr() * 4, 1.6 + tr() * 2, tr() * 6.28, 0, 6.283); x.fill();
      }
    }, { wrap: false });
    const fernTex = canvasTexture(64, 256, (x, w, h) => {
      x.clearRect(0, 0, w, h); x.lineCap = 'round';
      for (let v = 8; v < h - 4; v += 4) { const t = v / h, L = (w * 0.46) * Math.sin(Math.PI * Math.min(1, (1 - t) * 1.05 + 0.04)); const g = 60 + tr() * 50 | 0;
        x.strokeStyle = `rgb(${g * 0.5 | 0},${g + 30 | 0},${g * 0.35 | 0})`; x.lineWidth = 3.2 * (0.4 + (1 - t) * 0.6);
        for (const sd of [-1, 1]) { x.beginPath(); x.moveTo(w / 2, h - v); x.quadraticCurveTo(w / 2 + sd * L * 0.6, h - v - 2, w / 2 + sd * L, h - v - 7); x.stroke(); } }
      x.strokeStyle = 'rgb(50,70,28)'; x.lineWidth = 2; x.beginPath(); x.moveTo(w / 2, h); x.lineTo(w / 2, 4); x.stroke();
    }, { wrap: false });
    const folMat = (map) => new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide });
    // a bent card strip: pts[] centre line, wid[] half widths, across = unit vector across
    const strip = (P, N, U, C, I, pts, wid, across, nrm, col) => {
      const b = P.length / 3;
      pts.forEach((p, k) => { const u = k / (pts.length - 1);
        for (const s of [-1, 1]) { P.push(p.x + across.x * wid[k] * s, p.y + across.y * wid[k] * s, p.z + across.z * wid[k] * s); const n = nrm(p); N.push(n.x, n.y, n.z); U.push(u, s < 0 ? 0 : 1); C.push(col[0], col[1], col[2]); } });
      for (let k = 0; k < pts.length - 1; k++) { const a = b + k * 2; I.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    };
    const toGeo = (P, N, U, C, I) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g; };
    const fir = (seed, n, H) => {
      const r = mulberry32(seed), wood = [];
      const trunk = new THREE.CylinderGeometry(0.1, 0.36, H, 9, 10); trunk.translate(0, H / 2, 0);
      { const p = trunk.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + 0.12 * Math.sin(y * 0.4 + seed)); } trunk.computeVertexNormals(); }
      wood.push(prepT(bark(trunk, 3.5)));
      // dark inner mass so the canopy isn't see-through
      for (let i = 0; i < 5; i++) { const t = i / 5, R = 1.5 * Math.pow(1 - t, 0.9) + 0.25, b = blobGeometry(1, { detail: 1, noise: 0.45, noiseScale: 1.6, seed: seed * 5 + i, squash: [R * 0.42, H * 0.09, R * 0.42] }); b.translate(0, H * (0.36 + 0.6 * t), 0); wood.push(prepT(colorize(b, (v, c) => c.setRGB(0.03, 0.06, 0.035)))); }
      const P = [], N = [], Uv = [], C = [], I = [], cy = H * 0.62;
      for (let i = 0; i < n; i++) {
        const t = Math.min(1, (i + r()) / n), y = H * (0.26 + 0.72 * t), L = (2.5 * Math.pow(1 - t, 0.85) + 0.45) * (0.75 + r() * 0.5), a = i * 2.39996 + r() * 0.6;
        const dx = -Math.sin(a), dz = -Math.cos(a), droop = 0.25 + r() * 0.35, lift = (r() - 0.3) * 0.25;
        const pts = [0, 0.33, 0.66, 1].map((q) => V(dx * (0.08 + L * q), y + L * (lift * q - droop * q * q), dz * (0.08 + L * q)));
        const w = L * (0.28 + r() * 0.12), across = V(dz, (r() - 0.5) * 0.5, -dx).normalize();
        const k = 0.75 + r() * 0.45, moss = r() < 0.25 ? 1 : 0;
        const nf = (p) => V(p.x, (p.y - cy) * 0.35 + 0.6, p.z).normalize(), col = [k * (0.85 + moss * 0.25), k * (1 + moss * 0.15), k * 0.85];
        strip(P, N, Uv, C, I, pts, [w * 0.5, w * 0.95, w * 0.85, w * 0.45], across, nf, col);
        strip(P, N, Uv, C, I, pts.map((p) => p.clone().add(V(0, -0.06 * L, 0))), [w * 0.35, w * 0.7, w * 0.6, w * 0.3], V().crossVectors(across, V(dx, 0, dz)).normalize(), nf, col.map((c) => c * 0.8));
      }
      return { wood: mergeGeometries(wood, false), fol: toGeo(P, N, Uv, C, I) };
    };
    const broad = (seed, H) => {
      const r = mulberry32(seed), wood = [];
      const trunk = new THREE.CylinderGeometry(0.18, 0.42, H * 0.62, 8, 6); trunk.translate(0, H * 0.31, 0); wood.push(prepT(bark(trunk, 1.5)));
      const clumps = [];
      for (let i = 0; i < 8; i++) { const a = r() * 6.28, rr = i === 0 ? 0 : 1.0 + r() * 2.6, y = H * (0.62 + r() * 0.3) + (i === 0 ? 1 : 0), s = 1.3 + r() * 1.3; clumps.push([V(Math.cos(a) * rr, y, Math.sin(a) * rr), s]);
        const br = new THREE.CatmullRomCurve3([V(0, H * 0.5, 0), V(Math.cos(a) * rr * 0.5, (H * 0.5 + y) / 2 + 0.3, Math.sin(a) * rr * 0.5), V(Math.cos(a) * rr * 0.9, y - s * 0.3, Math.sin(a) * rr * 0.9)]);
        wood.push(prepT(bark(sweepGeometry(br, { tubular: 6, radial: 5, radius: (t) => 0.16 * (1 - t * 0.7) }), 0)));
        const b = blobGeometry(s * 0.75, { detail: 1, noise: 0.4, noiseScale: 1.4, seed: seed * 9 + i, squash: [1, 0.7, 1] }); b.translate(clumps[i][0].x, y, clumps[i][0].z); wood.push(prepT(colorize(b, (v, c) => c.setRGB(0.03, 0.05, 0.03)))); }
      const cen = V(0, H * 0.78, 0), P = [], N = [], Uv = [], C = [], I = [];
      for (const [c0, s] of clumps) for (let k = 0; k < 15; k++) {
        const d = V(r() - 0.5, (r() - 0.35) * 0.8, r() - 0.5).normalize(), p = c0.clone().addScaledVector(d, s * (0.55 + r() * 0.4)), sz = s * (0.55 + r() * 0.35);
        const ax = V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), ay = V().crossVectors(ax, d).normalize();
        const kk = 0.7 + r() * 0.45 + d.y * 0.15, b = P.length / 3, n = p.clone().sub(cen).normalize();
        for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const q = p.clone().addScaledVector(ax, (u - 0.5) * sz * 2).addScaledVector(ay, (v - 0.5) * sz * 2); P.push(q.x, q.y, q.z); N.push(n.x, n.y, n.z); Uv.push(u, v); C.push(kk, kk, kk * 0.9); }
        I.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      return { wood: mergeGeometries(wood, false), fol: toGeo(P, N, Uv, C, I) };
    };
    const woodMat = new THREE.MeshLambertMaterial({ vertexColors: true }), firMat = folMat(sprayTex), leafMat = folMat(leafTex);
    const nB = mobile ? 60 : 110;
    const firs = [fir(3, nB, 14), fir(8, nB, 12)], broads = [broad(5, 9), broad(9, 11)];
    const spotsF = [[-12.5, -11.5, 1.1, 0], [-7.5, -12.2, 1.0, 1], [-11, -5.8, 0.85, 0]], spotsB = [[12.5, -13, 1.0, 0], [15.5, 4, 0.9, 1], [-16, 6.5, 1.05, 0]];
    const far = mobile ? 12 : 18, xs = [];
    for (let i = 0; i < far; i++) { const a = (i / far) * Math.PI * 2 + rng() * 0.3, r = 22 + rng() * 12; (i % 3 === 0 ? spotsB : spotsF).push([Math.cos(a) * r, Math.sin(a) * r, 0.85 + rng() * 0.45, i % 2]); }
    { // the far ground: a few groves with plenty of open grass between them, and some lone trees (own random stream)
      const groves = mobile ? 4 : 6;
      for (let g = 0; g < groves; g++) { const a = xr() * Math.PI * 2, r = 26 + xr() * 26, cx = Math.cos(a) * r, cz = Math.sin(a) * r * 0.95, n = 3 + Math.floor(xr() * (mobile ? 3 : 5));
        for (let i = 0; i < n; i++) { const q = xr() * 6.28, d = 1 + xr() * 4.5; xs.push([cx + Math.cos(q) * d, cz + Math.sin(q) * d, 0.8 + xr() * 0.55, (g + i) % 2]); } }
      for (let i = 0, lone = mobile ? 5 : 9; i < lone; i++) { const a = xr() * Math.PI * 2, r = 22 + xr() * 32; xs.push([Math.cos(a) * r, Math.sin(a) * r * 0.95, 0.8 + xr() * 0.5, i % 2]); }
      for (const t of xs) (xr() < 0.4 ? spotsB : spotsF).push(t);
      // (the kind index above picks the instanced geometry: [0|1])
    }
    const plant = (geos, spots, name, near, fmat) => geos.forEach((geo, gi) => {
      const sel = spots.filter((s) => s[3] === gi); if (!sel.length) return;
      const a = new THREE.InstancedMesh(geo.wood, woodMat, sel.length), b = new THREE.InstancedMesh(geo.fol, fmat, sel.length);
      sel.forEach(([x, z, s], i) => { const m = new THREE.Matrix4().compose(V(x, ground(x, z) - 0.2, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rng() * 6), V(s, s * (0.9 + rng() * 0.25), s)); a.setMatrixAt(i, m); b.setMatrixAt(i, m);
        if (near && Math.hypot(x, z) < CEM_R) ob(x, z, 0.45 * s); const k = 0.8 + rng() * 0.35; b.setColorAt(i, new THREE.Color(k, k, k)); });
      a.name = name + 'wood-' + gi; b.name = name + gi; root.add(a, b);
    });
    plant(firs, spotsF, 'cem-firs-', true, firMat); plant(broads, spotsB, 'cem-broad-', true, leafMat);
    for (const [x, z] of spotsF.slice(0, 3)) for (let q = 0; q < 10; q++) longAt.push([x + (rng() - 0.5) * 2, z + (rng() - 0.5) * 2]);
    // ferns around the old plot: arching painted fronds
    const P = [], N = [], Uv = [], C = [], I = [];
    for (let f = 0; f < 7; f++) { const a = (f / 7) * Math.PI * 2 + tr() * 0.4, dx = Math.cos(a), dz = Math.sin(a), L = 0.55 + tr() * 0.25, rise = 0.5 + tr() * 0.3;
      const pts = [0, 0.25, 0.5, 0.75, 1].map((q) => V(dx * L * q, rise * Math.sin(q * 2.3) * L, dz * L * q));
      strip(P, N, Uv, C, I, pts, [0.03, 0.09, 0.11, 0.08, 0.03], V(-dz, 0, dx), () => V(0, 1, 0), [0.7, 0.75, 0.6]); }
    // (the strip's u runs along the frond; the fern texture runs along v - swap)
    for (let i = 0; i < Uv.length; i += 2) { const u = Uv[i]; Uv[i] = Uv[i + 1]; Uv[i + 1] = u; }
    const fern = toGeo(P, N, Uv, C, I);
    const nF = mobile ? 26 : 50, fi = new THREE.InstancedMesh(fern, folMat(fernTex), nF);
    for (let i = 0; i < nF; i++) { const a = rng() * Math.PI * 2, r = 1.5 + rng() * 5; const x = -9.5 + Math.cos(a) * r, z = -9.5 + Math.sin(a) * r * 0.8; if (Math.hypot(x + 9, z + 8.7) < 1.4) { i--; continue; } fi.setMatrixAt(i, new THREE.Matrix4().compose(V(x, ground(x, z), z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rng() * 6), V(1, 1, 1).multiplyScalar(0.5 + rng() * 0.45))); }
    fi.name = 'cem-ferns'; root.add(fi);
  }
  // mushrooms at the feet of the firs and in the damp by the stones
  {
    const st = new THREE.CylinderGeometry(0.015, 0.02, 0.07, 5); st.translate(0, 0.035, 0);
    const cp = new THREE.SphereGeometry(0.045, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2); cp.scale(1, 0.6, 1); cp.translate(0, 0.065, 0);
    const mg = mergeGeometries([clean(colorize(st, (v, c) => c.setRGB(0.75, 0.7, 0.6))), clean(colorize(cp, (v, c) => c.setRGB(0.55, 0.38, 0.22)))], false);
    const N = mobile ? 14 : 24, im = new THREE.InstancedMesh(mg, new THREE.MeshLambertMaterial({ vertexColors: true }), N);
    for (let i = 0; i < N; i++) { const base = i % 3 === 0 ? [-12.5, -11.5] : i % 3 === 1 ? [-7.5, -12.2] : [-11, -5.8]; const x = base[0] + (rng() - 0.5) * 2.4, z = base[1] + (rng() - 0.5) * 2.4;
      im.setMatrixAt(i, new THREE.Matrix4().compose(V(x, ground(x, z) - 0.01, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rng() * 6), V(1, 1, 1).multiplyScalar(0.7 + rng() * 1.2))); }
    im.name = 'cem-mushrooms'; root.add(im);
  }

  // ------------------------------------------------------------ the chain-link fence along the road side
  {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    x.strokeStyle = 'rgba(200,205,205,1)'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, 32); x.lineTo(32, 0); x.lineTo(64, 32); x.lineTo(32, 64); x.closePath(); x.stroke();
    const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
    const pts = []; for (let a = -0.95; a <= 0.95; a += 0.19) pts.push([Math.sin(a) * 19.5, Math.cos(a) * 18.5]);
    const fpos = [], fuv = [], fidx = []; let u = 0;
    pts.forEach(([px, pz], i) => { const y = ground(px, pz); if (i > 0) u += Math.hypot(px - pts[i - 1][0], pz - pts[i - 1][1]); fpos.push(px, y + 0.05, pz, px, y + 1.85, pz); fuv.push(u / 0.18, 0, u / 0.18, 1.8 / 0.18); if (i > 0) { const k = i * 2; fidx.push(k - 2, k, k - 1, k - 1, k, k + 1); } });
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(fuv, 2)); fg.setIndex(fidx); fg.computeVertexNormals();
    const mesh = new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.45, transparent: false, side: THREE.DoubleSide, color: 0x8a8f90 }));
    mesh.name = 'cem-fence'; root.add(mesh);
    const post = clean(colorize(new THREE.CylinderGeometry(0.03, 0.03, 2.0, 6).translate(0, 1.0, 0), (v, cc) => cc.setRGB(0.3, 0.31, 0.31)));
    const pi = new THREE.InstancedMesh(post, new THREE.MeshLambertMaterial({ vertexColors: true }), pts.length);
    pts.forEach(([px, pz], i) => pi.setMatrixAt(i, new THREE.Matrix4().makeTranslation(px, ground(px, pz), pz)));
    pi.name = 'cem-fence-posts'; root.add(pi);
  }

  // ------------------------------------------------------------ sky: soft overcast with slow clouds (no fog on it)
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime: U.time, uHorizon: { value: new THREE.Color(0.3, 0.32, 0.32) }, uZenith: { value: new THREE.Color(0.2, 0.33, 0.55) } },
    vertexShader: /* glsl */`varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`varying vec3 vD; uniform float uTime; uniform vec3 uHorizon; uniform vec3 uZenith;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * n(p); p *= 2.03; a *= 0.5; } return s; }
      void main(){ vec3 d = normalize(vD); float up = clamp(d.y, 0.0, 1.0);
        vec2 q = d.xz / max(0.12, d.y + 0.25) * 4.5 + vec2(uTime * 0.012, uTime * 0.005);
        float c = fbm(q); float c2 = fbm(q * 2.3 + 4.0);
        // pale fog all round; overhead the fog thins to blue with soft white clouds
        vec3 col = mix(uHorizon, uZenith, smoothstep(0.45, 0.95, up));
        float cl = smoothstep(0.38, 0.72, c + 0.14 * c2);
        col = mix(col, vec3(0.86, 0.87, 0.88), cl * smoothstep(0.4, 0.85, up));
        gl_FragColor = vec4(col, 1.0); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), skyMat); sky.name = 'cem-sky'; sky.frustumCulled = false; sky.renderOrder = -10; root.add(sky);

  // ------------------------------------------------------------ the open grave (only when it opens)
  let grave = null;
  /** Open the ground at world (x, z), long axis along `yaw` (the way you were walking). */
  function openGrave(x, z, yaw) {
    const lx = x - CEM.x, lz = z - CEM.z, gy = ground(lx, lz);
    const len = 2.1, wid = 0.95, dep = 1.9;
    const fwd = V(-Math.sin(yaw), 0, -Math.cos(yaw)); // the player's forward (yaw convention)
    HOLE.uHole.value.set(x, z, len / 2, wid / 2); HOLE.uHoleDir.value.set(fwd.x, fwd.z);
    const g = new THREE.Group(); g.position.set(lx, gy, lz); g.rotation.y = yaw; root.add(g);
    // walls and floor of rough, damp earth: lumpy, with stones and dark root-threads in the soil colour,
    // darker toward the bottom; a mat of turf at the rim with grass hanging over the edge
    const box = new THREE.BoxGeometry(wid, dep + 0.25, len, 10, 22, 20); box.translate(0, -dep / 2 + 0.12, 0);
    { const p = box.attributes.position; const n = V(0, 0, 0);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), zz = p.getZ(i);
        const lump = 0.05 * fbm3(x * 2.2 + 3, y * 2.2, zz * 2.2, 3) + 0.018 * fbm3(x * 9, y * 9, zz * 9, 2);
        n.set(Math.abs(x) > wid / 2 - 1e-3 ? -Math.sign(x) : 0, y < -dep + 0.15 ? 1 : 0, Math.abs(zz) > len / 2 - 1e-3 ? -Math.sign(zz) : 0);
        const top = Math.max(0, y) > 0.05 ? 0 : 1; // keep the very rim straight (it meets the hole in the turf)
        p.setXYZ(i, x + n.x * lump * top, y + n.y * lump, zz + n.z * lump * top);
      } }
    const idx = []; const grp = box.groups; for (const gr of grp) if (gr.materialIndex !== 2) for (let i = gr.start; i < gr.start + gr.count; i++) idx.push(box.index.array[i]);
    box.setIndex(idx); box.clearGroups(); box.computeVertexNormals();
    colorize(box, (v, c) => {
      const k = fbm3(v.x * 6, v.y * 6, v.z * 6, 3) * 0.5 + 0.5, d = Math.min(1, -v.y / dep);
      c.setRGB(0.27 + 0.08 * k, 0.19 + 0.05 * k, 0.12 + 0.03 * k).multiplyScalar(1 - 0.5 * d);
      const pebble = fbm3(v.x * 18, v.y * 18, v.z * 18, 1); if (pebble > 0.42) c.lerp(new THREE.Color(0.42, 0.4, 0.36), 0.6); // stones in the soil
      const clay = fbm3(v.x * 1.5, v.y * 4, v.z * 1.5, 2); if (clay > 0.2) c.lerp(new THREE.Color(0.36, 0.25, 0.14), 0.35); // clay bands
      if (v.y > -0.22) c.lerp(new THREE.Color(0.1, 0.08, 0.05), 0.7 * (1 + v.y / 0.22) ** 0.6); // dark loam under the turf
    });
    { const uv = box.attributes.uv, p = box.attributes.position, nn = box.attributes.normal; // metre uvs per wall
      for (let i = 0; i < p.count; i++) { const ax = Math.abs(nn.getX(i)) > 0.5; uv.setXY(i, (ax ? p.getZ(i) : p.getX(i)) * 1.6, p.getY(i) * 1.6 + (ax ? 0.3 : 0)); } }
    const dirtH = tileableHeight(256, 5, 41, 5);
    const dirtMap = canvasTexture(256, 256, (x, w, h) => { const im = x.createImageData(w, h), r2 = mulberry32(9);
      for (let i = 0; i < w * h; i++) { const v = dirtH[i], k = Math.min(1, 0.78 + 0.35 * v); im.data[i * 4] = 250 * k; im.data[i * 4 + 1] = 238 * k; im.data[i * 4 + 2] = 222 * k; im.data[i * 4 + 3] = 255; }
      x.putImageData(im, 0, 0);
      for (let i = 0; i < 160; i++) { const g0 = 170 + r2() * 85 | 0; x.fillStyle = `rgb(${g0},${g0 * 0.95 | 0},${g0 * 0.88 | 0})`; x.beginPath(); x.ellipse(r2() * w, r2() * h, 1 + r2() * 4, 1 + r2() * 3, r2() * 3, 0, 6.3); x.fill(); }
      x.strokeStyle = 'rgba(40,28,18,0.55)'; for (let i = 0; i < 26; i++) { x.lineWidth = 0.6 + r2(); x.beginPath(); let px = r2() * w, py = r2() * h; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (r2() - 0.5) * 22; py += r2() * 14; x.lineTo(px, py); } x.stroke(); }
    });
    const dirtN = heightToNormalTexture(dirtH, 256, 4.5);
    const earth = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ vertexColors: true, map: dirtMap, normalMap: dirtN, normalScale: new THREE.Vector2(1.4, 1.4), roughness: 0.95, side: THREE.BackSide })); g.add(earth);
    // grass at the rim: dense little tufts on the edge, blades leaning in and hanging over
    {
      const bp = [], bc = [], N = mobile ? 900 : 1600;
      for (let i = 0; i < N; i++) {
        const side = i % 4, t = rng() * 2.1 - 1.05;
        const px = side < 2 ? (side === 0 ? -wid / 2 : wid / 2) : t * wid / 2, pz = side < 2 ? t * len / 2 : (side === 2 ? -len / 2 : len / 2);
        const inx = side === 0 ? 1 : side === 1 ? -1 : 0, inz = side === 2 ? 1 : side === 3 ? -1 : 0;
        const back = rng() * 0.12, h = 0.07 + rng() * 0.2, drape = rng() < 0.3, w = 0.006 + rng() * 0.008, sl = (rng() - 0.5) * 0.1;
        const bx = px - inx * back, bz = pz - inz * back;
        const lean = drape ? 0.7 + rng() * 0.5 : 0.1 + rng() * 0.45;
        const mx = bx + inx * h * lean * 0.45 + inz * sl * 0.5, mz = bz + inz * h * lean * 0.45 + inx * sl * 0.5, my = h * (drape ? 0.55 : 0.6);
        const tx = bx + inx * h * lean + inz * sl, tz = bz + inz * h * lean + inx * sl, ty = drape ? h * 0.15 - rng() * 0.12 : h;
        // two segments: a wide base quad and a pointed tip
        const sx = inz * w, sz = inx * w;
        bp.push(bx - sx, 0, bz - sz, bx + sx, 0, bz + sz, mx + sx * 0.7, my, mz + sz * 0.7, bx - sx, 0, bz - sz, mx + sx * 0.7, my, mz + sz * 0.7, mx - sx * 0.7, my, mz - sz * 0.7,
          mx - sx * 0.7, my, mz - sz * 0.7, mx + sx * 0.7, my, mz + sz * 0.7, tx, ty, tz);
        const gk = 0.8 + rng() * 0.45, yel = rng() * 0.12;
        const c0 = [0.05 * gk, 0.1 * gk, 0.03 * gk], c1 = [(0.12 + yel) * gk, 0.22 * gk, 0.06 * gk], c2 = [(0.22 + yel) * gk, 0.36 * gk, 0.1 * gk];
        bc.push(...c0, ...c0, ...c1, ...c0, ...c1, ...c1, ...c1, ...c1, ...c2);
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3));
      // unlit (seen from below they are backlit against the sky; lit normals would turn them black)
      g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
      // the turf's cut edge: a dark band of root-mat just under the rim
      const lip = new THREE.BoxGeometry(wid + 0.002, 0.12, len + 0.002, 6, 1, 12); lip.translate(0, -0.05, 0);
      { const ix = []; for (const gr of lip.groups) if (gr.materialIndex !== 2 && gr.materialIndex !== 3) for (let i = gr.start; i < gr.start + gr.count; i++) ix.push(lip.index.array[i]); lip.setIndex(ix); lip.clearGroups(); }
      colorize(lip, (v, c) => { const k = fbm3(v.x * 20, v.y * 20, v.z * 20, 1) * 0.5 + 0.5; const top = Math.max(0, Math.min(1, (v.y + 0.02) / 0.03)); c.setRGB(0.09 + 0.05 * k, 0.11 + 0.06 * k, 0.04 + 0.02 * k).lerp(new THREE.Color(0.12 + 0.05 * k, 0.2 + 0.07 * k, 0.06), top); });
      g.add(new THREE.Mesh(lip, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.BackSide })));
    }
    grave = { group: g, center: V(x, CEM.y + gy, z), yaw, depth: dep, len, wid };
    return grave;
  }

  // ------------------------------------------------------------ signs (hand-lettered, part of the world): CEM_SIGNS above
  const signs = CEM_SIGNS.map((d) => {
    const yaw = d.yaw ?? Math.atan2(CEM_SPAWN.x - d.at[0], CEM_SPAWN.z - d.at[1]);
    const s = buildSign({ lines: d.lines, kind: d.kind, x: d.at[0], y: ground(d.at[0], d.at[1]), z: d.at[1], yaw, quality });
    root.add(s.group); ob(d.at[0], d.at[1], s.obstacle.r * 0.6); return s;
  });

  root.userData.longGrass(longAt); // the longer grass the mower missed, round stones and trees
  const meshes = []; root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  return {
    root, signs, center: CEM.clone(), floorFn, ground, openGrave, get grave() { return grave; }, sky, spawn: W(CEM_SPAWN.x, CEM_SPAWN.z), spawnYaw: CEM_SPAWN.yaw,
    /** is there room for the grave here (no stone/tree/bench in the way)? */
    clearAt(x, z, yaw) {
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      for (const o of obstacles) { const dx = o.x - x, dz = o.z - z; const a = dx * fx + dz * fz, b = dx * fz - dz * fx; if (Math.abs(a) < 1.05 + o.r + 0.08 && Math.abs(b) < 0.48 + o.r + 0.08) return false; }
      return floorFn(x, z) !== null;
    },
    update(camera) { if (camera) sky.position.copy(camera.position).sub(CEM); },
    dispose() {
      collision.grounds = collision.grounds.filter((g) => g !== floorFn);
      collision.obstacles = collision.obstacles.filter((o) => !obstacles.includes(o));
      root.traverse((o) => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach((m) => { m.map?.dispose(); m.dispose(); }); });
      scene.remove(root); HOLE.uHole.value.set(0, 0, 0, 0);
    },
  };
}
