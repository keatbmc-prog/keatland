// The Encounters woods: Keaten's photographed critters (and a few placeholders) living where they were
// found - frogs at the pond edge, snakes in the leaf litter, spiders in their webs, a toad king on his
// stone - in dusky central-Texas woods reached by crawling through the mossy log in the hub. Touch a
// critter and its photo rises out of it in a dewdrop; the field journal on the stump keeps count.
// Data: public/encounters/manifest.json (one entry per encounter; see README for adding photos).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, critterMaterial, cloneCritterMaterial, mulberry, part, mergeParts, ell, sstep } from './kit.js';
import { EN, ARRIVAL, STUMP, GROTTO, POND, pondEdgeR, CREEK, CREEK_W, MEADOW, OUTCROP, hAt, inPond, creekDist, boundR } from './layout.js';
import { buildBiome } from './biome.js';
import { buildMossLog } from './mossLog.js';
import { critterGeometry, touchStyleFor, decorMushrooms } from './critters.js';
import { Reveal } from './reveal.js';
import { Journal } from './journal.js';
import { EncountersAudio } from './encAudio.js';

const STORE = 'keatland.encounters.found.v1';
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const up = V(0, 1, 0);

export function buildEncounters({ scene, quality, collision, audio, renderer, post, lights, camera, manifest, base = './encounters/' }) {
  const mobile = !!quality.mobile, root = new THREE.Group(); root.name = 'encounters'; root.visible = false; scene.add(root);
  const B = buildBiome({ root, quality, collision });
  const F = B.F;
  const toW = (p) => p.clone().add(EN);
  const gy = (x, z) => hAt(x, z);
  // surfaces critters sit on (stone, deadwood): one downward ray at build time
  const ray = new THREE.Raycaster(); const solids = [B.meshes.stones, B.meshes.wood].filter(Boolean); solids.forEach((m) => m.updateMatrixWorld(true));
  const topAt = (x, z) => { ray.set(V(EN.x + x, EN.y + 30, EN.z + z), V(0, -1, 0)); const h = ray.intersectObjects(solids, false)[0]; return Math.max(gy(x, z), h ? h.point.y - EN.y : -1e9); };

  // ------------------------------------------------------------------ the way back: the twin log by the arrival
  const exitLog = buildMossLog({ parent: root, base: toW(V(ARRIVAL.x, gy(ARRIVAL.x, ARRIVAL.z + 1.6), ARRIVAL.z + 1.6)), facing: Math.PI, ground: B.ground, collision, seed: 11, detail: quality.detail });
  const arrival = toW(V(ARRIVAL.x, gy(ARRIVAL.x, ARRIVAL.z - 0.4), ARRIVAL.z - 0.4));

  // the field journal, closed, on the stump
  const stumpBook = new THREE.Mesh(mergeParts([part(ell(V(0, 0.03, 0), 0.17, 1.0, 0.18, 1.3, { seg: 14 }), 0x5a2438), part(ell(V(0.01, 0.034, 0), 0.155, 0.98, 0.17, 1.26, { seg: 14 }), 0xe8dcc0), part(ell(V(0, 0.07, 0), 0.165, 1.0, 0.06, 1.28, { seg: 14 }), 0x5a2438), part(ell(V(0.05, 0.085, 0.1), 0.02, 1, 0.3, 2.2), 0xffb050)]), critterMaterial({ rim: 0xffb050, rimK: 0.5 }));
  stumpBook.position.copy(toW(B.stumpTop)); stumpBook.rotation.y = 0.5; root.add(stumpBook);

  // ------------------------------------------------------------------ webs (one LineSegments for all)
  const webSpots = [];
  { const pts = [];
    for (const w of F.webs) {
      const a = V(w.a.x, 0, w.a.z), b = V(w.b.x, 0, w.b.z), c = a.clone().lerp(b, 0.5); c.y = gy(c.x, c.z) + 1.35;
      const ax = b.clone().sub(a).setY(0).normalize(), R = Math.min(0.95, a.distanceTo(b) / 2 - 0.5);
      const P = (ang, r) => c.clone().addScaledVector(ax, Math.cos(ang) * r).add(V(0, Math.sin(ang) * r, 0));
      const N = 14; for (let i = 0; i < N; i++) { const ang = i / N * Math.PI * 2; pts.push(c, P(ang, R)); }
      for (let r = 0.1, k = 0; r < R; r += 0.055, k++) for (let i = 0; i < N; i++) { const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2; pts.push(P(a0, r + k * 0.0), P(a1, r + 0.004)); }
      // anchor threads to the trees
      pts.push(P(0, R), a.clone().setY(c.y + 0.2), P(Math.PI, R), b.clone().setY(c.y + 0.3), P(Math.PI / 2, R), a.clone().lerp(b, 0.5).setY(c.y + R + 0.9));
      webSpots.push({ p: c.clone(), yaw: Math.atan2(ax.z, -ax.x) });
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts.map((p) => p.clone().add(EN)));
    root.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xf0d8e0, transparent: true, opacity: 0.32, depthWrite: false })));
  }

  // ------------------------------------------------------------------ where each habitat puts its critters
  const near = (x, z) => inPond(x, z, -1.0) || creekDist(x, z).d < CREEK_W + 0.5 || Math.hypot(x - ARRIVAL.x, z - ARRIVAL.z) < 3 || Math.hypot(x, z) > boundR(Math.atan2(z, x)) - 3;
  const groundSpots = (cx, cz, R, n, seed) => { const r = mulberry(seed), out = []; for (let t = 0; out.length < n && t < 400; t++) { const a = r() * 6.283, d = Math.sqrt(r()) * R, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (near(x, z) || out.some((o) => Math.hypot(o.x - x, o.z - z) < 1.6)) continue; out.push(V(x, gy(x, z), z)); } return out; };
  const litter = []; { const trees = F.oaks.concat(F.junipers.filter((j) => Math.hypot(j.x, j.z) < 26)); const r = mulberry(31); for (let t = 0; litter.length < 14 && t < 400; t++) { const tr = trees[(r() * trees.length) | 0], a = r() * 6.283, d = (tr.s || 1) * 1.6 + r() * 1.2, x = tr.x + Math.cos(a) * d, z = tr.z + Math.sin(a) * d; if (near(x, z) || litter.some((o) => Math.hypot(o.x - x, o.z - z) < 3)) continue; litter.push(V(x, gy(x, z), z)); } }
  const take = {}; const next = (k, list) => { take[k] = (take[k] ?? -1) + 1; return list[take[k] % Math.max(1, list.length)]; };
  const bank = (a, out = 1.1) => { const r = pondEdgeR(a) * out; const x = POND.x + Math.cos(a) * r, z = POND.z + Math.sin(a) * r; return V(x, gy(x, z), z); };
  const facePond = (p) => Math.atan2(POND.x - p.x, POND.z - p.z);
  const trunkBasis = (bark, a, h) => { // clinging to a trunk, head up, back out
    const n = V(Math.cos(a), 0, Math.sin(a)), p = V(bark.x + n.x * bark.r * 0.92, bark.y0 + h, bark.z + n.z * bark.r * 0.92);
    const x = new THREE.Vector3().crossVectors(n, up); const m = new THREE.Matrix4().makeBasis(x, n, up); return { p, q: new THREE.Quaternion().setFromRotationMatrix(m) };
  };
  const GROUPS = { food: V(9.5, 0, 26.5), utility: CREEK.getPointAt(0.42).add(V(1.6, 0, -1.4)), medicinal: V(-13.5, 0, -6.5) };
  const meadowS = groundSpots(MEADOW.x, MEADOW.z, 6, 8, 7), grottoS = groundSpots(GROTTO.x, GROTTO.z, 1.3, 4, 3), wetRocks = F.rocks.filter((r) => r.wet);
  const rockS = F.ledges.map((l) => V(l.x, 0, l.z)).concat(F.rocks.filter((r) => !r.wet && r.s > 0.45).map((r) => V(r.x, 0, r.z)));
  const plantI = { food: 0, utility: 0, medicinal: 0 };
  function place(e) {
    const r = mulberry(hash(e.id)), h = e.habitat, k = e.kind, out = { p: null, yaw: r() * 6.283, q: null, mode: 'ground' };
    const setG = (p) => { out.p = p.clone(); out.p.y = gy(p.x, p.z); return out; };
    switch (h) {
      case 'litter': return setG(next('litter', litter));
      case 'oak': {
        if (e.category === 'snake') { const p = next('perch', B.oakPerches); out.p = p.clone(); out.mode = 'perch'; return out; }
        const bark = B.oakBark[(take.oak = (take.oak ?? -1) + 1) % B.oakBark.length]; const a = r() * 6.283; const tb = trunkBasis(bark, a, 0.9 + r() * 0.8); Object.assign(out, tb, { mode: 'trunk' }); return out;
      }
      case 'juniper': {
        const js = F.junipers.filter((j) => Math.hypot(j.x, j.z) < 24 && Math.hypot(j.x - ARRIVAL.x, j.z - ARRIVAL.z) > 8); const j = js[(hash(e.id) % js.length)];
        const a = Math.atan2(ARRIVAL.z - j.z, ARRIVAL.x - j.x) + (r() - 0.5);
        if (e.category === 'snake') return setG(V(j.x + Math.cos(a) * j.s * 1.7, 0, j.z + Math.sin(a) * j.s * 1.7));
        out.p = V(j.x + Math.cos(a) * j.s * 1.05, gy(j.x, j.z) + j.s * 1.35, j.z + Math.sin(a) * j.s * 1.05); out.yaw = Math.atan2(Math.cos(a), Math.sin(a)); out.mode = 'perch';
        if (e.category === 'frog') { const n = V(Math.cos(a), 0, Math.sin(a)); const m = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(n, up), n, up); out.q = new THREE.Quaternion().setFromRotationMatrix(m); out.mode = 'trunk'; out.p.addScaledVector(n, 0.12); }
        return out;
      }
      case 'rock': { const p = next('rock', rockS); out.p = V(p.x, topAt(p.x, p.z), p.z); if (k === 'rattlesnake') { const a = Math.atan2(ARRIVAL.z - OUTCROP.z, ARRIVAL.x - OUTCROP.x); out.p = V(OUTCROP.x + Math.cos(a) * 5.4, 0, OUTCROP.z + Math.sin(a) * 5.4); out.p.y = gy(out.p.x, out.p.z); } return out; }
      case 'rock-pond': { const w = wetRocks[0]; out.p = V(w.x, topAt(w.x, w.z), w.z); out.reach = 4; return out; }
      case 'pond-edge': { const i = (take.edge = (take.edge ?? -1) + 1); const p = bank(1.6 + i * 0.62, e.category === 'bird' ? 1.25 : 1.07); out.p = p; out.yaw = facePond(p); if (e.category === 'bird') { out.p = (B.postTops[0] && i === 99) ? B.postTops[0] : p; } return out; }
      case 'pond': { const i = (take.pond = (take.pond ?? -1) + 1); out.p = V(POND.x + Math.cos(i * 1.7) * 2.2, POND.level - 0.2, POND.z + Math.sin(i * 1.7) * 2.2); out.mode = 'water'; out.reach = 5; out.orbit = 1.6 + i * 0.9; out.orbitA = i * 1.7; return out; }
      case 'creek': { const i = (take.creek = (take.creek ?? -1) + 1); const t = 0.14 + i * 0.13, c = CREEK.getPointAt(t), tan = CREEK.getTangentAt(t); const side = e.category === 'snake' ? CREEK_W * 1.25 : 0.2; const p = V(c.x - tan.z * side, 0, c.z + tan.x * side); out.p = p; p.y = gy(p.x, p.z) + (e.category === 'snake' ? 0 : 0.03); out.yaw = Math.atan2(tan.x, tan.z); return out; }
      case 'meadow': return setG(next('meadow', meadowS));
      case 'flowers': { const p = next('flower', B.flowerTops); out.p = p.clone(); out.mode = 'perch'; if (e.behavior === 'hover') out.p.y += 0.35; return out; }
      case 'web': { const w = webSpots[(take.web = (take.web ?? -1) + 1) % Math.max(1, webSpots.length)]; if (!w) return setG(next('litter', litter)); out.p = w.p.clone(); out.yaw = w.yaw; out.mode = 'web'; return out; }
      case 'deadwood': { const i = (take.dead = (take.dead ?? -1) + 1); const p = B.logTops[(i * 3 + 1) % B.logTops.length]; out.p = p.clone(); out.mode = 'perch'; if (k === 'galleries') { out.p.y -= 0.12; out.yaw = 0; out.lie = true; } return out; }
      case 'grotto': return setG(next('grotto', grottoS));
      case 'grotto-idol': { out.p = V(GROTTO.x - 0.9, gy(GROTTO.x - 0.9, GROTTO.z - 0.6) + 0.2, GROTTO.z - 0.6); out.yaw = facePond(out.p); return out; }
      case 'snag': { const p = next('snag', B.snagPerches); out.p = p.clone(); out.mode = 'perch'; out.reach = 6; out.yaw = facePond(p) + Math.PI; return out; }
      case 'pond-log': { out.p = B.turtleLog.clone(); out.yaw = B.turtleYaw; out.mode = 'perch'; out.reach = 5; return out; }
      case 'fence': { out.p = V(32.5, 0, 13); out.p.y = gy(32.5, 13); out.yaw = -Math.PI / 2 - 0.4; out.reach = 6.5; return out; }
      case 'lilypad': { out.p = (B.lilyPads[3] || B.lilyPads[0]).clone(); out.mode = 'perch'; out.reach = 5; return out; }
      case 'toadking': { out.p = B.kingTop.clone(); out.yaw = facePond(out.p) + Math.PI; out.mode = 'perch'; out.reach = 3.6; return out; }
      case 'post': { out.p = B.postTops[3].clone(); out.mode = 'perch'; out.reach = 3.2; out.yaw = -Math.PI / 2; return out; }
      case 'food': case 'utility': case 'medicinal': { const c = GROUPS[h], i = plantI[h]++; const p = V(c.x + (i - 1) * 1.5, 0, c.z + (i % 2) * 0.8); return setG(p); }
      case 'mushroom': {
        if (k === 'shelf') { const bark = B.oakBark[1]; const tb = trunkBasis(bark, 2.4, 0.15); out.p = tb.p; out.yaw = Math.atan2(Math.cos(2.4), Math.sin(2.4)); out.mode = 'perch'; return out; }
        const spot = { caps: () => { const l = F.logs[0]; return V(l.x + 1.2, 0, l.z + 0.9); }, puffballs: () => V(MEADOW.x - 9, 0, MEADOW.z - 7), glowcaps: () => V(-14.5, 0, -13.5) }[k]?.() ?? V(-8, 0, 12);
        return setG(spot);
      }
      default: return setG(next('litter', litter));
    }
  }

  // ------------------------------------------------------------------ the critters
  const baseMat = critterMaterial({ rim: 0xff7aa8, rimK: 0.32, roughness: 0.55 });
  const entries = manifest.entries;
  const crits = [];
  let found = new Set(); try { found = new Set(JSON.parse(localStorage.getItem(STORE) || '[]')); } catch (e) { /* private mode */ }
  for (const e of entries) {
    if (e.behavior === 'puppy' || e.behavior === 'hide') continue; // Little Bit and Keaten have their own logic
    const { geo, look } = critterGeometry(e, hash(e.id));
    const mat = cloneCritterMaterial(baseMat);
    const u = mat.userData.u; u.uWave.value = look.wave ?? 0; u.uFreq.value = look.freq ?? 6;
    if (look.glow) { u.uRim.value.set(0xffd070); mat.emissive.set(0x000000); }
    const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = !mobile && look.size > 0.3; mesh.matrixAutoUpdate = true;
    const P = place(e);
    // surreal scale: the tiny ones grow until they read at arm's length
    const sz = look.size || 0.2, minS = e.category === 'plant' || e.category === 'mushroom' ? sz : e.kind === 'toadking' ? 0.75 : e.category === 'toad' || e.category === 'frog' ? 0.36 : (mobile ? 0.3 : 0.26);
    const sc = Math.min(4, Math.max(1, minS / sz)); mesh.scale.setScalar(sc);
    const c = { e, mesh, mat, look, home: P.p.clone(), pos: P.p.clone(), yaw: P.yaw, q: P.q, mode: P.mode, reach: P.reach ?? (P.mode === 'ground' ? 2.5 : 3.2), size: sz * sc, ph: (hash(e.id) % 1000) / 159, t: 0, state: 0, orbit: P.orbit, orbitA: P.orbitA ?? 0, alarm: 0 };
    c.style = touchStyleFor(e, look); if (c.size > 1) c.reach = Math.max(c.reach, 3.2); if (e.habitat === 'rock') c.reach = Math.max(c.reach, 3.2);
    root.add(mesh); crits.push(c); apply(c);
  }
  function apply(c) {
    c.mesh.position.copy(c.pos).add(EN);
    if (c.q) c.mesh.quaternion.copy(c.q); else c.mesh.rotation.set(0, c.yaw, 0);
  }

  // the toad grotto: a fairy ring of glowing caps round the toads' hollow (a place of honour)
  { const g = []; for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, x = GROTTO.x + Math.cos(a) * 2.1, z = GROTTO.z + Math.sin(a) * 1.8; const m = decorMushrooms(i % 3 ? 'glowcaps' : 'caps', 40 + i); m.rotateY(a); m.translate(x, gy(x, z), z); g.push(m); }
    const ringMat = cloneCritterMaterial(baseMat); ringMat.userData.u.uRim.value.set(0xffb060); ringMat.userData.u.uGlow.value = 0.28;
    const ring = new THREE.Mesh(mergeGeometries(g), ringMat); ring.position.copy(EN); root.add(ring); }
  // Little Bit: the world's most interesting puppy, diplomat of a tiny country in international waters
  const lbE = entries.find((e) => e.behavior === 'puppy');
  const lb = lbE && (() => { const { geo, look } = critterGeometry(lbE, 6868); const mat = cloneCritterMaterial(baseMat); mat.userData.u.uRim.value.set(0xffb050); const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = !mobile; mesh.scale.setScalar(1.45); root.add(mesh); const p = V(6, 0, 22); p.y = gy(p.x, p.z); return { e: lbE, mesh, mat, look, pos: p, yaw: Math.PI, vel: V(), mode: 'trot', t: 0, sitT: 14 + Math.random() * 8, target: null, cornered: 0, bob: 0, size: 0.4 }; })();
  // Keaten (I'm Andy): peeks out from behind a juniper now and then
  const kE = entries.find((e) => e.behavior === 'hide');
  const kn = kE && (() => { const { geo } = critterGeometry(kE, 1274); const mat = cloneCritterMaterial(baseMat); mat.userData.u.uRimK.value = 0.15; const mesh = new THREE.Mesh(geo, mat); mesh.visible = false; root.add(mesh); return { e: kE, mesh, mat, t: 0, next: 18 + Math.random() * 20, show: 0, out: 0, j: null, pos: V(), yaw: 0, side: V() }; })();

  // glints over what you haven't met yet (one Points draw)
  const glintN = crits.length + 2, gPos = new Float32Array(glintN * 3), gOn = new Float32Array(glintN);
  const gGeo = new THREE.BufferGeometry(); gGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3)); gGeo.setAttribute('aOn', new THREE.BufferAttribute(gOn, 1));
  const gMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uPx: { value: mobile ? 22 : 26 } },
    vertexShader: 'attribute float aOn; uniform float uTime, uPx; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, 0.05*sin(uTime*1.7 + position.x*3.0), 0.0), 1.0); gl_Position = projectionMatrix * mv; float d = -mv.z; vA = aOn * smoothstep(40.0, 6.0, d) * (0.55 + 0.45*sin(uTime*2.3 + position.z*5.0)); gl_PointSize = uPx * (0.6 + 0.4*vA) * clamp(4.0 / d, 0.25, 1.4); }',
    fragmentShader: 'varying float vA; void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q); float star = max(smoothstep(0.08, 0.0, abs(q.x)) * smoothstep(0.5, 0.0, abs(q.y)), smoothstep(0.08, 0.0, abs(q.y)) * smoothstep(0.5, 0.0, abs(q.x))); float a = (smoothstep(0.5, 0.0, d) * 0.5 + star * 0.6) * vA; if (a < 0.01) discard; gl_FragColor = vec4(vec3(1.0, 0.72, 0.62) * a, a); }' });
  const glints = new THREE.Points(gGeo, gMat); glints.frustumCulled = false; root.add(glints);

  // ------------------------------------------------------------------ reveal, journal, sound
  const reveal = new Reveal({ root, mobile });
  const journal = new Journal({ camera, entries, mobile }); journal.setFound(found);
  const eAudio = new EncountersAudio(audio);
  const rattler = crits.find((c) => c.e.kind === 'rattlesnake');
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify([...found])); } catch (e) { /* ignore */ } };
  let revealFrom = null, journalAt = null, lastReveal = null;
  function doReveal(e, worldFrom, onDone) {
    if (!found.has(e.id)) { found.add(e.id); save(); journal.setFound(found); }
    reveal.show(e, { from: worldFrom, camera, base, onPhoto: onDone });
    revealFrom = camera.position.clone(); lastReveal = e.id;
  }

  // ------------------------------------------------------------------ behaviour
  const tmp = V(), fwd = V();
  const walkable = (x, z) => !inPond(x, z, -0.6) && Math.hypot(x, z) < boundR(Math.atan2(z, x)) - 2.5 && creekDist(x, z).d > CREEK_W * 0.6;
  function behave(c, dt, t, pl, dPl) {
    const e = c.e, b = e.behavior, u = c.mat.userData.u; c.t += dt;
    u.uT.value = t * (b === 'slither' ? 3 : b === 'swim' ? 7 : b === 'wriggle' ? 9 : 4) + c.ph; u.uT2.value = t * (b === 'hover' ? 70 : b === 'flutter' ? 26 : b === 'dry' ? 1.4 : 12) + c.ph;
    u.uFlap.value = c.look.flap ? (b === 'hover' ? 0.5 : b === 'flutter' ? 0.6 : b === 'dry' ? 0.12 : c.mode === 'trunk' ? 0.05 : 0.0) : 0;
    if (c.look.glow) u.uGlow.value = 0.35 + 0.35 * Math.pow(Math.max(0, Math.sin(t * 1.3 + c.ph)), 3);
    const bob = (a, f) => Math.sin(t * f + c.ph) * a;
    switch (b) {
      case 'hop': { // sit, swell the throat, hop a little; hop away if you crowd it
        c.state -= dt; const near = dPl < 1.6;
        if (c.hop) { c.hop.k += dt / 0.45; const k = Math.min(1, c.hop.k); c.pos.lerpVectors(c.hop.a, c.hop.b, k); c.pos.y += Math.sin(k * Math.PI) * 0.22 * Math.max(0.6, c.size * 2); if (k >= 1) c.hop = null; }
        else if (c.state < 0 || (near && c.state < 1.5)) {
          c.state = 2.5 + (hash(e.id + c.t.toFixed(0)) % 40) / 10;
          let ang = near ? Math.atan2(c.pos.x - pl.x, c.pos.z - pl.z) : c.yaw + (Math.random() - 0.5) * 1.4;
          const back = c.pos.distanceTo(c.home) > 1.2; if (back && !near) ang = Math.atan2(c.home.x - c.pos.x, c.home.z - c.pos.z);
          const L = near ? 0.7 : 0.35, nx = c.pos.x + Math.sin(ang) * L, nz = c.pos.z + Math.cos(ang) * L;
          if (c.mode === 'ground' && walkable(nx, nz)) { c.hop = { a: c.pos.clone(), b: V(nx, gy(nx, nz), nz), k: 0 }; c.yaw = ang; }
        }
        if (!c.hop && c.mode === 'ground') c.pos.y = gy(c.pos.x, c.pos.z);
        c.mesh.scale.y = c.mesh.scale.x * (1 + bob(0.04, 5)); break;
      }
      case 'slither': if (c.mode === 'ground') { // a slow loop around home, unhurried
        const sp = 0.18 + (c.alarm > 0 ? 0.5 : 0); c.orbitA += dt * sp / 1.4; const R = 1.4;
        const x = c.home.x + Math.cos(c.orbitA) * R, z = c.home.z + Math.sin(c.orbitA) * R * 0.7;
        if (walkable(x, z) || c.e.habitat === 'pond-edge' || c.e.habitat === 'creek') { c.yaw = Math.atan2(x - c.pos.x, z - c.pos.z); c.pos.set(x, gy(x, z), z); }
      } break;
      case 'bolt': { // the skink: freezes, then darts off when you get close, and creeps back
        if (dPl < 2.6 && c.state <= 0) { c.state = 1; const a = Math.atan2(c.pos.x - pl.x, c.pos.z - pl.z) + (Math.random() - 0.5); c.dart = V(c.pos.x + Math.sin(a) * 2.5, 0, c.pos.z + Math.cos(a) * 2.5); if (!walkable(c.dart.x, c.dart.z)) c.dart = c.home.clone(); c.yaw = a; }
        if (c.dart) { tmp.copy(c.dart).sub(c.pos).setY(0); const d = tmp.length(); if (d < 0.05) { c.dart = null; c.state = -3; } else { c.pos.addScaledVector(tmp.normalize(), Math.min(d, dt * 4)); c.pos.y = gy(c.pos.x, c.pos.z); } }
        else if (c.state > 0) c.state -= dt; else if (c.state < 0) { c.state += dt; if (c.state >= 0 && dPl > 4) { c.dart = c.home.clone(); c.yaw = Math.atan2(c.home.x - c.pos.x, c.home.z - c.pos.z); c.state = -0.01; } }
        break;
      }
      case 'swim': { c.orbitA += dt * 0.35 * (c.e.id.length % 2 ? 1 : -1); const R = c.orbit || 2; const x = POND.x + Math.cos(c.orbitA) * R, z = POND.z + Math.sin(c.orbitA) * R; c.yaw = Math.atan2(x - c.pos.x, z - c.pos.z); c.pos.set(x, POND.level - 0.16 + bob(0.03, 1.1), z); break; }
      case 'flutter': if (c.mode !== 'trunk') { const a = t * 0.7 + c.ph; c.pos.set(c.home.x + Math.sin(a) * 0.9, c.home.y + 0.5 + Math.sin(a * 2.3) * 0.25, c.home.z + Math.cos(a * 1.3) * 0.7); c.yaw = a + Math.PI / 2; } break;
      case 'hover': { const a = t * 0.9 + c.ph; c.pos.set(c.home.x + Math.sin(a) * 0.25, c.home.y + Math.sin(a * 2) * 0.1, c.home.z + Math.cos(a * 0.7) * 0.15); c.yaw = Math.atan2(pl.x - c.pos.x, pl.z - c.pos.z) * 0.3 + c.ph; break; }
      case 'strut': { const a = t * 0.12 + c.ph; const x = c.home.x + Math.sin(a) * 3, z = c.home.z + Math.sin(a * 2) * 1.2; if (walkable(x, z)) { c.yaw = Math.atan2(x - c.pos.x, z - c.pos.z); c.pos.set(x, gy(x, z) + Math.abs(bob(0.02, 6)), z); } break; }
      case 'scurry': { c.state -= dt; if (c.state < 0) { c.state = 1.5 + Math.random() * 3; c.dart = V(c.home.x + (Math.random() - 0.5) * 3, 0, c.home.z + (Math.random() - 0.5) * 3); }
        if (c.dart) { tmp.copy(c.dart).sub(c.pos).setY(0); const d = tmp.length(); if (d > 0.05 && walkable(c.dart.x, c.dart.z)) { c.yaw = Math.atan2(tmp.x, tmp.z); c.pos.addScaledVector(tmp.normalize(), Math.min(d, dt * 2.2)); c.pos.y = gy(c.pos.x, c.pos.z) + Math.abs(bob(0.015, 18)); } } break; }
      case 'crawl': case 'scuttle': case 'roll': { const sp = b === 'scuttle' ? 0.3 : 0.12; c.orbitA += dt * sp; const R = b === 'scuttle' ? 0.5 : 0.35; const x = c.home.x + Math.cos(c.orbitA) * R, z = c.home.z + Math.sin(c.orbitA) * R; c.yaw = Math.atan2(x - c.pos.x, z - c.pos.z) + (b === 'scuttle' ? Math.PI : 0); c.pos.set(x, c.mode === 'ground' ? gy(x, z) + (c.e.habitat === 'creek' ? 0.03 : 0) : c.home.y, z); break; }
      case 'graze': { c.yaw += Math.sin(t * 0.1 + c.ph) * dt * 0.05; c.mesh.rotation.x = 0.03 + bob(0.03, 0.6); break; }
      case 'king': { c.yaw += (Math.atan2(pl.x - c.pos.x, pl.z - c.pos.z) - c.yaw) * Math.min(1, dt * 0.6) * (dPl < 7 ? 1 : 0); c.mesh.scale.y = c.mesh.scale.x * (1 + bob(0.05, 2.2)); break; }
      case 'coil': { // the rattlesnake: head tracks you; the rattle buzzes when you come close
        c.alarm = sstep(dPl, 6, 2.2);
        if (dPl < 7) { const want = Math.atan2(pl.x - c.pos.x, pl.z - c.pos.z); let d = want - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); c.yaw += d * Math.min(1, dt * 1.2); }
        break;
      }
      case 'sway': { c.mesh.rotation.z = bob(0.04, 0.9); c.mesh.rotation.x = bob(0.03, 0.7); break; }
      case 'web': case 'perch': case 'freeze': case 'cling': case 'bask': case 'dry': case 'still': case 'wriggle': case 'glow': default: {
        if (c.mode === 'perch' && b === 'perch' && Math.sin(t * 0.4 + c.ph) > 0.97) c.yaw += dt * 2; // a glance
      }
    }
    if (c.alarm > 0 && b !== 'coil') c.alarm = Math.max(0, c.alarm - dt);
    if (b === 'graze' || b === 'sway') { const rx = c.mesh.rotation.x, rz = c.mesh.rotation.z; c.mesh.position.copy(c.pos).add(EN); if (!c.q) c.mesh.rotation.set(rx, c.yaw, rz); }
    else { apply(c); if (b === 'coil') c.mesh.position.x += Math.sin(t * 90) * 0.003 * c.alarm; if (b === 'web') c.mesh.position.y += bob(0.01, 0.8); }
  }

  function puppy(dt, t, pl, dPl) {
    const P = lb; P.t += dt; const u = P.mat.userData.u; u.uT.value = t * 6;
    const away = Math.atan2(P.pos.x - pl.x, P.pos.z - pl.z);
    if (P.mode === 'sit') { P.sitT -= dt; if (P.sitT < 0) { P.mode = 'trot'; P.sitT = 14 + Math.random() * 12; } }
    else if (P.mode === 'caught') { P.sitT -= dt; if (P.sitT < 0) { P.mode = 'flee'; P.fleeT = 2.5; P.sitT = 16 + Math.random() * 10; } }
    else {
      P.sitT -= dt; if (P.sitT < 0 && dPl > 5) { P.mode = 'sit'; P.sitT = 4 + Math.random() * 2.5; }
      let speed = 0, dir = P.yaw;
      if (dPl < 5.5 || P.mode === 'flee') { // off he trots, just out of reach
        speed = dPl < 2.6 ? 4.4 : 3.1; dir = away + Math.sin(t * 1.3) * 0.5;
        if (P.mode === 'flee') { P.fleeT -= dt; if (P.fleeT < 0) P.mode = 'trot'; }
      } else { // wandering, nosing about
        if (!P.target || P.pos.distanceTo(P.target) < 0.6) { const a = Math.random() * 6.283, d = 4 + Math.random() * 10; P.target = V(MEADOW.x * 0.4 + Math.cos(a) * d, 0, 14 + Math.sin(a) * d); if (!walkable(P.target.x, P.target.z)) P.target = V(4, 0, 18); }
        dir = Math.atan2(P.target.x - P.pos.x, P.target.z - P.pos.z); speed = 1.2;
      }
      // cornered: the way he wants to go is blocked
      const nx = P.pos.x + Math.sin(dir) * speed * dt * 6, nz = P.pos.z + Math.cos(dir) * speed * dt * 6;
      if (speed > 0 && !walkable(nx, nz)) { let ok = false; for (const off of [0.8, -0.8, 1.6, -1.6]) { const d2 = dir + off; if (walkable(P.pos.x + Math.sin(d2) * 1.2, P.pos.z + Math.cos(d2) * 1.2)) { dir = d2; ok = true; break; } } if (!ok) { speed = 0; P.cornered += dt; } } else P.cornered = Math.max(0, P.cornered - dt * 2);
      let dy = dir - P.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); P.yaw += dy * Math.min(1, dt * 6);
      P.pos.x += Math.sin(P.yaw) * speed * dt; P.pos.z += Math.cos(P.yaw) * speed * dt; P.bob += dt * speed * 4;
    }
    P.pos.y = gy(P.pos.x, P.pos.z);
    const sit = P.mode === 'sit' || P.mode === 'caught';
    P.mesh.position.copy(P.pos).add(EN); P.mesh.position.y += sit ? 0 : Math.abs(Math.sin(P.bob)) * 0.04;
    P.mesh.rotation.set(sit ? -0.32 : Math.sin(P.bob * 2) * 0.04, P.yaw, 0);
    P.catchable = (sit || P.cornered > 0.4) && dPl < 2.2;
  }

  function keaten(dt, t, pl) {
    const K = kn; K.t += dt;
    if (!K.j) { if (K.t > K.next) { // pick a juniper you can see, 8-20 m off
        const fw = camera.getWorldDirection(fwd).setY(0).normalize();
        const js = F.junipers.filter((j) => { const dx = j.x - pl.x, dz = j.z - pl.z, d = Math.hypot(dx, dz); return d > 6 && d < 24 && (dx * fw.x + dz * fw.z) / d > 0.3; });
        const any = js.length ? js : F.junipers.filter((j) => { const d = Math.hypot(j.x - pl.x, j.z - pl.z); return d > 6 && d < 26; });
        if (any.length) { K.j = any[(Math.random() * any.length) | 0]; K.show = 0; K.out = 0; K.dur = 8; } else K.next = K.t + 3;
      } }
    if (K.j) {
      K.show += dt; const j = K.j;
      const toP = Math.atan2(pl.z - j.z, pl.x - j.x), side = toP + Math.PI / 2 * (j.seed % 2 > 1 ? 1 : -1);
      const want = K.show < K.dur ? 1 : 0; K.out += (want - K.out) * Math.min(1, dt * 1.8);
      const r = j.s * (0.6 + 0.85 * K.out); K.pos.set(j.x + Math.cos(side) * r + Math.cos(toP) * 0.25, 0, j.z + Math.sin(side) * r + Math.sin(toP) * 0.25); K.pos.y = gy(K.pos.x, K.pos.z);
      K.mesh.visible = K.out > 0.05; K.mesh.position.copy(K.pos).add(EN); K.mesh.rotation.set(0, Math.atan2(pl.x - K.pos.x, pl.z - K.pos.z), Math.sin(K.out * Math.PI) * 0.05 - (1 - K.out) * 0.15 * (j.seed % 2 > 1 ? 1 : -1));
      if (K.show > K.dur && K.out < 0.04) { K.j = null; K.mesh.visible = false; K.t = 0; K.next = 25 + Math.random() * 25; }
    }
  }

  // ------------------------------------------------------------------ per frame
  const cullD = mobile ? 22 : 48; let cullT = 0; let active = false;
  const plLocal = V();
  function update(dt, t, player, cam, { busy = false } = {}) {
    if (!active) { eAudio.update(dt, { on: false }); return; }
    B.update(dt, t); B.sky.position.copy(cam.position); exitLog.update(dt, t);
    plLocal.copy(player.position).sub(EN);
    cullT -= dt; const doCull = cullT <= 0; if (doCull) cullT = 0.2;
    let gi = 0;
    for (const c of crits) {
      const d = Math.hypot(c.pos.x - plLocal.x, c.pos.z - plLocal.z);
      if (doCull) c.mesh.visible = d < cullD + c.size * 4;
      if (c.mesh.visible) behave(c, dt, t, plLocal, d);
      const on = !found.has(c.e.id) && d < 40 ? 1 : 0; gOn[gi] = on; gPos.set([c.pos.x + EN.x, c.pos.y + EN.y + Math.max(0.25, c.size * 0.9) + 0.15, c.pos.z + EN.z], gi * 3); gi++;
    }
    if (lb) { const d = Math.hypot(lb.pos.x - plLocal.x, lb.pos.z - plLocal.z); puppy(dt, t, plLocal, d); gOn[gi] = found.has(lb.e.id) ? 0 : 1; gPos.set([lb.pos.x + EN.x, lb.pos.y + EN.y + 0.75, lb.pos.z + EN.z], gi * 3); gi++; }
    if (kn) { keaten(dt, t, plLocal); gOn[gi] = 0; gi++; }
    gGeo.attributes.position.needsUpdate = true; gGeo.attributes.aOn.needsUpdate = true; gMat.uniforms.uTime.value = t;
    // the reveal fades when you walk away (or after a while); the journal closes when you walk off
    reveal.update(dt, t, cam);
    if (reveal.g.visible && !reveal.done && revealFrom && (cam.position.distanceTo(revealFrom) > 3.2 || reveal.life > 20)) reveal.hide();
    if (journal.open && journalAt && player.position.distanceTo(journalAt) > 1.6) journal.toggle(false);
    journal.update(dt, cam);
    eAudio.update(dt, { on: true, pond: toW(V(POND.x, POND.level + 0.3, POND.z)), rattle: rattler?.mesh.visible ? rattler.alarm : 0, rattleAt: rattler ? toW(rattler.pos) : null, birdsAt: B.oakPerches.slice(0, 4).map(toW) });
  }

  // what touching does here (main.js currentAction asks first)
  function action(player) {
    const p = player.position; const l = exitLog.local(p);
    if (journal.open) return { label: 'close', touchStyle: 'poke', run: () => journal.toggle(false) };
    if (Math.abs(l.side) < 2.2 && l.along > -1 && l.along < 3.2) return { label: 'crawl back', touchStyle: 'slap', run: () => api.onExit?.() };
    const lp = V().copy(p).sub(EN); const fw = camera.getWorldDirection(fwd).setY(0).normalize();
    if (Math.hypot(lp.x - B.stumpTop.x, lp.z - B.stumpTop.z) < 2.0) return { label: 'journal', touchStyle: 'poke', run: () => openJournal(player) };
    const front = (q, slack = 0.35) => { tmp.set(q.x - lp.x, 0, q.z - lp.z); const d = tmp.length(); return d < 0.9 || tmp.dot(fw) / d > slack; };
    if (lb?.catchable && front(lb.pos, 0.2)) return { label: 'boop', touchStyle: 'poke', run: () => { lb.mode = 'caught'; lb.sitT = 3; doReveal(lb.e, lb.mesh.position.clone().add(V(0, 0.5, 0))); } };
    if (kn?.mesh.visible && kn.out > 0.5 && Math.hypot(kn.pos.x - lp.x, kn.pos.z - lp.z) < 2.8 && front(kn.pos)) return { label: 'slap', touchStyle: 'slap', run: () => { doReveal(kn.e, kn.mesh.position.clone().add(V(0, 1.5, 0))); kn.dur = Math.min(kn.dur, kn.show + 2.5); } };
    let best = null, bd = 1e9;
    for (const c of crits) {
      if (!c.mesh.visible) continue;
      const d = Math.hypot(c.pos.x - lp.x, c.pos.z - lp.z), dy = c.pos.y + EN.y - (p.y + 1.6);
      if (d > c.reach || Math.abs(dy) > 2.6 || !front(c.pos)) continue;
      tmp.set(c.pos.x - lp.x, 0, c.pos.z - lp.z); const al = d > 0.01 ? tmp.dot(fw) / d : 1; // the one you're looking at wins
      const score = d - al * 1.5 - (found.has(c.e.id) ? 0 : 0.3); if (score < bd) { bd = score; best = c; }
    }
    if (!best) return null;
    const c = best, label = c.style ?? 'touch';
    return { label, touchStyle: c.style, run: () => { doReveal(c.e, c.mesh.position.clone().add(V(0, Math.max(0.2, c.size * 0.6), 0))); c.alarm = 2.5; } };
  }
  function openJournal(player) { journal.toggle(true); journalAt = player.position.clone(); }
  let lastTap = 0;
  function onTap() { const n = performance.now(); if (n - lastTap < 340) { journal.open ? journal.toggle(false) : (journal.toggle(true), journalAt = api._player?.position.clone()); lastTap = 0; } else lastTap = n; }
  addEventListener('keydown', (ev) => { if (!active || ev.repeat || ev.code !== 'KeyJ') return; if (journal.open) journal.toggle(false); else { journal.toggle(true); journalAt = api._player?.position.clone() ?? null; } });

  // ------------------------------------------------------------------ realm switch: dusk light, haze, bloom
  const saved = {}; const fogCol = new THREE.Color(0x8a6878);
  function setActive(on) {
    const was = active; active = on; root.visible = on;
    if (on) { // the setting sun: low, amber, behind the junipers to the north-west
      const L = lights; L.moon.color.set(0xffb27a); L.moon.intensity = 1.5; L.moon.position.copy(EN).addScaledVector(B.sunDir, 160); L.moon.target.position.copy(EN); L.moon.target.updateMatrixWorld();
      L.hemi.color.set(0x9a90b0); L.hemi.groundColor.set(0x4a3020); L.hemi.intensity = 0.6; L.rimLight.intensity = 0.3;
      scene.fog.color.copy(fogCol);
    }
    if (on && !was) {
      Object.assign(saved, { exp: renderer.toneMappingExposure, bs: post.bloom?.strength, bt: post.bloom?.threshold, envI: scene.environmentIntensity });
      renderer.toneMappingExposure = 1.5; scene.environmentIntensity = 0.7;
      if (post.bloom) { post.bloom.strength = 0.35; post.bloom.threshold = 0.78; }
    } else if (!on && was) {
      renderer.toneMappingExposure = saved.exp; scene.environmentIntensity = saved.envI;
      if (post.bloom) { post.bloom.strength = saved.bs; post.bloom.threshold = saved.bt; }
      journal.toggle(false); journal.update(1, camera); reveal.hide();
    }
  }

  const api = {
    root, biome: B, exitLog, arrival, arrivalYaw: ARRIVAL.yaw, crits, reveal, journal, update, action, onTap, setActive,
    get fogDensity() { return -0.015; },
    get found() { return found; },
    /** walked into the exit log's mouth */
    throughExit(p) { const l = exitLog.local(p); return Math.abs(l.side) < 0.9 && l.along < 0.6 && l.along > -1.2; },
    onExit: null, _player: null,
    // test hooks
    critter(id) { return crits.find((c) => c.e.id === id) || (lb?.e.id === id ? lb : kn?.e.id === id ? kn : null); },
    littleBitSit() { if (lb) { lb.mode = 'sit'; lb.sitT = 30; } return lb; },
    keatenPeek() { if (kn) kn.next = kn.t; return kn; },
    resetFound() { found.clear(); save(); journal.setFound(found); },
    get littleBit() { return lb; }, get keaten() { return kn; },
  };
  return api;
}
