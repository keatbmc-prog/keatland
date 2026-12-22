// The forging itself: the steel you can pick up (bars, a flat bar, a railroad spike, an old file), the hammer
// and the tongs (tools on the grabbable physics, src/fun/physics/tools.js), and what happens between them:
//   - carry a bar by hand while it is cold; grab it hot and it burns (you drop it, it hisses)
//   - tongs: "use" grips the bar you aim at by its nearer end, and the tongs go to your other hand (low on the left), so your
//     main hand is free for the hammer, the blower's crank, the grinder's switch. Held there, the steel lies on the anvil's face
//     when you look at the anvil, and in the coals when you look at the fire. With the main hand empty, the grab button's
//     press opens the jaws (the steel stays where it lies) and the tongs come back to the main hand; the next press puts them down
//   - hammer: "use" swings at what you aim at. Steel on the anvil's face: hot = it moves where you hit it
//     (thinner, wider, longer; near an end it draws a point; on an edge it bevels and sweeps), cold = it rings
//     and sparks and nothing changes. Over the horn it curves. The bare anvil sings. Wood and dirt thunk.
//   - heat: the coals (hotter when you crank the blower), cooling in the air, the quench (steam, hiss, ripples)
//   - the belt grinder (when it runs) and the whetstone take the scale off, bevel the edge facing them, polish
import * as THREE from 'three';
import { Workpiece } from './metal.js';
import { SM, SPOTS, V, W } from './layout.js';
import { Bin, box, cyl, C } from './kit.js';
import { toolPose } from '../fun/physics/tools.js';
import { attachComponent, equipmentKind } from './crafting.js';
import { applyRecord, CAP } from './persist.js';

const _ax = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _up = new THREE.Vector3(0, 1, 0);
const local = (p, o = new THREE.Vector3()) => o.copy(p).sub(SM);
const inRect = (l, r, m = 0) => l.x > r.x0 - m && l.x < r.x1 + m && l.z > r.z0 - m && l.z < r.z1 + m;

export function toolMaterial(quality) { return quality.mobile ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.55, envMapIntensity: 1.1 }); }
/** a cross-peen hammer: grip at the origin, the handle runs along -Z, the head across Y (face down at -Y) */
export function hammerGeometry() {
  const b = new Bin();
  const h = cyl(0.015, 0.012, 0.33, 0, 0, -0.165, 8, Math.PI / 2); h.scale(0.75, 1, 1); b.add(h, C(0x8a6a44));
  b.add(box(0.036, 0.1, 0.036, 0, 0.005, -0.31), C(0x2a2a2e)); b.add(box(0.04, 0.012, 0.04, 0, -0.049, -0.31), C(0x9a9aa0)); b.add(box(0.012, 0.024, 0.036, 0, 0.064, -0.31), C(0x3a3a3e));
  return b.mesh(null).geometry;
}
/** tongs: the reins along -Z from the hand, the jaws at z = -0.47 */
export function tongsGeometry() {
  const b = new Bin();
  for (const s of [-1, 1]) { const r = box(0.009, 0.012, 0.4, s * 0.012, 0, -0.17, 0, s * 0.03, 0); b.add(r, C(0x24221f)); const j = box(0.012, 0.016, 0.11, s * 0.004, 0, -0.42, 0, -s * 0.06, 0); b.add(j, C(0x1c1a18)); const lip = box(0.006, 0.018, 0.03, s * 0.008, 0, -0.475, 0, 0, 0); b.add(lip, C(0x1c1a18)); }
  b.add(cyl(0.011, 0.011, 0.03, 0, 0, -0.36, 8, 0, 0, Math.PI / 2), C(0x3a3632));
  return b.mesh(null).geometry;
}

export function buildWork({ root, quality, physics, stations: S, fx, sounds, camera, player, fp, audio, collision, mark, changed, saved }) {
  const world = physics.world, tools = physics.tools, mob = !!quality.mobile, assist = !!quality.touch;
  const tm = toolMaterial(quality);
  // every piece of steel in the shop, at most MAX (the phone keeps fewer); persist.js keeps them between visits
  const pieces = [], MAX = CAP;
  const onFace = SPOTS.anvil.face, onHorn = SPOTS.anvil.horn;

  // ---------------------------------------------------------------- the steel
  const settle = (b) => { world.settle(b); };
  let serial = 0; const now = () => Date.now() + (serial++) * 1e-3; // (a strict order, even within one millisecond)
  const BODY = { realm: 'smithy', turn: true, place: true };
  const bodyFor = (wp) => {
    wp.mesh.updateMatrixWorld(true);
    const body = world.add(wp.mesh, { ...BODY, mass: wp.mass, metal: wp.material === 'steel',
      id: 'smithy:' + wp.kind + ':' + wp.id });
    wp.body = body; wp.syncBody();
    return body;
  };
  const worked = (p) => p.transformed || p.strikes > 0 || p.ground > 0 || p.hardened || p.fromDemo || p.displayed != null;
  function detachBody(wp) {
    tools.specs.delete(wp.body);
    world.remove(wp.body); wp.body = null;
    pieces.splice(pieces.indexOf(wp), 1);
  }
  function discard(wp) {
    detachBody(wp);
    wp.mesh.geometry.dispose();
    for (const c of wp.components) c.piece.mesh.geometry.dispose();
  }
  // Renew loose stock at capacity. Worked pieces and assemblies stay until reclaimed.
  const reclaimable = p => p.body && !p.body.held && !p.clamped && !worked(p);
  function room(skip = null) {
    const stock = pieces.filter(p => p.body);
    if (stock.length < MAX) return true;
    const old = stock.filter(p => p !== skip && reclaimable(p))
      .sort((a, b) => a.touched - b.touched)[0];
    if (!old) return false;
    discard(old);
    return true;
  }
  function addExisting(wp) {
    root.add(wp.mesh);
    bodyFor(wp); wp.touched = now();
    pieces.push(wp);
    if (wp.displayed != null) wp.body.anchored = true;
    else settle(wp.body);
    return wp;
  }
  function addPiece(kind, at, yaw = 0, rec = null) {
    if (!room()) return null;
    const wp = new Workpiece(kind, { quality });
    wp.mesh.position.copy(at); wp.mesh.rotation.y = yaw;
    if (rec && !applyRecord(wp, rec)) wp.mesh.position.copy(at);
    for (const c of rec?.components ?? []) {
      const child = new Workpiece(c.piece.kind, { quality });
      applyRecord(child, c.piece, true);
      attachComponent(wp, child, c.joint, c.at);
    }
    return addExisting(wp);
  }
  if (saved?.pieces.length) {
    saved.pieces.slice(0, MAX).sort((a, b) => a.touched - b.touched)
      .forEach((r, i) => addPiece(r.kind, W(0.1 + (i % 6) * 0.25, 0.62, -4.25), 0, r));
  } else if (!saved?.empty) {
    addPiece('bar', W(0.45, 0.62, -4.25), 0.08);
    addPiece('flat', W(1.1, 0.62, -4.22), -0.12);
    addPiece('spike', W(-0.42, 0.8, -1.78), 1.4);
    addPiece('file', W(5.42, 0.95, -0.85), 1.45);
  }
  const pieceOf = (b) => pieces.find((p) => p.body === b) ?? null;

  // ---------------------------------------------------------------- the hammer and the tongs
  const hammer = new THREE.Mesh(hammerGeometry(), tm); hammer.name = 'smithy:hammer'; hammer.castShadow = true;
  hammer.position.copy(W(-0.75, 0.78, -1.98)); hammer.rotation.set(0, 0.5, Math.PI / 2); root.add(hammer); hammer.updateMatrixWorld(true);
  const hb = world.add(hammer, { realm: 'smithy', mass: 1.0, metal: true, place: true, id: 'smithy:hammer', hold: { dist: 0.5, drop: 0.2, side: quality.touch ? 0.2 : 0.24, q: toolPose(0.35, 0.55, -0.1), pitch: 0.3, passive: true } }); settle(hb);
  const tongs = new THREE.Mesh(tongsGeometry(), tm); tongs.name = 'smithy:tongs'; tongs.castShadow = true;
  tongs.position.copy(W(-0.5, 0.76, -2.02)); tongs.rotation.set(0, -1.2, Math.PI / 2); root.add(tongs); tongs.updateMatrixWorld(true);
  const tb = world.add(tongs, { realm: 'smithy', mass: 0.8, metal: true, place: true, id: 'smithy:tongs', hold: { dist: 0.58, drop: 0.3, side: 0.16, q: toolPose(0.1, 0, 0), pitch: 0.9, passive: true },
    // in the other hand: low on the left, the jaws angled in so the steel crosses into view
    offHold: { dist: 0.5, drop: 0.3, side: quality.touch ? 0.17 : 0.22, q: toolPose(0.15, -0.32, 0), pitch: 0.6 }, offAim: (b, T, q) => offAim(b, T, q) }); settle(tb);

  // what the view ray finds: a bar (ring, side, mode), the bare anvil, something else, or air
  const aimBar = (tolAdd, reach = 2.3, skip = null, clamped = false) => {
    const o = camera.position, d = camera.getWorldDirection(_d); let best = null;
    for (const wp of pieces) {
      if (wp === skip || wp.demo || wp.displayed != null || !wp.body || (wp.clamped && !clamped) || (wp.body.held && !(clamped && wp.body.pinned))) continue;
      if ((wp.clamped ? wp.ringWorld(wp.n >> 1, _w) : wp.body.center).distanceTo(o) > reach + 0.5) continue;
      wp.mesh.updateMatrixWorld();
      for (let i = 0; i <= wp.n; i++) {
        const c = wp.ringWorld(i, _w); _v.copy(c).sub(o); const t = _v.dot(d); if (t < 0.2 || t > reach) continue;
        const perp = _v.addScaledVector(d, -t).length(), tol = Math.max(wp.w[i] / 2, 0.012) + tolAdd;
        if (perp < tol && (!best || t < best.t - 0.02 || (Math.abs(t - best.t) < 0.02 && perp < best.perp))) best = { wp, i, t, perp, c: c.clone() };
      }
    }
    return best;
  };
  const aimStrike = () => {
    const o = camera.position, d = camera.getWorldDirection(_d).clone();
    const hit = aimBar(assist ? 0.07 : 0.035, 2.3, null, true); // (the steel in the tongs too: held on the anvil by your other hand)
    if (hit) {
      const { wp } = hit, yTop = hit.c.y + wp.t[hit.i] / 2;
      const P = d.y < -0.08 ? o.clone().addScaledVector(d, (yTop - o.y) / d.y) : o.clone().addScaledVector(d, hit.t);
      const nr = wp.nearest(P), lp = local(P), lb = (wp.clamped ? hit.c.y - wp.t[hit.i] / 2 : wp.body.bottom) - SM.y;
      const mode = inRect(lp, onFace, 0.012) && Math.abs(lb - onFace.y) < 0.06 ? 'face' : inRect(lp, onHorn, 0.03) && Math.abs(lb - onHorn.y) < 0.08 ? 'horn' : 'soft';
      return { kind: 'bar', wp, ring: nr.ring, side: nr.side, mode, point: P.setY(yTop) };
    }
    if (d.y < -0.05) { const tt = (SM.y + onFace.y - o.y) / d.y; if (tt > 0 && tt < 2.3) { const P = o.clone().addScaledVector(d, tt); if (inRect(local(P), onFace, 0.01)) return { kind: 'anvil', point: P }; } }
    const pr = collision.probe(o, d, 2.0); if (pr) return { kind: 'soft', point: o.clone().addScaledVector(d, pr.d) };
    return { kind: 'air', point: o.clone().addScaledVector(d, 1.0) };
  };
  const strikes = { count: 0, last: null };
  /** one blow (also used by the demonstration, with its own aim) */
  function applyStrike(hit, power = 1) {
    strikes.count++; strikes.last = { kind: hit.kind, mode: hit.mode, ring: hit.ring, side: hit.side };
    const P = hit.point, lp = local(P);
    if (hit.kind === 'bar') {
      const wp = hit.wp;
      if ((!wp.body && !wp.demo) || wp.components.length || wp.displayed != null) { sounds.strike(P, 'cold', 0.55); return null; }
      const r = wp.strike(hit.ring, hit.side, hit.mode, power), hot = r.plastic > 0.04; wp.touched = now();
      strikes.last.moved = r.moved;
      if (r.moved && !wp.demo) { wp.transformed = true; mark('strike', wp, P, hit.ring); changed(); }
      sounds.strike(P, wp.material === 'wood' ? 'soft' : hit.mode === 'soft' ? (hot ? 'hot' : 'soft') : hot ? 'hot' : 'cold', power);
      if (hot) fx.scale(lp, Math.round(5 + r.plastic * 18 * power)); else if (hit.mode !== 'soft' && wp.material === 'steel') fx.scale(lp, 5, 0.5);
      if (!wp.demo && !wp.clamped) { const b = wp.body; world.wake(b); b.vel.y += hot ? 0.3 : 0.9; b.vel.x += (Math.random() - 0.5) * 0.15; b.vel.z += (Math.random() - 0.5) * 0.15; }
      player.shake = Math.max(player.shake, hot ? 0.05 : 0.08);
      return r;
    }
    if (hit.kind === 'anvil') { sounds.strike(P, 'anvil', power); fx.scale(lp, 4, 0.5); player.shake = Math.max(player.shake, 0.08); }
    else if (hit.kind === 'soft') sounds.strike(P, 'soft', power);
    return null;
  }
  // the swing (visual only, over the physics pose): wind up, down onto the spot, a bounce, back
  let swing = null;
  const impactPose = (hit, out) => {
    const fwd = camera.getWorldDirection(_v).setY(0).normalize();
    if (hit.kind === 'air') return null;
    _m.lookAt(hit.point.clone().addScaledVector(fwd, 0.31), hit.point, _up); out.q.setFromRotationMatrix(_m); // local -Z along the swing, +Y up: the face comes down flat
    out.p.copy(hit.point).addScaledVector(fwd, -0.31).addScaledVector(_up, 0.055);
    return out;
  };
  tools.registerTool(hb, {
    kind: 'hammer',
    use() { if (swing && swing.t < 0.2) return true; const hit = aimStrike(); swing = { t: 0, hit, done: false, pose: impactPose(hit, { q: new THREE.Quaternion(), p: new THREE.Vector3() }) }; sounds.swish(hammer.position); return true; },
    onDrop() { swing = null; },
  });
  // tongs
  let clamp = null; // { wp, grip (ring index held) }
  const jawLocal = new THREE.Vector3(0, 0, -0.465), relA = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), relB = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0));
  const craftedBasis = new THREE.Quaternion().setFromAxisAngle(_up, Math.PI / 2);
  function grip(wp, holder = tb, jaws = jawLocal, basis = null) {
    const o = camera.position; const d0 = wp.ringWorld(0, _w).distanceTo(o), d1 = wp.ringWorld(wp.n, _v).distanceTo(o);
    const i = world.bodies.indexOf(wp.body); if (i >= 0) world.bodies.splice(i, 1);
    wp.clamped = true; wp.touched = now(); clamp = { wp, holder, jaws, basis, grip: d0 <= d1 ? 0 : wp.n, roll: 0, rollTo: 0 }; sounds.clang(wp.body.center, 0.5);
  }
  function letGo(vel = null) {
    if (!clamp) return; const { wp, holder } = clamp; clamp = null; wp.clamped = false;
    const b = wp.body; if (!world.bodies.includes(b)) world.bodies.push(b);
    b.syncFromObject(); b.state = 'sleep'; world.wake(b); b.vel.copy(vel ?? holder.vel).clampLength(0, 3.5);
  }
  const tongsSpec = (holder, jaws = jawLocal, basis = null) => ({
    kind: holder === tb ? 'tongs' : 'crafted tongs',
    // close on the bar you aim at; the tongs then go to your other hand (the main hand is free)
    actionLabel: () => clamp?.holder === holder ? 'Open' : 'Grip',
    use() {
      if (clamp?.holder === holder) {
        letGo(_v.set(0, 0, 0));
        onSurf = null;
        sounds.clang(holder.object.position, 0.3);
      } else if (!clamp) {
        const hit = aimBar(assist ? 0.1 : 0.06, 2.4);
        if (hit) {
          grip(hit.wp, holder, jaws, basis);
          if (world.holding === holder && world.stow()) fp.setHold(null);
        } else sounds.clang(holder.object.position, 0.15);
      }
      return true;
    },
    onDrop() { if (clamp?.holder === holder) { letGo(); onSurf = null; } },
    // The old empty-right-hand interaction opens the jaws and returns the tool to that hand.
    canOffRelease: () => clamp?.holder === holder,
    offRelease() {
      if (clamp?.holder !== holder) return false;
      letGo(_v.set(0, 0, 0)); onSurf = null;
      sounds.clang(holder.object.position, 0.3);
      if (world.unstow()) fp.setHold({ grip: 1, spread: 0.3 });
      return true;
    },
    // R / the turn button with a bar in the jaws: a quarter turn about its length, the way a smith turns the work
    turn() { if (clamp?.holder !== holder) return false; clamp.rollTo += Math.PI / 2; sounds.clang(tongs.position, 0.2); return true; },
    canTurn: () => clamp?.holder === holder,
  });
  tools.registerTool(tb, tongsSpec(tb));
  // ---- the off hand's tongs over the anvil or the fire: where the steel lies (null: low on the left, in the air)
  let onSurf = null; const lastForge = new THREE.Vector3(), forgeDir = new THREE.Vector3(0, 0, -1); const _qT = new THREE.Quaternion(), _rel = new THREE.Vector3(), _M = new THREE.Vector3(), _eu = new THREE.Euler();
  const surfaceAim = () => {
    const o = camera.position, d = camera.getWorldDirection(_d);
    const hit = (r, y, m) => { if (d.y > -0.05) return null; const t = (SM.y + y - o.y) / d.y; if (t < 0 || t > 2.5) return null; const l = local(_v.copy(o).addScaledVector(d, t)); return inRect(l, r, m) ? l.clone() : null; };
    const F = SPOTS.forge.bed;
    const horn = hit(onHorn, onHorn.y, 0.01); if (horn) return { at: 'horn', l: horn };
    let l = hit(onFace, onFace.y, onSurf === 'anvil' ? 0.4 : 0.25); if (l) return { at: 'anvil', l };
    l = hit(F, F.y, onSurf === 'forge' ? 0.35 : 0.2); if (l) return { at: 'forge', l };
    // in the fire, it stays in the fire while you turn to the blower's crank (or glance about): until you look well away or walk off
    if (onSurf === 'forge') {
      const cx = SM.x + (F.x0 + F.x1) / 2, cz = SM.z + (F.z0 + F.z1) / 2, dx = cx - o.x, dz = cz - o.z, dist = Math.hypot(dx, dz), h = Math.hypot(d.x, d.z);
      if (dist < 2.3 && h > 1e-3 && (dx * d.x + dz * d.z) / (dist * h) > Math.cos(1.35)) return { at: 'forge', l: lastForge, stay: true };
    }
    return null;
  };
  /** the tongs' pose so that the clamped bar's middle sits at world point M, the bar running along the horizontal dir */
  function offAim(b, T, q) {
    if (clamp?.holder !== b || !b.held) return;
    const s = surfaceAim(); onSurf = s?.at ?? null; if (!s) return;
    const wp = clamp.wp, mid = wp.n >> 1, F = SPOTS.forge.bed;
    const dir = _ax;
    if (s.at !== 'forge') { const cx = (onFace.x0 + onFace.x1) / 2; dir.set(Math.sign(cx - (player.position.x - SM.x)) || 1, 0, 0); } // along the face, away from you
    else if (s.stay) dir.copy(forgeDir); else { camera.getWorldDirection(dir).setY(0).normalize(); dir.set(-dir.z, 0, dir.x); } // across the fire, so the bar and the tongs read from the side
    _qT.setFromEuler(_eu.set(s.at === 'forge' ? -0.3 : 0, Math.atan2(-dir.x, -dir.z), 0, 'YXZ')); q.copy(_qT); // (over the fire the reins rise toward your hand, over the forge's rim)
    const r = clamp.rollTo, half = Math.abs(Math.cos(r)) * wp.t[mid] / 2 + Math.abs(Math.sin(r)) * wp.w[mid] / 2;
    if (s.at === 'anvil') _M.set((onFace.x0 + onFace.x1) / 2, onFace.y + half + 0.003, (onFace.z0 + onFace.z1) / 2);
    else if (s.at === 'horn') _M.set((onHorn.x0 + onHorn.x1) / 2, onHorn.y + half + 0.003, (onHorn.z0 + onHorn.z1) / 2);
    else { if (s.l !== lastForge) lastForge.copy(s.l); _M.set(THREE.MathUtils.clamp(s.l.x, F.x0 + 0.1, F.x1 - 0.1), F.y + 0.1, THREE.MathUtils.clamp(s.l.z, F.z0 + 0.08, F.z1 - 0.08)); } // down in the coals
    _M.add(SM);
    // object position X: jaw = X + qT*jawLocal; bar = jaw - qB*grip; mid = X + qT*jawLocal + qB*(c[mid] - grip). The body centre = X + qT*offset
    const qB = _q.copy(_qT).multiply(clamp.grip === 0 ? relA : relB).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), clamp.roll));
    _rel.copy(wp.centers[mid]).sub(wp.centers[clamp.grip]); _rel.x -= clamp.grip === 0 ? 0.015 : -0.015; _rel.applyQuaternion(qB);
    if (clamp.basis) q.multiply(clamp.basis);
    T.copy(_M).sub(_rel).sub(_w.copy(clamp.jaws).applyQuaternion(q)).add(_v.copy(b.offset).applyQuaternion(q));
  }
  const placeClamped = () => {
    if (!clamp) return;
    const { wp, holder, jaws, basis } = clamp, m = wp.mesh, tool = holder.object;
    tool.updateMatrixWorld();
    const jaw = tool.localToWorld(_w.copy(jaws));
    m.quaternion.copy(tool.quaternion);
    if (basis) m.quaternion.multiply(_q.copy(basis).invert());
    m.quaternion.multiply(clamp.grip === 0 ? relA : relB).multiply(_q.setFromAxisAngle(_ax.set(1, 0, 0), clamp.roll));
    _v.copy(wp.centers[clamp.grip]); _v.x += clamp.grip === 0 ? 0.015 : -0.015; _v.applyQuaternion(m.quaternion);
    m.position.copy(jaw).sub(_v); m.updateMatrixWorld();
  };

  // ---------------------------------------------------------------- reactions: a hot bar in a bare hand, steel landing
  let ouch = null;

  function refreshEquipment(wp) {
    const b = wp.body, kind = equipmentKind(wp);
    if (!b || (b.tool ?? null) === kind) return;
    tools.specs.delete(b); b.tool = null;
    if (!kind) return;
    if (kind === 'crafted tongs') {
      const jaws = wp.centers[wp.n].clone();
      b.opts.hold = { ...tb.opts.hold, q: tb.opts.hold.q.clone().multiply(craftedBasis) };
      b.opts.offHold = { ...tb.opts.offHold, q: tb.opts.offHold.q.clone().multiply(craftedBasis) };
      b.opts.offAim = offAim;
      tools.registerTool(b, tongsSpec(b, jaws, craftedBasis));
      return;
    }
    tools.registerTool(b, { kind, use() {
      if (world.t < (wp.nextUse ?? 0)) return true;
      wp.nextUse = world.t + 0.38;
      if (kind === 'crafted chisel') api.crafting?.use('cut');
      else applyStrike(aimStrike(), Math.min(1, 0.5 + b.mass));
      return true;
    }, turn: (mode, amount) => world.turnHeld(mode, amount, world.offhand === b ? 'left' : 'right') });
  }
  for (const wp of pieces) refreshEquipment(wp);
  world.on('grab', (b) => {
    const wp = pieceOf(b);
    if (!wp) return;
    wp.touched = now();
    if (wp.displayed != null) { wp.displayed = null; changed(); }
    if (wp.maxTemp > 280) ouch = wp;
  });
  world.on('release', (b) => { if (pieceOf(b)) changed(); });
  world.on('impact', (b, { speed = 3 }) => { if (!b.opts.metal) return; sounds.clang(b.center, Math.min(1, speed / 6)); const wp = pieceOf(b); if (wp && wp.maxTemp > 650) fx.scale(local(b.center), 6, 0.4); });

  // ---------------------------------------------------------------- per frame
  const weights = new Float32Array(64), wW = new Float32Array(64); let hiss = 0, hissAt = new THREE.Vector3(), whetT = 0, load = 0;
  const across = new THREE.Vector3(), beltN = new THREE.Vector3(0, 0, 1);
  const sideFacing = (wp, i, n) => { across.set(-wp._tz[i], 0, wp._tx[i]).applyQuaternion(wp.mesh.quaternion); const v = across.dot(n); return Math.abs(v) > 0.55 ? (v < 0 ? 1 : -1) : 0; };
  let smokeT = 0;
  const air = () => ({ forge: 0, water: false });
  function finish(wp, amount, ring) {
    if (amount <= 0) return;
    wp.finish = (wp.finish || 0) + amount;
    if (wp.finish >= 1.35) {
      wp.finish -= 1.35; mark('finish', wp, wp.ringWorld(ring), ring);
      refreshEquipment(wp); changed();
    }
  }
  function update(dt) {
    if (clamp && clamp.roll !== clamp.rollTo) clamp.roll = Math.min(clamp.rollTo, clamp.roll + dt * 9);
    if (ouch) { const b = ouch.body; if (b.held) { world.releaseHand(world.holding === b ? 'right' : 'left', 0); if (!world.holding) fp.setHold(null); b.vel.set((Math.random() - 0.5) * 0.6, 1.1, (Math.random() - 0.5) * 0.6); sounds.sizzle(b.center); audio?.grunt?.(0.7, 1.15); player.shake = Math.max(player.shake, 0.3); fx.smoke(local(b.center), 2); } ouch = null; }
    placeClamped();
    // the hammer's swing over its carried pose
    if (swing) {
      swing.t += dt; const s = swing.t;
      if (!hb.held) swing = null;
      else {
        const restQ = hammer.quaternion.clone(), restP = hammer.position.clone();
        const right = _v.set(1, 0, 0).applyQuaternion(camera.quaternion);
        const wind = { q: new THREE.Quaternion().setFromAxisAngle(right, 0.85).multiply(restQ), p: restP.clone().addScaledVector(_up, 0.08) };
        const imp = swing.pose ?? { q: new THREE.Quaternion().setFromAxisAngle(right, -0.7).multiply(restQ), p: restP.clone().addScaledVector(_up, -0.1) };
        const set = (a, b2, k) => { hammer.quaternion.copy(a.q).slerp(b2.q, k); hammer.position.copy(a.p).lerp(b2.p, k); };
        const rest = { q: restQ, p: restP }, e = (x) => x * x * (3 - 2 * x);
        if (s < 0.08) set(rest, wind, e(s / 0.08));
        else if (s < 0.13) set(wind, imp, (s - 0.08) / 0.05);
        else if (s < 0.2) { set(imp, imp, 1); hammer.position.addScaledVector(_up, Math.sin(((s - 0.13) / 0.07) * Math.PI) * 0.02); }
        else if (s < 0.4) set(imp, rest, e((s - 0.2) / 0.2));
        else swing = null;
        if (swing && !swing.done && s >= 0.13) { swing.done = true; applyStrike(swing.hit); }
      }
    }
    // Carry and swing share the exact hammer grip. Only the hand holding it
    // follows the pose, so the other hand can keep the tongs steady.
    if (world.holding === hb) fp.followHammer(hammer, 'right');
    else if (world.offhand === hb) fp.followHammer(hammer, 'left');
    // heat, quench, grind
    let steamAll = 0, hottest = null, hotT = 520; load = 0;
    for (const wp of pieces) {
      if (wp.components.length) {
        if (wp.maxTemp > 40) wp.heatStep(dt, air);
        for (const { piece } of wp.components) if (piece.maxTemp > 40) piece.heatStep(dt, air);
        continue;
      }
      if (wp.material === 'wood' || wp.displayed != null) continue;
      if (wp.body?.held || wp.clamped || !wp.body?.sleeping) wp.mesh.updateMatrixWorld();
      const c = wp.clamped || wp.demo || !wp.body ? wp.ringWorld(wp.n >> 1, _w) : wp.body.center;
      const lc = local(c, _v), f = SPOTS.forge, q = SPOTS.quench;
      const near = Math.hypot(lc.x - f.x, lc.z - f.z) < 1.4 || Math.hypot(lc.x - q.x, lc.z - q.z) < 0.9;
      if (near || wp.maxTemp > 40) {
        const was = wp.inWater; const r = wp.heatStep(dt, S.env); wp.inWater = r.inWater > 0;
        if (r.forged >= 4 && !wp.heatCredit && !wp.demo) { wp.heatCredit = true; mark('heat', wp, c); changed(); }
        if (r.cooled >= 2 && !wp.quenchCredit && !wp.demo) { wp.quenchCredit = true; mark('quench', wp, c); changed(); }
        if (wp.inWater && !was) S.splash(wp.ringWorld(wp.hottest(), _w));
        if (r.steam > 0) { steamAll += r.steam; for (let i = 0; i <= wp.n; i += 4) if (wp.temp[i] > 110 && S.inWater(wp.ringWorld(i, _w))) { const l = local(_w); if (Math.random() < Math.min(1, r.steam * 0.6)) fx.steam(l.setY(q.water + 0.02), 1, 0.06); hissAt.copy(_w); } if (Math.random() < r.steam * 0.15) sounds.bubble(hissAt); }
        const k = wp.hottest(); if (wp.temp[k] > hotT) { hotT = wp.temp[k]; hottest = { wp, k }; }
        if (!near && wp.maxTemp > 420 && !wp.inWater) { smokeT -= dt; if (smokeT < 0) { smokeT = 0.5; fx.smoke(local(wp.ringWorld(wp.hottest(), _w)).add(_v.set(0, 0.03, 0)), 1); } }
      }
      if (wp.body && (wp.body.held || wp.clamped)) { // on the belt, on the stone
        let g = 0, h = 0, gi = -1; const n = wp.n;
        for (let i = 0; i <= n; i++) { const p = wp.ringWorld(i, _w); weights[i] = S.grindAt(p); wW[i] = S.whetAt(p); if (weights[i]) { g++; gi = i; } if (wW[i]) h++; }
        if (g) { const side = sideFacing(wp, gi, beltN); finish(wp, wp.grind(weights.subarray(0, n + 1), side, dt, 1), gi); load = Math.min(1, g / 5); const sp = local(wp.ringWorld(gi, _w)); sp.z = -3.6; fx.grind(sp, _d.set(0, -0.55, 1).normalize(), mob ? 2 : 4); }
        const vel = wp.clamped ? clamp.holder.vel.length() : wp.body.vel.length();
        if (h && vel > 0.12) { const side = sideFacing(wp, wp.n >> 1, _up); finish(wp, wp.grind(wW.subarray(0, n + 1), side, dt, 0.3), wp.n >> 1); whetT -= dt; if (whetT < 0) { whetT = 0.22; sounds.whet(wp.ringWorld(wp.n >> 1, _w), Math.min(1, vel)); } }
      }
    }
    hiss = THREE.MathUtils.damp(hiss, Math.min(1, steamAll * 0.8), 8, dt); api.hissPeak = Math.max(api.hissPeak, hiss); if (load > 0) api.grindT += dt; sounds.hiss(hissAt, hiss);
    sounds.grinder(W(SPOTS.grinder.x, 1.1, -3.9), S.grinderOn, Math.max(load, api.demoLoad));
    if (hottest) { S.hotLight.position.copy(local(hottest.wp.ringWorld(hottest.k, _w))); S.hotLight.intensity = Math.pow((hotT - 500) / 800, 1.4) * 5; } else S.hotLight.intensity = 0;
  }
  function restock(kind = null, at = W(0.62 + (Math.random() - 0.5) * 0.4, 0.66, -4.24)) {
    const wp = addPiece(kind ?? (Math.random() < 0.5 ? 'bar' : 'flat'), at, (Math.random() - 0.5) * 0.3);
    if (!wp) { sounds.strike(at, 'soft', 0.25); return null; }
    if (wp.material === 'steel') sounds.clang(at, 0.6);
    world.wake(wp.body); changed(); return wp;
  }
  /** The demonstration piece can be picked up and worked like any other steel. */
  function adopt(wp) {
    if (wp.body) return wp;
    // The demonstration already registers the animated blank for heating.
    // Its finished workpiece must occupy a single stock/save slot.
    const index = pieces.indexOf(wp);
    if (index !== -1) pieces.splice(index, 1);
    if (!room()) { wp.mesh.removeFromParent(); wp.mesh.geometry.dispose(); return null; }
    wp.demo = false; wp.fromDemo = true;
    addExisting(wp); world.wake(wp.body); changed(); return wp;
  }
  S.aims.push({ id: 'stock', at: V(0.25, 0.9, -4.3), r: 0.3, reach: 2.2, label: () => pieces.filter(p => p.body).length < MAX || pieces.some(reclaimable) ? 'take' : 'reclaim a piece to make room', touch: 'poke', run: restock });
  const api = { demoLoad: 0, hissPeak: 0, grindT: 0, pieces, hammer: hb, tongs: tb, update, applyStrike, aimStrike, strikes, restock, adopt, MAX, room, discard, detachBody, addExisting, refreshEquipment, get clamp() { return clamp; }, get onSurface() { return onSurf; }, grip, letGo, pieceOf, toolMaterial: tm };
  return api;
}
