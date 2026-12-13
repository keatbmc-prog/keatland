// FUN:move (mission 01, physical freedom): the movement controller the Player delegates to.
// Permissive and mostly automatic, no new on-screen controls:
//   - jump: Space / phone: the up-arrow button (a hop of about half a person's height, 0.9 m). Short buffer + coyote time; head bonks on rock.
//   - crouch: hold C / phone: the down-arrow button. A tap toggles crouch and stays crouched; holding it ~2 s goes prone (crawl).
//     On the phone a jump or a crouch tap brings you up one level (prone -> crouch -> stand) before it does anything else.
//   - low rock crouches you by itself, lower rock drops you to a crawl; you stand when there is room.
//   - mantle: push (within 45 degrees of where you look) into anything whose top you can reach and you pull
//     yourself up onto it: a rock, a car roof, a ledge of the cave itself. Grounded reach 1.3 m, mid-air 1.9 m.
//   - squeeze: keep pushing into a gap a little too narrow and you turn sideways (thinner) and slip through.
// State, events and tunables live here; collision queries live in src/player/collision.js.
import * as THREE from 'three';

export const CAPSULE = {
  walk: { h: 1.8, eye: 1.7, r: 0.45 }, crouch: { h: 1.2, eye: 1.1, r: 0.42 }, crawl: { h: 0.7, eye: 0.55, r: 0.38 },
  squeeze: { h: 1.8, eye: 1.7, r: 0.28 }, airborne: { h: 1.8, eye: 1.7, r: 0.4 }, mantle: { h: 1.2, eye: 1.1, r: 0.3 },
};
export const MOVE = {
  jumpV: 7.2, hopV: 6.3, /* hop apex = hopV^2 / (2 gravity) = 0.9 m */ gravity: 22, airControl: 0.6, coyote: 0.1, buffer: 0.12,
  crouchSpeed: 0.45, crawlSpeed: 0.3, squeezeSpeed: 1.3,
  reachGround: 1.3, reachAir: 2.45, mantleMin: 0.3, mantleCone: Math.cos(Math.PI / 4),
  pushMantle: 0.14, pushSqueeze: 0.25,
};
const FW = new THREE.Vector3(), DIR = new THREE.Vector3();
const BODY = { r: CAPSULE.walk.r, h: CAPSULE.crawl.h }; // (the reused query body: current radius, lowest height)

export class MoveController {
  constructor(player) {
    this.p = player; this.state = 'walk'; this.height = CAPSULE.walk.h; this.squeeze = 0; this.push = 0;
    this.coyote = 0; this.jumpQ = 0; this.jumpVel = MOVE.jumpV; this.mantle = null; this.mantleWait = 0; this.stance = 0; // phone stance: 0 stand, 1 crouch, 2 prone
    this.trail = []; this.stuck = 0; this.crumbD = 0; this.assist = false; // breadcrumbs of where you walked: the way out of a pocket
  }
  body() { BODY.r = this.p.radius; BODY.h = CAPSULE.crawl.h; return BODY; }
  get wantsCrouch() { return this.p.keys.has('KeyC') || this.stance >= 1; }
  get wantsProne() { return this.stance >= 2; }
  /** desktop Space: the full jump (about 1.2 m) */
  jump(v = MOVE.jumpV) { this.jumpQ = MOVE.buffer; this.jumpVel = v; }
  /** phone jump button: lower one stance level if crouched or prone, else a half-height hop */
  hop() { if (this.stance > 0) this.stance--; else this.jump(MOVE.hopV); }
  /** phone crouch button, tapped: crouch from standing; one level up from crouch or prone */
  crouchTap() { this.stance = this.stance > 0 ? this.stance - 1 : 1; }
  /** phone crouch button, held ~2 s: prone */
  goProne() { this.stance = 2; }

  /** read the phone's buttons (src/player/touch.js writes player.touch.jump / .crouch / .prone) */
  input(dt) {
    const t = this.p.touch;
    if (t.crouch) { this.crouchTap(); t.crouch = false; }
    if (t.prone) { this.goProne(); t.prone = false; }
    if (t.jump) { this.hop(); t.jump = false; }
    this.jumpQ = Math.max(0, this.jumpQ - dt);
  }

  /** speed multiplier for the current body */
  speedScale() {
    const k = THREE.MathUtils.clamp((this.height - CAPSULE.crawl.h) / (CAPSULE.walk.h - CAPSULE.crawl.h), 0, 1);
    return MOVE.crawlSpeed + (1 - MOVE.crawlSpeed) * k * k; // walk 1, crouch ~0.45, crawl 0.3
  }

  /** start a jump if one is asked for and allowed */
  tryJump(dt) {
    const p = this.p, P = p.position;
    this.coyote = p.grounded ? MOVE.coyote : Math.max(0, this.coyote - dt);
    if (this.jumpQ > 0 && this.coyote > 0 && p.collision.clearanceAbove(P.x, P.y, P.z, this.height + 0.4) > this.height + 0.075) {
      p.vy = this.jumpVel; p.grounded = false; this.coyote = 0; this.jumpQ = 0;
    }
  }

  /** after the move: pushing into something -> mantle onto it, else squeeze; then height, radius, state */
  afterMove(dt, wish, want, got) {
    const p = this.p;
    if (this.watchPocket(dt, wish, want, got)) return;
    if (want > 1e-4 && got < want * 0.35) this.push += dt; else this.push = Math.max(0, this.push - dt * 2);
    this.mantleWait = Math.max(0, this.mantleWait - dt);
    if (this.push > MOVE.pushMantle && this.mantleWait === 0 && wish.lengthSq() > 0.25) {
      FW.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); DIR.copy(wish).normalize();
      if (DIR.dot(FW) >= MOVE.mantleCone && this.tryMantle(DIR)) { this.push = 0; this.setState('mantle'); return; }
      this.mantleWait = 0.1; // (a wall stays a wall: look again ten times a second, not every frame)
    }
    this.updateSqueeze(dt);
    this.updateHeight(dt);
    this.updateState();
  }


  /**
   * Never trapped: drop a crumb every ~0.4 m of ground you walk; if you hold the stick for a moment in a cramped spot (rock
   * low over you) and nothing moves, the way you came is walked back (slowly, at a crawl) until there is room again.
   * Anywhere you can get into - squeezed, hopped, mantled, crawled - you can get out of with the stick alone.
   * Returns true while it is moving you (the rest of afterMove is skipped).
   */
  watchPocket(dt, wish, want, got) {
    const p = this.p, P = p.position, C = p.collision, T = this.trail;
    const room = C.clearanceAbove(P.x, P.y, P.z, CAPSULE.walk.h + 0.1);
    const open = room >= 1.4;
    if (this.assist) {
      const pushing = wish.lengthSq() > 0.04;
      if (!pushing || open || !T.length) { this.assist = false; this.stuck = 0; return false; }
      let c = T[T.length - 1], dx = c[0] - P.x, dz = c[2] - P.z, d = Math.hypot(dx, dz);
      if (d < 0.12) { T.pop(); if (!T.length) { this.assist = false; return false; } c = T[T.length - 1]; dx = c[0] - P.x; dz = c[2] - P.z; d = Math.hypot(dx, dz); }
      const stepD = Math.min(d, 1.1 * dt), k = d > 1e-5 ? stepD / d : 0;
      P.x += dx * k; P.z += dz * k; P.y += (c[1] - P.y) * Math.min(1, dt * 6); p.vel.set(dx / (d || 1) * 1.1, 0, dz / (d || 1) * 1.1); p.vy = 0; p.grounded = true;
      this.push = 0; this.squeeze = Math.max(0, this.squeeze - dt * 2); this.updateSqueeze(dt); this.updateHeight(dt); this.updateState();
      return true;
    }
    if (p.grounded && !this.mantle) {
      const last = T[T.length - 1];
      if (!last || Math.hypot(P.x - last[0], P.z - last[2]) > 0.4) { T.push([P.x, P.y, P.z]); if (T.length > 60) T.shift(); }
    }
    const blocked = want > 1e-4 && got < want * 0.15 && wish.lengthSq() > 0.25;
    if (blocked && room < 1.2 && p.grounded) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2);
    if (this.stuck > 1.2 && T.length > 1) { this.assist = true; this.stuck = 0; T.pop(); } // (the crumb under your feet: start from the one before)
    return false;
  }

  /** look for a top within reach just ahead; start a pull-up onto it */
  tryMantle(dir) {
    const p = this.p, P = p.position, C = p.collision, body = this.body();
    const reach = p.grounded ? MOVE.reachGround : MOVE.reachAir;
    for (let d = 0.18; d <= p.radius + 0.82; d += 0.09) {
      const x = P.x + dir.x * d, z = P.z + dir.z * d;
      const surface = C.getSurfaceUnder(x, z, P.y + reach, 0, body);
      const top = surface.y, mover = surface.mover;
      const rise = top - P.y;
      if (rise < MOVE.mantleMin || rise > reach) continue;
      if (C.clearanceAbove(P.x, P.y, P.z, rise + CAPSULE.crawl.h + 0.1) < rise + CAPSULE.crawl.h) return false;
      if (!this.clearMantlePath(P, x, top, z)) continue;
      this.mantle = {
        t: 0, dur: 0.3 + rise * 0.1, x0: P.x, y0: P.y, z0: P.z,
        x1: x, y1: top, z1: z, h0: this.height, mover,
        mx: mover?.x, my: mover?.top, mz: mover?.z,
      };
      p.support = null;
      p.vel.set(0, 0, 0); p.vy = 0;
      return true;
    }
    return this.tryRungs(dir);
  }

  tryRungs(dir) {
    const p = this.p, P = p.position, C = p.collision, r = CAPSULE.mantle.r, h = CAPSULE.crawl.h;
    for (let d = r + 0.03; d <= r + 0.52; d += 0.035) {
      const y = C.geometry.rungs(P.x + dir.x * d, P.z + dir.z * d, P.y, dir.x, dir.z);
      if (y === null || y - P.y > MOVE.reachGround) continue;
      const offset = d - r - 0.08;
      const x = P.x + dir.x * offset, z = P.z + dir.z * offset;
      const clear = C.resolve(x, z, r, y, h);
      if (Math.hypot(clear.x - x, clear.z - z) > 0.04 || C.clearanceAbove(x, y, z, h) < h) continue;
      this.mantle = { t: 0, dur: 0.34, x0: P.x, y0: P.y, z0: P.z, x1: x, y1: y, z1: z, h0: this.height, rung: true };
      p.vel.set(0, 0, 0); p.vy = 0; p.support = null;
      return true;
    }
    return false;
  }

  clearMantlePath(from, x, y, z) {
    const C = this.p.collision, h = CAPSULE.crawl.h, r = CAPSULE.mantle.r;
    for (let i = 1; i <= 4; i++) {
      const ax = THREE.MathUtils.lerp(from.x, x, i / 4), az = THREE.MathUtils.lerp(from.z, z, i / 4);
      if (C.clearanceAbove(ax, y, az, h) < h) return false;
      const hit = C.resolve(ax, az, r, y, h);
      if (Math.hypot(hit.x - ax, hit.z - az) > 0.06) return false;
    }
    return true;
  }

  /** the scripted pull (input locked): up first, then over the lip, the head ducking */
  stepMantle(dt) {
    const m = this.mantle, p = this.p, P = p.position;
    const C = p.collision;
    if (m.mover) {
      const o = m.mover, dx = o.x - m.mx, dy = o.top - m.my, dz = o.z - m.mz;
      const surface = C.getSurfaceUnder(m.x1 + dx, m.z1 + dz, m.y1 + dy, 0.2, this.body());
      if (!C.hasMover(o) || surface.mover !== o || Math.hypot(dx, dy, dz) > 1.25 ||
          !this.clearMantlePath(P, m.x1 + dx, surface.y, m.z1 + dz)) {
        this.mantle = null; p.grounded = false; this.updateState(); return;
      }
      m.x1 += dx; m.y1 = surface.y; m.z1 += dz;
      m.mx = o.x; m.my = o.top; m.mz = o.z;
    }
    m.t = Math.min(1, m.t + dt / m.dur);
    const up = 1 - Math.pow(1 - Math.min(1, m.t / 0.65), 2), over = THREE.MathUtils.smoothstep(m.t, 0.35, 1);
    P.set(m.x0 + (m.x1 - m.x0) * over, m.y0 + (m.y1 - m.y0) * up + Math.sin(m.t * Math.PI) * 0.06, m.z0 + (m.z1 - m.z0) * over);
    const room = p.collision.clearanceAbove(P.x, P.y, P.z, CAPSULE.walk.h + 0.1) - 0.05;
    this.height = Math.max(CAPSULE.crawl.h, Math.min(room, m.h0 - Math.sin(m.t * Math.PI) * 0.5));
    p.radius = CAPSULE.mantle.r; this.applyEye();
    if (m.t >= 1 && m.rung) {
      // Continue using the same mantle while pressing toward the rungs.
      const keys = p.keys, touch = p.touch.mv;
      const forward = keys.has('KeyW') || keys.has('ArrowUp') || touch.y < -0.35;
      this.mantle = null;
      if (forward) {
        FW.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
        if (this.tryMantle(FW)) return;
      }
      p.grounded = false;
      this.updateState();
      return;
    }
    if (m.t >= 1) { this.mantle = null; p.grounded = true; p.vy = 0; this.push = 0; p.shake = Math.max(p.shake, 0.12); this.updateHeight(0); this.updateState(); p.rememberSupport(); }
  }

  /** thinner while pushing into a gap; back to full width once there is room */
  updateSqueeze(dt) {
    const p = this.p, P = p.position, C = p.collision;
    if (this.push > MOVE.pushSqueeze) this.squeeze = Math.min(1, this.squeeze + dt * 3);
    else if (this.squeeze > 0 && this.push === 0) {
      const full = this.capsule(false);
      const r = C.resolve(P.x, P.z, full.r, P.y, this.height);
      BODY.r = full.r; BODY.h = CAPSULE.crawl.h;
      if (Math.hypot(r.x - P.x, r.z - P.z) < 0.01 && C.groundAt(P.x, P.z, P.y, 0.3, BODY) !== null) this.squeeze = Math.max(0, this.squeeze - dt * 2);
    }
    const base = this.capsule(false).r;
    p.radius = base + (CAPSULE.squeeze.r - base) * this.squeeze;
  }

  /** the capsule the current height/air state asks for (squeeze aside) */
  capsule(squeeze = true) {
    if (squeeze && this.squeeze > 0.5) return CAPSULE.squeeze;
    if (!this.p.grounded) return CAPSULE.airborne;
    if (this.height < (CAPSULE.crouch.h + CAPSULE.crawl.h) / 2) return CAPSULE.crawl;
    if (this.height < CAPSULE.walk.h - 0.2) return CAPSULE.crouch;
    return CAPSULE.walk;
  }

  /** stand as tall as you want and the rock lets you */
  updateHeight(dt) {
    const p = this.p, P = p.position;
    const room = p.collision.clearanceAbove(P.x, P.y, P.z, CAPSULE.walk.h + 0.1) - 0.05;
    const want = Math.max(CAPSULE.crawl.h, Math.min(this.wantsProne ? CAPSULE.crawl.h : this.wantsCrouch ? CAPSULE.crouch.h : CAPSULE.walk.h, room));
    this.height += (want - this.height) * Math.min(1, dt * (want < this.height ? 9 : 4.5)); // (~120 ms down)
    if (this.height > room) this.height = Math.max(CAPSULE.crawl.h, room);
    this.applyEye();
  }
  applyEye() { const h = this.height; this.p.eye = h - 0.1 - 0.05 * THREE.MathUtils.clamp((CAPSULE.crouch.h - h) / 0.5, 0, 1); }

  updateState() {
    const s = this.mantle ? 'mantle' : !this.p.grounded ? 'airborne' : this.squeeze > 0.5 ? 'squeeze'
      : this.height < (CAPSULE.crouch.h + CAPSULE.crawl.h) / 2 ? 'crawl' : this.height < CAPSULE.walk.h - 0.2 ? 'crouch' : 'walk';
    this.setState(s);
  }
  setState(s) { if (s === this.state) return; const from = this.state; this.state = s; this.p.onStateChange?.(s, from); }

  /** Player.teleport: drop everything ongoing */
  reset() {
    this.p.support = null;
    this.mantle = null; this.squeeze = 0; this.push = 0; this.jumpQ = 0; this.stance = 0; this.coyote = 0; this.trail.length = 0; this.stuck = 0; this.assist = false;
    const p = this.p, P = p.position;
    p.radius = CAPSULE.walk.r;
    this.height = Math.max(CAPSULE.crawl.h, Math.min(CAPSULE.walk.h, p.collision.clearanceAbove(P.x, P.y, P.z, CAPSULE.walk.h + 0.1) - 0.05));
    this.applyEye(); this.setState('walk'); this.updateState();
  }
}
