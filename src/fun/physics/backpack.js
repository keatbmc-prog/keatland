// Internal dimensions in metres. Charge each object's local bounding-box volume,
// and check the opening and depth separately so a thin, long object cannot fit.
const dimensions = [0.55, 0.55, 0.75];
const capacity = 0.21;
const sizeOf = (b) => b.half.toArray().map((n) => 2 * n).sort((a, b) => a - b);
const volumeOf = (size) => size.reduce((volume, edge) => volume * edge, 1);
const saveError = 'The backpack could not save that move.';

export function createBackpack({ world, persistence, player, canUse, buildScenery, resetInput, setGrip }) {
  const items = () => world.bodies.filter((b) => b.packed && !b.assembly);
  const used = () => items().reduce((sum, b) => sum + volumeOf(sizeOf(b)), 0);
  function stowIssue() {
    const b = world.holding;
    if (!b) return '';
    if (!b.opts.persist) return 'This object stays in your hand or in the world.';
    const size = sizeOf(b);
    if (size.some((edge, i) => edge > dimensions[i])) return 'Too large for the backpack.';
    if (used() + volumeOf(size) > capacity) return 'The backpack is too full for this object.';
    return '';
  }

  return {
    load() { for (const origin of persistence.packedOrigins) buildScenery(origin); },
    items, used, capacity,
    held: () => world.holding,
    stowIssue,
    stow() {
      const b = world.holding;
      if (!canUse() || !b) return 'There is no object to pack.';
      const issue = stowIssue();
      if (issue) return issue;
      if (!persistence.checkpoint(b, { packed: true, falling: false })) return saveError;
      world.holding = null;
      if (world.offhand === b) world.offhand = null;
      b.packed = true;
      b.state = 'sleep';
      b.vel.set(0, 0, 0);
      b.object.visible = false;
      b.syncParts();
      resetInput();
      setGrip(false);
      return '';
    },
    take(b) {
      if (!canUse() || !items().includes(b)) return 'That object is unavailable.';
      if (world.holding) return 'Free your hand before taking an object out.';
      if (!world.hasStrength(b)) return 'This object is too heavy to lift.';
      // Write a safe placement in the destination before handing over the object.
      // A reload during the handoff can land it here instead of reviving its old location.
      const center = player.position.clone();
      center.y += b.ext.y + 0.02;
      const position = b.offset.clone().applyQuaternion(b.object.quaternion).negate().add(center);
      const recovery = { p: position.toArray(), q: b.object.quaternion.toArray() };
      if (!persistence.checkpoint(b, { realm: world.realm, packed: undefined, ...recovery, falling: true, recovery })) return saveError;
      b.realm = world.realm;
      b.packed = false;
      b.object.position.copy(position);
      b.syncFromObject();
      b.recovery = { p: position, q: b.object.quaternion.clone() };
      b.syncParts();
      for (const { body } of b.parts ?? []) {
        body.packed = false;
        body.recovery = { p: body.object.position.clone(), q: body.object.quaternion.clone() };
      }
      world.grab(b);
      world.stepHeld(b, 0, true);
      b.object.visible = true;
      persistence.checkpoint(b);
      resetInput();
      setGrip(true);
      return '';
    },
  };
}
