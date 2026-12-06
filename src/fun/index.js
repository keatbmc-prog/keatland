// "We Have Fun Here" integrator. Lanes export init*(ctx) from src/fun/<lane>/index.js and
// return { pre?(dt), post?(dt), onRealm?(r), onTeleport?(), triggersOK?() }. Do not edit main.js
// beyond the marked FUN:core block; put new code in your lane folder.
import { initMove } from './move/index.js';
import { initPhysics } from './physics/index.js';
import { initDiscover } from './discover/index.js';
import { initEscape } from './escape/index.js';

export function createFun(ctx) {
  const realmCbs = [];
  const teleCbs = [];
  ctx.onRealm = (cb) => realmCbs.push(cb);
  ctx.onTeleport = (cb) => teleCbs.push(cb);

  const lanes = [];
  // the handle other lanes read through ctx.fun (e.g. discover resolves ctx.fun.physics lazily): it exists before any lane is built
  const fun = ctx.fun = {
    move: {}, physics: {}, discover: {}, escape: {},
    inCavern: () => !!ctx.inCavern?.(),
    // every lane can veto: move (airborne / perched / mantle / oob, hub cave only), escape (glitched)
    triggersOK() { for (const l of lanes) if (l.triggersOK && !l.triggersOK()) return false; return true; },
    pre(dt) { for (const l of lanes) l.pre?.(dt); },
    post(dt) { for (const l of lanes) l.post?.(dt); },
    onRealm(r) { for (const l of lanes) l.onRealm?.(r); for (const cb of realmCbs) cb(r); },
    onTeleport() { for (const l of lanes) l.onTeleport?.(); for (const cb of teleCbs) cb(); },
  };
  // order matters: physics before discover (the stool button spawns through fun.physics)
  fun.move = initMove(ctx) || {}; lanes.push(fun.move);
  fun.physics = initPhysics(ctx) || {}; lanes.push(fun.physics);
  fun.discover = initDiscover(ctx) || {}; lanes.push(fun.discover);
  fun.escape = initEscape(ctx) || {}; lanes.push(fun.escape);
  return fun;
}
