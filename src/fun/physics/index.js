// Lane 02, physical manipulation (3diddy): the cave's loose props and the hand that moves them.
// initPhysics(ctx) -> { pre, onRealm, onTeleport, hint, reactionAt, holdStart, holdEnd, physics... }
// The system is src/fun/physics/grabbable.js (documented in /workspace/keatland-missions/grabbable-api.md).
//   - tap = the normal poke / slap / pat (a prop in reach just takes the hit: a push)
//   - grabbing is a toggle: press E / mouse on a loose prop (or a tool) = grab at once, and it stays in your hand after you let go of the
//     button; the next press of E (or a click, for something that is not a tool) puts it down. A press on nothing liftable is the usual poke / slap. Phone: the X button grabs at once and
//     it stays held when the thumb lifts; the next tap on X puts it down; the throw button tosses it toward the screen centre.
//   - two hands: a tool can be moved to the off hand (world.stow(): the tongs, once they hold steel), so the main hand is free to
//     take the hammer, crank the blower, flip a switch. With the main hand empty, the toggle's press makes the off hand let go
//     of its work (tools.offRelease: the tongs open and come back to the main hand).
//   - turning what you carry: R turns it over, the mouse wheel turns it about the vertical (Shift + wheel: tilts it);
//     phones: the turn button (under the throw button, only while you carry something turnable). A tool turns what it
//     holds (the tongs roll the bar in their jaws). Bodies with opts.place are set down where you aim when you let go.
import * as THREE from 'three';
import { STOOL_KIND } from '../../oddities/dispenser.js';
import { GrabbableWorld } from './grabbable.js';
import { buildCavernProps } from './cavernProps.js';
import { createTools } from './tools.js';
import { createBackpack } from './backpack.js';
import { createDoinking } from './doinking.js';
import { contactEffects } from './contactEffects.js';
import { makeDesktopThrow, drawThrowCharge } from './throwControl.js';
import { createPropPersistence } from './persist.js';

const REACH = 2.3;

export function initPhysics(ctx) {
  const { scene, camera, player, collision, quality, fp, transitions, audio } = ctx;
  const group = new THREE.Group(); group.name = 'props'; scene.add(group);
  const world = new GrabbableWorld({ collision, player, camera, quality });
  world.spawnParent = group;
  const realms = new Set(['hub', 'gallery', 'jungle', 'story', 'works', 'encounters', 'smithy', 'garden']);
  world.realm = ctx.realm();
  const doinking = world.doinking = createDoinking(world);
  const effects = contactEffects({ scene, world, camera, quality, audio, onDisturbance: ctx.onDisturbance });
  player.onGlance = (force) => world.emit('playerImpact', null, { force, point: camera.position });
  const persistence = createPropPersistence(world, realms);
  // The dispenser's existing cap also bounds the number of saved instances.
  const stoolCap = quality.mobile ? 5 : 8;
  const { hx, hy, hz } = STOOL_KIND.shape;
  const stoolIds = Array.from({ length: 8 }, (_, i) => 'stool:' + (i + 1));
  const makeStoolBody = (position, impulse, id) => {
    const mesh = STOOL_KIND.make(quality);
    mesh.position.copy(position);
    group.add(mesh);
    const b = world.add(mesh, {
      id, realm: 'hub', persist: true, mass: STOOL_KIND.mass, surface: 'wood',
      size: [2 * hx, 2 * hy, 2 * hz], center: [0, hy, 0], turn: true, place: true, kind: STOOL_KIND.name,
    });
    persistence.restore(b);
    if (impulse) { world.impulse(b, impulse); persistence.checkpoint(b); }
    mesh.visible = world.inRealm(b);
    return b;
  };
  for (const id of stoolIds) {
    const position = persistence.spawned(id);
    if (position) makeStoolBody(position, null, id);
  }
  const spawn = (kind, position, impulse, parent) => {
    if (kind !== STOOL_KIND.name) return world.spawn(kind, position, impulse, parent);
    const stools = world.bodies.filter(b => b.opts.kind === kind);
    const id = stoolIds.find(id => !stools.some(b => b.id === id));
    return stools.length < stoolCap && id ? makeStoolBody(position, impulse, id) : null;
  };
  const registerProp = (mesh, opts, realm) => {
    if (mesh.userData.body) return;
    if (mesh.parent !== group) group.attach(mesh);
    const b = world.add(mesh, { turn: true, place: !opts.fixture, ...opts, realm, persist: !opts.fixture });
    if (b.opts.persist) persistence.restore(b);
    mesh.visible = world.inRealm(b);
  };
  for (const { mesh, opts } of buildCavernProps({ group, quality, groundAt: (x, z) => collision.groundAt(x, z, 50, 100) })) registerProp(mesh, opts, 'hub');
  const registerScenery = (root, realm) => {
    const objects = [];
    root?.traverse((o) => { if (o.userData.movable) objects.push(o); });
    for (const mesh of objects) registerProp(mesh, mesh.userData.movable, realm);
  };
  const showProps = () => {
    for (const mesh of group.children) {
      const b = mesh.userData.body;
      if (b) mesh.visible = world.inRealm(b);
    }
  };
  world.on('reset', (b) => { if (b.object.parent === group) b.object.visible = world.inRealm(b); });
  // F3: wrap world.step only while the overlay is open (same as player/fpBody); counter is a getter, no per-frame work
  ctx.diag?.registerSystem?.({ id: 'funPhysics', env: 'hub', category: 'core', target: () => world, method: 'step', root: () => group });
  ctx.diag?.registerCounter?.('funPhysics', () => world.counts());


  const dir = new THREE.Vector3(), push = new THREE.Vector3();
  const live = () => realms.has(ctx.realm()) && ctx.entered() && !transitions.busy && player.enabled;
  const canHandle = () => live() && !ctx.uiOpen?.();
  const tools = createTools({ world, camera, player });
  const useHeld = (mode = 'swing') => (world.holding && canHandle() ? (tools.held() ? tools.use() : doinking.swing(mode)) : false);
  const beginThrow = () => canHandle() && doinking.startCharge();
  const finishThrow = () => {
    if (!canHandle()) { doinking.cancel(); return false; }
    if (!doinking.finishCharge()) return false;
    fp.playThrow();
    fp.setHold(null);
    return true;
  };
  const desktopThrow = quality.touch ? null : makeDesktopThrow();
  if (desktopThrow) {
    desktopThrow.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || !beginThrow()) return;
      event.preventDefault();
      desktopThrow.setPointerCapture(event.pointerId);
    });
    desktopThrow.addEventListener('pointerup', finishThrow);
    desktopThrow.addEventListener('lostpointercapture', () => doinking.cancel());
  }
  function refreshThrow() {
    if (!desktopThrow) return;
    desktopThrow.hidden = !world.holding || !!tools.held() || !live() || !!ctx.uiOpen?.();
    drawThrowCharge(desktopThrow, doinking.charging(), doinking.progress());
  }
  const assist = !!quality.touch; // phones: the crosshair is forgiving (the grabbable nearest the view axis)
  const aim = () => (canHandle() ? (assist ? world.pickNear : world.pick).call(world, camera.position, camera.getWorldDirection(dir), REACH) : null);
  // press state for keyboard / mouse: down -> held (grabbed on the press) ; touch uses holdStart/holdEnd directly
  const S = { down: false, t: 0, held: false };
  const lastFeet = player.position.clone();
  let arrived = null;
  const portable = () => {
    const b = world.holding;
    return !!b && (b.opts.persist || b.object.parent === group);
  };
  const travelling = () => transitions.busy && portable() && !['escape', 'retrieve'].includes(transitions.active.name);
  const tryGrab = () => { const h = aim(); if (world.grab(h?.body)) { lastFeet.copy(player.position); fp.setHold({ grip: 1, spread: 0.3 }); return true; } return false; };
  const drop = () => { const b = world.holding; if (b) { if (b.opts.place && live()) world.placeHeld(REACH + 0.1, b.opts.persist ? 1 : 0); else world.release(); } fp.setHold(world.holding ? { grip: 1, spread: 0.3 } : null); };
  const dropAll = () => { drop(); world.releaseOff(0); fp.setHold(null); };
  /** the toggle's second press: put down what the main hand holds; with that hand empty, the off hand lets go of its work */
  const letGo = () => {
    if (!canHandle()) return false;
    if (world.holding) { drop(); return true; }
    if (world.offhand) { if (!tools.offRelease()) world.releaseOff(0); fp.setHold(world.holding ? { grip: 1, spread: 0.3 } : null); return true; }
    return false;
  };
  /** turn what you carry (or what the tool you carry holds); mode 'flip' | 'yaw' | 'tilt' */
  const turnHeld = (mode = 'flip', amount) => { if (!live()) return false; if (world.holding && !tools.held()) return world.turnHeld(mode, amount); return tools.turn(mode, amount); };
  const canTurn = () => (world.holding && !tools.held() ? !world.holding.opts.hold?.q && !!world.holding.opts.turn : tools.canTurn());
  const anchorTarget = () => world.holding ?? aim()?.body;
  const canAnchor = () => canHandle() && world.canAnchor(anchorTarget());
  const anchor = () => {
    if (!canAnchor() || !world.toggleAnchor(anchorTarget())) return false;
    doinking.cancel();
    fp.setHold(null);
    return true;
  };
  let turnStart = null;
  const claim = () => world.canLift(aim()?.body) && !world.holding; // a liftable prop under the crosshair claims the press

  function press(e) {
    if (S.down) return; const h = claim() ? aim() : null; if (!h) return;
    S.key = e.type === 'keydown';
    e.stopImmediatePropagation(); e.preventDefault?.();
    S.down = true; S.t = 0; S.held = false;
    if (tryGrab()) S.held = true; // one press: it comes to hand at once and stays (the next press puts it down)
  }
  function release(e) {
    if (!S.down) return;
    if (e && ((e.type === 'mouseup' && S.key) || (e.type === 'keyup' && !S.key))) return; // the other input does not end this press
    if (e?.type === 'mouseup' || e?.type === 'keyup') e.stopImmediatePropagation?.();
    const wasHeld = S.held; S.down = false; S.held = false;
    if (!wasHeld && live()) player.onInteract?.(); // a tap: the usual poke / slap, just late by the wait. (A grab stays: it is a toggle.)
  }
  addEventListener('keydown', (e) => {
    if (!canHandle()) return;
    if (e.code === 'KeyE' && !e.repeat) { if (world.holding && !S.down) { e.stopImmediatePropagation(); if (live() && !(portable() && ctx.travelHeld?.())) letGo(); } else press(e); } // E again: put it down
    else if (e.code === 'KeyE' && S.down) e.stopImmediatePropagation();
    else if (e.code === 'KeyG' && !e.repeat && beginThrow()) { e.preventDefault(); e.stopImmediatePropagation(); }
    else if (e.code === 'KeyF' && !e.repeat && world.holding) useHeld(e.shiftKey ? 'thrust' : 'swing'); // (F, a click, or right click: use the tool you carry)
    else if (e.code === 'KeyR' && !e.repeat && (canTurn() || canAnchor())) {
      turnStart = performance.now();
      e.stopImmediatePropagation();
    }
  }, true);
  addEventListener('keyup', (e) => { if (e.code === 'KeyE') release(e);
    if (e.code === 'KeyR' && turnStart !== null) {
      const long = performance.now() - turnStart >= 450;
      turnStart = null;
      if (canHandle()) {
        if (long && canAnchor()) anchor();
        else turnHeld('flip');
      }
      e.stopImmediatePropagation();
    }
    if (e.code === 'KeyG' && finishThrow()) e.stopImmediatePropagation(); }, true);
  addEventListener('mousedown', (e) => {
    if (!canHandle()) return;
    // carrying something: a click uses the tool (right click too); a click with something that is not a tool puts it down
    if (world.holding && player.locked && !S.down && (e.button === 0 || e.button === 2)) {
      e.stopImmediatePropagation(); e.preventDefault?.();
      if (tools.held() || e.button === 2) useHeld('thrust');
      else if (live()) letGo();
      return;
    }
    if (e.button === 0 && player.locked) press(e);
  }, true);
  addEventListener('wheel', (e) => { if (!(world.holding || world.offhand) || !player.locked || !live()) return; const s = Math.sign(e.deltaY || e.deltaX); if (!s) return; if (turnHeld(e.shiftKey ? 'tilt' : 'yaw', s * Math.PI / 8)) e.preventDefault?.(); }, { capture: true, passive: false });
  addEventListener('contextmenu', (e) => { if (player.locked) e.preventDefault(); });
  addEventListener('mouseup', (e) => { if (e.button === 0) release(e); }, true);
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) doinking.cancel(); });
  addEventListener('blur', () => { S.down = false; S.held = false; turnStart = null; doinking.cancel(); }); // (what you hold stays held: a grab is a toggle)

  const backpack = createBackpack({
    world, persistence, player, canUse: live, buildScenery: ctx.buildScenery,
    resetInput: () => { doinking.cancel(); S.down = S.held = false; lastFeet.copy(player.position); },
    setGrip: (held) => fp.setHold(held ? { grip: 1, spread: 0.3 } : null),
  });
  return {
    world, group, registerScenery, portable, backpack, spawn, canAnchor, anchor,
    // the diagnostics / other lanes' handle (interfaces.md section 3)
    ...Object.fromEntries(['registerBody', 'defineKind', 'impulse', 'counts', 'remove', 'on', 'surfaceAt', 'resetAll'].map((k) => [k, (...a) => world[k](...a)])),
    get colliders() { return world.colliders; },
    pick: (o, d, reach) => world.pick(o, d, reach),
    pre(dt) {
      if (!ctx.entered()) return;
      if (ctx.uiOpen?.()) doinking.cancel();
      if (transitions.busy) {
        doinking.cancel();
        fp.wield = null;
        fp.heldCenter = null;
        fp.throwCharge = 0;
        refreshThrow();
        if (travelling()) {
          if (arrived !== transitions.active) world.holding.object.visible = false;
          world.releaseOff(0);
        } else if (world.holding || world.offhand) dropAll();
        return;
      }
      arrived = null;
      const distance = lastFeet.distanceTo(player.position);
      lastFeet.copy(player.position);
      if (world.holding && live() && distance > 0 && distance < 0.75) persistence.effort(world.holding, 0.32 * distance);
      if (realms.has(ctx.realm())) world.step(dt);
      tools.update(dt);
      doinking.update(dt);
      fp.wield = doinking.handPose();
      fp.heldCenter = world.holding?.center ?? null;
      fp.throwCharge = doinking.progress();
      effects.update(dt);
      refreshThrow();
      persistence.update(dt);
    },
    onRealm(r) {
      persistence.save();
      turnStart = null;
      doinking.cancel();
      if (!travelling()) dropAll();
      // A destination can be visited first after a reload, before the original scenery was built.
      for (const origin of persistence.originsFor(r)) ctx.buildScenery?.(origin);
      world.realm = r;
      S.down = S.held = false;
      showProps();
    },
    tools, useHeld, holdingTool: () => !!tools.held(), turnHeld, canTurn,
    holdingOff: () => !!world.offhand, letGo,
    onTeleport() {
      doinking.cancel();
      S.down = S.held = false;
      lastFeet.copy(player.position);
      if (!travelling()) { dropAll(); return; }
      const b = world.holding;
      b.realm = world.realm;
      world.stepHeld(b, 0, true);
      b.recovery = { p: b.object.position.clone(), q: b.object.quaternion.clone() };
      b.object.visible = true;
      arrived = transitions.active;
      if (b.opts.persist) persistence.save();
    },
    /** the hint word at a prop ('' when none); only asked when nothing else is usable */
    hint() {
      if (world.holding) return world.holding.opts.hint ?? (tools.held() ? '' : 'release');
      const target = aim()?.body;
      if (target?.anchored) return target.opts.persist ? (assist ? 'hold turn to unanchor' : 'hold R to unanchor') : '';
      return world.canLift(target) ? target.opts.hint ?? 'hold' : world.offhand ? 'release' : '';
    }, // (a tool in hand: E / click uses it, nothing to say)
    /** a poke / slap at a prop: it takes the hit (hook for fp.reach target.onHit); null if no prop in reach */
    reactionAt() {
      const h = aim(); if (!h || world.holding) return null; const b = h.body;
      return { kind: 'body', pat: false, style: b.grab && b.ext.y < 0.3 ? 'poke' : 'slap', onHit: (style) => { camera.getWorldDirection(push); world.shove(b, push, (style === 'poke' ? 1.0 : 3.2) * Math.sqrt(b.mass)); persistence.effort(b, style === 'poke' ? 0.12 : 0.35); /* contract: a slap sends it 3.2 / sqrt(mass) m/s, a poke 1.0 */ } };
    },
    holdStart() { return tryGrab(); }, // touch: the X button went down on a prop (grabs at once; it stays held when the thumb lifts)
    holdEnd() { letGo(); },            // touch: the next tap on X (puts it down; an empty main hand: the off hand lets go)
    canGrab: claim,                    // a liftable prop is under / near the crosshair and your hand is empty
    beginThrow, finishThrow, cancelThrow: doinking.cancel,
    charging: doinking.charging, chargeProgress: doinking.progress,
    throwHeld(effort = 0) {
      if (!canHandle() || !doinking.launch(effort)) return false;
      fp.playThrow();
      fp.setHold(null);
      return true;
    },
  };
}
