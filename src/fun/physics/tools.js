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
  return {
    specs,
    registerTool(body, spec) { specs.set(body, spec); body.tool = spec.kind ?? true; return body; },
    held,
    heldKind() { const b = held(); return b ? specs.get(b).kind ?? null : null; },
    turn(mode, amount) { const b = held(); const s = b && specs.get(b); return !!s?.turn && s.turn(mode, amount, ctx(b)) !== false; },
    canTurn() { const b = held(); const s = b && specs.get(b); return !!s?.turn && (s.canTurn?.() ?? true); },
    use() { const b = held(); if (!b) return false; return specs.get(b).use?.(ctx(b)) !== false; },
    update(dt) { for (const [b, s] of specs) s.update?.(dt, ctx(b)); },
  };
}
