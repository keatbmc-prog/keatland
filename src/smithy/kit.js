// Small builders for the Smithy: vertex-coloured, box-mapped parts merged per material (one draw call per
// material for everything that does not move), corrugated tin, procedural textures.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, tileableHeight, heightToNormalTexture } from '../materials/textures.js';
import { mulberry32 } from '../core/noise.js';

export const rng = mulberry32(1907);
export const rnd = (a = 1) => (rng() - 0.5) * 2 * a;
const _c = new THREE.Color(), _p = new THREE.Vector3(), _n = new THREE.Vector3();

/** finish a part: box-mapped UVs in metres * uvScale, vertex colours (a colour, or fn(p, n, out) -> Color) */
export function fin(g, color, uvScale = 1) {
  if (g.index) g = g.toNonIndexed();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  const P = g.attributes.position, N = g.attributes.normal, n = P.count;
  const uv = new Float32Array(n * 2), col = new Float32Array(n * 3), fixed = typeof color === 'function' ? null : new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    _p.fromBufferAttribute(P, i); _n.fromBufferAttribute(N, i);
    const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
    if (ay >= ax && ay >= az) { uv[i * 2] = _p.x * uvScale; uv[i * 2 + 1] = _p.z * uvScale; }
    else if (ax >= az) { uv[i * 2] = _p.z * uvScale; uv[i * 2 + 1] = _p.y * uvScale; }
    else { uv[i * 2] = _p.x * uvScale; uv[i * 2 + 1] = _p.y * uvScale; }
    const c = fixed ?? color(_p, _n, _c) ?? _c; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
/** a bucket of parts for one material */
export class Bin {
  constructor() { this.parts = []; }
  add(g, color, uvScale = 1) { this.parts.push(fin(g, color, uvScale)); return this; }
  mesh(material, name) { if (!this.parts.length) return null; const m = new THREE.Mesh(mergeGeometries(this.parts, false), material); this.parts.forEach((p) => p.dispose()); this.parts = []; m.name = name; return m; }
}
// placing helpers: a geometry transformed (size / position / euler)
export function box(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, seg = [1, 1, 1]) { const g = new THREE.BoxGeometry(w, h, d, ...seg); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; }
export function cyl(r0, r1, h, x, y, z, seg = 10, rx = 0, ry = 0, rz = 0, open = false) { const g = new THREE.CylinderGeometry(r0, r1, h, seg, 1, open); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; }
export function lump(r, x, y, z, amt = 0.25, seed = 1, sx = 1, sy = 1, sz = 1, detail = 1) {
  let g = new THREE.IcosahedronGeometry(r, detail); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
  const R = mulberry32(seed), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const k = 1 + (R() - 0.5) * 2 * amt; P.setXYZ(i, P.getX(i) * k * sx, P.getY(i) * k * sy, P.getZ(i) * k * sz); }
  g.translate(x, y, z); g.computeVertexNormals(); return g;
}
/** a sheet of corrugated tin, w wide (ridges across w), h tall, in its XY plane (normal +z), centred */
export function corrugated(w, h, { pitch = 0.068, depth = 0.012, rows = 1, dent = 0, seed = 1 } = {}) {
  const cols = Math.max(4, Math.round((w / pitch) * 6)), g = new THREE.PlaneGeometry(w, h, cols, rows);
  const P = g.attributes.position, R = mulberry32(seed), dx = R() * 9, dy = R() * 9;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i);
    let z = Math.sin((x / pitch) * Math.PI * 2) * depth * 0.5;
    if (dent) z += dent * Math.exp(-((x - dx % w + w / 2) ** 2 + (y - dy % h + h / 2) ** 2) * 6) * 0.08; // a dent where something hit it once
    z += Math.sin(y * 1.7 + dx) * 0.006 + Math.sin(x * 0.9 + dy) * 0.004; // nothing is flat
    P.setZ(i, z);
  }
  g.computeVertexNormals(); return g;
}
/** procedural textures (canvas): rust on tin, weathered wood, dirt floor, brick */
export function textures(quality) {
  const S = quality?.mobile ? 256 : 512, R = mulberry32(77);
  const speck = (ctx, n, cols, rmin, rmax, a = 1) => { for (let i = 0; i < n; i++) { ctx.globalAlpha = a * (0.3 + R() * 0.7); ctx.fillStyle = cols[Math.floor(R() * cols.length)]; const r = rmin + R() * (rmax - rmin); ctx.beginPath(); ctx.ellipse(R() * S, R() * S, r, r * (0.4 + R() * 0.8), R() * 3, 0, 7); ctx.fill(); } ctx.globalAlpha = 1; };
  const rust = canvasTexture(S, S, (ctx) => {
    ctx.fillStyle = '#8e8b83'; ctx.fillRect(0, 0, S, S); // old galvanized tin
    speck(ctx, 260, ['#a9a69c', '#77746c', '#9b988e', '#6a6862'], S * 0.01, S * 0.05, 0.45); // the spangle, gone dull
    for (let b = 0; b < 3; b++) { const y0 = R() * S; const g = ctx.createLinearGradient(0, y0 - S * 0.12, 0, y0 + S * 0.12); g.addColorStop(0, 'rgba(140,72,30,0)'); g.addColorStop(0.5, 'rgba(140,72,30,0.55)'); g.addColorStop(1, 'rgba(140,72,30,0)'); ctx.fillStyle = g; ctx.fillRect(0, y0 - S * 0.12, S, S * 0.24); } // where the water sat
    speck(ctx, 700, ['#9a5226', '#7a3c1a', '#b4662e', '#5e2e14', '#c07a3a'], S * 0.003, S * 0.022, 0.75); // rust blooms
    for (let i = 0; i < 90; i++) { const x = R() * S, y = R() * S, l = S * (0.1 + R() * 0.45); const g = ctx.createLinearGradient(x, y, x, y + l); g.addColorStop(0, 'rgba(150,74,28,0.75)'); g.addColorStop(1, 'rgba(150,74,28,0)'); ctx.fillStyle = g; ctx.fillRect(x, y, 1 + R() * S * 0.008, l); } // streaks down from the nail holes
    speck(ctx, 900, ['#3a1c0c', '#4a240e', '#2a1408'], 0.4, 1.8, 0.85); // pits
  });
  const wood = canvasTexture(S, S, (ctx) => {
    ctx.fillStyle = '#8a7a66'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 140; i++) { const y = R() * S; ctx.strokeStyle = R() < 0.5 ? 'rgba(60,46,34,0.45)' : 'rgba(170,156,136,0.35)'; ctx.lineWidth = 0.6 + R() * 2.2; ctx.beginPath(); ctx.moveTo(0, y); for (let x = 0; x <= S; x += S / 16) ctx.lineTo(x, y + Math.sin(x * 0.02 + i) * 3 + (R() - 0.5) * 2); ctx.stroke(); }
    speck(ctx, 18, ['#3e2e20', '#2c2016'], S * 0.008, S * 0.025, 0.8); // knots, nail holes
  });
  const dirt = canvasTexture(S, S, (ctx) => {
    ctx.fillStyle = '#5a4a3a'; ctx.fillRect(0, 0, S, S);
    speck(ctx, 500, ['#6b5844', '#4a3c2e', '#735f49', '#3e3226'], S * 0.005, S * 0.05, 0.55);
    speck(ctx, 900, ['#2a2320', '#1a1614', '#806a52', '#9a8466'], 0.5, 2.5, 0.8); // grit, scale flakes, coal crumbs
  });
  const dh = tileableHeight(quality?.mobile ? 64 : 128, 6, 31, 4);
  const dirtN = heightToNormalTexture(dh, quality?.mobile ? 64 : 128, 2.5);
  const brick = canvasTexture(S, S, (ctx) => {
    ctx.fillStyle = '#4a3a32'; ctx.fillRect(0, 0, S, S);
    const bh = S / 8, bw = S / 4;
    for (let r = 0; r < 8; r++) for (let c = -1; c < 5; c++) { const x = c * bw + (r % 2) * bw / 2; const t = R(); ctx.fillStyle = t < 0.3 ? '#8a4a34' : t < 0.6 ? '#7a3e2c' : t < 0.85 ? '#965a40' : '#c4b090'; ctx.fillRect(x + 3, r * bh + 3, bw - 6, bh - 6); }
    speck(ctx, 300, ['#2a1a14', '#1a1210', '#5a3424'], 1, S * 0.02, 0.6);
  });
  return { rust, wood, dirt, dirtN, brick };
}
export const C = (hex) => new THREE.Color(hex);
/** a colour that varies a little with position (deterministic) */
export function vary(base, amt = 0.08, scale = 3) { const c0 = new THREE.Color(base); return (p, n, out) => { const v = 1 + Math.sin(p.x * scale * 1.7 + p.z * scale) * Math.sin(p.y * scale * 2.3 + p.x) * amt * 2; return out.copy(c0).multiplyScalar(v); }; }
