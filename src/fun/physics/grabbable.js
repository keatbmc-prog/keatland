// Toy physics for things you can pick up, carry, push, knock over, stack and stand on.
// Deliberately not a rigid-body engine: every body is a box (its local bounding box), resting
// orientations are whatever it was left in, and the rules are few and forgiving:
//   - gravity, a floor (the CollisionWorld grounds, which include the tops of other bodies), a soft bounce
//   - side-by-side bodies push each other apart (world AABBs, smallest-axis separation)
//   - a body hanging more than half off the thing under it slides off
//   - a shove on something tall tips it over its bottom edge (a 90 degree topple), else it slides
//   - held bodies spring to a point in front of the camera; let go and they keep that velocity (a throw)
//   - bodies sleep when still; at most `maxActive` are awake (the oldest is settled in place)
// Bodies are standable: their tops are registered as a collision ground, so the player (and anything
// else that walks on collision.groundAt) steps onto them. Tall ones are player obstacles and get pushed.
// API: /workspace/keatland-missions/grabbable-api.md; the interfaces.md section 3 names (registerBody, defineKind, spawn, impulse, colliders, counts, update) are adapters below.
import * as THREE from 'three';
import { STEP_OVER } from '../../player/collision.js';
import { MOVE } from '../move/controller.js';
import { profile, restitution, contactPoint } from './contact.js';

const G = 18, SLEEP_V = 0.12, SLEEP_T = 0.4, MAX_V = 14;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _box = new THREE.Box3();
const _inv = new THREE.Vector3(), _eu = new THREE.Euler();
const oldHold = new THREE.Vector3(), oldHoldQ = new THREE.Quaternion(), oldFlight = new THREE.Vector3();
const rayOrigin = new THREE.Vector3(), rayUp = new THREE.Vector3();
const contact = new THREE.Vector3();
const rollingAxis = new THREE.Vector3(), rollingQ = new THREE.Quaternion();

export class Body {
  constructor(sys, object, opts) {
    this.sys = sys; this.object = object; this.opts = opts; this.id = opts.id ?? null;
    // the local box (object space, scale applied), measured once with the transform taken off
    const p = object.position.clone(), q = object.quaternion.clone(), par = object.parent;
    if (opts.size) { this.half = new THREE.Vector3(...opts.size).multiplyScalar(0.5); this.offset = new THREE.Vector3(...(opts.center ?? [0, 0, 0])); }
    else {
      par?.remove(object); object.position.set(0, 0, 0); object.quaternion.identity(); object.updateMatrixWorld(true);
      _box.setFromObject(object); this.half = _box.getSize(new THREE.Vector3()).multiplyScalar(0.5); this.offset = _box.getCenter(new THREE.Vector3());
      object.position.copy(p); object.quaternion.copy(q); par?.add(object);
    }
    this.realm = this.homeRealm = opts.realm ?? 'hub';
    this.mass = opts.mass ?? 1; this.grab = opts.grab !== false;
    this.tip = opts.tip ?? 'auto';
    this.vel = new THREE.Vector3(); this.state = 'sleep'; this.anchored = false; this.support = null; this.still = 0; this.wokeAt = 0; this.grounded = true;
    this.ext = new THREE.Vector3(); this.inverse = new THREE.Quaternion(); // world AABB half extents
    this.center = new THREE.Vector3(); this.syncFromObject();
    this.home = { p: object.position.clone(), q: object.quaternion.clone() };
    this.moved = false; this.removed = false; this.tipS = null; this.holdQ = new THREE.Quaternion(); this.holdYaw = 0;
    this.mesh = this.obj = object; // aliases for Yardhand's adapter (src/oddities/grabbable.js)
  }
  syncFromObject() { this.center.copy(this.offset).applyQuaternion(this.object.quaternion).add(this.object.position); this.updateExt(); }
  syncToObject() { this.object.position.copy(this.offset).applyQuaternion(this.object.quaternion).negate().add(this.center); this.syncParts(); }
  updateExt() { // |R| * half
    this.inverse.copy(this.object.quaternion).invert();
    _m.makeRotationFromQuaternion(this.object.quaternion); const e = _m.elements, h = this.half;
    this.ext.set(Math.abs(e[0]) * h.x + Math.abs(e[4]) * h.y + Math.abs(e[8]) * h.z, Math.abs(e[1]) * h.x + Math.abs(e[5]) * h.y + Math.abs(e[9]) * h.z, Math.abs(e[2]) * h.x + Math.abs(e[6]) * h.y + Math.abs(e[10]) * h.z);
  }
  // Vertical ray against the oriented collision box. A tilted object's
  // AABB is only its broad phase, not a flat platform above empty space.
  surface(x, z) {
    if (!this.covers(x, z)) return null;
    rayOrigin.set(x - this.center.x, 0, z - this.center.z).applyQuaternion(this.inverse);
    rayUp.set(0, 1, 0).applyQuaternion(this.inverse);
    let low = -Infinity, high = Infinity, normalY = 0;
    for (const k of AXES) {
      const at = rayOrigin[k], d = rayUp[k], half = this.half[k];
      if (Math.abs(d) < 1e-7) { if (Math.abs(at) > half) return null; continue; }
      const a = (-half - at) / d, b = (half - at) / d;
      low = Math.max(low, Math.min(a, b));
      if (Math.max(a, b) < high) { high = Math.max(a, b); normalY = Math.abs(d); }
      if (low > high) return null;
    }
    return normalY >= 0.58 ? this.center.y + high : null;
  }
  /** Compound members keep their original bodies. Only the root is integrated. */
  syncParts() {
    for (const { body, p, q } of this.parts ?? []) {
      body.object.position.copy(p).applyQuaternion(this.object.quaternion).add(this.object.position);
      body.object.quaternion.copy(this.object.quaternion).multiply(q);
      body.realm = this.realm;
      body.object.visible = this.sys.inRealm(this);
      body.syncFromObject();
    }
  }
  get bottom() { return this.center.y - this.ext.y; }
  get top() { return this.center.y + this.ext.y; }
  get held() { return this.state === 'held'; }
  get sleeping() { return this.state === 'sleep'; }
  get rest() { return this.state === 'sleep'; } // Yardhand/test-oddities name
  /** footprint test (x, z) with a margin (negative = shrink) */
  covers(x, z, m = 0) { return Math.abs(x - this.center.x) <= this.ext.x + m && Math.abs(z - this.center.z) <= this.ext.z + m; }
}

const EMPTY = Object.freeze({});
const AXES = ['x', 'y', 'z'];
export class GrabbableWorld {
  /**
   * collision: the CollisionWorld (its grounds give the floor; this registers a ground for body tops and a
   * dynamic obstacle getter for tall bodies). player: the Player (feet = player.position). camera: the view.
   */
  constructor({ collision, player = null, camera = null, quality = {}, maxActive } = {}) {
    this.collision = collision; this.player = player; this.camera = camera;
    this.bodies = []; this.maxActive = maxActive ?? (quality.mobile ? 10 : 24); this.maxTotal = quality.mobile ? 32 : 64; this._n = 0; this.spawnParent = null;
    this.realm = null; this.strength = 0;
    this.holding = null; this.listeners = {}; this.t = 0; this.enabled = true;
    // Both slots point to the same body during a braced lift.
    this.offhand = null; this.offTarget = new THREE.Vector3(); this.offQ = new THREE.Quaternion();
    this._exclude = null; this._obs = [];
    this.holdTarget = new THREE.Vector3();
    // body tops are offered to the movement lane's y-aware collision through addDynamic (obstacles carry top/bottom/standR):
    // the player stands on them as kind 'body' (no portals while perched), not as plain ground
    collision.addDynamic(() => this.obstacles());
  }

  // ---------------------------------------------------------------- public API
  /** make `object` (already placed in the scene) a body. Returns the Body. See interfaces.md. */
  add(object, opts = {}) {
    const b = new Body(this, object, opts); this.bodies.push(b);
    object.userData.body = b;
    return b;
  }
  remove(b) { this.wakeAbove(b); if (this.holding === b) this.release(); if (this.offhand === b) this.releaseOff(); const i = this.bodies.indexOf(b); if (i >= 0) this.bodies.splice(i, 1); if (b.object.userData.body === b) delete b.object.userData.body; b.object.parent?.remove(b.object); b.removed = true; }
  on(ev, fn) { (this.listeners[ev] ||= []).push(fn); return () => this.off(ev, fn); }
  off(ev, fn) { const l = this.listeners[ev]; if (l) { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); } }
  emit(ev, b, info = EMPTY) { b?.opts?.['on' + ev[0].toUpperCase() + ev.slice(1)]?.(b, info); const l = this.listeners[ev]; if (l) for (let i = 0; i < l.length; i++) l[i](b, info); }
  inRealm(b) { b = b.assembly ?? b; return !b.removed && !b.packed && (this.realm === null || b.realm === this.realm); }
  hand(side = 'right') { return side === 'left' ? this.offhand : this.holding; }
  setHand(side, b) { if (side === 'left') this.offhand = b; else this.holding = b; }
  get carried() {
    if (!this.holding) return this.offhand ? [this.offhand] : [];
    return this.offhand && this.offhand !== this.holding ? [this.holding, this.offhand] : [this.holding];
  }
  braced(b) { return !!b && this.holding === b && this.offhand === b; }
  hasStrength(b, both = false) {
    return !!b?.grab && (b.opts.lift ?? 0) <= this.strength * (both ? 1.3 : 1);
  }
  canLift(b, both = false) { return this.hasStrength(b, both) && this.inRealm(b) && !b.anchored && !b.assembly; }
  canAnchor(b) { return !!b?.opts.persist && this.inRealm(b) && !b.tool && !b.parts; }
  toggleAnchor(b) {
    if (!this.canAnchor(b) || b === this.offhand) return false;
    if (b.anchored) {
      b.anchored = false;
      b.vel.set(0, 0, 0);
      this.wakeAbove(b);
      this.wake(b);
    } else {
      if (b === this.holding) this.holding = null;
      b.anchored = true;
      b.state = 'sleep';
      b.turns = [];
      b.tipS = null;
      b.vel.set(0, 0, 0);
    }
    this.collision.refresh();
    this.emit('anchor', b);
    return true;
  }
  get active() { let n = 0; for (const b of this.bodies) if (this.inRealm(b) && (b.state === 'awake' || b.state === 'tip')) n++; return n; }

  /** the body the ray (origin, unit dir) hits first within `reach`: { body, d } | null */
  pick(o, dir, reach = 2.4) {
    let best = null;
    for (const b of this.bodies) {
      if (!this.inRealm(b) || b.held || b.assembly) continue;
      if (b.parts) {
        for (const { body } of b.parts) {
          const d = this.rayBody(body, o, dir, reach);
          if (d !== null && (!best || d < best.d)) best = { body: b, component: body, d };
        }
        continue;
      }
      const c = b.center, e = b.ext; let t0 = 0, t1 = reach, hit = true;
      for (const k of AXES) {
        const lo = c[k] - e[k] - 0.04, hi = c[k] + e[k] + 0.04;
        if (Math.abs(dir[k]) < 1e-6) { if (o[k] < lo || o[k] > hi) { hit = false; break; } continue; }
        let a = (lo - o[k]) / dir[k], z = (hi - o[k]) / dir[k]; if (a > z) [a, z] = [z, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, z); if (t0 > t1) { hit = false; break; }
      }
      if (hit && (!best || t0 < best.d)) best = { body: b, d: t0 };
    }
    return best;
  }
  rayBody(b, origin, dir, reach) {
    const from = origin.clone().sub(b.center).applyQuaternion(b.inverse);
    const along = dir.clone().applyQuaternion(b.inverse);
    let near = 0, far = reach;
    for (const k of AXES) {
      if (Math.abs(along[k]) < 1e-7) {
        if (Math.abs(from[k]) > b.half[k]) return null;
        continue;
      }
      const a = (-b.half[k] - from[k]) / along[k], z = (b.half[k] - from[k]) / along[k];
      near = Math.max(near, Math.min(a, z)); far = Math.min(far, Math.max(a, z));
      if (near > far) return null;
    }
    return near;
  }
  /** phones: pick(), else the grabbable nearest the view axis (within ~18 degrees, in reach), so a thumb does not need a pixel-exact crosshair */
  pickNear(o, dir, reach = 2.4, cosMin = 0.95) {
    const r = this.pick(o, dir, reach); if (r) return r;
    let best = null, bc = cosMin;
    for (const b of this.bodies) {
      if (b.held || b.assembly || !this.inRealm(b) || (!this.canLift(b) && !b.anchored)) continue;
      _v.copy(b.center).sub(o); const d = _v.length(); if (d < 1e-4 || d - Math.max(b.ext.x, b.ext.y, b.ext.z) > reach) continue;
      const c = _v.dot(dir) / d; if (c > bc) { bc = c; best = { body: b, d }; }
    }
    return best;
  }
  /** pick up `b` (it springs to a point in front of the camera until release()) */
  grab(b, side = 'right', both = false) {
    if (!this.canLift(b, both) || b.held || (both && (this.holding || this.offhand || b.tool))) return false;
    if (this.hand(side)) this.releaseHand(side, 0);
    this.wakeAbove(b); b.tipS = null; b.state = 'held'; b.moved = true; this.setHand(side, b);
    if (both) this.offhand = this.holding = b;
    this.resetHold(b);
    b.vel.set(0, 0, 0);
    this.emit('grab', b); return true;
  }
  resetHold(b) {
    b.holdQ.copy(b.object.quaternion); b.holdYaw = this.player?.yaw ?? 0;
    b.turns = []; b.adjust = null; b.pinned = null;
  }
  brace(b) {
    if (this.braced(b)) return this.releaseOff(0);
    if (!b || b.tool || (this.holding && this.offhand) || !this.hasStrength(b, true)) return false;
    this.holding = this.offhand = b;
    return true;
  }
  swapHands() {
    if (!this.carried.length || this.braced(this.holding)) return false;
    [this.holding, this.offhand] = [this.offhand, this.holding];
    return true;
  }
  adjustHeld(side, x, y, depth) {
    const b = this.hand(side);
    if (!b || b.opts.hold?.q) return false;
    const a = b.adjust ??= new THREE.Vector3();
    a.set(THREE.MathUtils.clamp(a.x + x, -0.85, 0.85), THREE.MathUtils.clamp(a.y + y, -0.85, 0.85),
      THREE.MathUtils.clamp(a.z + depth, -0.55, 0.85));
    b.pinned = null;
    return true;
  }
  pinHeld(side) {
    const b = this.hand(side);
    if (!b || b.opts.hold?.q) return false;
    if (b.pinned) this.resetHold(b);
    else { b.pinned = true; b.vel.set(0, 0, 0); }
    return true;
  }
  /**
   * turn what you hold (bodies made with opts.turn; not a tool: a tool keeps its pose in the hand). mode: 'flip' = turn it over (half a turn about
   * the axis across your view), 'yaw' = a turn about the vertical by `amount` (radians), 'tilt' = about the axis along
   * your view. The turn eases in over a few frames and the pose is kept (it turns with you, as a held thing does).
   */
  turnHeld(mode = 'flip', amount = Math.PI / 8, side = 'right') {
    const b = this.hand(side); if (!b || b.opts.hold?.q || !b.opts.turn) return false; // (opt-in: opts.turn on the body)
    const y = b.holdYaw, axis = mode === 'yaw' ? new THREE.Vector3(0, 1, 0) : mode === 'tilt' ? new THREE.Vector3(-Math.sin(y), 0, -Math.cos(y)) : new THREE.Vector3(Math.cos(y), 0, -Math.sin(y));
    if (b.pinned) this.resetHold(b);
    if (b.turns.length >= 16) return false;
    (b.turns ||= []).push({ axis, left: mode === 'flip' ? Math.PI : amount });
    this.emit('turn', b, { mode }); return true;
  }
  _stepTurns(b, dt) {
    const T = b.turns; if (!T?.length) return;
    const t = T[0], s = Math.sign(t.left), d = s * Math.min(Math.abs(t.left), dt * 9);
    b.holdQ.premultiply(new THREE.Quaternion().setFromAxisAngle(t.axis, d)); t.left -= d; if (Math.abs(t.left) < 1e-5) T.shift();
  }
  /**
   * set what you hold down where you aim (the first prop surface or floor along the view ray within reach), keeping
   * the way it is turned; nothing in reach: it is just let go (no throw). Returns the body.
   */
  placeHeld(reach = 2.4, releaseScale = 0, side = 'right') {
    const b = this.hand(side), cam = this.camera;
    if (!b || !cam || this.braced(b) || b.pinned || b.adjust) return this.releaseHand(side, 0);
    while (b.turns?.length) this._stepTurns(b, 1);
    this.computeHold(b, side);
    const o = cam.position, d = cam.getWorldDirection(new THREE.Vector3()); let hit = null;
    this._exclude = b;
    for (let t = 0.25; t <= reach; t += 0.02) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      const gy = this._groundAt(x, z, y + 0.01, 0.06);
      if (gy !== null && y - gy < 0.03) { hit = { x, z, y: gy }; break; }
    }
    this._exclude = null;
    if (!hit) return this.releaseHand(side, releaseScale);
    const c = b.center; c.set(hit.x, hit.y + b.ext.y + 0.004, hit.z);
    b.syncToObject(); b.vel.set(0, 0, 0);
    return this.releaseHand(side, 0, { placed: true });
  }
  stow() {
    const b = this.holding;
    if (!b || this.offhand) return null;
    this.swapHands(); this.emit('stow', b); return b;
  }
  unstow() {
    const b = this.offhand;
    if (!b || this.holding) return null;
    this.swapHands(); this.emit('unstow', b); return b;
  }
  releaseOff(scale = 0) { return this.releaseHand('left', scale); }
  release(scale = 1) { return this.releaseHand('right', scale); }
  releaseHand(side, scale = 0, info = {}) {
    const b = this.hand(side);
    if (!b) return null;
    const shared = this.braced(b);
    this.setHand(side, null);
    if (shared && this.hasStrength(b)) return b;
    if (shared) this.setHand(side === 'left' ? 'right' : 'left', null);
    b.pinned = null;
    b.vel.multiplyScalar(scale).clampLength(0, MAX_V);
    b.state = 'sleep'; this.wake(b);
    this.emit('release', b, { speed: b.vel.length(), off: side === 'left', ...info });
    return b;
  }
  /** a push on `b` along the horizontal `dir` (unit-ish) with `strength` (m/s for a mass-1 body); tall things topple */
  shove(b, dir, strength = 3) {
    b = b?.assembly ?? b;
    if (!b || b.held || b.anchored) return;
    if (b.opts.fixture) { this.doinking?.nudgeFixture(b, dir, strength / b.mass); return; }
    _v.set(dir.x, 0, dir.z); if (_v.lengthSq() < 1e-6) return; _v.normalize();
    const dv = strength / Math.max(0.2, b.mass);
    const w = Math.abs(_v.x) * b.ext.x + Math.abs(_v.z) * b.ext.z; // half width along the push
    const tippy = b.tip === true || (b.tip === 'auto' && b.ext.y > w * 1.15);
    if (tippy && b.state !== 'tip' && dv > 1.6 * (w / b.ext.y)) { this.startTip(b, _v); return; }
    this.wake(b); this.wakeAbove(b); b.vel.x += _v.x * dv; b.vel.z += _v.z * dv; b.vel.y += Math.min(1.5, dv * 0.15);
    this.emit('push', b, { strength: dv });
  }
  /** the highest standable body top under (x, z) (null if none): the collision ground for body tops */
  surfaceY(x, z, maxY = Infinity) {
    let best = null;
    this.surfaceBody = null;
    for (const b of this.bodies) {
      if (!this.inRealm(b) || b.held || (b.assembly ?? b) === this._exclude || b.parts || b.assembly?.held || b.state === 'tip' || b.opts.fixture) continue;
      const y = b.surface(x, z);
      if (y !== null && y <= maxY && (best === null || y > best)) {
        best = y;
        this.surfaceBody = b;
      }
    }
    return best;
  }
  /** what you would stand on at (x, z) from height nearY: { y, body } (body null = the ground itself) */
  surfaceAt(x, z, nearY = Infinity, step = 0.7) {
    const y = this._groundAt(x, z, nearY, step);
    return y === null ? null : { y, body: this.surfaceBody };
  }
  /** put every body back where the world started it (also forgets the session copy) */
  resetAll() { this.release(0); this.releaseOff(0); this.emit('resetAssembly', null); for (const b of this.bodies) { if (b.packed) continue; b.object.position.copy(b.home.p); b.object.quaternion.copy(b.home.q); b.syncFromObject(); b.vel.set(0, 0, 0); b.state = 'sleep'; b.tipS = null; b.anchored = false; b.support = null; b.moved = false; b.realm = b.homeRealm; b.recovery = null; this.emit('reset', b); } }

  // ---------------------------------------------------------------- interfaces.md section 3 names (thin adapters)
  /** kinds for spawn(): defineKind('stool', { make: () => Mesh, mass, grabbable, standable, tip }) */
  defineKind(name, k) { (this.kinds ||= {})[name] = k; }
  /** register an existing mesh (shape is taken from its bounding box; `grabbable` maps to `grab`) */
  registerBody({ mesh, mass = 1, grabbable = true, standable = true, id, tip, shape } = {}) {
    const size = shape?.hx ? [shape.hx * 2, shape.hy * 2, shape.hz * 2] : shape?.h && shape?.r ? [shape.r * 2, shape.h, shape.r * 2] : shape?.r ? [shape.r * 2, shape.r * 2, shape.r * 2] : undefined;
    // stools (and anything with feet at the mesh origin) pass shape.h; default box centre is mid-height
    const center = shape?.center ?? (shape?.h ? [0, shape.hy ?? shape.h / 2, 0] : undefined);
    return this.add(mesh, { mass, grab: grabbable, standable, id, tip, size, center });
  }
  /** create a body of a defined kind at `position` (a Vector3-like), optionally popped with `impulse` (m/s); the mesh is added to `parent` */
  spawn(kind, position, impulse = null, parent = null) {
    const k = this.kinds?.[kind]; if (!k) throw new Error('unknown kind ' + kind);
    const mesh = k.make(); mesh.position.copy(position); (parent ?? this.spawnParent)?.add(mesh); mesh.updateMatrixWorld(true);
    const b = this.registerBody({ mesh, mass: k.mass, grabbable: k.grabbable, standable: k.standable, tip: k.tip, shape: k.shape, id: k.persistId ? `${kind}:${++this._n}` : undefined });
    this.wake(b); if (impulse) this.impulse(b, impulse); // impulse is Δp (kg·m/s); Yardhand passes velocity * mass
    // over the total cap: the oldest sleeping body of the same kind that nobody holds goes
    b.opts.kind = kind;
    const count = this.bodies.filter((body) => !body.opts.persist && !body.opts.fixture).length;
    if (count > this.maxTotal) { const old = this.bodies.find((o) => o !== b && !o.opts.persist && o.sleeping && o.opts.kind); if (old) { old.object.parent?.remove(old.object); this.remove(old); } }
    return b;
  }
  impulse(b, v) { b = b?.assembly ?? b; if (!b || b.held || b.anchored) return; this.wake(b); this.wakeAbove(b); b.vel.addScaledVector(v, 1 / Math.max(0.2, b.mass)).clampLength(0, MAX_V); }
  counts() { const a = this.active; return { total: this.bodies.length, awake: a, sleeping: this.bodies.length - a }; }
  update(dt) { this.step(dt); }
  get colliders() {
    return this.obstacles().map(({ x, z, r, top, bottom, id }) => ({ x, z, r, top, bottom, id }));
  }

  // ---------------------------------------------------------------- simulation
  wake(b) { b = b.assembly ?? b; if (b.anchored) return; if (b.state === 'sleep') { b.state = 'awake'; b.still = 0; b.wokeAt = this.t; this.enforceCap(b); } b.moved = true; }
  /** wake whatever rests on b (it is about to move) */
  wakeAbove(b, depth = 0) {
    if (depth >= this.bodies.length) return;
    for (const o of this.bodies) {
      if (o === b || o.assembly || o.packed || o.realm !== b.realm || !o.sleeping || o.anchored) continue;
      if (o.support !== b && (Math.abs(o.bottom - b.top) >= 0.08 || !overlapXZ(o, b))) continue;
      this.wake(o);
      this.wakeAbove(o, depth + 1);
    }
  }
  enforceCap(keep) {
    while (this.active >= this.maxActive) {
      let o = null;
      for (const b of this.bodies) if (b !== keep && this.inRealm(b) && (b.state === 'awake' || b.state === 'tip') && (!o || b.wokeAt < o.wokeAt)) o = b;
      if (!o) break; this.settle(o);
    }
  }
  /** stop a body right now: finish a topple, drop it onto whatever is under it, sleep */
  settle(b) {
    if (b.state === 'tip') this.finishTip(b);
    const s = this.supportUnder(b); if (s !== null) b.center.y = s + b.ext.y;
    b.vel.set(0, 0, 0); b.state = 'sleep'; b.syncToObject(); this.emit('sleep', b);
  }
  startTip(b, dir) {
    if (b.anchored) return;
    this.wakeAbove(b); if (b.state === 'sleep') { b.state = 'awake'; b.wokeAt = this.t; this.enforceCap(b); }
    const w = Math.abs(dir.x) * b.ext.x + Math.abs(dir.z) * b.ext.z;
    const pivot = new THREE.Vector3(b.center.x + dir.x * w, b.bottom, b.center.z + dir.z * w);
    const axis = new THREE.Vector3(dir.z, 0, -dir.x).normalize(); // right-hand: rotating about it tips toward dir
    b.tipS = { pivot, axis, a: 0, w: 0.6, q0: b.object.quaternion.clone(), c0: b.center.clone() };
    b.state = 'tip'; b.moved = true; this.emit('tip', b, { dir: dir.clone() });
  }
  stepTip(b, dt) {
    const s = b.tipS; s.w += dt * 11; s.a = Math.min(Math.PI / 2, s.a + s.w * dt);
    _q.setFromAxisAngle(s.axis, s.a);
    b.object.quaternion.copy(s.q0).premultiply(_q);
    b.center.copy(s.c0).sub(s.pivot).applyQuaternion(_q).add(s.pivot);
    if (s.a >= Math.PI / 2 - 1e-4) this.finishTip(b, s.w);
    else { b.updateExt(); b.syncToObject(); }
  }
  finishTip(b, w = 4) {
    const s = b.tipS; if (!s) return;
    _q.setFromAxisAngle(s.axis, Math.PI / 2); b.object.quaternion.copy(s.q0).premultiply(_q);
    b.center.copy(s.c0).sub(s.pivot).applyQuaternion(_q).add(s.pivot);
    b.tipS = null; b.state = 'awake'; b.updateExt(); b.syncToObject(); b.vel.set(0, -1, 0); b.still = 0;
    this.emit('impact', b, { speed: Math.min(8, w * b.ext.y) });
  }
  /** floor under (x, z) for the bodies' own physics: the world's grounds plus the tops of other (standable) bodies */
  /** the world's standable solids (the car, the altar, standing stones, the log...): static obstacles that carry a `top`. Cached per obstacle count. */
  solids() {
    const all = this.collision.obstacles;
    if (this._solidsN !== all.length) { this._solidsN = all.length; this._solids = all.filter((o) => o.top !== undefined); }
    return this._solids;
  }
  /** a floor for props only (a table top, a forge bed): fn(x, z, maxY) -> y or null; the player never stands on these */
  addSurface(fn) { (this.surfaceFns ||= []).push(fn); return fn; }
  _groundAt(x, z, nearY, step) {
    let g = this.collision.groundAt(x, z, nearY, step);
    const maxY = nearY + step;
    const geometric = this.collision.geometryFloor(x, z, g ?? nearY - 50, maxY);
    if (geometric !== null && (g === null || geometric > g)) g = geometric;
    const s = this.surfaceY(x, z, maxY);
    if (this.surfaceFns) for (const f of this.surfaceFns) { const y = f(x, z, nearY + step); if (y !== null && y !== undefined && y <= nearY + step && (g === null || y > g)) g = y; }
    // the tops of the world's solids (a car roof, an altar, a stone): props rest on them (the plain floor lookup does not offer them)
    const S = this.solids();
    for (let i = 0; i < S.length; i++) { const o = S[i]; if (o.off || o.top > maxY || (g !== null && o.top <= g)) continue; if (Math.hypot(x - o.x, z - o.z) < (o.standR ?? o.r)) g = o.top; }
    if (s !== null && (g === null || s > g)) return s;
    this.surfaceBody = null;
    return g;
  }
  /** a body that is below a solid's top is against its side: slide out along the circle and bounce a little (a car, an altar, a stone) */
  bumpSolids(b, prevBottom) {
    const S = this.solids(), c = b.center, rb = (b.ext.x + b.ext.z) * 0.5;
    for (let i = 0; i < S.length; i++) {
      const o = S[i]; if (o.off || b.bottom >= o.top - 0.1 || prevBottom >= o.top - 0.05 || (o.bottom !== undefined && b.top <= o.bottom)) continue;
      const dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz), reach = o.r + rb;
      if (d >= reach || d < 1e-5) continue;
      const nx = dx / d, nz = dz / d; c.x = o.x + nx * reach; c.z = o.z + nz * reach;
      const vn = b.vel.x * nx + b.vel.z * nz;
      if (vn < 0) { b.vel.x -= (1 + 0.35) * vn * nx; b.vel.z -= (1 + 0.35) * vn * nz; if (-vn > 2.2) this.emit('impact', b, { speed: -vn, surface: 'stone' }); }
    }
  }
  /** the support height under a body (terrain and other bodies), sampled at its centre and four inset corners */
  supportUnder(b, out = null, reach = 0.35, exclude = b) {
    if (b.parts) {
      // Sample supported faces from each piece. Empty gaps in the compound
      // bounds never become invisible legs or a standable platform.
      b.syncToObject();
      let highest = null;
      const sample = new THREE.Vector3();
      for (const { body } of b.parts) {
        const support = this.supportUnder(body, sample, reach, b);
        if (support === null) continue;
        const equivalent = support + b.bottom - body.bottom;
        if (highest === null || equivalent > highest) {
          highest = equivalent;
          if (out) { out.copy(sample); out.body = sample.body; out.centre = equivalent; }
        }
      }
      return highest;
    }
    this._exclude = exclude; const nearY = b.bottom, ex = b.ext.x * 0.7, ez = b.ext.z * 0.7, c = b.center;
    let best = null, centre = null;
    for (let i = 0; i < 5; i++) {
      const x = c.x + (i === 0 ? 0 : (i & 1 ? ex : -ex)), z = c.z + (i === 0 ? 0 : (i & 2 ? ez : -ez));
      const y = this._groundAt(x, z, nearY, reach);
      if (i === 0) { centre = y; if (out) out.body = this.surfaceBody; }
      if (y !== null && (best === null || y > best)) { best = y; if (out) out.set(x, y, z); }
    }
    this._exclude = null;
    if (out) out.centre = centre;
    return best;
  }
  computeHold(b, side = this.holding === b ? 'right' : 'left') {
    const cam = this.camera, P = this.player; if (!cam) return;
    const H = b.opts.hold; // tools (src/fun/physics/tools.js): { dist, drop, side, q (a pose in your view's yaw frame), pitch (how much it tips with your view) }
    const a = b.adjust;
    const sign = side === 'left' ? -1 : 1;
    cam.getWorldDirection(_v);
    const d = H?.dist ?? 0.85 + Math.min(1.5, Math.max(b.ext.x, b.ext.z)) + 0.2;
    this.holdTarget.copy(cam.position).addScaledVector(_v, Math.max(0.35, d + (a?.z ?? 0)));
    this.holdTarget.y += (a?.y ?? 0) - (H?.drop ?? 0.38);
    _v2.set(-_v.z, 0, _v.x).normalize();
    const lateral = H?.side ?? (side === 'left' || this.offhand ? Math.min(0.82, 0.26 + b.ext.x * 0.5) : 0);
    this.holdTarget.addScaledVector(_v2, (this.braced(b) ? 0 : sign * lateral) + (a?.x ?? 0));
    if (P) { this.holdTarget.y = Math.max(this.holdTarget.y, P.position.y + b.ext.y + 0.02); }
    if (H?.q && P) { // a held tool keeps its pose in your hand: your yaw, some of your pitch
      _q.setFromEuler(_eu.set(-(P.pitch ?? 0) * (H.pitch ?? 0), P.yaw, 0, 'YXZ'));
      b.object.quaternion.copy(_q).multiply(H.q);
      if (side === 'right') b.opts.offAim?.(b, this.holdTarget, b.object.quaternion);
      b.updateExt(); return;
    }
    // turn with you
    if (P) { _q.setFromAxisAngle(_v2.set(0, 1, 0), P.yaw - b.holdYaw); b.object.quaternion.copy(b.holdQ).premultiply(_q); b.updateExt(); }
  }
  stepHeld(b, dt, snap = false) {
    if (b.pinned && !snap && b.center.distanceTo(this.camera.position) <= 2.45) {
      b.vel.set(0, 0, 0);
      return;
    }
    if (b.pinned) this.resetHold(b);
    oldHold.copy(b.center); oldHoldQ.copy(b.object.quaternion);
    this._stepTurns(b, dt); this.computeHold(b);
    if (!snap) this.doinking?.heldPose(b, dt);
    _v.copy(this.holdTarget).sub(b.center); const k = snap ? 1 : Math.min(1, dt * 16);
    const nx = b.center.x + _v.x * k, nz = b.center.z + _v.z * k; let ny = b.center.y + _v.y * k;
    // keep it out of the rock: the cave floor only exists where the walls are a body width away
    this._exclude = b;
    // During precise alignment, let two workpieces approach side by side.
    const gHere = b.adjust
      ? this.collision.groundAt(nx, nz, ny - b.ext.y + 0.3, 0.6)
      : this._groundAt(nx, nz, ny - b.ext.y + 0.3, 0.6);
    this._exclude = null;
    if (gHere !== null) {
      const r = b.parts || b.adjust ? this.resolveBody(b, nx, nz, ny) : { x: nx, z: nz };
      b.center.x = r.x; b.center.z = r.z; ny = Math.max(ny, gHere + b.ext.y);
    }
    else if (snap && this.player) { b.center.x = this.player.position.x; b.center.z = this.player.position.z; }
    b.center.y = ny;
    if (snap) b.vel.set(0, 0, 0);
    else if (dt > 0) b.vel.copy(b.center).sub(oldHold).divideScalar(dt).clampLength(0, MAX_V);
    b.syncToObject();
    if (!snap) this.doinking?.heldContact(b, oldHold, oldHoldQ, dt);
  }
  /**
   * the off hand: low on the left of the view (opts.offHold: { dist, drop, side (to your left), q, pitch }, else the
   * main hold mirrored). opts.offAim(body, targetCenter, q) may move the target and the pose (the tongs lay the steel on
   * the anvil's face, or in the coals, when you look there). It eases to the target.
   */
  stepOff(b, dt, snap = false) {
    if (!b.opts.offHold && !b.opts.offAim) return this.stepHeld(b, dt, snap);
    const cam = this.camera, P = this.player; if (!cam) return;
    const H = b.opts.offHold ?? b.opts.hold ?? {};
    cam.getWorldDirection(_v); const T = this.offTarget, d = H.dist ?? 0.6;
    T.copy(cam.position).addScaledVector(_v, d); T.y -= H.drop ?? 0.34;
    _v2.set(-_v.z, 0, _v.x).normalize(); T.addScaledVector(_v2, -(H.side ?? 0.2));
    if (P) T.y = Math.max(T.y, P.position.y + b.ext.y + 0.02);
    _q.setFromEuler(_eu.set((P?.pitch ?? 0) * (H.pitch ?? 0.5), P?.yaw ?? 0, 0, 'YXZ')); // (it tips down as you look down, so it stays low in view)
    this.offQ.copy(_q); if (H.q) this.offQ.multiply(H.q);
    b.opts.offAim?.(b, T, this.offQ);
    const k = snap ? 1 : Math.min(1, dt * 14);
    b.object.quaternion.slerp(this.offQ, k); b.updateExt();
    oldHold.copy(b.center); b.center.lerp(T, k);
    if (snap) b.vel.set(0, 0, 0);
    else if (dt > 0) b.vel.copy(b.center).sub(oldHold).divideScalar(dt).clampLength(0, MAX_V);
    b.syncToObject();
  }
  resolveBody(b, x, z, y, bottom = y - b.ext.y) {
    const geometry = this.collision.geometry;
    if (!b.parts) return geometry.resolve(x, z, Math.min(b.ext.x, b.ext.z), bottom + 0.06, y + b.ext.y);
    const posed = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const origin = new THREE.Vector3(x, y, z).sub(b.offset.clone().applyQuaternion(b.object.quaternion));
    const previous = b.object.quaternion.clone();
    for (const part of b.parts) {
      const body = part.body;
      posed.copy(part.offset).applyQuaternion(previous).add(origin);
      const ext = new THREE.Vector3();
      q.copy(previous).multiply(part.q);
      const e = new THREE.Matrix4().makeRotationFromQuaternion(q).elements, h = body.half;
      ext.set(Math.abs(e[0]) * h.x + Math.abs(e[4]) * h.y + Math.abs(e[8]) * h.z,
        Math.abs(e[1]) * h.x + Math.abs(e[5]) * h.y + Math.abs(e[9]) * h.z,
        Math.abs(e[2]) * h.x + Math.abs(e[6]) * h.y + Math.abs(e[10]) * h.z);
      const r = geometry.resolve(posed.x, posed.z, Math.min(ext.x, ext.z), posed.y - ext.y + 0.06, posed.y + ext.y);
      origin.x += r.x - posed.x; origin.z += r.z - posed.z;
    }
    origin.add(b.offset.clone().applyQuaternion(previous));
    return origin;
  }
  stepBody(b, dt) {
    const v = b.vel, c = b.center;
    v.y -= G * dt;
    const spec = profile(b);
    oldFlight.copy(c);
    const ox = c.x, oz = c.z, prevBottom = b.bottom; // (a body that was above a solid's top a moment ago is landing on it, not hitting its side)
    c.x += v.x * dt; c.z += v.z * dt; c.y += v.y * dt;
    if (spec || b.throwGrace !== undefined) this.doinking?.fly(b, oldFlight);
    this.bumpSolids(b, prevBottom);
    const r = this.resolveBody(b, c.x, c.z, c.y, Math.max(b.bottom, prevBottom));
    if (r.x !== c.x) v.x *= -0.3;
    if (r.z !== c.z) v.z *= -0.3;
    c.x = r.x; c.z = r.z;
    // the rock: no floor where the body now is = a wall (or the edge of the world): back out, bounce
    this._exclude = b; const gc = this._groundAt(c.x, c.z, c.y + 0.3, 50); this._exclude = null;
    if (gc === null && this._groundAt(ox, oz, Infinity, 0) !== null) { c.x = ox; c.z = oz; v.x *= -0.35; v.z *= -0.35; }
    // floor / stack
    const hit = _inv; const s = this.supportUnder(b, hit, 0.035 + Math.max(0, prevBottom - b.bottom));
    if (s !== null && b.bottom <= s + 1e-3) {
      const vy = -v.y; c.y = s + b.ext.y;
      if (vy > 2.2) { v.y = vy * restitution(b); this.emit('impact', b, { speed: vy }); } else v.y = 0;
      b.grounded = true; b.support = hit.body;
      const roll = b.opts.roll;
      const speed = Math.hypot(v.x, v.z);
      rollingAxis.set(v.z, 0, -v.x).normalize();
      let rolls = roll === 'round' && speed > 0.15;
      if (roll === 'drum' && speed > 0.15) {
        _v.set(0, 1, 0).applyQuaternion(b.object.quaternion);
        const alignment = rollingAxis.dot(_v);
        rolls = Math.abs(_v.y) < 0.36 && Math.abs(alignment) > 0.28;
        if (rolls) rollingAxis.copy(_v).multiplyScalar(Math.sign(alignment));
      }
      if (rolls) {
        const radius = Math.max(0.08, Math.min(b.half.x, b.half.z));
        b.object.quaternion.premultiply(rollingQ.setFromAxisAngle(rollingAxis, speed * dt / radius));
        b.updateExt();
        c.y = s + b.ext.y;
      }
      const f = Math.exp(-dt * (rolls ? 1.25 : spec?.friction ?? 7)); v.x *= f; v.z *= f;
      // hanging off the thing under it: slide off the high side
      if (hit.centre === null || hit.centre < s - 0.08) { _v.set(c.x - hit.x, 0, c.z - hit.z); if (_v.lengthSq() > 1e-6) { _v.normalize(); v.x += _v.x * 6 * dt; v.z += _v.z * 6 * dt; } b.still = 0; }
    } else { b.grounded = false; b.support = null; }
    const recovery = b.recovery ?? b.home;
    if (c.y < Math.min(-90, recovery.p.y - 60)) {
      b.object.position.copy(recovery.p); b.object.quaternion.copy(recovery.q);
      b.syncFromObject(); v.set(0, 0, 0); this.emit('lost', b);
    }
    b.syncToObject();
    // sleep
    if (b.grounded && v.lengthSq() < SLEEP_V * SLEEP_V) { b.still += dt; if (b.still > SLEEP_T) { b.state = 'sleep'; v.set(0, 0, 0); this.emit('sleep', b); } } else b.still = 0;
  }
  /** side-by-side bodies push apart (only pairs involving an awake / held body) */
  separate() {
    const B = this._pairBodies ??= [];
    B.length = 0;
    for (const b of this.bodies) if (this.inRealm(b) && !b.assembly && !b.opts.fixture) B.push(b);
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const a = B[i], b = B[j]; if (a.sleeping && b.sleeping) continue;
      if (a.state === 'tip' || b.state === 'tip') continue;
      if (this.doinking?.striking(a) || this.doinking?.striking(b)) continue;
      if ((a.held && (a.opts.hold?.passive || a.opts.place)) || (b.held && (b.opts.hold?.passive || b.opts.place))) continue; // a tool in the hand does not shove what it is about to work on
      const oy = Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom); if (oy < 0.04) continue; // stacked or apart vertically
      const dx = b.center.x - a.center.x, dz = b.center.z - a.center.z;
      const px = a.ext.x + b.ext.x - Math.abs(dx), pz = a.ext.z + b.ext.z - Math.abs(dz);
      if (px <= 0 || pz <= 0) continue;
      // tiny vertical overlap: one is resting on the other's edge - lift instead of shoving sideways
      if (oy < 0.12) continue;
      if (!contactPoint(a, a.center, a.object.quaternion, b, contact)) continue;
      const fixedA = a.anchored || a.held, fixedB = b.anchored || b.held;
      if (fixedA && fixedB) continue;
      const invA = fixedA ? 0 : 1 / a.mass, invB = fixedB ? 0 : 1 / b.mass;
      const wa = invA / (invA + invB), wb = 1 - wa;
      const relV = (px < pz ? (b.vel.x - a.vel.x) * Math.sign(dx || 1) : (b.vel.z - a.vel.z) * Math.sign(dz || 1));
      if (px < pz) { const s = Math.sign(dx || 1) * px; a.center.x -= s * wa; b.center.x += s * wb; }
      else { const s = Math.sign(dz || 1) * pz; a.center.z -= s * wa; b.center.z += s * wb; }
      const hitV = -relV; // closing speed
      const mover = a.held || (!a.sleeping && a.vel.lengthSq() > b.vel.lengthSq()) ? a : b, other = mover === a ? b : a;
      if (hitV > 3 && !other.held && !other.anchored) { _v2.set(other.center.x - mover.center.x, 0, other.center.z - mover.center.z); this.shove(other, _v2, hitV * 0.6 * mover.mass); this.emit('impact', other, { speed: hitV, source: mover, energy: 0.5 * mover.mass * hitV * hitV }); }
      else if (other.sleeping && hitV > 0.2) this.wake(other);
      if (!a.held) { a.syncToObject(); if (!a.sleeping) this.wakeAbove(a); } if (!b.held) { b.syncToObject(); if (!b.sleeping) this.wakeAbove(b); }
    }
  }
  /** Keep loose-object kicks and pushes clear of the stack and mantle paths. */
  playerContact(dt) {
    const P = this.player;
    if (!P?.enabled || P.grounded === false || P.ctl?.mantle) return;
    const p = P.position, speed = Math.hypot(P.vel.x, P.vel.z);
    if (speed < 0.4) return;
    for (const b of this.bodies) {
      if (!this.inRealm(b) || b.assembly || b.anchored || b.held || b.state === 'tip' || b.opts.fixture) continue;
      const rise = b.top - p.y;
      if (b.bottom > p.y + 1.6 || rise < 0.05 || this.t - (b.kickT ?? -9) < 0.4) continue;
      const dx = Math.max(-b.ext.x, Math.min(b.ext.x, p.x - b.center.x)) + b.center.x - p.x;
      const dz = Math.max(-b.ext.z, Math.min(b.ext.z, p.z - b.center.z)) + b.center.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > P.radius + 0.12 || d < 1e-5) continue;
      const nx = dx / d, nz = dz / d, into = P.vel.x * nx + P.vel.z * nz;
      if (into < 0.3 || this.bodies.some(o => o !== b && this.inRealm(o) && !o.held && !o.opts.fixture &&
        overlapXZ(o, b) && (Math.abs(o.bottom - b.top) < 0.08 || Math.abs(o.top - b.bottom) < 0.08))) continue;
      const small = rise < 0.32;
      const facing = -Math.sin(P.yaw) * nx - Math.cos(P.yaw) * nz;
      if (!small && rise <= STEP_OVER + 0.02) continue;
      if (!small && speed <= 5 && P.ctl && rise <= MOVE.reachGround && facing >= MOVE.mantleCone) continue;
      if (small || speed > 5) {
        b.kickT = this.t;
        this.shove(b, _v2.set(nx, 0, nz), into * 1.2);
        if (small && b.state !== 'tip') b.vel.y += 1.2;
      } else {
        this.wakeAbove(b);
        this.wake(b);
        const push = into * Math.min(1, 1.4 / b.mass);
        b.vel.x = nx * push; b.vel.z = nz * push;
      }
      this.emit('effort', b, { amount: small ? 0.15 : 0.45 * into * dt });
    }
  }
  obstacles() {
    const out = this._obs; out.length = 0;
    for (const b of this.bodies) {
      if (!this.inRealm(b) || b.parts || b.assembly?.held || b.assembly?.state === 'tip' || b.held || b.state === 'tip') continue;
      const o = b.collider ??= { id: b.id ?? b.object.name, body: b, surface: (x, z) => b.surface(x, z) };
      o.x = b.center.x; o.z = b.center.z; o.hx = b.ext.x; o.hz = b.ext.z;
      o.r = Math.max(o.hx, o.hz); o.top = b.top; o.bottom = b.bottom; o.yaw = b.object.rotation.y;
      o.mover = o;
      if (o.hx >= 0.035 && o.hz >= 0.035) out.push(o);
    }
    return out;
  }
  /** one frame. Cheap when everything sleeps (only the held body moves). */
  step(dt) {
    if (!this.enabled) return;
    dt = Math.min(dt, 1 / 20); this.t += dt;
    if (this.holding) this.stepHeld(this.holding, dt);
    if (this.offhand && this.offhand !== this.holding) this.stepOff(this.offhand, dt);
    this.playerContact(dt);
    let any = !!this.holding || !!this.offhand;
    for (const b of this.bodies) {
      if (!this.inRealm(b) || b.assembly) continue;
      b.opts.tick?.(b, dt);
      if (b.opts.fixture) { this.doinking?.fixtureStep(b, dt); continue; }
      if (b.state === 'tip') { this.stepTip(b, dt); any = true; }
      else if (b.state === 'awake') { this.stepBody(b, dt); any = true; }
    }
    if (any) this.separate();
  }
}

function overlapXZ(a, b, m = 0) { return Math.abs(a.center.x - b.center.x) < a.ext.x + b.ext.x + m && Math.abs(a.center.z - b.center.z) < a.ext.z + b.ext.z + m; }

/** convenience: `makeGrabbable(world, mesh, opts)` = world.add(mesh, opts) */
export function makeGrabbable(world, object, opts) { return world.add(object, opts); }
