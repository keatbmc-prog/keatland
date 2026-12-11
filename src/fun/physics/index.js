// Lane 02, physical manipulation (3diddy): the cave's loose props and the hand that moves them.
// initPhysics(ctx) -> { pre, post, onRealm, onTeleport, hint, reactionAt, holdStart, holdEnd, physics... }
// The system is src/fun/physics/grabbable.js (documented in /workspace/keatland-missions/grabbable-api.md).
//   - tap = the normal poke / slap / pat (a prop in reach just takes the hit: a push)
//   - hold E / mouse for HOLD_MS = grab (carry in front of you); release = drop (moving = a throw). Phone: the X button grabs at once,
//     lifting that thumb drops it, and the throw button tosses it toward the screen centre.
//   - turning what you carry: R turns it over, the mouse wheel turns it about the vertical (Shift + wheel: tilts it);
//     phones: the turn button (under the throw button, only while you carry something turnable). A tool turns what it
//     holds (the tongs roll the bar in their jaws). Bodies with opts.place are set down where you aim when you let go.
import * as THREE from 'three';
import { GrabbableWorld } from './grabbable.js';
import { buildCavernProps } from './cavernProps.js';
import { createTools } from './tools.js';

const HOLD_MS = 220, REACH = 2.3;

export function initPhysics(ctx) {
  const { scene, camera, player, collision, quality, fp, transitions, audio } = ctx;
  const group = new THREE.Group(); group.name = 'props'; scene.add(group);
  const world = new GrabbableWorld({ collision, player, camera, quality });
  world.spawnParent = group;
  for (const { mesh, opts } of buildCavernProps({ group, quality, groundAt: (x, z) => collision.groundAt(x, z, 50, 100) })) world.add(mesh, opts);
  world.on('impact', (b, { speed = 3 }) => { const d = camera.position.distanceTo(b.center); audio?.thud(Math.min(1, speed / 7) * Math.min(1, 4 / Math.max(1, d)), b.mass); });
  // F3: wrap world.step only while the overlay is open (same as player/fpBody); counter is a getter, no per-frame work
  ctx.diag?.registerSystem?.({ id: 'funPhysics', env: 'hub', category: 'core', target: () => world, method: 'step', root: () => group });
  ctx.diag?.registerCounter?.('funPhysics', () => world.counts());


  const dir = new THREE.Vector3(), push = new THREE.Vector3();
  // the cave, plus any realm that asks for the hand and its physics (the Smithy): allowRealm(name)
  const realms = new Set(['hub']);
  const inPlay = () => ctx.inCavern() || (ctx.realm() !== 'hub' && realms.has(ctx.realm()));
  const live = () => inPlay() && ctx.entered() && !transitions.busy && player.enabled;
  const tools = createTools({ world, camera, player });
  const useHeld = () => (world.holding && live() ? tools.use() : false);
  const assist = !!quality.touch; // phones: the crosshair is forgiving (the grabbable nearest the view axis)
  const aim = () => (live() ? (assist ? world.pickNear : world.pick).call(world, camera.position, camera.getWorldDirection(dir), REACH) : null);
  // press state for keyboard / mouse: pending (down, < HOLD_MS) -> held (grabbed) ; touch uses holdStart/holdEnd directly
  const S = { down: false, t: 0, held: false, tap: false };
  const tryGrab = () => { const h = aim(); if (h?.body.grab && world.grab(h.body)) { fp.setHold({ grip: 1, spread: 0.3 }); return true; } return false; };
  const drop = () => { const b = world.holding; if (b) { if (b.opts.place && live()) world.placeHeld(REACH + 0.1); else world.release(); } fp.setHold(null); };
  /** turn what you carry (or what the tool you carry holds); mode 'flip' | 'yaw' | 'tilt' */
  const turnHeld = (mode = 'flip', amount) => { if (!world.holding || !live()) return false; if (tools.held()) return tools.turn(mode, amount); return world.turnHeld(mode, amount); };
  const canTurn = () => !!world.holding && (tools.held() ? tools.canTurn() : !world.holding.opts.hold?.q && !!world.holding.opts.turn);
  const claim = () => !!aim()?.body.grab && !world.holding; // a liftable prop under the crosshair claims the press

  function press(e) {
    if (S.down || !claim()) return;
    S.key = e.type === 'keydown';
    e.stopImmediatePropagation(); e.preventDefault?.(); // not a tap yet: wait to see whether it becomes a hold
    S.down = true; S.t = 0; S.held = false;
  }
  function release(e) {
    if (!S.down) return;
    if (e && ((e.type === 'mouseup' && S.key) || (e.type === 'keyup' && !S.key))) return; // the other input (a tool use) does not let go
    if (e?.type === 'mouseup' || e?.type === 'keyup') e.stopImmediatePropagation?.();
    const wasHeld = S.held; S.down = false; S.held = false;
    if (wasHeld) drop(); else if (live()) player.onInteract?.(); // a tap: the usual poke / slap, just late by the wait
  }
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyE' && !e.repeat) { if (world.holding) { e.stopImmediatePropagation(); useHeld(); } else press(e); } else if (e.code === 'KeyE' && S.down) e.stopImmediatePropagation();
    else if (e.code === 'KeyF' && !e.repeat && world.holding) useHeld(); // (F, or right click: use the tool you carry)
    else if (e.code === 'KeyR' && !e.repeat && world.holding && live() && turnHeld('flip')) e.stopImmediatePropagation();
  }, true);
  addEventListener('keyup', (e) => { if (e.code === 'KeyE') release(e); }, true);
  addEventListener('mousedown', (e) => {
    // carrying a tool: right click (or a click while E carries it) uses it
    if (world.holding && player.locked && (e.button === 2 || (e.button === 0 && S.key)) && tools.held()) { e.stopImmediatePropagation(); e.preventDefault?.(); useHeld(); return; }
    if (e.button === 0 && player.locked) press(e);
  }, true);
  addEventListener('wheel', (e) => { if (!world.holding || !player.locked || !live()) return; const s = Math.sign(e.deltaY || e.deltaX); if (!s) return; if (turnHeld(e.shiftKey ? 'tilt' : 'yaw', s * Math.PI / 8)) e.preventDefault?.(); }, { capture: true, passive: false });
  addEventListener('contextmenu', (e) => { if (player.locked) e.preventDefault(); });
  addEventListener('mouseup', (e) => { if (e.button === 0) release(e); }, true);
  addEventListener('blur', () => { S.down = false; S.held = false; drop(); });

  return {
    world, group,
    // the diagnostics / other lanes' handle (interfaces.md section 3)
    ...Object.fromEntries(['registerBody', 'defineKind', 'spawn', 'impulse', 'counts', 'remove', 'on', 'surfaceAt', 'resetAll'].map((k) => [k, (...a) => world[k](...a)])),
    get colliders() { return world.colliders; },
    pick: (o, d, reach) => world.pick(o, d, reach),
    pre(dt) {
      if (!ctx.entered()) return;
      if (S.down && !S.held) { S.t += dt * 1000; if (S.t >= HOLD_MS && tryGrab()) S.held = true; else if (S.t >= HOLD_MS && !aim()) S.t = HOLD_MS; }
      if (realms.has(ctx.realm())) world.step(dt);
      tools.update(dt);
    },
    post() { if (world.holding && !live()) drop(); },
    onRealm(r) { group.visible = r === 'hub'; S.down = false; S.held = false; drop(); },
    /** let another realm use the hand and the physics (its bodies live in its own root) */
    allowRealm(r) { realms.add(r); },
    tools, useHeld, holdingTool: () => !!tools.held(), turnHeld, canTurn,
    onTeleport() { S.down = false; S.held = false; drop(); },
    /** the hint word at a prop ('' when none); only asked when nothing else is usable */
    hint() { if (world.holding) return tools.held() ? '' : 'release'; return claim() ? 'hold' : ''; }, // (a tool in hand: E / click uses it, nothing to say)
    /** a poke / slap at a prop: it takes the hit (hook for fp.reach target.onHit); null if no prop in reach */
    reactionAt() {
      const h = aim(); if (!h || world.holding) return null; const b = h.body;
      return { kind: 'body', pat: false, style: b.grab && b.ext.y < 0.3 ? 'poke' : 'slap', onHit: (style) => { camera.getWorldDirection(push); world.shove(b, push, (style === 'poke' ? 1.0 : 3.2) * Math.sqrt(b.mass)); /* contract: a slap sends it 3.2 / sqrt(mass) m/s, a poke 1.0 */ } };
    },
    holdStart() { return tryGrab(); }, // touch: the X button went down on a prop (grabs at once)
    holdEnd() { drop(); },             // touch: that thumb lifted
    canGrab: claim,                    // a liftable prop is under / near the crosshair and your hand is empty
    /** touch throw button: let go with a toss toward the screen centre (heavier things go slower) */
    throwHeld(speed = 11) {
      const b = world.holding; if (!b) return false;
      camera.getWorldDirection(dir); world.release(0);
      const s = Math.min(speed, 14) / Math.max(1, Math.sqrt(b.mass));
      b.vel.set(dir.x * s, dir.y * s + 1.4, dir.z * s); fp.setHold(null); return true;
    },
  };
}
