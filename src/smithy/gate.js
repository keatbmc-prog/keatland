// The way in: a forged iron lever bolted to the sword's boulder (its knob is a little iron toad). Pull it
// and it ratchets down, the stone shudders and spits sparks, its veins go from cold blue to molten, and
// the air beside it cracks open into the heat portal. The sword itself is untouched (still won't come
// out). The portal breathes for a while and closes on its own; pull the lever back to close it sooner.
// Two draws while closed (the lever is one mesh: its arm swings in the vertex shader), three while open.
import * as THREE from 'three';
import { blobGeometry } from '../geometry/sweep.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makePortal } from './portal.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const LEVER_ANGLE = 4.2, PORTAL_ANGLE = 2.9, LEVER_R = 2.3, PORTAL_R = 2.38, PIVOT_Y = 0.86;
const REST = -0.42, PULLED = 1.02, OPEN_FOR = 45;

function colorize(g, hex, arm, jitter = 0.08, seed = 1) {
  const n = g.attributes.position.count, c = new THREE.Color(hex), col = new Float32Array(n * 3), a = new Float32Array(n);
  let s = seed * 9301; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) { const k = 1 + (r() - 0.5) * jitter; col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; a[i] = arm; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aArm', new THREE.BufferAttribute(a, 1));
  return g;
}
const strip = (g) => { const ng = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(ng.attributes)) if (!['position', 'normal', 'color', 'aArm'].includes(k)) ng.deleteAttribute(k); return ng; };
const bump = (g, amt, f = 9, seed = 0) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = Math.sin(x * f + seed) * Math.sin(y * f * 1.3 + 2 + seed) * Math.sin(z * f * 0.9 + 1); p.setXYZ(i, x + n * amt, y + n * amt * 0.5, z + n * amt); } g.computeVertexNormals(); return g; };

function leverGeometry() {
  const parts = [];
  // the strap that hugs the stone, its rivets, the ratchet quadrant, the pivot boss, a chain into the stone
  const strap = new THREE.BoxGeometry(0.5, 0.86, 0.07, 6, 8, 1); bump(strap, 0.012, 7); strap.translate(0, -0.05, -0.15); parts.push(colorize(strap, 0x2b2420, 0));
  for (const [x, y] of [[-0.18, 0.28], [0.18, 0.28], [-0.18, -0.38], [0.18, -0.38]]) { const r = new THREE.SphereGeometry(0.03, 8, 6); r.scale(1, 1, 0.6); r.translate(x, y, -0.105); parts.push(colorize(r, 0x4a3c30, 0)); }
  const quad = new THREE.CylinderGeometry(0.34, 0.34, 0.035, 22, 1, false, 0, Math.PI * 0.62); quad.rotateZ(Math.PI / 2); quad.rotateX(-0.3);
  const qp = quad.attributes.position; for (let i = 0; i < qp.count; i++) { const y = qp.getY(i), z = qp.getZ(i), r = Math.hypot(y, z); if (r > 0.3) { const a = Math.atan2(z, y), k = 1 + 0.06 * Math.max(0, Math.sin(a * 26)); qp.setY(i, y * k); qp.setZ(i, z * k); } }
  quad.computeVertexNormals(); quad.translate(-0.07, 0, -0.02); parts.push(colorize(quad, 0x3a2e26, 0));
  const boss = new THREE.CylinderGeometry(0.07, 0.07, 0.24, 12); boss.rotateZ(Math.PI / 2); parts.push(colorize(boss, 0x2a2320, 0));
  for (let i = 0; i < 5; i++) { const t = new THREE.TorusGeometry(0.045, 0.012, 5, 10); if (i % 2) t.rotateY(Math.PI / 2); t.rotateX(Math.PI / 2 - 0.5); t.translate(0.16, -0.42 - i * 0.07, -0.13 - i * 0.025); parts.push(colorize(t, 0x30261f, 0)); }
  // the arm: a twisted square bar, a wrapped grip, a little iron toad for a knob
  const arm = new THREE.BoxGeometry(0.05, 1.0, 0.05, 1, 24, 1); const ap = arm.attributes.position;
  for (let i = 0; i < ap.count; i++) { const x = ap.getX(i), y = ap.getY(i), z = ap.getZ(i), u = y + 0.5, tw = Math.max(0, Math.min(1, (u - 0.18) / 0.45)) * Math.PI, ta = 1 - u * 0.25; ap.setXYZ(i, (x * Math.cos(tw) - z * Math.sin(tw)) * ta, y, (x * Math.sin(tw) + z * Math.cos(tw)) * ta); }
  arm.computeVertexNormals(); arm.translate(0, 0.5, 0.04); parts.push(colorize(arm, 0x2e2622, 1));
  const grip = new THREE.CylinderGeometry(0.042, 0.038, 0.24, 10, 6); bump(grip, 0.006, 30); grip.translate(0, 0.86, 0.04); parts.push(colorize(grip, 0x5a3a22, 1, 0.25, 3));
  const toad = blobGeometry(0.085, { detail: 2, noise: 0.18, squash: [1.15, 0.7, 1.25], seed: 21 }); toad.translate(0, 1.04, 0.05); parts.push(colorize(strip(toad), 0x3c3026, 1, 0.12, 5));
  for (const s of [-1, 1]) { const e = new THREE.SphereGeometry(0.026, 8, 6); e.translate(s * 0.045, 1.085, 0.11); parts.push(colorize(e, 0x6a4a2a, 1)); const l = new THREE.SphereGeometry(0.03, 6, 4); l.scale(1, 0.6, 1.5); l.translate(s * 0.07, 1.0, 0.09); parts.push(colorize(l, 0x3c3026, 1)); }
  const g = mergeGeometries(parts.map(strip)); g.computeBoundingSphere(); return g;
}

export function buildGate({ scene, sword, collision, quality, sounds, time, hubFloor, ctx }) {
  const base = sword.base, mob = !!quality?.mobile;
  const dirL = V(Math.cos(LEVER_ANGLE), 0, Math.sin(LEVER_ANGLE)), dirP = V(Math.cos(PORTAL_ANGLE), 0, Math.sin(PORTAL_ANGLE));
  const floor = (x, z) => hubFloor(x, z) ?? base.y;
  // the lever
  const mat = mob ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.55 });
  const angU = { value: REST };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uAng = angU;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aArm; uniform float uAng;\nvec3 klArm(vec3 v){ float c = cos(uAng), s = sin(uAng); return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c); }')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif (aArm > 0.5) objectNormal = klArm(objectNormal);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (aArm > 0.5) transformed = klArm(transformed);');
  };
  mat.customProgramCacheKey = () => 'kl-lever';
  const lever = new THREE.Mesh(leverGeometry(), mat); lever.name = 'smithy-lever'; lever.castShadow = !mob;
  const lp = base.clone().addScaledVector(dirL, LEVER_R); lp.y = floor(lp.x, lp.z) + PIVOT_Y; lever.position.copy(lp);
  lever.rotation.y = Math.atan2(dirL.x, dirL.z); scene.add(lever);
  lever.geometry.computeBoundingSphere(); lever.geometry.boundingSphere.radius += 1.2; // the arm swings out of the static bounds
  collision.addObstacle({ x: lp.x, z: lp.z, r: 0.28, kind: 'lever' });
  // the portal
  const portal = makePortal({ time, width: 1.8, height: 2.7, seed: 3.1 });
  const pp = base.clone().addScaledVector(dirP, PORTAL_R); pp.y = floor(pp.x, pp.z) - 0.04; portal.mesh.position.copy(pp);
  portal.mesh.rotation.y = Math.atan2(dirP.x, dirP.z); portal.open = 0; scene.add(portal.mesh);
  // (a light that comes and goes would recompile every hub material, so the phone gets none and the desktop keeps one at zero)
  const light = mob ? null : new THREE.PointLight(0xff7a2a, 0, 9, 2); if (light) { light.position.copy(pp).addScaledVector(dirP, 0.6).setY(pp.y + 1.3); scene.add(light); }
  const veinCold = sword.stoneMat.userData.klUniforms.uVein.value.clone(), veinHot = new THREE.Color(0xff6a1a);
  const knob = () => lever.localToWorld(V(0, 1.04, 0.05).applyAxisAngle(V(1, 0, 0), angU.value));
  const S = { phase: 'shut', t: 0, open: 0, heat: 0, pulls: 0, openFor: OPEN_FOR };
  function aimed(camera) {
    if (S.phase === 'pulling' || S.phase === 'closing') return false;
    const k = knob(), o = camera.position, d = camera.getWorldDirection(V(0, 0, 0)); const v = k.clone().sub(o); const dist = v.length();
    if (dist > 2.7) return false; const mid = lever.position.clone().setY(lever.position.y + 0.3), w = mid.sub(o);
    return v.normalize().dot(d) > 0.9 || w.normalize().dot(d) > 0.93;
  }
  function pull() {
    if (S.phase === 'pulling' || S.phase === 'closing') return false;
    if (S.phase === 'open' || S.phase === 'opening') { S.phase = 'closing'; S.t = 0; sounds.lever(lever.position); return true; }
    S.phase = 'pulling'; S.t = 0; S.pulls++; sounds.lever(lever.position); S.onPull?.(); return true;
  }
  function update(dt) {
    S.t += dt; const t = S.t;
    if (S.phase === 'pulling') {
      const u = Math.min(1, t / 0.7); angU.value = REST + (PULLED - REST) * (u * u * (3 - 2 * u)) + (u < 1 ? Math.sin(t * 60) * 0.008 : 0);
      if (t > 0.75 && !S.shook) { S.shook = true; sword.emitSparks(90); const pl = ctx?.player; if (pl) pl.shake = Math.max(pl.shake, 0.35); }
      S.heat = Math.min(1, Math.max(0, (t - 0.7) / 0.6));
      if (t > 1.15) { S.phase = 'opening'; S.t = 0; S.shook = false; sounds.open(portal.mesh.position); }
    } else if (S.phase === 'opening') { S.open = Math.min(1, t / 1.4); S.heat = 1; if (S.open >= 1) { S.phase = 'open'; S.t = 0; } }
    else if (S.phase === 'open') { S.heat = 1; if (t > S.openFor) { S.phase = 'closing'; S.t = 0; } }
    else if (S.phase === 'closing') {
      const u = Math.min(1, t / 1.2); S.open = 1 - u; S.heat = Math.max(0, 1 - u * 1.1); angU.value = PULLED + (REST - PULLED) * Math.min(1, t / 0.8);
      if (u >= 1) { S.phase = 'shut'; S.t = 0; S.open = 0; S.heat = 0; angU.value = REST; }
    }
    portal.open = S.open; if (light) light.intensity = S.open * (14 + 4 * Math.sin(t * 7));
    // the stone's veins (sword.update has just set their amount): cold blue to molten
    const u = sword.stoneMat.userData.klUniforms; u.uVein.value.copy(veinCold).lerp(veinHot, S.heat); u.uVeinAmt.value += S.heat * (1.6 + 0.4 * Math.sin(t * 3));
    sounds.portal(portal.mesh.position, S.open);
  }
  /** walking into the open shimmer */
  function inPortal(p) {
    if (S.open < 0.85) return false; const d = p.clone().sub(portal.mesh.position); d.y = 0; const along = d.dot(dirP), side = d.x * -dirP.z + d.z * dirP.x;
    return along < 0.5 && along > -0.7 && Math.abs(side) < 0.62;
  }
  function near(p, r = 3.2) { return S.open > 0.5 && Math.hypot(p.x - portal.mesh.position.x, p.z - portal.mesh.position.z) < r; }
  function forceOpen() { S.phase = 'open'; S.t = 0; S.open = 1; S.heat = 1; angU.value = PULLED; portal.open = 1; }
  function shut() { S.phase = 'shut'; S.t = 0; S.open = 0; S.heat = 0; angU.value = REST; portal.open = 0; if (light) light.intensity = 0; }
  return { lever, portal, light, state: S, aimed, pull, update, inPortal, near, forceOpen, shut, knob, normal: dirP, get pos() { return portal.mesh.position; }, arrivalYaw: Math.atan2(-dirP.x, -dirP.z), standAt: () => portal.mesh.position.clone().addScaledVector(dirP, 1.25).setY(floor(portal.mesh.position.x + dirP.x * 1.25, portal.mesh.position.z + dirP.z * 1.25)), set visible(v) { lever.visible = v; portal.mesh.visible = v && S.open > 0.001; } };
}
