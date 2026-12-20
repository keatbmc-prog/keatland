// First-person walker: pointer-lock mouse look, WASD/arrows, Shift to run, smooth acceleration,
// head bob, gravity, stepping, and collision against the CollisionWorld. Touch input (joystick +
// drag-to-look) comes from src/player/touch.js.
// FUN:move: jump, crouch, crawl, mantle and squeeze are delegated to src/fun/move/controller.js
// (`this.ctl`); `state`, `onStateChange(to, from)`, `onLand(impactSpeed)` and `onTeleport()` are the hooks.
import * as THREE from 'three';
import { STEP_OVER } from './collision.js';
import { MoveController, MOVE, CAPSULE } from '../fun/move/controller.js';

const FW = new THREE.Vector3(), RT = new THREE.Vector3(), WISH = new THREE.Vector3(), DIR = new THREE.Vector3();

export class Player {
  constructor(camera, collision, dom) {
    this.camera = camera; this.collision = collision; this.dom = dom;
    this.position = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.vy = 0;
    this.yaw = 0; this.pitch = 0; this.eye = CAPSULE.walk.eye; this.radius = CAPSULE.walk.r;
    this.keys = new Set(); this.enabled = false; this.locked = false;
    this.recoil = new THREE.Vector3(); this.lastGlance = -1;
    this.bob = 0; this.grounded = true; this.shake = 0; this.impactShake = 0; this.lookSmooth = new THREE.Vector2();
    this.onInteract = null;
    this.onStateChange = null; this.onLand = null; this.onTeleport = null; // FUN:move + FUN:core hooks
    this.support = null;
    this.safeFloor = new THREE.Vector3(); this.hasSafeFloor = false;
    this.ctl = new MoveController(this);
    addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'KeyE' && !e.repeat && this.enabled) this.onInteract?.();
      if (e.code === 'Space' && this.enabled) { this.ctl.jump(); if (this.locked) e.preventDefault(); } // (held: jumps again on landing)
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    document.addEventListener('mousemove', (e) => { if (!this.locked || !this.enabled) return; this.lookSmooth.x += e.movementX; this.lookSmooth.y += e.movementY; });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === dom; });
    // touch input is written here by TouchControls (src/player/touch.js): analog move + run flag, jump / crouch / prone button presses
    this.noRun = false; this.speedCap = 0; // (the cemetery sets these: people are sleeping)
    this.touch = { mv: new THREE.Vector2(), run: false, jump: false, crouch: false, prone: false };
  }

  get state() { return this.ctl.state; }
  get height() { return this.ctl.height; }
  jump() { this.ctl.jump(); }

  teleport(p, yaw = this.yaw, pitch = 0, { grounded = false } = {}) {
    this.position.copy(p);
    const g = grounded ? p.y : this.collision.groundAt(p.x, p.z, p.y + 2, 4);
    this.hasSafeFloor = g !== null;
    if (g !== null) {
      this.position.y = g;
      this.safeFloor.copy(this.position);
    }
    this.impactShake = 0;
    this.yaw = yaw; this.pitch = pitch; this.recoil.set(0, 0, 0); this.vel.set(0, 0, 0); this.vy = 0; this.grounded = true;
    this.support = null;
    this.ctl.reset();
    this.applyCamera(0);
    this.onTeleport?.(); // FUN:core: once, after the pose is final
  }

  update(dt) {
    if (!this.enabled) return;
    this.collision.refresh();
    // mouse look (lightly smoothed)
    const take = Math.min(1, dt * 30);
    const dx = this.lookSmooth.x * take, dy = this.lookSmooth.y * take;
    this.lookSmooth.x -= dx; this.lookSmooth.y -= dy;
    this.yaw -= dx * 0.0022; this.pitch -= dy * 0.0022;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.45, 1.45);
    const M = this.ctl;
    this.followSupport();
    M.input(dt);
    if (M.mantle) { M.stepMantle(dt); this.applyCamera(dt); return; }
    // wish direction
    const k = this.keys;
    let f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    let s = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    f -= this.touch.mv.y; s += this.touch.mv.x;
    const run = k.has('ShiftLeft') || k.has('ShiftRight') || this.touch.run;
    const scale = M.speedScale();
    let speed = (run && !this.noRun && scale > 0.9 ? 7.2 : 3.8) * scale;
    if (this.speedCap > 0) speed = Math.min(speed, this.speedCap); // the cemetery: a calm walk, never a run
    if (M.squeeze > 0.3) speed = Math.min(speed, MOVE.squeezeSpeed);
    FW.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).multiplyScalar(f);
    RT.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(s);
    const wish = WISH.copy(FW).add(RT);
    if (wish.lengthSq() > 1) wish.normalize();
    DIR.copy(wish);
    wish.multiplyScalar(speed);
    const accel = (wish.lengthSq() > 0 ? 9 : 7) * (this.grounded ? 1 : MOVE.airControl);
    this.vel.x += (wish.x - this.vel.x) * Math.min(1, dt * accel);
    this.vel.z += (wish.z - this.vel.z) * Math.min(1, dt * accel);
    M.tryJump(dt);
    const p = this.position, x0 = p.x, z0 = p.z;
    const dxWanted = this.vel.x * dt, dzWanted = this.vel.z * dt;
    this.move(dt);
    const stopped = FW.set(p.x - x0 - dxWanted, 0, p.z - z0 - dzWanted);
    const speedLost = stopped.length() / Math.max(dt, .001);
    if (speedLost > 3.8 && wish.length() > 4.6 && performance.now() - this.lastGlance > 470) {
      this.lastGlance = performance.now();
      const force = Math.min(.85, (speedLost - 3.2) / 6);
      this.jolt(stopped.normalize(), force);
      this.onGlance?.(force);
    }
    M.afterMove(dt, DIR, Math.hypot(wish.x, wish.z) * dt, Math.max(0, (p.x - x0) * DIR.x + (p.z - z0) * DIR.z) / (DIR.length() || 1));
    this.rememberSupport();
    this.applyCamera(dt);
  }

  rememberSupport() {
    const p = this.position;
    const s = this.grounded ? this.collision.getSurfaceUnder(p.x, p.z, p.y, 0.04, this.ctl.body()) : null;
    const m = s?.mover;
    if (s?.kind === 'ground' && Math.abs(s.y - p.y) < 0.03) {
      this.safeFloor.copy(p);
      this.hasSafeFloor = true;
    }
    this.support = m && Math.abs(s.y - p.y) < 0.05 ? { mover: m, x: m.x, z: m.z, y: m.top, yaw: m.yaw ?? 0 } : null;
  }

  followSupport() {
    const s = this.support;
    this.support = null;
    if (!this.grounded || !s || !this.collision.hasMover(s.mover)) return;
    const m = s.mover, p = this.position;
    const turn = (m.yaw ?? 0) - s.yaw;
    const sin = Math.sin(turn), cos = Math.cos(turn), dx = p.x - s.x, dz = p.z - s.z;
    const x = m.x + dx * cos + dz * sin, z = m.z - dx * sin + dz * cos;
    const y = p.y + m.top - s.y;
    if (Math.hypot(x - p.x, y - p.y, z - p.z) > 1.25) return; // portal, reset, or a sudden dislodge
    const ground = this.collision.getSurfaceUnder(x, z, y, 0.25, this.ctl.body());
    if (ground.mover !== m) return;
    const r = this.collision.resolve(x, z, this.radius, ground.y, CAPSULE.crawl.h);
    if (Math.hypot(r.x - x, r.z - z) > 0.04 || this.collision.clearanceAbove(x, ground.y, z, CAPSULE.crawl.h) < CAPSULE.crawl.h) return;
    p.set(x, ground.y, z);
    m.onRide?.();
  }

  tryMove(nx, nz) {
    const p = this.position, body = this.ctl.body();
    const r = this.collision.resolve(nx, nz, this.radius, p.y, this.ctl.height);
    const g = this.collision.groundAt(r.x, r.z, p.y, 0.8, body, this.vy > 0 ? 0 : STEP_OVER);
    // also probe the body edge so we don't stand half over the void
    if (g === null) return false;
    // room for a crawl at least. (Standing on a bit of rubble under a low roof, the floor beside you can be the lower one: what counts
    // when you step down is the room down there; and you can always move to a spot that is no tighter than the one you are in - anywhere you
    // were able to squeeze or hop into, you can crawl back out of.)
    const room = this.collision.clearanceAbove(r.x, Math.max(g, p.y), r.z, CAPSULE.crawl.h + 0.05);
    if (room < CAPSULE.crawl.h) {
      const down = g < p.y - 0.05 ? this.collision.clearanceAbove(r.x, g, r.z, CAPSULE.crawl.h + 0.05) : 0;
      if (down < CAPSULE.crawl.h && room < this.collision.clearanceAbove(p.x, p.y, p.z, CAPSULE.crawl.h + 0.05) - 0.02) return false;
    }
    p.x = r.x; p.z = r.z;
    if (g > p.y - 0.01) { p.y = g; if (this.vy <= 0) { this.vy = 0; this.grounded = true; } } // step up / level / land
    else if (this.vy <= 0) this.grounded = p.y - g < 0.05;
    return true;
  }

  move(dt) {
    const p = this.position;
    const nx = p.x + this.vel.x * dt, nz = p.z + this.vel.z * dt;
    if (!this.tryMove(nx, nz)) { if (!this.tryMove(nx, p.z)) this.vel.x = 0; if (!this.tryMove(p.x, nz)) this.vel.z = 0; }
    // vertical: rising (bonking your head on rock), else gravity down to whatever is under you
    if (this.vy > 0) {
      const up = this.vy * dt, room = this.collision.clearanceAbove(p.x, p.y, p.z, this.ctl.height + up + 0.05);
      if (room < this.ctl.height + up) { p.y += Math.max(0, room - this.ctl.height); this.vy = 0; } else p.y += up;
      this.vy -= MOVE.gravity * dt; this.grounded = false;
      return;
    }
    const g = this.collision.groundAt(p.x, p.z, p.y, 0.8, this.ctl.body(), STEP_OVER);
    if (g !== null && p.y > g + 0.001) {
      this.vy -= MOVE.gravity * dt; p.y = Math.max(g, p.y + this.vy * dt); this.grounded = false;
      if (p.y === g) {
        if (this.vy < -4) { this.shake = Math.max(this.shake, Math.min(0.35, -this.vy * 0.03)); this.onLand?.(-this.vy); }
        this.vy = 0; this.grounded = true;
      }
    } else if (g !== null) { p.y = Math.max(p.y, g); this.vy = 0; this.grounded = true; }
    else if (this.hasSafeFloor && p.y < this.safeFloor.y - 5) {
      // A removed support can leave no ground under the player at all.
      p.copy(this.safeFloor);
      this.vel.set(0, 0, 0); this.vy = 0; this.grounded = true;
      this.ctl.reset();
    } else { this.vy -= MOVE.gravity * dt; p.y += this.vy * dt; this.grounded = false; }
  }

  jolt(direction, force) {
    this.recoil.addScaledVector(direction, Math.min(1.5, force));
    this.recoil.clampLength(0, 1.5);
    this.vel.addScaledVector(direction, Math.min(1.2, force) * .8);
    this.vel.y = 0;
  }

  applyCamera(dt) {
    const sp = Math.hypot(this.vel.x, this.vel.z) * (this.grounded ? 1 : 0.2);
    this.bob += dt * sp * 1.9;
    const bobY = Math.sin(this.bob * 2) * 0.045 * Math.min(1, sp / 4);
    const bobX = Math.cos(this.bob) * 0.03 * Math.min(1, sp / 4);
    this.shake = Math.max(0, this.shake - dt * 1.5);
    const sh = this.shake * this.shake;
    const cam = this.camera;
    cam.position.set(this.position.x, this.position.y + this.eye + bobY, this.position.z);
    cam.position.x += Math.cos(this.yaw) * bobX + (Math.random() - 0.5) * sh * 0.25;
    cam.position.y += (Math.random() - 0.5) * sh * 0.2;
    // Environmental impacts translate the view without altering its aim.
    this.impactShake *= Math.exp(-dt * 8);
    cam.position.x += this.impactShake * (Math.random() - .5);
    cam.position.y += this.impactShake * (Math.random() - .5);
    cam.rotation.order = 'YXZ';
    // (squeezing: the head tilts a little, as if turned sideways between the rocks)
    this.recoil.multiplyScalar(Math.exp(-dt * 11));
    const lateral = Math.cos(this.yaw) * this.recoil.x - Math.sin(this.yaw) * this.recoil.z;
    cam.position.addScaledVector(this.recoil, .057);
    cam.rotation.set(this.pitch + (Math.random() - 0.5) * sh * 0.02 + this.recoil.y * .06, this.yaw + lateral * .04, lateral * .062 + Math.sin(this.bob) * 0.004 * Math.min(1, sp / 4) + this.ctl.squeeze * 0.07);
  }
}
