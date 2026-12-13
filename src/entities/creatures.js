// The congregation: Gloria, Mortimer, Dot, Big Rhonda and Wendell (the prototype's toad directory),
// now small - gnome-sized, 0.4 to 0.6 m - and hooded, down in the little amphitheater under the heart.
// No faces: a dark opening in each hood, toad hands and toad feet showing. They run their own small
// ceremony on their own clock - tend the candles, gather, chant, process, bow, disperse - and they do
// not look at you. (Only the sword's burst makes them flinch.) Their ceremony still drives U.ritual,
// which the chant, the runes, the light shafts and the heart listen to.
import * as THREE from 'three';
import { registerRigidEdit } from '../characters/modelEdits.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sweepGeometry } from '../geometry/sweep.js';
import { U } from '../materials/library.js';
import { L, hubFloor } from '../world/layout.js';
import { mulberry32 } from '../core/noise.js';
import { glowSprite } from './heart.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// colours from the toad directory (robes are the toad's colour, dyed darker; hands and feet are toad)
const SPECS = [
  { name: 'Gloria', color: 0x58702a, skin: 0x7a9040, h: 0.5, lure: true, seed: 1 },
  { name: 'Mortimer', color: 0x6a3a5a, skin: 0x8a5a78, h: 0.55, tall: true, seed: 2 },
  { name: 'Dot', color: 0x3a6a72, skin: 0x5a8a90, h: 0.42, seed: 3 },
  { name: 'Big Rhonda', color: 0x5a4630, skin: 0x7a6448, h: 0.6, crown: true, seed: 4 },
  { name: 'Wendell', color: 0x4a4a62, skin: 0x6a6a84, h: 0.48, candle: true, crooked: true, seed: 5 },
];
const STAGE_R = 1.35;      // where they stand round the altar
const WANDER = [0.95, 2.9]; // how far from the altar they potter about

function vcol(g, c) { g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3); const C = new THREE.Color(c); for (let i = 0; i < n; i++) { a[i * 3] = C.r; a[i * 3 + 1] = C.g; a[i * 3 + 2] = C.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (!g.index) { g.setIndex([...Array(n).keys()]); } return g; }

class Creature {
  constructor(spec, i, scene) {
    this.spec = spec; this.i = i; this.name = spec.name;
    this.rng = mulberry32(spec.seed * 99);
    this.root = new THREE.Group(); this.root.name = 'creature-' + spec.name;
    this.body = new THREE.Group(); this.root.add(this.body);
    this.root.scale.setScalar(spec.h); // modelled 1 m tall
    const wool = new THREE.Color(0.2, 0.17, 0.13), robeC = new THREE.Color(spec.color).lerp(wool, 0.45).multiplyScalar(0.7), hemC = robeC.clone().multiplyScalar(0.55), skinC = new THREE.Color(spec.skin);
    // robe: a lathed bell with soft folds, darker at the hem; the hood rides on top
    const prof = [[0.0, 0.02], [0.33, 0.0], [0.34, 0.05], [0.3, 0.25], [0.25, 0.45], [0.2, 0.6], [0.15, 0.68], [0.0, 0.7]].map(([r, y]) => new THREE.Vector2(r, y));
    const robe = new THREE.LatheGeometry(prof, 22);
    { const p = robe.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getZ(k), y = p.getY(k), a = Math.atan2(z, x); const f = 1 + 0.07 * Math.sin(a * 8 + spec.seed) * (1 - y / 0.7); p.setX(k, x * f); p.setZ(k, z * f); } }
    robe.computeVertexNormals(); vcol(robe, robeC);
    { const p = robe.attributes.position, c = robe.attributes.color; for (let k = 0; k < p.count; k++) if (p.getY(k) < 0.08) c.setXYZ(k, hemC.r, hemC.g, hemC.b); }
    // hood: a soft dome leaning forward, with a point that droops back
    const hood = new THREE.SphereGeometry(0.2, 18, 12); hood.scale(1.05, 1.1, 1.25); hood.translate(0, 0.8, 0.0); // a deep cowl
    const tipPts = spec.tall ? [V(0, 0.92, -0.06), V(0, 1.12, -0.12), V(0, 1.24, -0.28)] : [V(0, 0.92, -0.06), V(0, 1.02, -0.16), V(0, 1.02, -0.3)];
    const tip = sweepGeometry(new THREE.CatmullRomCurve3(tipPts), { tubular: 10, radial: 10, radius: (t) => 0.13 * (1 - t) + 0.008, capEnd: true });
    // the face opening: the front of the cowl is pushed deep into the hood (a recess, black inside)
    const hoodC = vcol(hood, robeC);
    { const P = hoodC.attributes.position, Cc = hoodC.attributes.color;
      for (let k = 0; k < P.count; k++) { const x = P.getX(k), y = P.getY(k), z = P.getZ(k); if (z <= 0.05) continue;
        const u = (x / 0.125) ** 2 + ((y - 0.77) / 0.155) ** 2;
        if (u < 1) { const d = Math.sqrt(1 - u); P.setZ(k, z - 0.17 * d); const k2 = Math.min(1, (1 - u) * 4); Cc.setXYZ(k, robeC.r * (1 - k2) * 0.5 + 0.004, robeC.g * (1 - k2) * 0.5 + 0.004, robeC.b * (1 - k2) * 0.5 + 0.004); }
        else if (u < 1.5) { const r = 0.75 + 0.25 * (u - 1) / 0.5; Cc.setXYZ(k, robeC.r * r, robeC.g * r, robeC.b * r); } }
      hoodC.computeVertexNormals(); }
    // feet: two little toad feet peeking out under the hem
    const feet = [];
    for (const sx of [-0.12, 0.12]) { const f = new THREE.SphereGeometry(0.07, 10, 6); f.scale(1.1, 0.42, 1.55); f.translate(sx, 0.025, 0.3); feet.push(vcol(f, skinC)); }
    const bodyG = mergeGeometries([robe, hoodC, vcol(tip, robeC), ...feet].map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); return g; }), false);
    { const P = bodyG.attributes.position, C = bodyG.attributes.color; for (let k = 0; k < P.count; k++) { const n = 0.88 + 0.24 * (0.5 + 0.5 * Math.sin(P.getX(k) * 90 + P.getY(k) * 140) * Math.sin(P.getZ(k) * 110 - P.getY(k) * 60)); C.setXYZ(k, C.getX(k) * n, C.getY(k) * n, C.getZ(k) * n); } }
    const robeMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const bodyMesh = new THREE.Mesh(bodyG, robeMat); bodyMesh.castShadow = true; this.body.add(bodyMesh);
    // no face: the dark inside of the hood
    const deep = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), VOID_MAT); deep.position.set(0, 0.79, 0.1); deep.scale.set(0.8, 0.95, 0.7); this.body.add(deep);
    // sleeves and toad hands (they lift in the chant)
    const skinMat = new THREE.MeshLambertMaterial({ color: skinC });
    this.arms = [];
    for (const sx of [-1, 1]) {
      const arm = new THREE.Group(); arm.position.set(sx * 0.17, 0.56, 0.06); this.body.add(arm);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 0.2, 10, 1, true), new THREE.MeshLambertMaterial({ color: robeC, side: THREE.DoubleSide }));
      sleeve.rotation.x = Math.PI / 2 - 0.5; sleeve.position.set(0, -0.05, 0.08); arm.add(sleeve);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 6), skinMat); hand.scale.set(1.25, 0.6, 1.1); hand.position.set(0, -0.1, 0.18); arm.add(hand);
      for (let f = -1; f <= 1; f++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), skinMat); d.position.set(f * 0.03, -0.11, 0.225); hand.parent.add(d); }
      arm.userData.sx = sx; this.arms.push(arm);
    }
    this.lights = [];
    if (spec.lure) { // Gloria's little lure, bobbing from the hood's point
      const stalk = new THREE.Mesh(sweepGeometry(new THREE.CatmullRomCurve3([V(0, 1.0, -0.28), V(0, 1.18, -0.12), V(0, 1.14, 0.12)]), { tubular: 12, radial: 5, radius: () => 0.012 }), skinMat); this.body.add(stalk);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 2.3, 0.8) })); bulb.position.set(0, 1.11, 0.15); this.body.add(bulb); this.bulb = bulb; this.lure = stalk;
    }
    if (spec.candle) { // Wendell carries the candle
      const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.14, 8), new THREE.MeshLambertMaterial({ color: 0xe8dcc0 })); wax.position.set(0, 0.47, 0.27); this.body.add(wax);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.6, 0.5) })); flame.scale.set(1, 2, 1); flame.position.set(0, 0.585, 0.27); this.body.add(flame); this.flame = flame;
      const light = new THREE.PointLight(0xffa050, 1.2, 3.5, 2); light.position.set(0, 0.65, 0.3); this.body.add(light); this.lights.push(light);
      const halo = glowSprite(0xffa040, 0.5, 0.55); halo.position.copy(flame.position); this.body.add(halo);
    }
    if (spec.crown) { // Big Rhonda's crown, worn over the hood
      const sp = [];
      for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2, r = 0.17; sp.push(sweepGeometry(new THREE.CatmullRomCurve3([V(Math.cos(a) * r, 0.9, Math.sin(a) * r - 0.02), V(Math.cos(a) * r * 1.15, 1.0 + (k % 2) * 0.04, Math.sin(a) * r * 1.15 - 0.02)]), { tubular: 4, radial: 4, radius: (t) => 0.02 * (1 - t), capEnd: true })); }
      const cm = new THREE.Mesh(mergeGeometries(sp.map((g) => { g.deleteAttribute('aSway'); g.deleteAttribute('aPhase'); return g; }), false), new THREE.MeshLambertMaterial({ color: 0xc8b070, emissive: 0x3a2a10 })); this.body.add(cm);
    }
    scene.add(this.root);
    registerRigidEdit(spec.name,this.root);
    // runtime state
    this.pos = V(0, 0, 0); this.heading = 0; this.target = null; this.gait = this.rng() * 10;
    this.look = null; this.mode = 'idle'; this.pause = 0; this.startle = 0; this.raise = 0;
    this.radius = 0.3;
    this.patT = -1; // a pat on the head (cosmetic: a soft squash and a nod of the hood); the walk / ceremony state is untouched
  }
  /** where the hood is (world), for aiming a hand at it */
  headPos(out = V(0, 0, 0)) { return out.set(this.root.position.x, this.root.position.y + 0.8 * this.spec.h, this.root.position.z); }
  /** one gentle pat on the head from the player's hand */
  pat() { this.patT = 0; }

  setPosition(x, z) { this.pos.set(x, hubFloor(x, z) ?? L.ritual.y, z); }
  walkTo(p, speed = 0.6) { this.target = p.clone(); this.walkSpeed = speed; }

  update(dt, t) {
    let moving = false;
    if (this.target && this.startle <= 0) {
      const dx = this.target.x - this.pos.x, dz = this.target.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.12) {
        const want = Math.atan2(dx, dz); let da = want - this.heading; da = Math.atan2(Math.sin(da), Math.cos(da));
        this.heading += da * Math.min(1, dt * 4);
        const sp = this.walkSpeed * (Math.abs(da) > 1.2 ? 0.25 : 1);
        this.pos.x += Math.sin(this.heading) * sp * dt; this.pos.z += Math.cos(this.heading) * sp * dt; moving = true;
      } else this.target = null;
    }
    // keep off the altar
    const ax = this.pos.x - L.ritual.x, az = this.pos.z - L.ritual.z, ad = Math.hypot(ax, az) || 1e-3;
    if (ad < 0.85) { this.pos.x = L.ritual.x + ax / ad * 0.85; this.pos.z = L.ritual.z + az / ad * 0.85; }
    if (ad > WANDER[1] + 0.6) { this.pos.x = L.ritual.x + ax / ad * (WANDER[1] + 0.6); this.pos.z = L.ritual.z + az / ad * (WANDER[1] + 0.6); }
    const fh = hubFloor(this.pos.x, this.pos.z); if (fh !== null) this.pos.y += (fh - this.pos.y) * Math.min(1, dt * 14);
    this.gait += dt * (moving ? 11 : 0);
    const bob = moving ? Math.abs(Math.sin(this.gait)) * 0.035 : 0;
    this.root.position.set(this.pos.x, this.pos.y + bob, this.pos.z);
    let face = this.heading;
    if (this.look && !moving) { let want = Math.atan2(this.look.x - this.pos.x, this.look.z - this.pos.z); let da = want - this.heading; da = Math.atan2(Math.sin(da), Math.cos(da)); this.heading += da * Math.min(1, dt * 2); face = this.heading; }
    this.root.rotation.y = face;
    const chant = this.mode === 'chant' || this.mode === 'procession';
    const sway = chant ? Math.sin(t * 2.2 + this.i * 0.9) * 0.12 : Math.sin(t * 0.8 + this.i) * 0.02;
    const bow = this.mode === 'bow' ? 0.6 : 0;
    this.body.rotation.z = sway + (this.spec.crooked ? 0.08 : 0) + (moving ? Math.sin(this.gait) * 0.06 : 0);
    this.body.rotation.x = bow + (this.startle > 0 ? -0.18 : 0) + (this.mode === 'tend' ? 0.35 : 0);
    // a pat: a barely-there settle of the hood while the palm rests (~1.5 s), then it eases back; pure visuals, ceremony untouched
    let pe = 0; if (this.patT >= 0) {
      this.patT += dt;
      if (this.patT >= 1.5) this.patT = -1;
      else {
        const tP = this.patT;
        const w = tP < 0.18 ? tP / 0.18 : tP < 1.05 ? 1 : Math.max(0, 1 - (tP - 1.05) / 0.45);
        pe = w * w * (3 - 2 * w) * 0.18; // peak ~0.18 → about 1% shorter, minSy around 0.99
      }
    }
    this.body.rotation.x += pe * 0.04;
    const breath = 1 + Math.sin(t * 1.3 + this.i) * 0.015; this.body.scale.set(1 + pe * 0.008, breath - pe * 0.055, 1 + pe * 0.008);
    // hands: lifted and trembling in the chant, cupped low when tending or bowing
    const want = this.mode === 'chant' ? 1 : this.mode === 'procession' ? 0.45 : 0;
    this.raise += (want - this.raise) * Math.min(1, dt * 3);
    for (const a of this.arms) { a.rotation.x = -this.raise * 1.5 + (this.mode === 'tend' ? 0.4 : 0) + (chant ? Math.sin(t * 6 + this.i + a.userData.sx) * 0.08 : 0); a.rotation.z = a.userData.sx * this.raise * 0.35; }
    if (this.lure) this.lure.rotation.z = Math.sin(t * 1.7 + this.i) * 0.08;
    if (this.bulb) { const k = 1 + 0.35 * Math.sin(t * 3 + this.i) + (chant ? 0.6 : 0); this.bulb.material.color.setRGB(2.0 * k, 2.3 * k, 0.8 * k); }
    if (this.flame) { this.flame.scale.set(1, 2 + Math.sin(t * 13) * 0.3 + Math.sin(t * 7.3) * 0.2, 1); this.lights[0].intensity = 1.2 + Math.sin(t * 11) * 0.2 + Math.sin(t * 17.3) * 0.15; }
    this.startle = Math.max(0, this.startle - dt);
  }
}
const VOID_MAT = new THREE.MeshBasicMaterial({ color: 0x010101, fog: false });

export class Congregation {
  constructor(scene, quality) {
    this.creatures = SPECS.map((s, i) => new Creature(s, i, scene, quality));
    this.creatures.forEach((c, i) => { const a = i * 1.3 + 0.4, r = 1.6 + (i % 3) * 0.5; c.setPosition(L.ritual.x + Math.cos(a) * r, L.ritual.z + Math.sin(a) * r); c.heading = Math.random() * 6; });
    this.phase = 'wander'; this.phaseT = 0;
    this.durations = { wander: 22, gather: 14, chant: 16, procession: 16, bow: 6 };
    this.ring = 0; this.ritualLevel = 0;
    this.listeners = [];
    this.debugForce = null;
  }
  get obstacles() { return this.creatures.map((c) => ({ x: c.pos.x, z: c.pos.z, r: c.radius })); }
  slot(i, extra = 0) {
    const n = this.creatures.length; const a = (i / n) * Math.PI * 2 + this.ring + extra;
    return V(L.ritual.x + Math.cos(a) * STAGE_R, 0, L.ritual.z + Math.sin(a) * STAGE_R);
  }
  setPhase(p) { this.phase = p; this.phaseT = 0; this.listeners.forEach((f) => f(p)); }
  /** the sword's burst: everybody flinches and turns toward the noise, then carries on */
  startle(at) { for (const c of this.creatures) { c.startle = 1.6 + Math.random() * 0.8; c.look = at.clone(); c.target = null; } }
  update(dt, t) {
    this.phaseT += dt;
    const P = this.phase, dur = this.durations[P];
    if (P === 'wander' && this.phaseT > dur) this.setPhase('gather');
    else if (P === 'gather' && (this.phaseT > dur || this.creatures.every((c) => !c.target))) this.setPhase('chant');
    else if (P === 'chant' && this.phaseT > dur) this.setPhase('procession');
    else if (P === 'procession' && this.phaseT > dur) this.setPhase('bow');
    else if (P === 'bow' && this.phaseT > dur) { this.setPhase('wander'); this.creatures.forEach((c) => (c.target = null)); }
    const want = { wander: 0, gather: 0.15, chant: 0.75, procession: 1, bow: 0.6 }[this.phase];
    this.ritualLevel += (want - this.ritualLevel) * Math.min(1, dt * 0.35);
    U.ritual.value = this.ritualLevel;
    const altar = L.ritual.clone().setY((hubFloor(L.ritual.x, L.ritual.z + 0.9) ?? 0) + 0.3);
    this.creatures.forEach((c, i) => {
      if (this.phase === 'wander') {
        // potter about the stage: tend a candle, shuffle, stand still a while (never toward you)
        if (!c.target && c.startle <= 0) {
          c.pause -= dt;
          if (c.pause <= 0) {
            const a = Math.random() * Math.PI * 2, r = WANDER[0] + Math.random() * (WANDER[1] - WANDER[0]);
            c.walkTo(V(L.ritual.x + Math.cos(a) * r, 0, L.ritual.z + Math.sin(a) * r), 0.35 + Math.random() * 0.25);
            c.pause = 2 + Math.random() * 5; c.tendT = 1.5 + Math.random() * 2;
          } else if (c.tendT > 0) { c.tendT -= dt; c.mode = 'tend'; c.look = altar; return void c.update(dt, t); }
        }
        c.mode = 'idle'; if (c.startle <= 0) c.look = null;
      } else if (this.phase === 'gather') {
        c.mode = 'gather';
        if (this.phaseT < 0.1 || (!c.target && c.pos.distanceTo(this.slot(i).setY(c.pos.y)) > 0.2)) c.walkTo(this.slot(i), 0.5);
        c.look = altar;
      } else if (this.phase === 'chant' || this.phase === 'bow') {
        c.mode = this.phase; c.target = null; c.look = altar;
        const s = this.slot(i); c.pos.x += (s.x - c.pos.x) * dt; c.pos.z += (s.z - c.pos.z) * dt;
      } else if (this.phase === 'procession') {
        c.mode = 'procession';
        this.ring += dt * 0.08 / this.creatures.length;
        c.walkTo(this.slot(i, 0.35), 0.45); c.look = null;
      }
      c.update(dt, t);
    });
    for (let a = 0; a < this.creatures.length; a++) for (let b = a + 1; b < this.creatures.length; b++) {
      const A = this.creatures[a], B = this.creatures[b];
      const dx = B.pos.x - A.pos.x, dz = B.pos.z - A.pos.z, d = Math.hypot(dx, dz), m = (A.radius + B.radius) * 0.95;
      if (d < m && d > 1e-3) { const k = (m - d) / d * 0.5; A.pos.x -= dx * k; A.pos.z -= dz * k; B.pos.x += dx * k; B.pos.z += dz * k; }
    }
  }
}
