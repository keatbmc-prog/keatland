// FUN:physics - tools: a grabbable body that does something when you use it while carrying it
// (desktop: right click, F, or E while you carry it with the mouse / a click while you carry it with E;
// phones: the throw button or a tap on the look side). The carry itself is the ordinary grab: a tool
// only adds a pose in the hand (opts.hold on the body, see GrabbableWorld.computeHold) and a use().
//   registerTool(body, { kind, use(ctx) -> handled?, update?(dt, ctx), onGrab?(ctx), onDrop?(ctx), turn?(mode, amount, ctx), canTurn?() })
import * as THREE from 'three';

/** a pose for opts.hold.q: Euler angles (radians) in your view's yaw frame */
export function toolPose(x = 0, y = 0, z = 0) { return new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')); }

export function createTools({ world, camera, player }) {
  const specs = new Map(); // body -> spec
  const ctx = (b) => ({ body: b, world, camera, player });
  world.on('grab', (b) => specs.get(b)?.onGrab?.(ctx(b)));
  world.on('release', (b) => specs.get(b)?.onDrop?.(ctx(b)));
  const held = () => { const b = world.holding; return b && specs.has(b) ? b : null; };
  const heldOff = () => { const b = world.offhand; return b && specs.has(b) ? b : null; }; // a tool kept in the off hand (two hands: the tongs)
  const turner = (side) => { for (const b of side ? [world.hand(side)] : [held(), heldOff()]) { const s = b && specs.get(b); if (s?.turn && (s.canTurn?.() ?? true)) return b; } return null; };
  return {
    specs,
    registerTool(body, spec) { specs.set(body, spec); body.tool = spec.kind ?? true; return body; },
    held,
    heldOff,
    heldKind() { const b = held(); return b ? specs.get(b).kind ?? null : null; },
    offKind() { const b = heldOff(); return b ? specs.get(b).kind ?? null : null; },
    // the turn goes to the main hand's tool when it can turn, else to the off hand's (the tongs roll the bar while the hammer is up)
    turn(mode, amount, side) { const b = turner(side); return !!b && specs.get(b).turn(mode, amount, ctx(b)) !== false; },
    canTurn() { return !!turner(); },
    /** the off hand lets go of its work (the tongs open); spec.offRelease(ctx) -> handled? */
    action(side) {
      const body = world.hand(side), spec = specs.get(body);
      return spec?.use ? { body, label: spec.actionLabel?.() ?? 'Use' } : null;
    },
    canOffRelease() {
      const spec = specs.get(heldOff());
      return !!spec?.offRelease && (spec.canOffRelease?.() ?? true);
    },
    offRelease() { const b = heldOff(); return specs.get(b)?.offRelease?.(ctx(b)) ?? false; },
    use(side) { const b = world.hand(side); return specs.get(b)?.use?.(ctx(b)) ?? false; },
    update(dt) { for (const [b, s] of specs) s.update?.(dt, ctx(b)); },
  };
}
