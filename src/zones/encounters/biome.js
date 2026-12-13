// The Encounters woods themselves: dusky central-Texas juniper-oak hill country turned slightly
// surreal and alive (rose veins in the bark, breathing moss, an amber-rose dusk). Everything repeated
// is instanced or merged: terrain 1 draw, water 2, oaks 2, junipers 2, ground cover 2-3, stone 1,
// deadwood 1, fence 1, fireflies 1, sky 1.
import { movableScenery } from '../../fun/physics/scenery.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sweepGeometry, blobGeometry, ensureAttrs } from '../../geometry/sweep.js';
import { organicMaterial, getTextures } from '../../materials/library.js';
import { fbm3 } from '../../core/noise.js';
import { V, mulberry, PAL, sstep } from './kit.js';
import { shadeTrail, trailWear, VERGE_PATCHES, vergePoint } from './trailSurface.js';
import { EN, RB, walkableGround, trailDistance, hAt, POND, pondR, CREEK, CREEK_W, creekDist, features, STUMP, GROTTO, KING, MEADOW, OUTCROP } from './layout.js';

const canon = (g) => { ensureAttrs(g); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'aSway', 'aPhase', 'color'].includes(k)) g.deleteAttribute(k); if (!g.attributes.normal) g.computeVertexNormals(); if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); } return g; };
const tint = (g, fn) => { const p = g.attributes.position, n = p.count, c = new Float32Array(n * 3), col = new THREE.Color(), v = new THREE.Vector3(); for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, i); fn(v, col); c.set([col.r, col.g, col.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
const W = (x, y, z) => V(EN.x + x, EN.y + y, EN.z + z);

export function buildBiome({ root, quality, collision }) {
  const D = quality.detail, mobile = !!quality.mobile, T = getTextures(), rng = mulberry(9);
  const F = features(D);
  const out = { F, meshes: {} };
  const ground = (x, z) => { const lx = x - EN.x, lz = z - EN.z; if (!walkableGround(lx, lz)) return null; const h = hAt(lx, lz); if (h < POND.level - 0.12) return null; return EN.y + h; };
  collision.addGround(ground); out.ground = ground;

  // ------------------------------------------------------------------ terrain (vertex-coloured litter, grass, mud, stone)
  const seg = mobile ? 110 : 190;
  const tg = new THREE.PlaneGeometry(RB * 2.7, RB * 2.7, seg, seg); tg.rotateX(-Math.PI / 2);
  { const p = tg.attributes.position, uv = tg.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, hAt(x, z)); uv.setXY(i, x / 4, z / 4); } }
  tg.computeVertexNormals();
  const cLit = new THREE.Color(0x6a4430), cLit2 = new THREE.Color(0x8a5a32), cGrass = new THREE.Color(0x6e7a3a), cMud = new THREE.Color(0x3a2a24), cStone = new THREE.Color(0xa89a80), cPlum = new THREE.Color(0x4a2438);
  tint(tg, (v, c) => {
    const n = fbm3(v.x * 0.09, 0.2, v.z * 0.09, 3), m = fbm3(v.x * 0.5, 3.1, v.z * 0.5, 2);
    c.copy(cLit).lerp(cLit2, sstep(m, -0.2, 0.5));
    const gr = sstep(Math.hypot(v.x - MEADOW.x, v.z - MEADOW.z), 16, 6) * 0.85 + 0.25 * sstep(n, 0.1, 0.5);
    c.lerp(cGrass, Math.min(1, gr));
    const dp = Math.hypot(v.x - POND.x, v.z - POND.z) / pondR(Math.atan2(v.z - POND.z, v.x - POND.x));
    c.lerp(cMud, sstep(dp, 1.25, 0.9));
    c.lerp(cMud, sstep(creekDist(v.x, v.z).d, CREEK_W * 1.6, CREEK_W * 0.6) * 0.8);
    c.lerp(cStone, sstep(Math.hypot(v.x - OUTCROP.x, v.z - OUTCROP.z), 9, 4) * 0.7);
    c.lerp(cPlum, 0.18 * sstep(n, -0.1, -0.5));
  });
  canon(tg);
  const terrainMat = organicMaterial({ color: 0xffffff, color2: 0x3a2620, veinColor: 0xff7aa8, veinAmount: 0.1, veinScale: 0.35, breath: 0, roughness: 0.95, rim: 0.05, normalMap: T.fleshNormal, normalScale: 1.1, colorScale: 0.02 });
  terrainMat.vertexColors = true;
  shadeTrail(terrainMat, mobile);
  const terrain = new THREE.Mesh(tg, terrainMat); terrain.position.copy(EN); terrain.receiveShadow = true; terrain.userData.collisionManaged = true; root.add(terrain); out.meshes.terrain = terrain;

  // ------------------------------------------------------------------ water: the farm pond and the creek
  const waterMat = new THREE.ShaderMaterial({
    transparent: true, fog: true, depthWrite: false,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uDeep: { value: new THREE.Color(0x1a1420) }, uSky: { value: new THREE.Color(0xb47a86) }, uGlint: { value: new THREE.Color(0xffc080) } }]),
    vertexShader: `varying vec3 vW; varying vec3 vN; #include <fog_pars_vertex>
      void main(){ vec3 transformed = position; vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition; #include <fog_vertex> }`.replace(/#include <(\w+)>/g, (m, k) => `\n${THREE.ShaderChunk[k]}\n`),
    fragmentShader: `uniform float uTime; uniform vec3 uDeep, uSky, uGlint; varying vec3 vW; #include <fog_pars_fragment>
      void main(){
        vec3 v = normalize(cameraPosition - vW);
        float r1 = sin(vW.x*2.1 + uTime*0.9 + sin(vW.z*1.3 + uTime*0.4)*1.5), r2 = sin(vW.z*2.7 - uTime*0.7 + sin(vW.x*0.9)*2.0);
        vec3 n = normalize(vec3(r1*0.05, 1.0, r2*0.05));
        float fr = pow(1.0 - max(dot(n, v), 0.0), 3.0);
        vec3 col = mix(uDeep, uSky, 0.08 + 0.72*fr);
        vec3 sunD = normalize(vec3(-0.75, 0.18, -0.6));
        col += uGlint * pow(max(dot(reflect(-v, n), sunD), 0.0), 60.0) * 0.6;
        gl_FragColor = vec4(col, 0.86);
        #include <fog_fragment>
      }`.replace(/#include <(\w+)>/g, (m, k) => `\n${THREE.ShaderChunk[k]}\n`),
  });
  const pondG = new THREE.CircleGeometry(1, 72); pondG.rotateX(-Math.PI / 2);
  { const p = pondG.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z); p.setXYZ(i, POND.x + Math.cos(a) * r * pondR(a) * 1.02, POND.level, POND.z + Math.sin(a) * r * pondR(a) * 1.02); } }
  const pond = new THREE.Mesh(pondG, waterMat); pond.position.copy(EN); pond.renderOrder = 2; root.add(pond);
  { // the creek: a ribbon just above its bed
    const n = 140, pos = [], idx = [];
    for (let i = 0; i <= n; i++) { const t = 0.02 + i / n * 0.98, P = CREEK.getPointAt(t), Tn = CREEK.getTangentAt(t), side = V(-Tn.z, 0, Tn.x).normalize(); const y = hAt(P.x, P.z) + 0.14; for (const s of [-1, 1]) { const q = P.clone().addScaledVector(side, s * CREEK_W * 0.62); pos.push(q.x, Math.max(y, hAt(q.x, q.z) + 0.03), q.z); } if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setIndex(idx);
    const creek = new THREE.Mesh(cg, waterMat); creek.position.copy(EN); creek.renderOrder = 2; root.add(creek);
  }
  out.waterMat = waterMat;

  // ------------------------------------------------------------------ live oaks: twisting trunks, low limbs, lumpy canopies
  const barkMat = organicMaterial({ color: 0x4a3a30, color2: 0x1e1612, veinColor: 0xff7aa8, veinAmount: 0.16, veinScale: 1.1, breath: 0.01, roughness: 0.9, rim: 0.18, rimColor: 0x5a2a4a, normalMap: T.barkNormal, normalScale: 1.8, colorScale: 0.3 });
  const leafMat = organicMaterial({ color: 0x5e7a3a, color2: 0x2a3c1c, veinColor: 0xffb050, veinAmount: 0.06, veinScale: 3, breath: 0.05, breathScale: 0.4, roughness: 0.85, rim: 0.5, rimColor: 0xffa070, normalMap: T.fleshNormal, normalScale: 2.4, colorScale: 0.5 });
  const trunkG = [], crownG = [];
  out.oakPerches = []; out.oakBark = [];
  for (const o of F.oaks) {
    const y0 = hAt(o.x, o.z) - 0.2, H = 4.0 * o.s, r = 0.32 * o.s, lean = V((rng() - 0.5) * 0.8, 0, (rng() - 0.5) * 0.8);
    const tc = new THREE.CatmullRomCurve3([V(o.x, y0, o.z), V(o.x + lean.x * 0.3, y0 + H * 0.4, o.z + lean.z * 0.3), V(o.x + lean.x, y0 + H, o.z + lean.z)]);
    trunkG.push(canon(sweepGeometry(tc, { tubular: 16, radial: 10, radius: (t, a) => r * (1.3 - 0.5 * t) * (1 + 0.1 * Math.sin(a * 4 + t * 12)) + (t < 0.08 ? (0.08 - t) * 6 * r : 0) })));
    out.oakBark.push({ x: o.x, z: o.z, y0, r: r * 1.15, H });
    const nL = 4 + Math.floor(rng() * 2);
    for (let k = 0; k < nL; k++) {
      const a = k / nL * Math.PI * 2 + rng(), L = (2.6 + rng() * 2.2) * o.s, s0 = tc.getPointAt(0.55 + rng() * 0.35);
      const e = s0.clone().add(V(Math.cos(a) * L, 1.3 + rng() * 1.5, Math.sin(a) * L));
      const mid = s0.clone().lerp(e, 0.5).add(V(0, -0.35 - rng() * 0.5, 0));
      const lc = new THREE.CatmullRomCurve3([s0, mid, e]);
      trunkG.push(canon(sweepGeometry(lc, { tubular: 12, radial: 7, radius: (t) => r * 0.55 * (1 - 0.7 * t) })));
      if (k < 2) out.oakPerches.push(lc.getPointAt(0.45).add(V(0, r * 0.35, 0)));
      for (let c = 0; c < 3; c++) { const P = lc.getPointAt(0.55 + c * 0.22); const b = blobGeometry(0.75 * o.s + rng() * 0.45, { detail: mobile ? 2 : 3, noise: 0.55, seed: rng() * 20, squash: [1.3, 0.55, 1.25] }); b.translate(P.x + (rng() - 0.5) * 0.6, P.y + 0.55 + rng() * 0.3, P.z + (rng() - 0.5) * 0.6); crownG.push(canon(b)); }
    }
    const top = tc.getPointAt(1); const b = blobGeometry(1.4 * o.s, { detail: mobile ? 2 : 3, noise: 0.5, seed: o.seed, squash: [1.35, 0.55, 1.35] }); b.translate(top.x, top.y + 0.7, top.z); crownG.push(canon(b));
    collision.addObstacle({ x: EN.x + o.x, z: EN.z + o.z, r: r * 1.35 + 0.1 });
  }
  const trunks = new THREE.Mesh(mergeGeometries(trunkG), barkMat); trunks.position.copy(EN); trunks.castShadow = trunks.receiveShadow = true;
  const crowns = new THREE.Mesh(mergeGeometries(crownG), leafMat); crowns.position.copy(EN); crowns.castShadow = true; crowns.receiveShadow = true;
  crowns.userData.collisionManaged = true; root.add(trunks, crowns);

  // ------------------------------------------------------------------ Ashe junipers (instanced): shaggy trunk + dense dark blue-green lumps
  const jParts = [];
  { const tc = new THREE.CatmullRomCurve3([V(0, -0.2, 0), V(0.08, 1.2, 0.05), V(-0.05, 2.6, 0)]); jParts.push(tint(canon(sweepGeometry(tc, { tubular: 10, radial: 7, radius: (t, a) => 0.2 * (1 - 0.6 * t) * (1 + 0.15 * Math.sin(a * 6 + t * 30)) })), (v, c) => c.setHex(0x5a4436)));
    const lumps = [[0, 1.3, 0, 1.25], [0.5, 2.0, 0.2, 0.95], [-0.45, 2.3, -0.2, 0.9], [0.05, 3.0, 0.05, 0.75], [0, 3.6, 0, 0.45], [-0.3, 1.0, 0.45, 0.8], [0.45, 1.0, -0.4, 0.75]];
    for (const [x, y, z, s] of lumps) { const b = blobGeometry(s, { detail: mobile ? 1 : 2, noise: 0.5, seed: x * 7 + y, squash: [1, 1.05, 1] }); b.translate(x, y, z); jParts.push(tint(canon(b), (v, c) => { const k = THREE.MathUtils.clamp((v.y - 0.4) / 3.4, 0, 1); c.setHex(0x34503c).lerp(new THREE.Color(0x5e8060), k).lerp(new THREE.Color(0x4a2a40), 0.25 * Math.max(0, -fbm3(v.x * 2, v.y * 2, v.z * 2, 2))); })); }
  }
  const jGeo = mergeGeometries(jParts);
  const jMat = organicMaterial({ color: 0xffffff, color2: 0x1a2a22, veinColor: 0xff7aa8, veinAmount: 0.04, veinScale: 2.5, breath: 0.03, breathScale: 0.5, roughness: 0.92, rim: 0.4, rimColor: 0x7a4a6a, normalMap: T.fleshNormal, normalScale: 2.8, colorScale: 0.6 });
  jMat.vertexColors = true;
  const jun = new THREE.InstancedMesh(jGeo, jMat, F.junipers.length); jun.castShadow = !mobile; jun.receiveShadow = true;
  { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(); F.junipers.forEach((j, i) => { q.setFromEuler(new THREE.Euler((rng() - 0.5) * 0.08, rng() * 6.28, (rng() - 0.5) * 0.08)); s.set(j.s, j.s * (0.85 + rng() * 0.4), j.s); m.compose(V(EN.x + j.x, EN.y + hAt(j.x, j.z), EN.z + j.z), q, s); jun.setMatrixAt(i, m); collision.addObstacle({ x: EN.x + j.x, z: EN.z + j.z, r: 0.45 * j.s, navigationOnly: true }); }); }
  jun.computeBoundingSphere(); root.add(jun);

  // ------------------------------------------------------------------ stone: the limestone outcrop, the toad grotto, loose and wet rocks
  const stoneG = [];
  const stoneAt = (x, z, s, sq = [1.3, 0.55, 1.1], seed = 0) => { const b = blobGeometry(s, { detail: mobile ? 2 : 3, noise: 0.32, ridge: 0.12, seed: seed + x * 0.37, squash: sq }); b.translate(x, hAt(x, z) + s * sq[1] * 0.45, z); return tint(canon(b), (v, c) => { const n = fbm3(v.x * 1.5, v.y * 1.5, v.z * 1.5, 2); c.setHex(0xc9bca0).lerp(new THREE.Color(0x7a8a5a), sstep(v.y - hAt(v.x, v.z), 0.1, 0.6) * 0.0 + 0.15 * Math.max(0, n)).lerp(new THREE.Color(0x6a5a50), 0.3 * Math.max(0, -n)); }); };
  F.ledges.forEach((l, i) => { stoneG.push(stoneAt(l.x, l.z, l.s, [1.6, 0.5, 1.2], i)); collision.addObstacle({ x: EN.x + l.x, z: EN.z + l.z, r: l.s * 1.3, navigationOnly: true }); });
  // the toad king's stone: a flat-topped boulder at the water's edge, rimmed with moss
  { const s = 0.75; const b = blobGeometry(s, { detail: 3, noise: 0.2, seed: 5, squash: [1.4, 0.62, 1.2] }); b.translate(KING.x, POND.level + 0.18, KING.z); stoneG.push(tint(canon(b), (v, c) => c.setHex(0xd2c4a6).lerp(new THREE.Color(0x6a7a3a), sstep(v.y, POND.level + 0.32, POND.level + 0.1) * 0.6))); out.kingTop = V(KING.x, POND.level + 0.18 + s * 0.62, KING.z); }
  const stoneMat = organicMaterial({ color: 0xffffff, color2: 0xb0a488, veinColor: 0xffb050, veinAmount: 0.12, veinScale: 1.4, breath: 0.006, roughness: 0.8, rim: 0.2, rimColor: 0x9a6a8a, normalMap: T.stoneNormal, normalScale: 1.6, colorScale: 0.4 });
  stoneMat.vertexColors = true;
  // These three pond-edge rocks have the same home coordinates at every quality tier.
  const looseStone = (geometry, x, z, id, mass, lift) => {
    const y = hAt(x, z);
    geometry.translate(-x, -y, -z);
    const mesh = new THREE.Mesh(geometry, stoneMat);
    mesh.position.copy(W(x, y, z));
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    movableScenery(mesh, id, mass, lift, { surface: 'stone', roll: 'round' });
  };
  F.grotto.forEach((l, i) => {
    const geometry = stoneAt(l.x, l.z, l.s, [1.1, 0.8, 1.0], 30 + i);
    if (i === 1 || i === 7) looseStone(geometry, l.x, l.z, 'woods-grotto-stone-' + i, 5 + i * .3, 34);
    else {
      stoneG.push(geometry);
      collision.addObstacle({ x: EN.x + l.x, z: EN.z + l.z, r: l.s * 0.95, navigationOnly: true });
    }
  });
  const movableShore = [0, 1, 3, 2, 5];
  F.rocks.forEach((l, i) => {
    const rock = stoneAt(l.x, l.z, l.s, [1.25, 0.6, 1.05], 60 + i);
    const shoreIndex = i - (F.rocks.length - 6);
    const liftIndex = movableShore.indexOf(shoreIndex);
    if (liftIndex < 0) { stoneG.push(rock); return; }
    looseStone(rock, l.x, l.z, 'woods-rock-' + shoreIndex, 0.6 + liftIndex * 1.1, [0, 5, 12, 18, 22][liftIndex]);
  });
  const stones = new THREE.Mesh(mergeGeometries(stoneG), stoneMat); stones.position.copy(EN); stones.castShadow = stones.receiveShadow = true; root.add(stones); out.meshes.stones = stones;

  // ------------------------------------------------------------------ deadwood: fallen logs, the snag in the pond, the stump, fence posts
  const woodG = [];
  out.logTops = [];
  for (const L of F.logs) {
    const d = V(Math.cos(L.a), 0, Math.sin(L.a)), a = V(L.x, 0, L.z).addScaledVector(d, -L.L / 2), b = V(L.x, 0, L.z).addScaledVector(d, L.L / 2);
    a.y = hAt(a.x, a.z) + L.r * 0.8; b.y = hAt(b.x, b.z) + L.r * 0.8;
    woodG.push(tint(canon(sweepGeometry(new THREE.LineCurve3(a, b), { tubular: 10, radial: 10, capStart: true, capEnd: true, radius: (t, an) => L.r * (1 + 0.1 * Math.sin(an * 5 + t * 8)) })), (v, c) => c.setHex(0x6a5444).lerp(new THREE.Color(0x8a7a6a), 0.4 * Math.max(0, fbm3(v.x, v.y * 3, v.z, 2)))));
    for (let k = 0; k < 3; k++) { const P = a.clone().lerp(b, 0.2 + k * 0.3); out.logTops.push(P.clone().setY(P.y + L.r * 0.95)); }
    for (let k = 0; k <= 4; k++) { const P = a.clone().lerp(b, k / 4); collision.addObstacle({ x: EN.x + P.x, z: EN.z + P.z, r: L.r + 0.15, navigationOnly: true }); }
  }
  { // the snag: a dead tree standing in the pond, bleached, two bare limbs
    const s = F.snag, y0 = POND.level - 0.6, tc = new THREE.CatmullRomCurve3([V(s.x, y0, s.z), V(s.x + 0.2, y0 + 2.4, s.z - 0.1), V(s.x - 0.1, y0 + 4.6, s.z + 0.1)]);
    woodG.push(tint(canon(sweepGeometry(tc, { tubular: 14, radial: 8, capEnd: true, radius: (t, a) => 0.24 * (1 - 0.6 * t) * (1 + 0.12 * Math.sin(a * 5 + t * 20)) })), (v, c) => c.setHex(0xb8aa98)));
    out.snagPerches = [];
    for (const [h, a, L] of [[2.4, 0.4, 1.6], [3.7, 2.8, 1.3]]) { const p0 = tc.getPointAt(h / 4.9 + 0.02), p1 = p0.clone().add(V(Math.cos(a) * L, 0.5, Math.sin(a) * L)); woodG.push(tint(canon(sweepGeometry(new THREE.CatmullRomCurve3([p0, p0.clone().lerp(p1, 0.5).add(V(0, 0.1, 0)), p1]), { tubular: 8, radial: 6, radius: (t) => 0.09 * (1 - 0.6 * t) })), (v, c) => c.setHex(0xb0a290))); out.snagPerches.push(p0.clone().lerp(p1, 0.6).add(V(0, 0.07, 0))); }
  }
  { // the turtle log: half sunk at the pond's edge
    const a0 = 0.6, P = V(POND.x + Math.cos(a0) * pondR(a0) * 0.72, POND.level, POND.z + Math.sin(a0) * pondR(a0) * 0.72), d = V(Math.cos(a0 + 1.4), 0, Math.sin(a0 + 1.4));
    const a = P.clone().addScaledVector(d, -1.6).setY(POND.level - 0.05), b = P.clone().addScaledVector(d, 1.6).setY(POND.level + 0.05);
    woodG.push(tint(canon(sweepGeometry(new THREE.LineCurve3(a, b), { tubular: 8, radial: 9, capStart: true, capEnd: true, radius: () => 0.22 })), (v, c) => c.setHex(0x4a3a2c)));
    out.turtleLog = P.clone().setY(POND.level + 0.22); out.turtleYaw = Math.atan2(d.x, d.z);
  }
  { // the stump the field journal rests on
    const y0 = hAt(STUMP.x, STUMP.z) - 0.1;
    woodG.push(tint(canon(sweepGeometry(new THREE.LineCurve3(V(STUMP.x, y0, STUMP.z), V(STUMP.x, y0 + 0.62, STUMP.z)), { tubular: 4, radial: 16, capEnd: true, radius: (t, a) => 0.42 * (1 + 0.25 * (1 - t) ** 3) * (1 + 0.06 * Math.sin(a * 7)) })), (v, c) => { const r = Math.hypot(v.x - STUMP.x, v.z - STUMP.z); c.setHex(v.y > y0 + 0.6 ? 0xc4a07a : 0x5a4434); if (v.y > y0 + 0.6 && Math.sin(r * 60) > 0.6) c.setHex(0x9a7a5a); }));
    out.stumpTop = V(STUMP.x, y0 + 0.64, STUMP.z); collision.addObstacle({ x: EN.x + STUMP.x, z: EN.z + STUMP.z, r: 0.5, navigationOnly: true });
  }
  out.postTops = [];
  for (const p of F.posts) { const y0 = hAt(p.x, p.z) - 0.1; const g = new THREE.CylinderGeometry(0.08, 0.11, 1.45, 7); g.translate(p.x, y0 + 0.72, p.z); woodG.push(tint(canon(g), (v, c) => c.setHex(0x6a5a4c))); out.postTops.push(V(p.x, y0 + 1.46, p.z)); collision.addObstacle({ x: EN.x + p.x, z: EN.z + p.z, r: 0.3, navigationOnly: true }); }
  for (let i = 0; i < F.posts.length - 1; i++) for (const h of [0.55, 1.05]) { const a = F.posts[i], b = F.posts[i + 1]; const pa = V(a.x, hAt(a.x, a.z) + h, a.z), pb = V(b.x, hAt(b.x, b.z) + h, b.z); woodG.push(tint(canon(sweepGeometry(new THREE.CatmullRomCurve3([pa, pa.clone().lerp(pb, 0.5).add(V(0, -0.08, 0)), pb]), { tubular: 6, radial: 3, radius: () => 0.012 })), (v, c) => c.setHex(0x8a8a90))); }
  // a fence line you cannot cross (the wire): a row of small obstacles
  for (let i = 0; i < F.posts.length - 1; i++) { const a = F.posts[i], b = F.posts[i + 1]; for (let k = 1; k < 4; k++) collision.addObstacle({ x: EN.x + a.x + (b.x - a.x) * k / 4, z: EN.z + a.z + (b.z - a.z) * k / 4, r: 0.35, navigationOnly: true }); }
  const woodMat = organicMaterial({ color: 0xffffff, color2: 0x3a2c24, veinColor: 0xff7aa8, veinAmount: 0.14, veinScale: 1.4, breath: 0.008, roughness: 0.88, rim: 0.22, rimColor: 0x5a2a4a, normalMap: T.barkNormal, normalScale: 1.4, colorScale: 0.4 });
  woodMat.vertexColors = true;
  const wood = new THREE.Mesh(mergeGeometries(woodG), woodMat); wood.position.copy(EN); wood.castShadow = wood.receiveShadow = true; root.add(wood); out.meshes.wood = wood;

  // ------------------------------------------------------------------ ground cover: grass clumps, leaf litter, wildflowers, lily pads, cattails (instanced)
  const placeOK = (x, z, pad = 0.4) => { if (!walkableGround(x, z) || trailDistance(x, z) < pad + 0.55) return false; const h = hAt(x, z); if (h < POND.level + 0.02) return false; if (creekDist(x, z).d < CREEK_W * 0.6) return false; return true; };
  { // grass: a clump of curved blades
    const bl = [];
    for (let k = 0; k < 7; k++) { const a = k / 7 * 6.28, L = 0.35 + (k % 3) * 0.12; const c = new THREE.CatmullRomCurve3([V(Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03), V(Math.cos(a) * 0.08, L * 0.6, Math.sin(a) * 0.08), V(Math.cos(a) * 0.2, L, Math.sin(a) * 0.2)]); bl.push(tint(canon(sweepGeometry(c, { tubular: 4, radial: 3, radius: (t) => 0.018 * (1 - t) + 0.002 })), (v, cc) => cc.setHex(0x4a5a28).lerp(new THREE.Color(0xc8b060), THREE.MathUtils.clamp(v.y / 0.5, 0, 1)))); }
    const gGeo = mergeGeometries(bl); const n = Math.round((mobile ? 700 : 2400) * Math.max(0.5, D));
    const gMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    const vergeCount = VERGE_PATCHES.reduce((total, [, , count]) => total + count, 0);
    const grass = new THREE.InstancedMesh(gGeo, gMat, n + vergeCount);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    let k = 0;
    for (let t = 0; k < n && t < n * 6; t++) {
      let x, z;
      if (rng() < 0.55) {
        const a = rng() * 6.28, r = Math.sqrt(rng()) * 15;
        x = MEADOW.x + Math.cos(a) * r; z = MEADOW.z + Math.sin(a) * r * 0.9;
      } else {
        x = (rng() - 0.5) * RB * 2; z = (rng() - 0.5) * RB * 2;
      }
      if (!placeOK(x, z)) continue;
      const sc = 0.7 + rng() * 0.9, wear = trailWear(x, z);
      q.setFromEuler(new THREE.Euler(0, rng() * 6.28, 0));
      s.set(sc, sc * (0.8 + rng() * 0.6), sc).multiplyScalar(1 - wear * 0.96);
      m.compose(V(EN.x + x, EN.y + hAt(x, z) - 0.02, EN.z + z), q, s);
      grass.setMatrixAt(k++, m);
    }

    const vergeRandom = mulberry(142);
    for (const [t, side, count] of VERGE_PATCHES) {
      for (let i = 0; i < count; i++) {
        const p = vergePoint(t + (vergeRandom() - 0.5) * 0.042, side * (1.58 + vergeRandom() * 1.08));
        const spread = 0.75 + vergeRandom() * 1.15, height = 0.48 + vergeRandom() * 0.59;
        q.setFromEuler(new THREE.Euler(0, vergeRandom() * 6.28, 0));
        s.set(spread, height, spread);
        m.compose(W(p.x, hAt(p.x, p.z) - 0.035, p.z), q, s);
        grass.setMatrixAt(k++, m);
      }
    }
    grass.count = k; grass.computeBoundingSphere(); grass.receiveShadow = true; grass.userData.collisionManaged = true; root.add(grass);
  }
  { // leaf litter: oak and juniper debris, rust / amber / plum
    const lg = new THREE.PlaneGeometry(0.2, 0.13, 6, 1); { const p = lg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = Math.abs(x) / 0.1; p.setY(i, p.getY(i) * Math.max(0.04, 1 - k * k)); p.setZ(i, Math.abs(x) * 0.25); } } lg.rotateX(-Math.PI / 2);
    const n = Math.round((mobile ? 900 : 3200) * Math.max(0.5, D));
    const lMat = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
    const lit = new THREE.InstancedMesh(lg, lMat, n); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), col = new THREE.Color(); let k = 0;
    const cols = [0x8a4a28, 0xa86a30, 0x6a3a2a, 0x5a2a3a, 0xc08a40, 0x7a5a3a];
    const trees = [...F.oaks, ...F.junipers];
    for (let t = 0; k < n && t < n * 5; t++) { const tr = trees[Math.floor(rng() * trees.length)], a = rng() * 6.28, r = Math.sqrt(rng()) * (tr.s ? 4 * tr.s : 3); const x = tr.x + Math.cos(a) * r, z = tr.z + Math.sin(a) * r; if (!placeOK(x, z)) continue; q.setFromEuler(new THREE.Euler((rng() - 0.5) * 0.4, rng() * 6.28, (rng() - 0.5) * 0.4)); const sc = 0.6 + rng() * 0.9; s.set(sc, sc, sc); m.compose(V(EN.x + x, EN.y + hAt(x, z) + 0.015, EN.z + z), q, s); lit.setMatrixAt(k, m); lit.setColorAt(k, col.setHex(cols[Math.floor(rng() * cols.length)]).multiplyScalar(0.8 + rng() * 0.4)); k++; }
    lit.count = k; lit.computeBoundingSphere(); lit.receiveShadow = true; lit.userData.collisionManaged = true; root.add(lit);
  }
  { // wildflowers (a cheap stem + bloom), lily pads and cattails merged into one mesh
    const fl = [];
    const fcol = [0xe86aa0, 0xffb050, 0xb07ad8];
    for (const f of F.flowers) { const y0 = hAt(f.x, f.z), H = 0.35 + (f.c * 0.13); const st = new THREE.CylinderGeometry(0.008, 0.012, H, 4); st.translate(f.x, y0 + H / 2, f.z); fl.push(tint(canon(st), (v, c) => c.setHex(0x4a6a2a))); const bloom = new THREE.IcosahedronGeometry(0.05 + f.c * 0.01, 0); bloom.scale(1, 0.55, 1); bloom.translate(f.x, y0 + H, f.z); fl.push(tint(canon(bloom), (v, c) => c.setHex(fcol[f.c]))); }
    out.flowerTops = F.flowers.filter((f, i) => i % 5 === 0).map((f) => V(f.x, hAt(f.x, f.z) + 0.45, f.z));
    out.lilyPads = [];
    for (let i = 0; i < 9; i++) { const a = -2.6 + i * 0.32 + rng() * 0.1, r = pondR(a) * (0.5 + rng() * 0.25); const x = POND.x + Math.cos(a) * r, z = POND.z + Math.sin(a) * r; const pad = new THREE.CircleGeometry(0.32 + rng() * 0.18, 14, 0.25, 6.0); pad.rotateX(-Math.PI / 2); pad.translate(x, POND.level + 0.012, z); fl.push(tint(canon(pad), (v, c) => c.setHex(0x3e6a30).lerp(new THREE.Color(0x8a4a5a), 0.25 * Math.max(0, Math.sin(v.x * 9))))); out.lilyPads.push(V(x, POND.level + 0.02, z)); if (i % 3 === 1) { const lo = new THREE.IcosahedronGeometry(0.09, 1); lo.scale(1, 0.7, 1); lo.translate(x + 0.12, POND.level + 0.08, z); fl.push(tint(canon(lo), (v, c) => c.setHex(0xf0a0c0))); } }
    for (let i = 0; i < 26; i++) { const a = 0.4 + rng() * 5.4, r = pondR(a) * (0.86 + rng() * 0.14); const x = POND.x + Math.cos(a) * r, z = POND.z + Math.sin(a) * r; if (Math.hypot(x - KING.x, z - KING.z) < 1.6) continue; const y0 = Math.max(POND.level - 0.1, hAt(x, z)); const H = 0.9 + rng() * 0.7; const c = new THREE.CatmullRomCurve3([V(x, y0, z), V(x + 0.05, y0 + H * 0.6, z), V(x + 0.12 * (rng() - 0.5), y0 + H, z + 0.1 * (rng() - 0.5))]); fl.push(tint(canon(sweepGeometry(c, { tubular: 4, radial: 3, radius: () => 0.012 })), (v, cc) => cc.setHex(0x5a6a30))); const head = new THREE.CapsuleGeometry(0.035, 0.16, 2, 6); head.translate(x + 0.02, y0 + H * 0.78, z); fl.push(tint(canon(head), (v, cc) => cc.setHex(0x5a3424))); }
    const flm = new THREE.Mesh(mergeGeometries(fl), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, emissive: 0x140608 })); flm.position.copy(EN); flm.userData.collisionManaged = true; root.add(flm);
  }

  // ------------------------------------------------------------------ the dusk sky: amber at the horizon, rose, then plum overhead; a low sun
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform float uTime; varying vec3 vD;
      void main(){
        float y = vD.y; vec3 sunD = normalize(vec3(-0.75, 0.12, -0.6));
        vec3 zen = vec3(0.13, 0.07, 0.17), mid = vec3(0.42, 0.18, 0.30), hor = vec3(0.78, 0.42, 0.28), low = vec3(0.16, 0.09, 0.12);
        vec3 c = mix(hor, mid, smoothstep(0.02, 0.28, y)); c = mix(c, zen, smoothstep(0.25, 0.85, y)); c = mix(c, low, smoothstep(0.0, -0.2, y));
        float s = max(dot(vD, sunD), 0.0);
        c += vec3(1.0, 0.62, 0.32) * pow(s, 9.0) * 0.45 + vec3(1.0, 0.75, 0.45) * smoothstep(0.9975, 0.999, s) * 0.55;
        float st = fract(sin(dot(floor(vD.xz * 340.0 / max(0.25, y + 0.3)), vec2(12.9898, 78.233))) * 43758.5453);
        c += vec3(1.0, 0.85, 0.9) * step(0.9985, st) * smoothstep(0.35, 0.8, y) * (0.5 + 0.5 * sin(uTime * 2.0 + st * 60.0)) * 0.6;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), skyMat); sky.renderOrder = -10; sky.frustumCulled = false; root.add(sky);
  out.sky = sky; out.skyMat = skyMat; out.sunDir = V(-0.75, 0.32, -0.6).normalize();

  // ------------------------------------------------------------------ fireflies over the meadow and the creek
  { const n = mobile ? 60 : 160, pos = new Float32Array(n * 3), ph = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = rng() * 6.28, r = Math.sqrt(rng()) * RB * 0.9; const x = Math.cos(a) * r, z = Math.sin(a) * r; pos.set([EN.x + x, EN.y + hAt(x, z) + 0.4 + rng() * 2.2, EN.z + z], i * 3); ph[i] = rng() * 100; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uPx: { value: mobile ? 26 : 34 } },
      vertexShader: 'attribute float aPh; uniform float uTime, uPx; varying float vA; void main(){ vec3 p = position + vec3(sin(uTime*0.3+aPh)*0.6, sin(uTime*0.5+aPh*1.3)*0.25, cos(uTime*0.27+aPh)*0.6); vec4 mv = modelViewMatrix * vec4(p,1.0); gl_Position = projectionMatrix * mv; vA = pow(max(0.0, sin(uTime*1.3 + aPh*7.0)), 6.0); gl_PointSize = uPx * (0.4 + vA) / -mv.z; }',
      fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA; gl_FragColor = vec4(vec3(0.85, 1.0, 0.45) * a * 0.75, a); }' });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; root.add(pts); out.fireflies = m;
  }
  out.update = (dt, t) => { waterMat.uniforms.uTime.value = t; skyMat.uniforms.uTime.value = t; out.fireflies.uniforms.uTime.value = t; };
  return out;
}
