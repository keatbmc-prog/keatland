// The player is rendered with one world-space cast mesh and one camera-space
// hand mesh. The latter keeps the joint-level grip and contact animation.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PlayerAvatar, playerStudy } from './avatar.js';
import { toonify } from '../story/style/toon.js';
import { buildHandSurface, handBoneSpec, fingerBones, THUMB_BONES, SKIN as HAND_SKIN } from './handMesh.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const HAMMER_GRIP = V(0, 0, -0.045); // across the handle, just below the end
const PALM_GRIP = V(0, -0.027, -0.093); // in the curled fingers, relative to the wrist
const hammerHandPose = (side) => {
  const across = V(0, 0, side);
  const towardSleeve = V(side * 0.66, -0.75, 0).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(across, towardSleeve.clone().cross(across), towardSleeve),
  );
};
const HAMMER_HAND = { right: hammerHandPose(1), left: hammerHandPose(-1) };

/** piecewise ease between keys [[k, v], ...] (k ascending): smoothstep within each span */
function keyed(k, keys) {
  if (k <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [k1, v1] = keys[i];
    if (k <= k1) { const [k0, v0] = keys[i - 1]; const u = (k - k0) / (k1 - k0); return v0 + (v1 - v0) * u * u * (3 - 2 * u); }
  }
  return keys[keys.length - 1][1];
}
// the two interact gestures: duration (s) and the moment of contact (fraction of the gesture)
// The slap is timed in seconds: wind-up, the whip (accelerating into the target), a held beat, recovery.
export const SLAP = { windup: 0.1, whip: 0.07, hold: 0.045, recover: 0.145 };
SLAP.hit = SLAP.windup + SLAP.whip; SLAP.dur = SLAP.hit + SLAP.hold + SLAP.recover;
// a slow, tender rest on a hooded congregant's head: ease in, settle on the crown, stay, then lift away
export const PAT = { approach: 0.5, rest: 1.05, recover: 0.45 };
PAT.hit = PAT.approach; PAT.dur = PAT.approach + PAT.rest + PAT.recover; // 2.00 s; the hit is the moment the palm settles
export const GESTURES = { poke: { dur: 0.32, hit: 0.42 }, slap: { dur: SLAP.dur, hit: SLAP.hit / SLAP.dur }, pat: { dur: PAT.dur, hit: PAT.hit / PAT.dur } };
/** the pat at `t` seconds: j = how far the hand is toward the hood (0..1), press = the barely-there settle (0..1), stroke = a slow tiny pass during the rest */
function patPose(t) {
  const { approach, rest, recover } = PAT;
  if (t < approach) { const u = t / approach; return { j: 1 - Math.pow(1 - u, 3), press: 0, stroke: 0 }; } // eases in, slows as it nears
  if (t < approach + rest) {
    const u = (t - approach) / rest;
    const press = 1 - Math.pow(1 - Math.min(1, u / 0.18), 2); // settles in, then holds
    return { j: 1, press, stroke: Math.sin(u * Math.PI) * 0.35 }; // one slow, small stroke over the rest
  }
  const u = Math.min(1, (t - approach - rest) / recover);
  const e = u * u * (3 - 2 * u);
  return { j: 1 - e, press: 1 - e, stroke: 0 }; // lifts and drifts away
}
// pose targets [cocked, impact] (rest = 0): hand offsets in metres (rx, ry as fractions of the anchor), pivot / wrist / finger angles in rad
export const SLAP_POSE = {
  land: { rx: [0.05, 0.85, 0.0], ry: [0.25, 0.4, 0.10, 0.02], rz: [0.07, -0.11], pRx: [0.95, 0.55], pRy: [-0.25, 0.45], pRz: [-0.5, -0.22] },
  portrait: { rx: [0.04, 0.9, 0.0], ry: [0.25, 0.4, 0.10, 0.02], rz: [0.05, -0.11], pRx: [0.95, 0.55], pRy: [-0.25, 0.45], pRz: [-0.55, -0.25] },
  wR: [0.45, -0.3], wY: [-0.14, 0.12], fl: [-0.12, 0.04],
};
const ease = (u) => u * u * (3 - 2 * u);
/** the slap's timeline at `t` seconds: w = how far the hand is out of its rest pose (0..1), h = how far the swing has
 *  gone from the cocked pose to the impact pose (0..1, a little over 1 on the follow-through), flick = a short wrist kick */
function slapPose(t) {
  const { windup, whip, hold, recover, hit } = SLAP;
  if (t < windup) return { w: 1 - Math.pow(1 - t / windup, 2.2), h: 0, flick: 0 };          // fast out of the blocks, settles into the cock
  if (t < hit) { const u = (t - windup) / whip; return { w: 1, h: Math.pow(u, 2.2), flick: 0 }; } // accelerates all the way into the target
  const a = t - hit;
  const over = a < 0.03 ? 0.18 * (1 - Math.pow(1 - a / 0.03, 2)) : 0.18 * (1 - ease(Math.min(1, (a - 0.03) / 0.04))); // follow-through, then it lands
  const flick = a < 0.05 ? Math.sin(Math.PI * a / 0.05) : 0;
  if (a < hold) return { w: 1, h: 1 + over, flick };
  const r = Math.min(1, (a - hold) / recover);
  return { w: 1 - (1 - Math.pow(1 - r, 2)), h: 1, flick: 0 }; // quick off the target, easing into rest
}
const SHIRT = new THREE.Color(playerStudy.shirt);
const SLEEVE = new THREE.Color(0x254b48);
const SKIN = new THREE.Color(playerStudy.skin);

/** bones from [name, parentIndex, modelSpacePosition]: local positions are derived from the parents */
function makeBones(spec) {
  const bones = [];
  spec.forEach(([name, parent, pos]) => {
    const b = new THREE.Bone(); b.name = name; b.userData.mp = pos.clone();
    if (parent >= 0) { b.position.copy(pos).sub(bones[parent].userData.mp); bones[parent].add(b); } else b.position.copy(pos);
    bones.push(b);
  });
  return bones;
}
/** a tapered, slightly muscled limb between two points (lathe), radius r0 at a, r1 at b */
function limb(a, b, r0, r1, { seg = 12, rings = 8, bulge = 0.08, flat = 1 } = {}) {
  const L = a.distanceTo(b), pts = [];
  // rounded (elliptical) end caps, not cone points: a pointed pole shades as a dark star seen end-on
  const C = 5;
  for (let i = 0; i < C; i++) { const a = (i / C) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.0005, r0 * Math.sin(a)), -r0 * 0.7 * Math.cos(a))); }
  for (let i = 0; i <= rings; i++) { const t = i / rings; pts.push(new THREE.Vector2(Math.max(0.001, (r0 + (r1 - r0) * t) * (1 + bulge * Math.sin(t * Math.PI))), t * L)); }
  for (let i = C - 1; i >= 0; i--) { const a = (i / C) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.0005, r1 * Math.sin(a)), L + r1 * 0.7 * Math.cos(a))); }
  const g = new THREE.LatheGeometry(pts, seg);
  g.scale(1, 1, flat);
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  g.applyQuaternion(q); g.translate(a.x, a.y, a.z); return g;
}
const CEIL = { value: 0.5 }; // the rig's brightness ceiling (kept under the realm's bloom threshold, see setRealm)
function toonSkin() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, emissive: 0x000000 });
  // keep the rig readable next to strong lights (the hub sword): highlights roll off smoothly towards a
  // ceiling below the bloom threshold instead of burning out to white
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uKlCeil = CEIL;
    sh.fragmentShader = 'uniform float uKlCeil;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      { float klM = max(max(gl_FragColor.r, gl_FragColor.g), gl_FragColor.b);
        float klC = uKlCeil, klS = klM > klC ? (klC + (1.0 - exp(-(klM - klC) * 2.5)) * 0.1) / klM : 1.0;
        gl_FragColor.rgb *= klS; }`);
  };
  return toonify(m, { rim: 0xf2c2ae, rimK: 0.22, rimP: 2.6, bands: 3, soft: 1.0, sat: 1.12, shade: 0x5a3a7a, shadeK: 0.3 });
}

/** a rigid, indexed part on one bone (the clothing over the arm) */
function rigidPart(geo, bone, color) {
  for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
  const n = geo.attributes.position.count, col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { col.set([color.r, color.g, color.b], i * 3); si[i * 4] = bone; sw[i * 4] = 1; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return geo;
}
export function buildHand() {
  const bones = makeBones(handBoneSpec());
  const fb = [0, 1, 2, 3].map(fingerBones), ti = THUMB_BONES[0]; // per finger: [knuckle, middle, distal]; the thumb's first bone
  const skin = buildHandSurface({ levels: 1 });
  const colors = skin.attributes.color;
  for (let i = 0; i < colors.count; i++) {
    colors.setXYZ(i, colors.getX(i) * SKIN.r / HAND_SKIN.r,
      colors.getY(i) * SKIN.g / HAND_SKIN.g, colors.getZ(i) * SKIN.b / HAND_SKIN.b);
  }
  // the shirt sleeve, rolled up past the elbow (as before)
  const roll = new THREE.TorusGeometry(0.047, 0.016, 5, 10); roll.scale(1, 0.86, 1); roll.translate(0, 0.004, 0.25);
  const shirt = limb(V(0, 0.004, 0.25), V(0, 0.006, 0.42), 0.05, 0.058, { seg: 8, rings: 2, bulge: 0.05, flat: 0.86 });
  const geo = mergeGeometries([skin, rigidPart(roll, 0, SLEEVE), rigidPart(shirt, 0, SHIRT)], false);
  geo.userData.handStats = skin.userData.handStats; [skin, roll, shirt].forEach((g) => g.dispose());
  const mat = toonSkin();
  mat.flatShading = true;
  mat.transparent = true; mat.opacity = 1; // drawn after everything else (see FirstPersonBody)
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.add(bones[0]); mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
  return { mesh, bones, fb, ti, mat };
}

export class FirstPersonBody {
  static SLAP_POSE = SLAP_POSE;
  constructor({ scene, camera, player, quality }) {
    this.camera = camera; this.player = player; this.quality = quality;
    // ---- the hand (camera space)
    const H = this.hand = buildHand();
    this.handRoot = new THREE.Group(); this.handRoot.name = 'fp:hand';
    this.handPivot = new THREE.Group(); this.handRoot.add(this.handPivot); this.handPivot.add(H.mesh);
    H.mesh.renderOrder = 1e6;
    // drawn last (it is in the transparent list with the highest render order): clear depth first so the
    // world never cuts into the hand, and the hand never sinks into a wall you are standing against
    H.mesh.onBeforeRender = (renderer) => renderer.clearDepth();
    camera.add(this.handRoot);
    this.leftCenter = null;
    this.leftVis = 0;
    this.avatar = new PlayerAvatar();
    this.body = { mesh: this.avatar.rig.mesh, mat: this.avatar.mat };
    this.bodyRoot = this.avatar.root;
    scene.add(this.bodyRoot);
    this.throwCharge = 0;
    this.throwT = 0;
    // state
    this.t = 0; this.vis = 0; this.bodyVis = 0; this.reachT = -1; this.reachKind = ''; this.style = 'poke'; this.pat = false; this.onSlap = null; this.patAim = null; this._patAt = new THREE.Vector3(); this._patJ = 0; this._qPat = new THREE.Quaternion(); this._qRest = new THREE.Quaternion(); this._qCam = new THREE.Quaternion(); this._vF = new THREE.Vector3(); this._vX = new THREE.Vector3(); this._vY = new THREE.Vector3(); this._vZ = new THREE.Vector3(); this._mPat = new THREE.Matrix4();
    this.onImpact = null; // (style) => void: the moment the finger / palm lands (sound)
    this.nudge = 0; this._camQ = new THREE.Quaternion(); this._nudged = null;
    this.lag = new THREE.Vector2(); this.prevYaw = null; this.prevPitch = 0; this.step = 0;
    this.hidden = false; this.realmStyle = '';
    this.onHit = null; // FUN:physics: (style) => void, on the impact frame of poke AND slap
    this.grip = 0; this._grip = 0; this.spread = 0; // 0..1: holding something (src/physics/): the fingers close round it
  }

  /**
   * the interact gesture: `style` 'poke' (index finger jab, small things) or 'slap' (open-hand swat, big
   * things and creatures); anything else picks one at random. A second call while the first is still
   * on its way in is ignored (no double fire from E + click or ring + tap).
   * `contact`: what the hand meets ('action' for a real interactable, 'wall' / 'floor' / 'obstacle' for a
   * surface that does nothing, null for thin air: then there is no impact nudge and no sound).
   * Returns false when the press was ignored.
   */
  reach(kind = '', style = null, { contact = 'action', target = null } = {}) {
    if (this.busyReaching) return false;
    this.style = style === 'poke' || style === 'slap' ? style : Math.random() < 0.5 ? 'poke' : 'slap';
    // target: something that reacts to a slap { pat?: true (the hand pats it instead), onSlap?: () => void (called on the impact frame) }
    this.pat = this.style === 'slap' && !!target?.pat; this.onSlap = this.style === 'slap' ? target?.onSlap ?? null : null; this.onHit = target?.onHit ?? null; this.patAim = this.pat ? target?.at ?? null : null;
    // a poke target may react on contact (onPoke) and hold the finger out for `hold` seconds (a little tug), then onRelease
    const pk = this.style === 'poke'; this.onPoke = pk ? target?.onPoke ?? null : null; this.onRelease = pk ? target?.onRelease ?? null : null; this.holdLeft = pk ? Math.max(0, target?.hold ?? 0) : 0; this.holding = false;
    this.reachT = 0; this.reachKind = kind; this._hitDone = false; this.contact = contact;
    this.lastGesture = { kind, style: this.style, contact, pat: this.pat, n: (this.lastGesture?.n ?? 0) + 1 };
    return true;
  }
  /** holding something (src/fun/physics): { grip: 0..1 curl, spread: 0..1 } or null; anchor is ignored (the rig is being rebuilt) */
  setHold(spec) { this.grip = spec?.grip ?? 0; this.spread = spec?.spread ?? 0; }
  playThrow() { this.throwT = .24; }

  /** the hand is still on its way out: a second press now is ignored */
  get busyReaching() { return this.reachT >= 0 && (this.reachT < 0.5 || this.holding); }
  get reaching() { return this.reachT >= 0 && this.reachT < 0.8; }

  /** per-realm look: a touch of warm fill in the dark hub, toon rims in the bright story realm */
  setRealm(r) {
    const story = r === 'story' || r === 'works';
    CEIL.value = story ? 0.7 : 0.5; // bloom thresholds: story 0.82, works 0.85, everywhere else 0.62
    for (const m of [this.hand.mat, this.body.mat]) {
      const u = m.userData.toon; if (!u) continue;
      u.uRimK.value = (story ? 0.42 : 0.18) * (m === this.body.mat ? 0.4 : 1); u.uRim.value.set(story ? (r === 'works' ? 0x30e8ff : 0xff7ad8) : 0xf0b8a2);
      u.uSat.value = story ? 1.25 : 1.05; u.uShadeK.value = (story ? 0.35 : 0.2) * (m === this.body.mat ? 0.45 : 1); // less violet in the trousers' shadows
      m.emissive.set(story ? 0x000000 : 0x160a04);
    }
  }

  update(dt, { show = true, bodyShow = show, external = false } = {}) {
    const P = this.player, cam = this.camera; this.t += dt; const t = this.t;
    const sp = Math.hypot(P.vel.x, P.vel.z), walk = Math.min(1, sp / 3.8), run = THREE.MathUtils.smoothstep(sp, 4.2, 7.0);
    // ---- visibility: slide away (down and out) instead of popping
    const lookDown = THREE.MathUtils.smoothstep(-P.pitch, 0.75, 1.15); // looking at your feet: the body's own arms take over
    this.throwT = Math.max(0, this.throwT - dt);
    const thrown = this.throwT / .24;
    const handsBusy = this.reachT >= 0 || this.grip > 0 || thrown > 0 || P.state === 'mantle';
    const want = (show || external) && P.enabled ? (handsBusy ? 1 : 1 - lookDown) : 0;
    this.vis += (want - this.vis) * Math.min(1, dt * (want > this.vis ? 5 : 9));
    this.handRoot.visible = this.vis > .01 && !external;
    this.bodyVis += ((bodyShow && P.enabled ? 1 : 0) - this.bodyVis) * Math.min(1, dt * 10);
    this.bodyRoot.visible = this.bodyVis > 0.5;

    // ---- turn lag: the hand trails a little behind fast turns, then springs back
    let dy = this.prevYaw === null ? 0 : P.yaw - this.prevYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const dp = P.pitch - this.prevPitch; this.prevYaw = P.yaw; this.prevPitch = P.pitch;
    this.lag.x += THREE.MathUtils.clamp(dy, -0.2, 0.2) * 0.9; this.lag.y += THREE.MathUtils.clamp(dp, -0.2, 0.2) * 0.9;
    this.lag.multiplyScalar(Math.exp(-dt * 7));

    if (this.vis > .01 || (show && handsBusy)) this.updateHand(dt, t, walk, run);
    else if (this.reachT >= 0) { this.reachT = -1; this.holding = false; this.holdLeft = 0; this.onRelease?.(); this.onRelease = null; } // tucked away: no gesture (a held finger lets go)
    if (this.bodyRoot.visible) {
      this.avatar.update(dt, P, {
        external, viewArm: this.handRoot.visible,
        reach: this.reachT < 0 ? 0 : Math.sin(Math.PI * this.reachT),
        grip: this._grip, swing: this.wield?.wind ?? 0,
        charge: this.throwCharge, thrown,
      });
    }
    this.updateLeftHand(dt, show && P.enabled && !external);
    if (!external) this.cameraNudge(dt);
  }

  updateLeftHand(dt, show) {
    const target = show && !!this.leftCenter;
    if (!target && !this.leftHand) return;
    if (!this.leftHand) {
      const { mesh, fb, ti, mat } = this.hand;
      const left = new THREE.SkinnedMesh(mesh.geometry, mat);
      const skeleton = makeBones(handBoneSpec());
      left.add(skeleton[0]); left.updateMatrixWorld(true);
      left.bind(new THREE.Skeleton(skeleton));
      left.frustumCulled = false;
      left.renderOrder = mesh.renderOrder - 1;
      left.onBeforeRender = mesh.onBeforeRender;
      const root = new THREE.Group();
      root.name = 'fp:left-hand'; root.scale.x = -1;
      root.add(left); this.camera.add(root);
      this.leftHand = { root };
      // Fixed palm grip. This arm follows the carry target independently of
      // the right arm's reach, swing and throw animations.
      for (const [i, [knuckle, mid, tip]] of fb.entries()) {
        const curl = 0.86 + i * 0.06;
        skeleton[knuckle].rotation.x = -curl;
        skeleton[mid].rotation.x = -curl * 1.15;
        skeleton[tip].rotation.x = -curl * 0.9;
      }
      skeleton[ti].rotation.set(0, 0.29, -0.18);
      skeleton[ti + 1].rotation.x = -0.34;
      skeleton[ti + 2].rotation.x = -0.31;
    }
    const { root } = this.leftHand;
    this.leftVis += ((target ? 1 : 0) - this.leftVis) * Math.min(1, dt * 12);
    root.visible = this.leftVis > 0.025 && show;
    if (!root.visible) return;
    const cam = this.camera;
    if (target) {
      const at = cam.worldToLocal(this._vX.copy(this.leftCenter));
      const depth = THREE.MathUtils.clamp(-at.z * 0.62, 0.53, 0.94);
      const scale = depth / Math.max(0.3, -at.z);
      const halfWidth = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect * depth;
      root.position.set(THREE.MathUtils.clamp(at.x * scale - 0.075, -halfWidth * 0.86, halfWidth * 0.55),
        at.y * scale - 0.1, -depth);
    }
    root.position.y -= (1 - this.leftVis) * dt * 2;
    root.rotation.set(0.69, -0.16, -0.32, 'YXZ');
  }

  /** Follow the hammer's rendered grip, after the Smithy has posed its swing. */
  followHammer(hammer, side) {
    const right = side === 'right';
    const root = right ? this.handRoot : this.leftHand?.root;
    if (!root?.visible) return;

    const cam = this.camera;
    const rotation = this._qRest;
    cam.getWorldQuaternion(this._qCam).invert();
    hammer.getWorldQuaternion(rotation).premultiply(this._qCam).multiply(HAMMER_HAND[side]);
    hammer.localToWorld(this._vX.copy(HAMMER_GRIP));
    root.position.copy(cam.worldToLocal(this._vX)).sub(this._vY.copy(PALM_GRIP).applyQuaternion(rotation));

    if (right) {
      root.quaternion.identity();
      this.handPivot.quaternion.copy(rotation);
      this.hand.bones[1].rotation.set(0, 0, 0);
    } else root.quaternion.copy(rotation);
  }

  /** a small, quickly fading tilt of the view on contact. The player rewrites the camera each frame it
   *  moves; when it does not (paused, rides), the previous nudge is taken off first, so nothing accumulates. */
  cameraNudge(dt) {
    const cam = this.camera;
    if (this._nudged && cam.quaternion.equals(this._camQ)) cam.quaternion.multiply(this._nudged.invert());
    this._nudged = null;
    this.nudge = Math.max(0, this.nudge - dt * 7);
    if (this.nudge <= 0.001) return;
    const n = this.nudge * this.nudge, slap = this.style === 'slap';
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-n * (slap ? 0.012 : 0.006), n * (slap ? -0.011 : 0), n * (slap ? -0.018 : 0.002))); // the slap's kick is about a degree, gone in ~150 ms
    cam.quaternion.multiply(q); cam.updateMatrixWorld();
    this._nudged = q; this._camQ.copy(cam.quaternion);
  }

  updateHand(dt, t, walk, run) {
    const P = this.player, cam = this.camera, H = this.hand;
    // screen-space anchor: lower right in landscape; nearer the centre (clear of the ring) in portrait
    const a = cam.aspect, portrait = a < 1, d = portrait ? 0.52 : 0.42, tv = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const touch = !!this.quality?.touch; // touch screens keep the lower-right corner for the interact ring
    const nx = portrait ? 0.16 : touch ? 0.3 : 0.5, ny = portrait ? -0.56 : -0.56; // portrait: the forearm rises from below centre, left of the ring
    // walk bob (figure eight, in step with the camera bob) and a bigger, looser swing when running
    const b = P.bob, amp = walk * 0.012 + run * 0.02;
    const breathe = Math.sin(t * 1.6) * 0.004, sway = Math.sin(t * 0.7) * 0.003;
    const bx = Math.cos(b) * amp + sway, by = -Math.abs(Math.sin(b)) * amp * 1.3 + breathe;
    // the interact gesture (poke or slap), towards the middle of the view where the target is
    let rz = 0, ry = 0, rx = 0, wristP = 0, pRx = 0, pRy = 0, pRz = 0, wR = 0, wY = 0;
    let poke = 0, flat = 0, fl = 0, splay = 0; // hand shapes: index out + fist, or an open flat palm
    const ax = nx * d * tv * a, ay = ny * d * tv; // the anchor (the view centre is at 0, 0)
    if (this.reachT >= 0) {
      const G = GESTURES[this.pat ? 'pat' : this.style];
      // a held poke (something has the finger): the jab stays out at its peak until the hold runs out
      this.holding = this.holdLeft > 0 && this._hitDone && this.reachT >= 0.5;
      if (this.holding) { this.holdLeft -= dt; if (this.holdLeft <= 0) { this.holding = false; this.onRelease?.(); this.onRelease = null; } }
      else this.reachT += dt / G.dur;
      const k = this.reachT;
      if (!this._hitDone && k >= G.hit) { this._hitDone = true; if (this.contact) { this.nudge = this.pat ? 0 : 1; this.onImpact?.(this.pat ? 'pat' : this.style, this.contact); this.onSlap?.(); this.onPoke?.(); this.onHit?.(this.style); } } // thin air: no bump, no sound
      if (k >= 1) { this.reachT = -1; this._patJ = 0; }
      else if (this.pat) {
        // a slow, tender rest: the hand drifts in from below and the side, palm down, fingers relaxed
        // and slightly spread, settles on the crown and stays, then lifts away. Depth follows the look
        // so the palm sits on the hood instead of looming in front of a half-metre figure; the forearm
        // tucks toward the lower right so the sleeve is mostly out of the way.
        const s = patPose(k * G.dur);
        flat = 0.72 * s.j; splay = 0.45 * s.j; // loosely straight, a little spread, not stiff
        // prefer the real crown (camera space) so the palm sits on the hood, not at the view centre
        let tx = 0, ty = 0, tz = -1.6;
        if (this.patAim) {
          const at = typeof this.patAim === 'function' ? this.patAim(this._patAt) : this._patAt.copy(this.patAim);
          // pull the wrist back toward you and a little down so the palm and fingers reach the crown
          // and the sleeve sits off the figure, not on it
          cam.getWorldDirection(this._vF);
          this._vX.copy(this._vF).multiplyScalar(-1); this._vX.y -= 0.4; this._vX.normalize();
          at.addScaledVector(this._vX, 0.08);
          cam.worldToLocal(at);
          tx = at.x; ty = at.y; tz = at.z;
        } else {
          const along = P.pitch < -0.12 ? (P.eye - 0.45) / Math.sin(Math.max(0.12, -P.pitch)) : 1.5;
          tz = -Math.max(0.75, Math.min(2.5, along - 0.05));
        }
        const sideIn = Math.pow(s.j, 1.35), upIn = Math.pow(s.j, 1.2);
        rx = (tx - ax) * sideIn + 0.01 * s.stroke;
        ry = (ty - ay) * upIn - 0.002 * s.press;
        rz = (tz + d) * s.j - 0.008 * s.press;
        // rotation is applied after the rest euler: a world-space palm-down (see below)
        wR = -0.08 * s.j; this._patJ = s.j;
      } else if (this.style === 'poke') {
        // a hair back, a fast jab out to the centre, a beat, back
        const jab = keyed(k, [[0, 0], [0.14, -0.12], [0.42, 1], [0.56, 0.96], [1, 0]]);
        poke = keyed(k, [[0, 0], [0.16, 1], [0.78, 1], [1, 0]]);
        rx = -ax * 0.3 * jab; ry = -ay * 0.22 * jab + 0.012 * jab; rz = -0.1 * jab;
        if (this.holding) { const tug = Math.sin(t * 23) * Math.sin(t * 7.3); rz += 0.012 + 0.01 * tug; rx += 0.004 * Math.sin(t * 17); } // pulling against it
        wristP = 0.1 * Math.max(0, jab); pRz = (portrait ? -0.55 : -0.22) * poke; wR = -0.06 * poke; // portrait: turned to show the finger in profile
      } else {
        // a hard forward palm slap: a quick cocked wind-up (hand drawn back and up, palm turned to the target),
        // a whip down and across with the palm leading (the wrist cocks first, the hand flicks through), a hard
        // stop on the target with a hair of overshoot, a held beat, then a fast recovery
        const s = slapPose(k * G.dur);
        const cock = s.w * (1 - s.h), hit = s.w * s.h; // blend of the cocked pose and the impact pose over the rest pose
        const lerpPose = (c, i) => c * cock + i * hit;
        flat = keyed(k, [[0, 0], [0.1, 1], [0.8, 1], [1, 0]]);
        const Q = SLAP_POSE, o = portrait ? Q.portrait : Q.land;
        rx = lerpPose(Math.abs(ax) * o.rx[0] + o.rx[2], -ax * o.rx[1]); // out to the side on the cock, in to the target on the hit
        ry = lerpPose(o.ry[2] - ay * o.ry[0], o.ry[3] - ay * o.ry[1]); // up and back, then down across the view
        rz = lerpPose(o.rz[0], o.rz[1]); // drawn back towards the eye, then driven forward
        pRx = lerpPose(...o.pRx); pRy = lerpPose(...o.pRy); pRz = lerpPose(...o.pRz); // fingers up and the palm faced forward; sweeps across, rolled in so the palm leads
        wR = lerpPose(...Q.wR); wY = lerpPose(...Q.wY); // the wrist cocks back, then flicks through the target
        fl = lerpPose(...Q.fl) + s.flick * 0.25; // the fingers trail on the whip, then snap flat at the impact
        splay = hit * 0.6;
      }
    }
    const swing = this.wield;
    if (this.heldCenter && this.grip > 0 && this.reachT < 0) {
      const at = cam.worldToLocal(this._patAt.copy(this.heldCenter));
      const depth = THREE.MathUtils.clamp(-at.z * .61, d, .96);
      const scale = depth / Math.max(.25, -at.z);
      const follow = this._grip * (.9 - .18 * this.throwCharge);
      rx += (at.x * scale - ax + .035) * follow;
      ry += (at.y * scale - ay - .075) * follow;
      rz -= (depth - d) * follow;
      pRx += (portrait ? .1 : .28) * follow;
      pRy += (swing?.sweep ?? 0) * .46;
      pRz -= (swing?.sweep ?? 0) * .35;
    }
    const charge = this.throwCharge, release = this.throwT / .24;
    ry += .085 * charge + .065 * release;
    rz += .06 * charge - .14 * release;
    pRx += .40 * charge - .34 * release;
    pRz -= .31 * charge;
    flat = Math.max(flat, release);
    if (P.state === 'mantle') {
      const pull = THREE.MathUtils.smoothstep(P.ctl.mantle?.t ?? 0, 0, 1);
      ry += .20 - .12 * pull;
      rz -= .11 * (1 - pull);
      pRx -= .72 * (1 - pull);
      flat = Math.max(flat, .8 * (1 - pull));
    } else if (P.state === 'crawl') {
      rx += Math.cos(t * 7) * walk * .024;
      rz -= .07 + Math.sin(t * 7) * walk * .05;
    }
    const tuck = 1 - this.vis; // slides down and out of the frame
    this.handRoot.position.set(nx * d * tv * a + bx + rx + this.lag.x * 0.08 + tuck * 0.05, ny * d * tv + by + ry - this.lag.y * 0.06 - tuck * 0.32, -d + rz);
    // the forearm comes in from the lower right (landscape) or from below (portrait)
    this.handRoot.rotation.set(0, 0, 0);
    this.handPivot.rotation.order = 'YXZ';
    this.handPivot.rotation.set((portrait ? 0.88 : 0.55) - wristP + pRx + this.lag.y * 0.5 + Math.sin(b) * amp * 2, (portrait ? 0.12 : touch ? 0.08 : 0.3) + pRy + this.lag.x * 0.6, (portrait ? 0.38 : 0.3) + pRz + Math.cos(b) * amp * 3);
    // the pat: lay the palm flat on the hood (palm faces world down, fingers toward the far side, sleeve back toward you)
    if (this.pat && this.reachT >= 0 && this._patJ > 0) {
      cam.getWorldDirection(this._vF); this._vF.y = 0; if (this._vF.lengthSq() < 1e-6) this._vF.set(0, 0, -1); else this._vF.normalize();
      this._vF.applyAxisAngle(this._vY.set(0, 1, 0), 0.12); // a little to the left, a natural right-hand rest
      this._vZ.copy(this._vF).negate(); this._vZ.y -= 0.12; this._vZ.normalize(); // sleeve slightly down, back toward you
      this._vY.set(0, 1, 0); this._vX.crossVectors(this._vY, this._vZ).normalize(); this._vZ.crossVectors(this._vX, this._vY).normalize();
      this._qPat.setFromRotationMatrix(this._mPat.makeBasis(this._vX, this._vY, this._vZ));
      cam.getWorldQuaternion(this._qCam); this._qPat.premultiply(this._qCam.invert());
      this._qRest.setFromEuler(this.handPivot.rotation);
      this.handPivot.quaternion.copy(this._qRest).slerp(this._qPat, this._patJ);
    }
    // Keep the rear of the sleeve beyond the camera's near plane for every
    // wrist angle. Scale the anchor with depth to retain its screen position.
    const back = this._vZ.set(0, 0, 1).applyQuaternion(this.handPivot.quaternion);
    const safeDepth = cam.near + .018 + .48 * Math.max(0, back.z)
      + .085 * Math.sqrt(Math.max(0, 1 - back.z * back.z));
    if (-this.handRoot.position.z < safeDepth) {
      this.handRoot.position.multiplyScalar(safeDepth / -this.handRoot.position.z);
    }
    // the wrist and the fingers: relaxed curl and a slow idle flex; the poke (index out, the rest curled
    // into the palm, thumb over them) and the slap (straight, slightly spread, thumb alongside)
    const wrist = H.bones[1]; wrist.rotation.set(-0.12 + Math.sin(t * 1.1) * 0.03 - wristP * 0.6 + wR, 0.06 + wY, 0);
    this._grip += (this.grip - this._grip) * Math.min(1, dt * 10); const gr = this._grip; splay += this.spread * gr * 0.5;
    const relax = (this.camera.aspect < 1 ? 0.24 : 0.42) + Math.sin(t * 0.9) * 0.04; // portrait: a looser, more open hand reads better end-on
    H.fb.forEach(([k, m, d2], i) => {
      const base = relax + i * 0.06;
      const pokeC = i === 0 ? -0.04 : 1.25 + i * 0.05; // the index straight, the others in a soft fist
      let c = THREE.MathUtils.lerp(base, pokeC, poke); c = THREE.MathUtils.lerp(c, -0.06, flat) + fl; c = THREE.MathUtils.lerp(c, 0.95 + i * 0.06, gr * (1 - flat));
      const mid = i === 0 ? 1.15 : THREE.MathUtils.lerp(1.15, 1.5, poke), dist = i === 0 ? 0.9 : THREE.MathUtils.lerp(0.9, 1.1, poke);
      H.bones[k].rotation.set(-c, 0, (i - 1.5) * 0.04 * (1 + flat * 1.5 + splay) - (i === 0 ? 0.05 * poke : 0)); H.bones[m].rotation.x = -c * mid; H.bones[d2].rotation.x = -c * dist;
    });
    const tc = 0.25 + poke * 0.35 + gr * .18 - flat * 0.15;
    H.bones[H.ti].rotation.set(-0.4 * poke, tc * 0.6 * (1 - poke) - 0.5 * poke, -tc * 0.3);
    H.bones[H.ti + 1].rotation.x = -tc * 0.5;
    H.bones[H.ti + 2].rotation.x = -tc * 0.6;
  }

}
