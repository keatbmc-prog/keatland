// The Smithy's building and everything in it that does not move: a lean-to bay of rusty corrugated tin
// (the same sheet sizes as an old carport awning), salvaged garage door sections stacked for windbreaks,
// a dirt floor, a brick coal forge with a hand-crank blower, an anvil on a stump, a quench drum, a belt
// grinder, a workbench with unfinished projects, steel stock and scrap, handle blanks, finished pieces on a
// pegboard, a wall of old barn boards kept for the maker's own work, and the post-oak and cedar woods at
// dusk outside. Every still part is merged by material (one draw call each).
import * as THREE from 'three';
import { BAY, APRON, SPOTS } from './layout.js';
import { Bin, box, cyl, lump, corrugated, textures, C, vary, rnd, rng } from './kit.js';

const SKY_VS = `varying vec3 vD; void main() { vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_FS = `varying vec3 vD; uniform float uTime; uniform vec3 uMoon;
  float h2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  void main() {
    vec3 d = normalize(vD); float y = d.y;
    float west = pow(max(0.0, dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(-0.75, 0.0, 0.66)))), 3.0); // where the sun went down
    vec3 hor = mix(vec3(0.52, 0.3, 0.3), vec3(0.95, 0.5, 0.26), west);
    vec3 c = mix(hor, vec3(0.36, 0.24, 0.36), smoothstep(0.0, 0.12, y));
    c = mix(c, vec3(0.09, 0.09, 0.2), smoothstep(0.08, 0.42, y));
    c = mix(c, vec3(0.025, 0.03, 0.07), smoothstep(0.4, 0.95, y));
    if (y < 0.0) c = mix(hor * 0.5, vec3(0.05, 0.04, 0.05), smoothstep(0.0, -0.2, y));
    // stars, coming out
    vec2 sp = d.xz / max(0.15, y + 0.25) * 90.0; float s = step(0.996, h2(floor(sp))) * smoothstep(0.25, 0.6, y);
    c += vec3(0.8, 0.85, 1.0) * s * (0.6 + 0.4 * sin(uTime * 2.0 + h2(floor(sp) + 3.0) * 30.0));
    // the moon, low over the trees, which is also an eye (it blinks, rarely)
    vec3 m = normalize(uMoon); float a = acos(clamp(dot(d, m), -1.0, 1.0));
    vec3 r = normalize(cross(m, vec3(0.0, 1.0, 0.0))), u = cross(r, m); vec2 q = vec2(dot(d - m, r), dot(d - m, u)) / 0.075;
    float lid = 1.0 - (1.0 - smoothstep(0.86, 1.0, abs(fract(uTime / 13.0) * 13.0 - 6.5) / 0.35)) * 0.95;
    float disc = smoothstep(1.0, 0.96, length(vec2(q.x, q.y / max(0.05, lid))));
    float crater = 0.85 + 0.15 * sin(q.x * 9.0 + 2.0) * sin(q.y * 7.0 + 1.0);
    vec3 mc = vec3(1.0, 0.78, 0.5) * crater;
    float iris = smoothstep(0.42, 0.38, length(q - vec2(-0.12, -0.05))); float pupil = smoothstep(0.1, 0.06, length((q - vec2(-0.14, -0.05)) * vec2(1.0, 0.35)));
    mc = mix(mc, vec3(0.75, 0.42, 0.2) * crater, iris * 0.55); mc = mix(mc, vec3(0.08, 0.03, 0.02), pupil * 0.9);
    c = mix(c, mc * 1.4, disc); c += vec3(1.0, 0.6, 0.35) * 0.18 * exp(-a * 9.0); // its glow
    gl_FragColor = vec4(c, 1.0);
  }`;

export function buildShop({ site, quality }) {
  const mob = !!quality.mobile, T = textures(quality);
  const Std = mob ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial;
  const std = (o, extra = {}) => new Std({ vertexColors: true, ...o, ...(mob ? {} : extra) });
  const M = {
    tin: std({ map: T.rust, side: THREE.DoubleSide }, { roughness: 0.6, metalness: 0.45 }),
    wood: std({ map: T.wood }, { roughness: 0.9 }),
    iron: std({}, { roughness: 0.52, metalness: 0.7 }),
    brick: std({ map: T.brick }, { roughness: 0.95 }),
    floor: std({ map: T.dirt, ...(mob ? {} : { normalMap: T.dirtN }) }, { roughness: 1 }),
    polished: std({}, { roughness: 0.32, metalness: 0.75, envMapIntensity: 0.45 }), // (a warm shop: the cave's blue sky in the env map stays faint)
    cloth: std({ side: THREE.DoubleSide }, { roughness: 1 }),
    leaves: std({}, { roughness: 0.95 }),
  };
  if (!mob) M.floor.normalScale = new THREE.Vector2(0.8, 0.8);
  const B = Object.fromEntries(Object.keys(M).map((k) => [k, new Bin()]));
  const det = mob ? 0.6 : 1, seg = (n) => Math.max(5, Math.round(n * det));
  const roofY = (z) => BAY.back + (BAY.front - BAY.back) * ((z - BAY.z0) / (BAY.z1 - BAY.z0));

  // ---------------------------------------------------------------- tin: walls, roof, hood, drum
  const rustC = () => { const k = rng(); const base = k < 0.35 ? C(0xd8d6ce) : k < 0.7 ? C(0xc9a088) : C(0xb07858); return base.multiplyScalar(0.82 + rng() * 0.3); };
  const sheet = (w, h, rows = 1) => corrugated(w, h, { rows, dent: rng() < 0.35 ? 1 : 0, seed: Math.floor(rng() * 1e6) });
  // back wall (z0), panels of 0.82 m with overlaps, each a little off
  for (let x = BAY.x0 + 0.4; x < BAY.x1; x += 0.78) {
    const h = BAY.back + 0.12 + rnd(0.05), g = sheet(0.82, h); g.rotateZ(rnd(0.012)); g.translate(x, h / 2 - 0.04, BAY.z0 + rnd(0.012)); B.tin.add(g, rustC(), 0.7);
  }
  // left wall (x0): its rear half is tin (one sheet half gone up high: light comes in), the front half is behind the barn boards
  for (let z = BAY.z0 + 0.4; z < BAY.z1; z += 0.78) {
    const top = roofY(z) + 0.1, gap = Math.abs(z + 1.5) < 0.4; const h = gap ? 1.7 : top, g = sheet(0.82, h);
    g.rotateY(Math.PI / 2); g.rotateX(rnd(0.01)); g.translate(BAY.x0 + rnd(0.012), h / 2 - 0.04, z); B.tin.add(g, rustC(), 0.7);
  }
  // right wall (x1): garage door sections stacked up to ~1.6 m (gaps between them), tin above
  const doorC = [0xd9d2bd, 0xe4dcc4, 0x8a6a4a, 0xbfb6a0, 0xa63a2a];
  const doorPanel = (w, h, x, y, z, ry, col) => {
    const c = C(col).multiplyScalar(0.8 + rng() * 0.2);
    B.tin.add(box(w, h, 0.035, x, y, z, 0, ry, rnd(0.01)), c, 0.7);
    const n = Math.round(w / 0.55); // the raised rectangles of a sectional door
    for (let i = 0; i < n; i++) { const o = (i + 0.5) / n - 0.5; const px = x + Math.cos(ry) * o * w, pz = z - Math.sin(ry) * o * w; B.tin.add(box(w / n - 0.08, h - 0.16, 0.012, px + Math.sin(ry) * 0.022, y, pz + Math.cos(ry) * 0.022, 0, ry, 0), c.clone().multiplyScalar(1.06), 0.7); }
  };
  for (let row = 0; row < 3; row++) for (let z = BAY.z0 + 1.15; z < BAY.z1 + 0.2; z += 2.36) {
    const y = 0.28 + row * 0.56 + rnd(0.01); doorPanel(2.32, 0.52, BAY.x1 - 0.03, y, Math.min(z, BAY.z1 - 1.2), -Math.PI / 2, doorC[Math.floor(rng() * doorC.length)]);
  }
  for (let z = BAY.z0 + 0.4; z < BAY.z1; z += 0.78) { const top = roofY(z) + 0.1, y0 = 1.62, h = top - y0, g = sheet(0.82, h); g.rotateY(-Math.PI / 2); g.translate(BAY.x1 + 0.02 + rnd(0.01), y0 + h / 2, z); B.tin.add(g, rustC(), 0.7); }
  // the front: two door sections bolted across the left posts as a windbreak (the gallery corner stays out of the weather)
  doorPanel(2.3, 0.52, -5.05, 0.3, BAY.z1 + 0.05, 0, doorC[0]); doorPanel(2.3, 0.52, -5.05, 0.86, BAY.z1 + 0.06, 0, doorC[3]);
  // roof: sheets running down the slope, overhanging the front; two missing pieces let the sky in
  const slope = Math.atan2(BAY.back - BAY.front, BAY.z1 - BAY.z0), len = (BAY.z1 - BAY.z0 + 1.0) / Math.cos(slope);
  for (let x = BAY.x0 - 0.1; x < BAY.x1 + 0.3; x += 0.78) {
    const hole = Math.abs(x - 2.0) < 0.4, L = hole ? len * 0.62 : len, g = sheet(0.82, L, 2);
    g.rotateX(-Math.PI / 2); g.rotateX(slope); // (ridges run down the slope)
    const zc = BAY.z0 - 0.15 + (L / 2) * Math.cos(slope); g.translate(x, roofY(zc) + 0.12 + rnd(0.01), zc); B.tin.add(g, rustC().multiplyScalar(0.9), 0.7);
  }
  // forge hood and its stovepipe through the roof
  { const f = SPOTS.forge; const hood = new THREE.CylinderGeometry(0.16, 0.62, 0.62, 4, 1, true); hood.rotateY(Math.PI / 4); hood.scale(1.1, 1, 0.85); hood.translate(f.x, 1.88, f.z); B.tin.add(hood, C(0x5a4a40), 1);
    B.tin.add(cyl(0.13, 0.13, 2.1, f.x, 3.2, f.z, seg(10), 0, 0, 0, true), C(0x3a3430), 1); B.tin.add(cyl(0.2, 0.18, 0.12, f.x, roofY(f.z) + 0.95, f.z, seg(10), 0, 0, 0, true), C(0x4a3e36), 1); }
  // the quench drum: a cut-down steel drum, blue once
  { const q = SPOTS.quench; const drum = new THREE.CylinderGeometry(q.r, q.r, q.rim, seg(18), 4, true); drum.translate(q.x, q.rim / 2, q.z);
    B.tin.add(drum, (p, n, o) => o.setRGB(0.25, 0.36, 0.5).lerp(C(0x7a4020), 0.3 + 0.4 * Math.max(0, Math.sin(p.y * 9 + p.x * 20))).multiplyScalar(0.7 + 0.3 * (p.y / q.rim)), 1.5);
    for (const y of [0.2, 0.52]) B.iron.add(new THREE.TorusGeometry(q.r + 0.008, 0.01, 5, seg(18)).rotateX(Math.PI / 2).translate(q.x, y, q.z), C(0x2a2a30));
    B.iron.add(new THREE.TorusGeometry(q.r, 0.014, 5, seg(18)).rotateX(Math.PI / 2).translate(q.x, q.rim, q.z), C(0x3a3030)); }
  // out on the apron: a burn barrel, a coal bucket
  B.tin.add(cyl(0.29, 0.29, 0.86, -4.9, 0.43, 6.7, seg(14), 0, 0, 0, true), C(0x6a3a1e), 1.5);
  B.tin.add(cyl(0.16, 0.13, 0.3, -4.75, 0.15, -2.55, seg(10), 0, 0, 0, true), C(0x50484a), 1.5);
  for (let i = 0; i < 14; i++) B.iron.add(lump(0.035, -4.75 + rnd(0.09), 0.26 + rng() * 0.04, -2.55 + rnd(0.09), 0.35, i), C(0x141416)); // coal in it

  // ---------------------------------------------------------------- wood: posts, purlins, furniture
  const woodC = (k = 1) => C(0x9a8a72).multiplyScalar((0.7 + rng() * 0.35) * k);
  for (const x of [BAY.x0 + 0.1, -2.05, 2.05, BAY.x1 - 0.1]) { const h = roofY(BAY.z1) + 0.05; B.wood.add(box(0.1, h, 0.1, x + rnd(0.02), h / 2, BAY.z1 - 0.05, rnd(0.015), rnd(0.05), rnd(0.015)), woodC(0.8), 1.5); }
  for (const x of [BAY.x0 + 0.1, -2.05, 2.05, BAY.x1 - 0.1]) { const h = BAY.back; B.wood.add(box(0.1, h, 0.1, x, h / 2, BAY.z0 + 0.08), woodC(0.75), 1.5); }
  B.wood.add(box(BAY.x1 - BAY.x0 + 0.4, 0.14, 0.06, 0, roofY(BAY.z1) - 0.04, BAY.z1 - 0.05), woodC(0.8), 1.5); // front header
  for (let z = BAY.z0 + 0.6; z < BAY.z1; z += 1.5) B.wood.add(box(BAY.x1 - BAY.x0 + 0.3, 0.09, 0.045, 0, roofY(z) + 0.02, z, slope), woodC(0.7), 1.5); // purlins
  // anvil stump
  { const a = SPOTS.anvil; B.wood.add(cyl(0.25, 0.28, 0.5, a.x, 0.25, a.z, seg(14)), (p, n, o) => (Math.abs(n.y) > 0.6 ? o.setRGB(0.55, 0.42, 0.3) : o.setRGB(0.25, 0.19, 0.14).multiplyScalar(0.8 + 0.4 * Math.abs(Math.sin(Math.atan2(p.z - a.z, p.x - a.x) * 7)))), 2); }
  // tool table, grinder bench, workbench, shelf, the smith's stool, a crate of handle blanks
  const table = (x0, x1, z0, z1, y, k = 1) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    for (let i = 0; i < Math.max(2, Math.round(d / 0.15)); i++) { const pz = z0 + (i + 0.5) * (d / Math.max(2, Math.round(d / 0.15))); B.wood.add(box(w + 0.04, 0.05, d / Math.max(2, Math.round(d / 0.15)) - 0.006, cx + rnd(0.01), y - 0.025, pz), woodC(k), 1.5); }
    for (const [lx, lz] of [[x0 + 0.05, z0 + 0.05], [x1 - 0.05, z0 + 0.05], [x0 + 0.05, z1 - 0.05], [x1 - 0.05, z1 - 0.05]]) B.wood.add(box(0.07, y - 0.05, 0.07, lx, (y - 0.05) / 2, lz, rnd(0.02), 0, rnd(0.02)), woodC(0.75 * k), 1.5);
    B.wood.add(box(w - 0.1, 0.03, d - 0.1, cx, y * 0.3, cz), woodC(0.7 * k), 1.5); // lower shelf
  };
  { const t = SPOTS.toolTable; table(t.x0, t.x1, t.z0, t.z1, t.y); }
  { const g = SPOTS.grinder.bench; table(g.x0, g.x1, g.z0, g.z1, g.y, 0.9); }
  { const b = SPOTS.bench; table(b.x0, b.x1, b.z0, b.z1, b.y, 0.85); B.wood.add(box(b.x1 - b.x0, 0.12, b.z1 - b.z0 + 0.1, (b.x0 + b.x1) / 2, b.y - 0.11, (b.z0 + b.z1) / 2), woodC(0.6), 1.5); }
  { const s = SPOTS.shelf; B.wood.add(box(s.x1 - s.x0, 0.05, s.z1 - s.z0, (s.x0 + s.x1) / 2, s.y - 0.025, (s.z0 + s.z1) / 2), woodC(0.8), 1.5); for (const x of [s.x0 + 0.1, (s.x0 + s.x1) / 2, s.x1 - 0.1]) B.brick.add(box(0.2, s.y - 0.05, 0.36, x, (s.y - 0.05) / 2, (s.z0 + s.z1) / 2), C(0x9a8a80), 1.1); }
  { const s = SPOTS.smithStool; B.wood.add(cyl(0.2, 0.19, 0.05, s.x, 0.45, s.z, seg(12)), woodC(0.8), 2); for (let i = 0; i < 3; i++) { const a = i * 2.09; B.wood.add(cyl(0.022, 0.028, 0.44, s.x + Math.cos(a) * 0.12, 0.22, s.z + Math.sin(a) * 0.12, 6, Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.15), woodC(0.7), 2); } }
  { const cx = 1.9, cz = -3.2; B.wood.add(box(0.5, 0.3, 0.36, cx, 0.15, cz, 0, 0.2), woodC(0.65), 1.5); // the crate
    const hc = [0x5a3a24, 0xc08a2a, 0xd8c6a0, 0x7a2e1e, 0x3a2a1e, 0x9a6a3a, 0x2a4a7a];
    for (let i = 0; i < 16; i++) B.wood.add(box(0.13 + rng() * 0.05, 0.035 + rng() * 0.015, 0.04, cx + rnd(0.18), 0.31 + rng() * 0.05, cz + rnd(0.13), rnd(0.2), rnd(1.5), rnd(0.3)), C(hc[i % hc.length]).multiplyScalar(0.8 + rng() * 0.3), 4); }
  // the barn-board wall for the maker's own work (gallery.js hangs the slots on it)
  { const g = SPOTS.gallery; for (let z = g.z0 - 0.2; z < g.z1 + 0.2; z += 0.19) B.wood.add(box(0.03, 2.1 + rnd(0.06), 0.18, BAY.x0 + 0.06 + rnd(0.006), 1.55, z, 0, 0, rnd(0.01)), woodC(0.62 + rng() * 0.2), 1.5);
    B.wood.add(box(0.05, 0.08, g.z1 - g.z0 + 0.5, BAY.x0 + 0.09, 2.62, (g.z0 + g.z1) / 2), woodC(0.55), 1.5); B.wood.add(box(0.05, 0.08, g.z1 - g.z0 + 0.5, BAY.x0 + 0.09, 0.5, (g.z0 + g.z1) / 2), woodC(0.55), 1.5); }
  // pegboard over the workbench, a broom, a woodpile and a sawhorse outside
  { const d = SPOTS.display; B.wood.add(box(0.02, d.y1 - d.y0 + 0.2, d.z1 - d.z0 + 0.3, BAY.x1 - 0.06, (d.y0 + d.y1) / 2, (d.z0 + d.z1) / 2), C(0xa08a6a), 1); }
  B.wood.add(cyl(0.012, 0.012, 1.3, 5.95, 0.66, 2.1, 6, 0, 0, 0.12), woodC(), 3); B.cloth.add(cyl(0.02, 0.11, 0.3, 5.87, 0.12, 2.1, 8, 0, 0, 0.12), C(0x8a7a50));
  for (let r = 0; r < 4; r++) for (let i = 0; i < 6 - r; i++) B.wood.add(cyl(0.09 + rnd(0.02), 0.09 + rnd(0.02), 0.8 + rnd(0.1), -2.6 + i * 0.2 + r * 0.1, 0.09 + r * 0.16, 7.35 + rnd(0.04), seg(9), 0, 0, Math.PI / 2), (p, n, o) => (Math.abs(n.x) > 0.7 ? o.setRGB(0.62, 0.5, 0.36) : o.setRGB(0.24, 0.2, 0.16)), 3);
  for (const [x, z] of [[1.2, 7.0], [2.2, 7.1]]) { B.wood.add(box(0.08, 0.08, 0.9, (x + 2.2) / 2 + 0, 0.7, 7.05, 0, Math.PI / 2 - 0.1), woodC(0.7), 1.5); B.wood.add(box(0.05, 0.75, 0.05, x, 0.35, z - 0.2, 0.25), woodC(0.7), 1.5); B.wood.add(box(0.05, 0.75, 0.05, x, 0.35, z + 0.2, -0.25), woodC(0.7), 1.5); }

  // ---------------------------------------------------------------- brick: the forge, the whetstone
  { const f = SPOTS.forge, b = f.bed;
    B.brick.add(box(1.24, 0.78, 0.84, f.x, 0.39, f.z), (p, n, o) => o.setRGB(1, 1, 1).multiplyScalar(0.78 + 0.22 * (p.y / 0.8)).lerp(C(0x1a1410), Math.max(0, (p.y - 0.55) * 1.6)), 1.1);
    const rim = (x0, x1, z0, z1) => B.brick.add(box(x1 - x0, 0.07, z1 - z0, (x0 + x1) / 2, f.top - 0.035, (z0 + z1) / 2), C(0x6a5a50), 1.1);
    rim(f.x - 0.62, b.x0, f.z - 0.42, f.z + 0.42); rim(b.x1, f.x + 0.62, f.z - 0.42, f.z + 0.42); rim(b.x0, b.x1, f.z - 0.42, b.z0); rim(b.x0, b.x1, b.z1, f.z + 0.42);
    B.iron.add(box(b.x1 - b.x0 + 0.04, 0.03, b.z1 - b.z0 + 0.04, (b.x0 + b.x1) / 2, b.y - 0.02, (b.z0 + b.z1) / 2), C(0x1a1414)); // the firepot
    B.iron.add(cyl(0.05, 0.05, 0.75, f.x - 0.85, 0.95, f.z + 0.12, seg(8), 0, 0, Math.PI / 2), C(0x2a2624)); // the blower's pipe
    for (const [dx, h] of [[0.5, 1.05], [0.56, 0.95], [0.62, 1.1]]) B.iron.add(cyl(0.008, 0.008, h, f.x + dx, h / 2 + 0.4, f.z + 0.44, 5, rnd(0.08), 0, 0.1), C(0x222020)); // a poker, a rake, a shovel handle
    B.iron.add(box(0.1, 0.01, 0.12, f.x + 0.62, 0.42, f.z + 0.45, 0, 0, 0.2), C(0x222020)); }
  { const s = SPOTS.whetstone; B.wood.add(box(0.27, 0.05, 0.1, s.x, 0.925, s.z), C(0x5a3a24), 3); B.brick.add(box(0.21, 0.025, 0.06, s.x, 0.962, s.z), C(0xc8c0a0), 3); }

  // ---------------------------------------------------------------- iron: anvil, blower, vise, grinder, scrap, stock
  { const a = SPOTS.anvil, x = a.x, z = a.z, top = a.face.y, ic = C(0x2c2c30);
    // a London-pattern anvil: the side profile extruded, then the waist pinched and the horn rounded to its point
    const s = new THREE.Shape(); s.moveTo(-0.21, 0.5); s.lineTo(0.21, 0.5); s.lineTo(0.18, 0.555); s.quadraticCurveTo(0.08, 0.59, 0.085, 0.67); s.quadraticCurveTo(0.12, 0.725, 0.31, 0.732);
    s.quadraticCurveTo(0.47, 0.745, 0.6, 0.776); s.lineTo(0.605, 0.783); s.quadraticCurveTo(0.46, 0.8, 0.31, 0.8); s.lineTo(-0.31, 0.8); s.lineTo(-0.315, 0.74); s.quadraticCurveTo(-0.16, 0.725, -0.095, 0.665); s.quadraticCurveTo(-0.075, 0.595, -0.18, 0.555); s.closePath();
    const ag = new THREE.ExtrudeGeometry(s, { depth: 0.17, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 2, curveSegments: seg(14) }); ag.translate(0, 0, -0.085);
    { const p = ag.attributes.position; for (let i = 0; i < p.count; i++) { const px = p.getX(i), py = p.getY(i); let k = 1; if (px > 0.3) { const u = Math.min(1, (px - 0.3) / 0.31); k = 1 - 0.85 * u; const cy = 0.765 - u * 0.0; p.setY(i, cy + (py - cy) * (1 - 0.2 * u)); } else if (py > 0.56 && py < 0.72 && Math.abs(px) < 0.14) k = 0.62 + 0.38 * Math.abs(py - 0.64) / 0.08; else if (py <= 0.56) k = 1.25; p.setZ(i, p.getZ(i) * k); } }
    ag.deleteAttribute('uv'); ag.computeVertexNormals(); ag.translate(x, 0, z); B.iron.add(ag, ic);
    B.iron.add(box(0.025, 0.004, 0.025, x - 0.2, top + 0.001, z), C(0x111111)); // the hardy hole
    B.polished.add(box(0.62, 0.012, 0.17, x - 0.0, top - 0.006, z), C(0x9a9aa0)); }
  { const b = SPOTS.bellows; // the hand-crank blower (the crank turns: forge.js)
    B.iron.add(cyl(0.2, 0.2, 0.13, b.x, 0.95, b.z, seg(18), Math.PI / 2), C(0x3a4a3a)); B.iron.add(box(0.12, 0.14, 0.13, b.x + 0.19, 0.95, b.z), C(0x3a4a3a));
    for (const [dx, dz] of [[-0.15, -0.12], [0.15, -0.12], [-0.15, 0.12], [0.15, 0.12]]) B.iron.add(cyl(0.015, 0.015, 0.8, b.x + dx, 0.4, b.z + dz, 5), C(0x2a2a2a)); }
  { const b = SPOTS.bench; // vise with an unfinished blade in it, knife blanks, scales, a jar of pins, a drill, files
    B.iron.add(box(0.14, 0.11, 0.2, 5.28, 0.98, -2.6), C(0x2a3a5a)); B.iron.add(box(0.04, 0.1, 0.16, 5.18, 1.06, -2.6), C(0x2a2a2e)); B.iron.add(cyl(0.008, 0.008, 0.25, 5.4, 1.0, -2.6, 6, 0, 0, Math.PI / 2), C(0x8a8a8a));
    B.polished.add(box(0.004, 0.2, 0.04, 5.2, 1.2, -2.6, 0.06), C(0x8a8a8a)); B.iron.add(box(0.0045, 0.05, 0.042, 5.2, 1.105, -2.6), C(0x1e1c1c));
    for (let i = 0; i < 5; i++) { const z = -1.9 + i * 0.22; B.iron.add(box(0.12 + rng() * 0.08, 0.004, 0.035 + rng() * 0.015, 5.45 + rnd(0.1), b.y + 0.004, z, 0, rnd(0.4)), C(i % 2 ? 0x2a2a2c : 0x55555a)); }
    for (let i = 0; i < 4; i++) B.wood.add(box(0.11, 0.012, 0.035, 5.2 + rnd(0.05), b.y + 0.008 + (i % 2) * 0.012, 0.1 + Math.floor(i / 2) * 0.12, 0, rnd(0.2)), C([0x6a3a1e, 0xc08a2a][Math.floor(i / 2)]), 4);
    B.iron.add(box(0.18, 0.12, 0.07, 5.6, b.y + 0.06, 0.7, 0, 0.4), C(0x2a6a8a)); B.iron.add(cyl(0.012, 0.012, 0.1, 5.5, b.y + 0.08, 0.66, 6, 0, 0.4, Math.PI / 2), C(0x666666)); // a drill
    B.cloth.add(box(0.2, 0.002, 0.27, 5.7, b.y + 0.002, -1.2, 0, 0.3), C(0x9a7a50)); B.cloth.add(box(0.2, 0.002, 0.27, 5.68, b.y + 0.004, -1.15, 0, 0.6), C(0x5a4a7a)); // sandpaper
    for (let i = 0; i < 3; i++) B.iron.add(box(0.26, 0.008, 0.022, 5.75, b.y + 0.006 + i * 0.009, -2.1 + i * 0.03, 0, rnd(0.2)), C(0x3a3a3c)); }
  { const g = SPOTS.grinder, x = g.x, top = g.bench.y; // a 2x72 belt grinder (the belt runs: forge.js), its tool rest, motor, switch box
    B.iron.add(box(0.36, 0.02, 0.3, x, top + 0.01, -4.1), C(0x2a2a2e)); B.iron.add(box(0.05, 0.62, 0.05, x, top + 0.33, -3.96), C(0x2e3a4a)); B.iron.add(box(0.05, 0.05, 0.3, x, top + 0.62, -3.86, 0.3), C(0x2e3a4a));
    B.iron.add(cyl(0.11, 0.11, 0.3, x + 0.2, top + 0.13, -4.25, seg(14), 0, 0, Math.PI / 2), C(0x4a5a4a)); B.iron.add(cyl(0.1, 0.1, 0.05, x, top + 0.1, -4.25, seg(16), 0, 0, Math.PI / 2), C(0x2a2a2a));
    B.iron.add(box(0.07, 0.27, 0.02, x, 1.17, -3.68), C(0x5a5a60)); B.iron.add(box(0.12, 0.012, 0.1, x, 1.0, -3.6), C(0x3a3a3e)); B.iron.add(cyl(0.035, 0.035, 0.05, x, 1.54, -3.98, seg(12), 0, 0, Math.PI / 2), C(0x3a3a3a));
    B.iron.add(box(0.1, 0.12, 0.06, 3.55, top - 0.12, -3.57), C(0x6a2a20)); }
  // stock in a half drum against the back wall, and the scrap pile: leaf springs, a rusty file, spikes, horseshoes, chain
  B.tin.add(cyl(0.22, 0.22, 0.45, 0.25, 0.225, -4.35 + 0.0, seg(12), 0, 0, 0, true), C(0x5a4030), 1.5);
  for (let i = 0; i < 9; i++) B.iron.add(box(0.022 + (i % 3) * 0.008, 1.1 + rng() * 0.3, 0.022, 0.25 + rnd(0.12), 0.65, -4.38 + rnd(0.08), -0.2 + rnd(0.08), 0, rnd(0.15)), C(0x2a2624).lerp(C(0x6a3a20), rng() * 0.5));
  for (let i = 0; i < 22; i++) { const k = i % 5, x = -1.0 + rnd(0.45), z = -4.2 + rnd(0.22), y = 0.03 + rng() * 0.12;
    const col = C(0x3a2a22).lerp(C(0x7a4422), rng());
    if (k === 0) B.iron.add(box(0.6, 0.012, 0.06, x, y, z, rnd(0.2), rnd(3), rnd(0.25)), col); // a leaf spring
    else if (k === 1) B.iron.add(box(0.016, 0.016, 0.15, x, y, z, rnd(1.4), rnd(3), Math.PI / 2), col); // a spike
    else if (k === 2) B.iron.add(new THREE.TorusGeometry(0.06, 0.011, 5, 10, 4.6).rotateX(Math.PI / 2 + rnd(0.3)).rotateZ(rnd(3)).translate(x, y, z), col); // a horseshoe
    else if (k === 3) B.iron.add(new THREE.TorusGeometry(0.025, 0.006, 4, 8).rotateX(rnd(3)).translate(x, y, z), col); // chain
    else B.iron.add(box(0.3, 0.007, 0.03, x, y, z, rnd(0.1), rnd(3), 0), col.multiplyScalar(0.7)); }
  // tools that live on the wall by the forge (decoration; the ones you can carry are separate)
  for (let i = 0; i < 6; i++) { const x = -3.0 + i * 0.13, y = 1.35; B.iron.add(cyl(0.006, 0.006, 0.42, x, y, BAY.z0 + 0.05, 5, 0, 0, rnd(0.05)), C(0x2a2826)); B.iron.add(box(0.03, 0.05, 0.02, x, y - 0.22, BAY.z0 + 0.05), C(0x2a2826)); }
  B.iron.add(new THREE.TorusGeometry(0.4, 0.03, 5, 18).translate(-4.9, 0.4, 7.25).rotateX(0), C(0x141414)); // an old truck tire by the woodpile
  B.iron.add(box(0.06, 0.06, 0.06, 0.6, 3.45, -1.0), C(0x2a2a2a)); B.iron.add(box(0.12, 0.02, 0.05, -2.95, 1.92, BAY.z0 + 0.06), C(0x2a2626)); // the bulb's hook, the bell's bracket

  // ---------------------------------------------------------------- finished pieces on the pegboard (polished steel, wood handles)
  { const d = SPOTS.display, x = BAY.x1 - 0.08;
    const blade = (len, wid, tipUp, z, y, angle = -Math.PI / 2, hc = 0x5a3a24) => {
      const s = new THREE.Shape(); s.moveTo(0, -wid * 0.45); s.lineTo(len * 0.75, -wid * 0.5); s.quadraticCurveTo(len * 0.98, -wid * 0.35, len, tipUp * wid * 0.3); s.quadraticCurveTo(len * 0.7, wid * 0.55, 0, wid * 0.45); s.lineTo(0, -wid * 0.45);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.002, bevelSegments: 1, curveSegments: 6 });
      g.rotateZ(angle); g.rotateY(-Math.PI / 2); g.translate(x - 0.01, y, z); B.polished.add(g, C(0xb8bcc4));
      const h = box(0.022, len * 0.45, wid * 0.85, x - 0.013, y + len * 0.22 + 0.0, z); B.wood.add(h, C(hc), 4); };
    blade(0.2, 0.045, 1, -2.7, 1.62); blade(0.14, 0.035, 0.6, -2.45, 1.68, -Math.PI / 2, 0xc08a2a); blade(0.24, 0.075, 0, -2.15, 1.58, -Math.PI / 2, 0x3a2a1e); blade(0.18, 0.04, 1.2, -1.85, 1.64, -Math.PI / 2, 0x7a2e1e); blade(0.11, 0.03, 1, -1.62, 1.72, -Math.PI / 2, 0xd8c6a0);
    // a sword across two pegs, an axe head, a forged leaf, a horseshoe heart, hooks
    { const s = new THREE.Shape(); s.moveTo(0, -0.022); s.lineTo(0.82, -0.016); s.lineTo(0.9, 0); s.lineTo(0.82, 0.016); s.lineTo(0, 0.022); const g = new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.003, bevelSegments: 1 }); g.rotateY(-Math.PI / 2); g.translate(x - 0.02, 2.18, -1.2 - 0.45); B.polished.add(g, C(0xc8ccd4));
      B.iron.add(box(0.03, 0.025, 0.16, x - 0.02, 2.18, -1.67 - 0.02), C(0x3a3020)); B.wood.add(box(0.03, 0.03, 0.2, x - 0.02, 2.18, -1.87), C(0x2a1a14), 4); for (const z of [-0.95, -1.75]) B.wood.add(cyl(0.008, 0.008, 0.07, x - 0.03, 2.15, z, 5, 0, 0, Math.PI / 2), C(0x8a7a60), 4); }
    B.iron.add(box(0.03, 0.14, 0.18, x - 0.02, 1.62, -0.9, 0, 0, 0), C(0x2a2a2c)); B.polished.add(box(0.026, 0.16, 0.03, x - 0.02, 1.62, -0.79), C(0xc0c4cc)); // axe head + bright edge
    { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.06, 0.06, 0, 0.18); s.quadraticCurveTo(-0.06, 0.06, 0, 0); const g = new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(x - 0.01, 1.55, -0.45); B.iron.add(g, C(0x4a3a2a)); B.iron.add(cyl(0.004, 0.004, 0.2, x - 0.012, 1.45, -0.45, 5), C(0x3a3a3a)); }
    for (let i = 0; i < 2; i++) B.iron.add(new THREE.TorusGeometry(0.06, 0.009, 5, 10, 4.4).rotateY(Math.PI / 2).rotateX(i ? 0.8 : -0.8).translate(x - 0.02, 1.62, -0.05 + i * 0.07), C(0x3a3a3e));
    for (let i = 0; i < 4; i++) B.iron.add(new THREE.TorusGeometry(0.03, 0.005, 4, 8, 3.6).rotateY(Math.PI / 2).translate(x - 0.03, 1.98, 0.3 + i * 0.18), C(0x2a2a2a)); }

  // ---------------------------------------------------------------- the floor and the woods outside
  { const fl = new THREE.PlaneGeometry(13.4, 12.8, seg(48), seg(46)); fl.rotateX(-Math.PI / 2); fl.translate(0, 0, (BAY.z0 + APRON.z1) / 2 - 0.2);
    const P = fl.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setY(i, 0.004 + Math.abs(Math.sin(x * 3.1 + z * 1.3) * Math.sin(z * 2.7 - x)) * 0.012); } fl.computeVertexNormals();
    const f = SPOTS.forge, a = SPOTS.anvil, g = SPOTS.grinder;
    B.floor.add(fl, (p, n, o) => { const soot = Math.exp(-((p.x - f.x) ** 2 + (p.z - f.z) ** 2) * 0.5) * 0.45 + Math.exp(-((p.x - a.x) ** 2 + (p.z - a.z) ** 2) * 2.0) * 0.35 + Math.exp(-((p.x - g.x) ** 2 + (p.z - g.z + 0.6) ** 2) * 2.5) * 0.3; const out = p.z > BAY.z1 ? 0.15 : 0; return o.setRGB(0.95, 0.88, 0.8).multiplyScalar(1 - soot).lerp(C(0x6a6a4a), out); }, 0.5);
    const og = new THREE.RingGeometry(5, 46, seg(48), seg(14)); og.rotateX(-Math.PI / 2);
    const Q = og.attributes.position; for (let i = 0; i < Q.count; i++) { const x = Q.getX(i), z = Q.getZ(i), r = Math.hypot(x, z); Q.setY(i, -0.05 + Math.max(0, r - 12) * 0.08 + Math.sin(x * 0.3) * Math.sin(z * 0.25) * Math.min(1.2, r * 0.05)); } og.computeVertexNormals(); og.translate(0, 0, 1.5);
    B.floor.add(og, (p, n, o) => o.setRGB(0.25, 0.22, 0.17).lerp(C(0x2a3420), 0.45 + 0.35 * Math.sin(p.x * 0.7) * Math.sin(p.z * 0.6)), 0.4); }
  { const N = mob ? 30 : 56; let made = 0;
    for (let tries = 0; made < N && tries < 500; tries++) {
      const a = rng() * Math.PI * 2, r = 8.5 + Math.pow(rng(), 0.8) * 30, x = Math.cos(a) * r, z = 1.5 + Math.sin(a) * r;
      if (x > -8 && x < 8 && z > -6.5 && z < 9.5) continue;
      const gy = -0.05 + Math.max(0, Math.hypot(x, z - 1.5) - 12) * 0.08; made++;
      const cedar = rng() < 0.4, h = cedar ? 4 + rng() * 3 : 6 + rng() * 5, tr = cedar ? 0.14 + rng() * 0.08 : 0.16 + rng() * 0.16, lean = rnd(0.06);
      B.wood.add(cyl(tr * 0.6, tr, h * (cedar ? 0.5 : 0.75), x, gy + h * (cedar ? 0.25 : 0.37), z, 7, lean, 0, rnd(0.06)), C(cedar ? 0x4a3428 : 0x3a332c).multiplyScalar(0.8), 0.8);
      if (cedar) { for (let k = 0; k < 3; k++) B.leaves.add(lump(1.0 - k * 0.25, x, gy + 1.4 + k * h * 0.22, z, 0.3, made * 7 + k, 1, 1.6, 1, 1), C(0x1e2e24).multiplyScalar(0.7 + rng() * 0.3)); }
      else { const nk = mob ? 4 : 7; for (let k = 0; k < nk; k++) { const a2 = (k / nk) * Math.PI * 2 + rng(), rr = k === 0 ? 0 : 0.9 + rng() * 1.1; B.leaves.add(lump(0.9 + rng() * 0.8, x + Math.cos(a2) * rr, gy + h * (0.62 + rng() * 0.28), z + Math.sin(a2) * rr, 0.28, made * 11 + k, 1.15, 0.7, 1.15, mob ? 1 : 2), C(0x2c3420).multiplyScalar(0.55 + rng() * 0.45)); }
        B.wood.add(cyl(0.04, 0.07, 2.2, x + 0.6, gy + h * 0.58, z, 5, 0, 0, -0.9), C(0x3a332c), 0.8); }
    }
    for (let i = 0; i < (mob ? 18 : 40); i++) { const a = rng() * Math.PI * 2, r = 6.5 + rng() * 6, x = Math.cos(a) * r, z = 1.5 + Math.sin(a) * r; if (x > -7 && x < 7 && z > -5.5 && z < 8.2) continue; B.leaves.add(lump(0.35 + rng() * 0.4, x, 0.2, z, 0.4, 900 + i, 1.3, 0.7, 1.3, 1), C(0x34402a).multiplyScalar(0.7 + rng() * 0.4)); } // brush, greenbrier
  }

  // ---------------------------------------------------------------- the meshes
  const meshes = {};
  for (const k of Object.keys(B)) { const m = B[k].mesh(M[k], 'smithy:' + k); if (!m) continue; m.receiveShadow = true; m.castShadow = k !== 'floor' && k !== 'leaves'; site.add(m); meshes[k] = m; }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(80, 32, 16), new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime: { value: 0 }, uMoon: { value: new THREE.Vector3(0.55, 0.13, 1.0).normalize() } } }));
  sky.renderOrder = -10; sky.frustumCulled = false; sky.name = 'smithy:sky'; site.add(sky);
  return { meshes, materials: M, textures: T, sky };
}
