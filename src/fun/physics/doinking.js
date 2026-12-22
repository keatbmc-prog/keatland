import { MathUtils, Quaternion, Vector3 } from 'three';
import { contactPoint, crossing, profile, restitution, wallContact } from './contact.js';
import { applyCondition } from './wear.js';

export const MAX_CHARGE_SECONDS = 1.25;
export function throwSpeed(mass, strength, effort) {
  const force = MathUtils.clamp(effort, 0, 1);
  const leverage = 1 + 0.62 * strength / (strength + 42);
  return Math.min(24, (2.4 + 13.1 * force ** 1.18) * leverage / Math.max(0.64, mass ** 0.34));
}

export function createDoinking(world) {
  const { camera, player } = world;
  let strike = null, charge = null;
  const forward = new Vector3(), across = new Vector3(), axis = new Vector3(0, 1, 0);
  const point = new Vector3(), impulse = new Vector3(), rotation = new Quaternion();
  const start = new Vector3(), pose = new Vector3(), before = new Quaternion(), sampleQ = new Quaternion();
  const ext = new Vector3(), playerAt = new Vector3(), velocity = new Vector3();
  const wall = { normal: new Vector3(), t: 0 };

  function impact(b, speed, data = {}) {
    if (!b || speed < 0.65) return;
    world.emit('impact', b, { speed, ...data });
  }

  function pushBody(source, b, dir, speed, at) {
    const energy = 0.5 * Math.min(source.mass, 2 * b.mass + 2) * speed * speed;
    if (b.opts.fixture === 'pendulum') {
      b.fixtureVelocity ??= new Vector3();
      b.fixtureVelocity.addScaledVector(dir, Math.min(9, speed * source.mass / Math.max(1, b.mass)));
    } else if (!b.opts.fixture && !b.anchored) {
      const impulse = Math.min(22, speed * source.mass * b.mass * 1.35 / (source.mass + b.mass));
      world.shove(b, dir, impulse);
      if (b.state !== 'tip') b.vel.y += Math.min(3.2, Math.max(0, dir.y) * impulse / b.mass + Math.max(0, speed - 4) * .11);
    }
    b.opts.activate?.(b, energy);
    impact(b, speed, { source, point: at, energy });
  }

  function materialImpact(b, info) {
    const spec = profile(b);
    if (!spec) return;
    const energy = info.energy ?? 0.5 * b.mass * info.speed ** 2;
    if (spec.wear && energy >= spec.wear * (b.condition ? 1.7 : 1) && (b.condition ?? 0) < 2 && world.t - (b.wearAt ?? -1) > 0.28) {
      b.wearAt = world.t;
      b.condition = (b.condition ?? 0) + 1;
      applyCondition(b, b.condition);
      info.changed = true;
    }
  }
  world.on('impact', materialImpact);
  world.on('reset', (b) => { b.condition = 0; applyCondition(b, 0); });
  world.on('release', (b) => { if (strike?.b === b) strike = null; if (charge?.b === b) charge = null; });

  function swing(mode = 'swing', b = world.holding) {
    if (!b || b.tool || b.pinned || charge || strike) return false;
    const length = 2 * Math.max(b.half.x, b.half.y, b.half.z);
    const inertia = Math.sqrt(b.mass) * (0.65 + length * 0.46);
    strike = {
      b, mode, t: 0, hit: new Set(),
      duration: MathUtils.clamp((mode === 'thrust' ? 0.28 : 0.39) + inertia * 0.075, 0.32, 0.93),
      reach: MathUtils.clamp((mode === 'thrust' ? 0.84 : 0.44) + length * 0.17, 0.42, 1.3),
      arc: MathUtils.clamp(1.18 - inertia * 0.075, 0.48, 1.16),
    };
    return true;
  }

  function heldPose(b, dt) {
    const s = strike;
    if (!s || s.b !== b) return;
    s.t += dt;
    const t = Math.min(1, s.t / s.duration);
    const wind = Math.sin(Math.PI * t);
    camera.getWorldDirection(forward);
    across.set(-forward.z, 0, forward.x).normalize();
    const sweep = Math.sin(t * Math.PI * 2) * wind;
    s.wind = wind; s.sweep = sweep;
    if (s.mode === 'swing') {
      world.holdTarget.addScaledVector(across, -sweep * s.arc * 0.88);
      b.object.quaternion.premultiply(rotation.setFromAxisAngle(axis, sweep * s.arc));
    } else b.object.quaternion.premultiply(rotation.setFromAxisAngle(across, -0.13 * wind));
    world.holdTarget.addScaledVector(forward, s.reach * wind ** 2);
    b.updateExt();
  }

  function heldContact(b, from, previousQ, dt) {
    const s = strike;
    if (!s || s.b !== b || dt <= 0) return;
    const progress = s.t / s.duration;
    if (progress >= 1) { strike = null; return; }
    if (progress < 0.17 || progress > 0.79) return;
    const sweep = b.center.distanceTo(from) + b.half.length() * previousQ.angleTo(b.object.quaternion);
    if (sweep < 0.008) return;
    const count = MathUtils.clamp(Math.ceil(sweep / 0.075), 1, 9);
    const speed = Math.min(16, sweep / dt);
    start.copy(from); before.copy(previousQ);
    if (speed > 1.8 && wallContact(world.collision, start, b.center, b.ext, wall)) {
      b.center.lerpVectors(start, b.center, Math.max(0, wall.t - 0.05));
      b.syncToObject();
      if (!s.wall) {
        s.wall = true;
        impact(b, speed, { surface: 'stone' });
        player.jolt?.(wall.normal, Math.min(1, speed * b.mass * 0.04));
      }
    }
    for (const other of world.bodies) {
      if (other === b || other.assembly || other.held || other.state === 'tip' || !world.inRealm(other) || s.hit.has(other)) continue;
      const reach = b.half.length() + other.half.length() + sweep;
      if (b.center.distanceToSquared(other.center) > reach * reach) continue;
      for (let i = 1; i <= count; i++) {
        pose.lerpVectors(start, b.center, i / count);
        sampleQ.copy(before).slerp(b.object.quaternion, i / count);
        if (!contactPoint(b, pose, sampleQ, other, point)) continue;
        impulse.copy(other.center).sub(pose).normalize();
        if (other.opts.fixture === 'pendulum') impulse.copy(b.center).sub(start).normalize();
        s.hit.add(other);
        pushBody(b, other, impulse, speed, point.clone());
        impact(b, speed * 0.63, { source: other, point: point.clone(), energy: .22 * b.mass * speed ** 2 * other.mass / (b.mass + other.mass) });
        break;
      }
    }

  }

  function fly(b, from) {
    const speed = b.vel.length();
    if (speed < 1.6) return;
    if (speed > 5 && world.t - (b.lastPass ?? -1) > .28) {
      b.lastPass = world.t;
      world.emit('pass', b, { point: b.center, speed });
    }
    let nearest = wallContact(world.collision, from, b.center, b.ext, wall)?.t ?? 1;
    let contact = null;
    velocity.copy(b.vel);
    for (const other of world.bodies) {
      if (other === b || other.assembly || other.held || other.state === 'tip' || !world.inRealm(other)) continue;
      const reach = b.ext.length() + other.ext.length() + from.distanceTo(b.center);
      if (other.center.distanceToSquared(from) > reach ** 2) continue;
      if (from.y >= other.top + b.ext.y - 0.025 && b.vel.y <= 0 && !other.opts.fixture) continue; // stack support
      ext.copy(b.ext).add(other.ext).multiplyScalar(0.96);
      const t = crossing(from, b.center, other.center, ext);
      if (t === null || t >= nearest || (t === 0 && impulse.copy(other.center).sub(from).dot(b.vel) <= 0)) continue;
      nearest = t; contact = other;
    }
    let hitPlayer = false;
    if (player?.enabled && player.height && world.t > (b.throwGrace ?? 0) && world.t - (b.playerHitAt ?? -1) > 0.45) {
      const h = player.height * 0.5;
      ext.set(player.radius + b.ext.x, h + b.ext.y, player.radius + b.ext.z);
      playerAt.copy(player.position); playerAt.y += h;
      const t = crossing(from, b.center, playerAt, ext);
      if (t !== null && t <= nearest && impulse.copy(playerAt).sub(from).dot(b.vel) > 0) {
        nearest = t; hitPlayer = true; contact = null;
      }
    }
    if (nearest >= 1) return;
    b.center.lerpVectors(from, b.center, Math.max(0, nearest - 0.02));
    point.copy(b.center);
    if (hitPlayer) {
      b.playerHitAt = world.t;
      impulse.copy(velocity).normalize();
      const force = Math.min(1.5, speed * Math.sqrt(b.mass) / 12);
      player.jolt?.(impulse, force);
      world.emit('playerImpact', b, { speed, force, point: point.clone() });
      b.vel.multiplyScalar(-0.24);
    } else if (contact) {
      impulse.copy(contact.center).sub(b.center).normalize();
      const closing = Math.max(0, impulse.dot(velocity));
      pushBody(b, contact, impulse, closing, point.clone());
      const share = (contact.anchored || contact.opts.fixture) ? 1.2 : Math.min(1.35, contact.mass * 1.45 / (b.mass + contact.mass));
      b.vel.addScaledVector(impulse, -share * closing).multiplyScalar(.91);
      impact(b, closing, { source: contact, point: point.clone(), energy: 0.5 * b.mass * closing ** 2 * contact.mass / (b.mass + contact.mass) });
    } else {
      const normalSpeed = b.vel.dot(wall.normal);
      if (normalSpeed < 0) b.vel.addScaledVector(wall.normal, -(1 + restitution(b)) * normalSpeed);
      impact(b, -normalSpeed, { surface: 'stone', point: point.clone() });
    }
  }

  function fixtureStep(b, dt) {
    if (!b.fixtureVelocity || !b.opts.fixture) return;
    b.fixtureOffset ??= new Vector3();
    const v = b.fixtureVelocity, swing = b.fixtureOffset;
    v.addScaledVector(swing, -dt * 16).multiplyScalar(Math.exp(-dt * 2.25));
    swing.addScaledVector(v, dt).clampLength(0, 0.7);
    const angle = swing.length();
    if (angle < 0.001 && v.lengthSq() < 0.0003) { b.fixtureVelocity = null; b.fixtureOffset.set(0, 0, 0); b.object.quaternion.copy(b.home.q); }
    else {
      across.set(-swing.z, 0, swing.x).normalize();
      b.object.quaternion.copy(b.home.q).premultiply(rotation.setFromAxisAngle(across, angle));
    }
    b.syncFromObject();
  }

  function startCharge() {
    const b = world.holding;
    if (!b || b.tool || world.braced(b) || b.pinned || charge) return false;
    strike = null;
    charge = { b, elapsed: 0, since: performance.now() };
    return true;
  }
  const charging = () => charge?.b === world.holding && !!charge;
  const progress = () => charging() ? Math.min(1, Math.max(charge.elapsed, (performance.now() - charge.since) / 1000) / MAX_CHARGE_SECONDS) : 0;
  function launch(effort = 0) {
    const b = world.holding;
    if (!b || b.tool || world.braced(b) || b.pinned) return false;
    camera.getWorldDirection(forward);
    const speed = throwSpeed(b.mass, world.strength, effort);
    world.release(0);
    b.throwGrace = world.t + 0.24;
    b.vel.copy(forward).multiplyScalar(speed);
    b.vel.y += 0.55 + 0.7 * effort;
    return true;
  }
  return {
    swing, handPose: () => strike?.wind && strike.b === world.holding ? strike : null,
    nudgeFixture(b, direction, speed) {
      if (b.opts.fixture !== 'pendulum') return;
      b.fixtureVelocity ??= new Vector3();
      b.fixtureVelocity.addScaledVector(direction, speed * .65);
      impact(b, speed, { point: b.center, energy: 0 });
    },
    striking: (b) => strike?.b === b, heldPose, heldContact, fly, fixtureStep, charging, progress, startCharge, launch,
    finishCharge() { return charging() && launch(progress()); },
    cancel() { charge = null; strike = null; },
    update(dt) {
      if (charge && !charging()) charge = null;
      if (charge) charge.elapsed += dt;
    },
  };
}
