import * as THREE from 'three';
import { V, SM } from './layout.js';
import { lump } from './kit.js';
import { CINDERPEED, cinderpeedNote } from '../naturalist/nativeSpecies.js';

export const THRESHOLDS = [0, 3, 10, 25, 45, 75, 110, 160, 220];
// Segment count, radius, spacing and crawling speed, in local metres.
const GROWTH = [
  [6, 0.017, 0.022, 0.22], [9, 0.024, 0.033, 0.31], [13, 0.034, 0.046, 0.43],
  [18, 0.065, 0.09, 0.66], [25, 0.13, 0.19, 1.05], [32, 0.22, 0.32, 1.6],
  [40, 0.65, 0.98, 4.4], [54, 2.6, 3.6, 21], [84, 14, 23, 210],
];
const CAP = 84, CRUMBS = 40;
const trail = (points) => {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  curve.arcLengthDivisions = 380;
  return { curve, length: curve.getLength() };
};
const ease = THREE.MathUtils.smoothstep;
const INT = (v, max) => Number.isSafeInteger(v) ? Math.max(0, Math.min(max, v)) : 0;

export function buildCinderpeed({ site, quality, camera, player, sounds, demo, stations, work, changed, saved }) {
  let score = INT(saved?.score, 1e9);
  let seen = Math.min(INT(saved?.seen, 2e7), eligible());
  let event = Number.isFinite(saved?.event) && saved.event >= 0 && seen < eligible() ? Math.min(22, saved.event) : -1;
  let stage = stageAt(score), visit = INT(saved?.visit, 1e8);
  let active = false, exposed = false, wait = 0, route = null, distance = 0, nextDraw = 0, pace = 0, now = 0;
  let eventDelay = 6, activity = 'hidden';
  const recent = new Map(), crumbs = [];
  for (const p of Array.isArray(saved?.crumbs) ? saved.crumbs.slice(-CRUMBS) : []) {
    if (Array.isArray(p) && p.length === 3 && p.every((v) => Number.isFinite(v) && Math.abs(v) < 12)) crumbs.push(V(...p));
  }
  const anchor = V(-1.56, -0.16, -1.16);
  const outside = V(-25, -0.18, 13);
  const root = new THREE.Group(); root.name = 'smithy:cinderpeed'; root.visible = false; site.add(root);
  root.userData.collisionManaged = true; // Animated sightings never become static scenery or footholds.
  const sightingPool = Array.from({ length: CAP }, () => {
    const sighting = { mesh: root, entry: CINDERPEED, target: V(), radius: 0, reach: 0, form: 0, setting: 'floor' };
    sighting.observation = () => cinderpeedNote(sighting.form, sighting.setting);
    return sighting;
  });
  const sightings = [];
  const shell = new THREE.MeshStandardMaterial({ color: 0x292126, roughness: 0.78, emissive: 0x45110a, emissiveIntensity: 0.34, fog: false });
  const ember = new THREE.MeshBasicMaterial({ color: 0xff6a27, fog: false });
  const limb = new THREE.MeshStandardMaterial({ color: 0x332526, roughness: 0.8, emissive: 0x260903, emissiveIntensity: 0.24, fog: false });
  const carapace = lump(1, 0, 0, 0, 0.21, 28, 1, 0.76, 1.14, 1);
  const leg = new THREE.CylinderGeometry(0.07, 0.13, 1, 5);
  const body = new THREE.InstancedMesh(carapace, shell, CAP);
  const seams = new THREE.InstancedMesh(carapace, ember, CAP);
  const legs = new THREE.InstancedMesh(leg, limb, CAP * 4 + 4);
  for (const mesh of [body, seams, legs]) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(mesh);
  }
  const scale = new THREE.InstancedMesh(carapace, shell, CRUMBS);
  scale.name = 'smithy:forge-scale'; scale.frustumCulled = false; scale.instanceMatrix.setUsage(THREE.DynamicDrawUsage); site.add(scale);
  const rig = new THREE.Object3D(), up = V(0, 1, 0), pos = V(), front = V(), fwd = V(), right = V(), normal = V(), surface = V();
  const a = V(), b = V(), c = V(), axis = V(), bases = new THREE.Matrix4(), localCamera = V(), rumbleAt = V();
  let crumbDirty = true;
  const updateCrumbs = () => {
    scale.count = crumbs.length;
    for (let i = 0; i < crumbs.length; i++) {
      rig.position.copy(crumbs[i]); rig.quaternion.identity(); rig.scale.set(0.013, 0.004, 0.009);
      rig.updateMatrix(); scale.setMatrixAt(i, rig.matrix);
    }
    scale.instanceMatrix.needsUpdate = true;
    crumbDirty = false;
  };
  function eligible() { return score < 220 ? 0 : 1 + Math.floor((score - 220) / 50); }
  function stageAt(count) { let i = 8; while (count < THRESHOLDS[i]) i--; return i; }
  function scatter(p, count = 1) {
    for (let i = 0; i < count; i++) {
      if (crumbs.length >= CRUMBS) crumbs.shift();
      crumbs.push(V(p.x + (Math.random() - 0.5) * 0.26, Math.min(p.y, 0.035), p.z + (Math.random() - 0.5) * 0.26));
    }
    crumbDirty = true;
  }
  function mark(kind, wp, point, ring) {
    const key = kind + ':' + wp.id, prev = recent.get(key);
    const region = Math.floor((ring ?? 0) / 3);
    // A few successive blows in a region are useful. Farming one contact with
    // the same tool stops counting until the player works a different region.
    if (kind === 'strike' || kind === 'shave' || kind === 'finish') {
      if (prev?.region === region && prev.count >= 3) return;
      if (recent.size >= 160) recent.delete(recent.keys().next().value);
      recent.set(key, { region, count: prev?.region === region ? prev.count + 1 : 1 });
    }
    score = Math.min(1e9, score + 1);
    if (kind === 'strike' || kind === 'punch' || kind === 'cut') scatter(point.clone().sub(SM), kind === 'cut' ? 3 : 1);
    if (stage !== stageAt(score)) { stage = stageAt(score); route = null; wait = 1.7; exposed = true; }
    changed();
  }

  function chooseRoute() {
    if (stage >= 6) {
      activity = 'outside';
      const s = stage === 6 ? 1 : 2.1;
      return trail([outside, V(-17*s, 0.5, 9*s), V(-6*s, 0.2, 9*s), V(5*s, 0.5, 10*s), V(17*s, 1.5, 13*s), V(32*s, -1, 19*s)]);
    }
    const choice = Math.random(), grown = stage >= 2;
    const crumb = crumbs.filter((p) => p.distanceTo(anchor) < (grown ? 6.5 : 2.1)).at(-1);
    if (crumb && choice < 0.5) {
      activity = 'feeding';
      const p = crumb.clone(), end = p.clone().add(V(0.45, 0, 0.16));
      return trail([anchor, V(-1.57, 0.035, -0.96), V(-1.75, 0.035, -0.76), p, end, V(-1.34, 0.02, -0.71), anchor]);
    }
    if (grown && choice > 0.7) {
      activity = 'rafters';
      return trail([anchor, V(-2.2, 0.05, -1.5), V(-5.99, 0.1, -1.7), V(-6.06, 0.6, -1.9), V(-6.07, 2.8, -2.6), V(-5.8, 3.25, -3.0), V(-3.2, 3.22, -3.2), V(-0.1, 3.28, -3.4), V(6.26, 3.4, -3.65), V(6.6, 3.65, -4.9)]);
    }
    const hot = work.pieces.find((p) => p.maxTemp > 650 && p.body && !p.body.held && !p.clamped && p.mesh.position.distanceTo(camera.position) < 8);
    if (hot && grown && choice > 0.35) {
      const pt = hot.ringWorld(hot.hottest()).sub(SM);
      if (pt.y < 1.7) {
        activity = 'warmth';
        return trail([anchor, V(-1.67, 0.03, -0.8), V(-2.6, 0.06, -1.55), V(pt.x + 0.18, Math.max(0.03, pt.y - 0.08), pt.z + 0.22), V(pt.x - 0.1, pt.y, pt.z + 0.21), V(-1.87, 0.06, -1.64), anchor]);
      }
    }
    activity = 'anvil';
    return trail([anchor, V(-1.66, 0.027, -1.04), V(-1.86, 0.025, -0.83), V(-2.11 - stage * 0.27, 0.025, -1.09 + stage * 0.19), V(-2.02 - stage * 0.32, 0.023, -1.53), V(-1.55, 0.019, -1.5), anchor]);
  }

  function span(i, x, y, width) {
    axis.copy(y).sub(x);
    rig.position.copy(x).addScaledVector(axis, 0.5);
    const len = axis.length();
    rig.quaternion.setFromUnitVectors(up, axis.normalize());
    rig.scale.set(width, len, width);
    rig.updateMatrix(); legs.setMatrixAt(i, rig.matrix);
  }

  function draw(path, dist, huge = false) {
    const [count, radius, gap] = GROWTH[stage];
    const reduced = quality.mobile || localCamera.distanceTo(pos) > 14;
    const step = reduced && count > 30 ? 2 : 1;
    let n = 0, nl = 0;
    sightings.length = 0;
    for (let i = 0; i < count; i += step) {
      const s = dist - i * gap;
      if (s < 0 || s > path.length) continue;
      const u = s / path.length, curve = path.curve;
      curve.getPointAt(u, pos); curve.getTangentAt(u, fwd);
      surface.copy(up);
      if (!huge && activity === 'rafters') {
        if (pos.x < -5.49 && pos.y > 0.23) surface.set(1, 0, 0);
        else if (pos.y > 3) surface.set(0, -1, 0);
      }
      right.crossVectors(surface, fwd);
      if (right.lengthSq() < 0.01) right.set(0, 0, 1);
      right.normalize(); normal.crossVectors(fwd, right).normalize();
      const r = radius * (i === 0 ? 1.13 : 0.56 + 0.44 * Math.sin(Math.PI * (0.25 + 0.75 * i / count)));
      front.copy(pos).addScaledVector(normal, r * 0.65);
      if (front.y > 0.015) {
        const sighting = sightingPool[n];
        sighting.target.copy(front).add(SM);
        sighting.radius = r * 1.45;
        sighting.reach = huge ? 360 : stage >= 6 ? 60 : 2.8 + r * 8;
        sighting.form = stage;
        sighting.setting = huge ? 'sky' : stage >= 6 ? 'woods' :
          surface.y < 0 ? 'rafters' : surface.x !== 0 ? 'wall' :
            activity === 'feeding' ? 'scale' : activity === 'warmth' && front.y > 0.3 ? 'warmth' :
              activity === 'anvil' ? 'anvil' : 'floor';
        sightings.push(sighting);
      }
      bases.makeBasis(right, normal, fwd);
      rig.position.copy(front); rig.quaternion.setFromRotationMatrix(bases);
      rig.scale.set(r, r, gap * (step === 2 ? 1.01 : 0.59));
      rig.updateMatrix(); body.setMatrixAt(n, rig.matrix);
      rig.position.addScaledVector(normal, r * 0.43).addScaledVector(fwd, gap * 0.27);
      rig.scale.set(r * 0.76, r * 0.48, gap * (step === 2 ? 0.86 : 0.46));
      rig.updateMatrix(); seams.setMatrixAt(n++, rig.matrix);
      if (huge && i % (step * 2)) continue;
      const gait = pace * (huge ? 0.085 : 0.9 / Math.max(0.025, gap)) - i * 0.86;
      for (const side of [-1, 1]) {
        const sway = Math.sin(gait + side * Math.PI / 2);
        a.copy(front).addScaledVector(right, side * 0.57 * r);
        b.copy(front).addScaledVector(right, side * 1.28 * r).addScaledVector(normal, r * 0.15).addScaledVector(fwd, sway * r * 0.58);
        c.copy(pos).addScaledVector(right, side * 1.99 * r).addScaledVector(fwd, sway * r * 1.1).addScaledVector(normal, Math.max(0, Math.cos(gait + side * Math.PI / 2)) * r * 0.38);
        span(nl++, a, b, r); span(nl++, b, c, r * 0.84);
      }
      if (i === 0) for (const side of [-1, 1]) {
        a.copy(front).addScaledVector(right, side * r * 0.5).addScaledVector(fwd, gap * 0.34);
        b.copy(a).addScaledVector(fwd, r * 1.05).addScaledVector(right, side * r * 0.48);
        c.copy(b).addScaledVector(fwd, r * 0.65).addScaledVector(normal, -r * 0.28);
        span(nl++, a, b, r * 0.5); span(nl++, b, c, r * 0.35);
      }
    }
    body.count = seams.count = n; legs.count = nl;
    for (const mesh of [body, seams, legs]) mesh.instanceMatrix.needsUpdate = true;
    root.visible = n > 0;
  }

  const transit = trail([V(-740, 70, 125), V(-240, 83, 103), V(0, 67, 92), V(240, 75, 113), V(760, 105, 164)]);
  function encounter(dt, t) {
    const before = event;
    event += dt;
    const strength = ease(event, 0, 7) * (1 - ease(event, 14, 22));
    rumbleAt.set(-18 + ease(event, 4, 18) * 36, 1, 10).add(SM);
    sounds.rumble(rumbleAt, strength);
    stations.bulb.rotation.x += strength * Math.sin(t * 31) * 0.055;
    stations.bulb.rotation.z += strength * Math.sin(t * 23) * 0.048;
    player.shake = Math.max(player.shake, strength * (0.12 + 0.12 * Math.sin(t * 28)));
    if (before < 8 && event >= 8) demo.shrug();
    const d = (event - 3.7) * GROWTH[8][3];
    pace = Math.max(0, d);
    draw(transit, d, true);
    if (event >= 22) {
      seen++; event = -1; eventDelay = 24; root.visible = false; activity = 'hidden';
      sounds.rumble(rumbleAt, 0); changed();
    }
  }

  function setActive(on) {
    if (active === on) return;
    active = on;
    if (!on) { root.visible = false; sounds.rumble(rumbleAt, 0); return; }
    visit++;
    exposed = Math.random() < (visit === 1 ? 0.88 : 0.63);
    wait = exposed ? 1.8 + Math.random() * 7 : 55 + Math.random() * 75;
    eventDelay = 6 + Math.random() * 6; route = null; activity = 'hidden';
  }

  function update(dt, t) {
    if (!active) return;
    now += dt;
    if (crumbDirty) updateCrumbs();
    localCamera.copy(camera.position).sub(SM);
    if (stage === 8) {
      if (event >= 0) { activity = 'passing'; encounter(dt, t); return; }
      if (seen < eligible() && (eventDelay -= dt) <= 0) { event = 0; changed(); }
      return;
    }
    if (!route) {
      if ((wait -= dt) > 0) return;
      distance = 0; route = chooseRoute();
    }
    const [, r, gap, speed] = GROWTH[stage];
    if (activity === 'feeding') {
      route.curve.getPointAt(Math.min(1, distance / route.length), front);
      const found = crumbs.findIndex((p) => p.distanceToSquared(front) < (r + 0.065) ** 2);
      if (found >= 0) { crumbs.splice(found, 1); crumbDirty = true; changed(); }
    }
    distance += dt * speed; pace += dt * speed;
    if (distance > route.length + GROWTH[stage][0] * gap) {
      route = null; root.visible = false; activity = 'hidden'; wait = 4 + Math.random() * (stage >= 6 ? 24 : 13);
      return;
    }
    if (now < nextDraw) return;
    nextDraw = now + (quality.mobile ? 1 / 24 : 0);
    draw(route, distance);
  }

  const api = { mark, scatter, setActive, update, sightings: () => active && root.visible ? sightings : [], snapshot: () => ({ score, seen, event, visit, crumbs: crumbs.map((p) => p.toArray()) }) };
  if (import.meta.env?.DEV) api.debug = {
    stage(i) {
      stage = THREE.MathUtils.clamp(Math.trunc(i) || 0, 0, 8);
      score = THRESHOLDS[stage]; seen = 0; event = -1; eventDelay = 0; recent.clear();
      route = null; wait = 0; root.visible = false; changed();
    },
    state() { return { stage, activity, seen, eligible: eligible(), event, visible: root.visible }; },
    qualify(n = 1) { score += Math.min(2000, INT(n, 2000)); stage = stageAt(score); changed(); },
  };
  return api;
}
