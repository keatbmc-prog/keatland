// "We Have Fun Here" integrator. Lanes export init*(ctx) from src/fun/<lane>/index.js and
// return { pre?(dt), post?(dt), onRealm?(r), onTeleport?(), triggersOK?() }. Do not edit main.js
// beyond the marked FUN:core block; put new code in your lane folder.
import { initMove } from './move/index.js';
import { initPhysics } from './physics/index.js';
import { initDiscover } from './discover/index.js';
import { initEscape } from './escape/index.js';
import * as cave from './common/cave.js';

export { cave };

export function createFun(ctx) {
  ctx.cave = ctx.cave || cave;
  const realmCbs = [];
  const teleCbs = [];
  ctx.onRealm = (cb) => realmCbs.push(cb);
  ctx.onTeleport = (cb) => teleCbs.push(cb);

  const move = initMove(ctx) || {};
  const physics = initPhysics(ctx) || {};
  const discover = initDiscover(ctx) || {};
  const escape = initEscape(ctx) || {};
  const lanes = [move, physics, discover, escape];

  return {
    move, physics, discover, escape,
    inCavern: () => !!ctx.inCavern?.(),
    // escape.triggersOK, once implemented, returns false while glitched so portal XZ triggers stay inert
    triggersOK() { return escape.triggersOK ? !!escape.triggersOK() : true; },
    pre(dt) { for (const l of lanes) l.pre?.(dt); },
    post(dt) { for (const l of lanes) l.post?.(dt); },
    onRealm(r) { for (const l of lanes) l.onRealm?.(r); for (const cb of realmCbs) cb(r); },
    onTeleport() { for (const l of lanes) l.onTeleport?.(); for (const cb of teleCbs) cb(); },
  };
}
