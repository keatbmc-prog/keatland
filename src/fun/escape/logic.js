// Boundary escapes (We Have Fun Here, 04): the rules, with no rendering, so tools/test-fun-escape.mjs runs them
// in node. A few awkward places in the cavern give way if you really work at them; you come out under (or over)
// the world on a scrap of floor nobody finished, and after a little while (or as soon as you fall off it, or
// wander off) something reels you back and drops you onto a safe floor in the cave.
//
// Both moves are transitions.ride()s (portals and other lanes are inert meanwhile; `end` always teleports), so
// recovery is guaranteed: the retrieval ride's end() puts you on a floor caveFloor() says is walkable whatever
// happened during it, and every state has a hard time limit. Player.teleport is the only position write.
//
// Entry: the movement lane's player.state ('squeeze' | 'crawl' | 'mantle') inside a gap's volume (the mouth on the approach side, 1 m back) for
// SQUEEZE_TIME; feet RISE m up inside the daylight shaft by any means; or (works without the movement lane)
// pushing straight into a gap, blocked and unbroken, for PRESS_TIME.
import { caveFloor, caveSDF } from '../../world/cavern/plan.js';

export const T = {
  PRESS_TIME: 2.4, SQUEEZE_TIME: 0.35, NEAR: 0.85, APPROACH: 1.0, INTO: 0.85,
  POP: 0.45,            // s: the lurch through
  ROAM: 14,             // s outside before you are fetched (the failsafe timer)
  CATCH_DROP: 6,        // m below the scrap of floor = fell off: fetched
  CATCH_FAR: 30,        // m from where you came out: fetched
  RET: 3.7,             // s: the retrieval ride (contract: < 4 s)
  HARD_LIMIT: 25,       // s in any non-idle state (contract watchdog)
  WORLD_Y: -40, WORLD_R: 300, WORLD_C: [-20, -16],
};
const EYE = 1.7, G = 22;
const ease = (u) => u * u * (3 - 2 * u), cl = (u) => Math.min(1, Math.max(0, u));

// the scrap of floor outside: 1 m cells, ragged unloaded edge, a few holes; one source for mesh and collision
const hash = (i, j, s) => { const h = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); };
export const VOID_R = 9;
export function voidCells(seed) {
  const out = [];
  for (let j = -VOID_R; j < VOID_R; j++) for (let i = -VOID_R; i < VOID_R; i++) {
    const d = Math.hypot(i + 0.5, j + 0.5), h = hash(i, j, seed);
    if (d > 3.5 && d > 4.5 + 4.5 * hash(i >> 1, j >> 1, seed + 9)) continue; // unloaded edge, in 2 m chunks
    if (d > 3.5 && h < 0.04) continue;                                       // a missing tile
    out.push({ i, j, miss: h > 0.93 ? 1 : 0 });                               // a few magenta tiles
  }
  return out;
}

// distance to the xz segment a→b
export function segDist(x, z, ax, az, bx, bz) {
  const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1e-9;
  const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2));
  return Math.hypot(x - (ax + ex * t), z - (az + ez * t));
}
/** True on the approach-side mouth and in the crack: a capsule from 1 m back of the mouth to the crack. */
export function inGapZone(g, x, z) {
  if (g.kind === 'climb') return Math.hypot(x - g.mouth[0], z - g.mouth[1]) < g.r;
  return segDist(x, z, g.mouth[0] - g.dir[0] * T.APPROACH, g.mouth[1] - g.dir[1] * T.APPROACH, g.crack[0], g.crack[1]) <= g.r;
}

// a rocky shelf at the back of the daylight shaft, top at 1.4 m. Offset so the safe landing at (0.5, 27.4) is not on it.
// no lower tread: a 0.7 m step would make 1.4 m a walk-up, and ordinary walking must never trigger an escape.
// jump + mantle (mid-air reach 2.45 m) or a stack gets you on top; the 0.8 m step-up cannot.
export const SHAFT_LEDGE = { x: 0.5, z: 28.4, r: 0.45, top: 1.4 };
export function shaftLedgeGround(x, z) {
  return Math.hypot(x - SHAFT_LEDGE.x, z - SHAFT_LEDGE.z) <= SHAFT_LEDGE.r ? SHAFT_LEDGE.top : null;
}

export function makeEscapeLogic({ collision, player, transitions, safeFloor = caveFloor }) {
  const gaps = [];
  // contract: addGap({ id, center, radius, normal, outside: { y } }); normal = the way into the gap (out of the cave)
  function addGap({ id, kind = 'squeeze', center, radius = T.NEAR, normal = { x: 0, z: -1 }, crack, outside = {}, edge = null }) {
    const g = { id, kind, mouth: [center.x, center.z], r: radius, dir: [normal.x, normal.z], crack: crack ? [crack.x, crack.z] : null, under: outside.under ?? 2.7, y: outside.y ?? null, rise: outside.rise ?? 1.4, edge };
    gaps.push(g); return g;
  }
  const safeSpots = [];
  function addSafeSpot(x, z, yaw) { const f = safeFloor(x, z); if (f !== null) safeSpots.push({ x, z, yaw, y: f }); return f !== null; }
  collision.addGround(shaftLedgeGround);

  const fx = { chroma: 0, warp: 0, fade: 0, roll: 0, fov: 1, stutter: 0, strain: 0 };
  const V = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }; // the camera during our rides
  const S = { state: 'idle', t: 0, total: 0, gap: null, press: 0, pressing: null, count: 0, why: null, origin: { x: 0, z: 0 }, slabY: 0, cells: [], cellSet: new Set(), came: { x: 0, z: 0 }, selfTp: false, last: null, safe: null, prevX: 0, prevZ: 0 };
  const voidGround = (x, z) => {
    if (S.state !== 'pop' && S.state !== 'out') return null;
    return S.cellSet.has(Math.floor(x - S.origin.x) * 1000 + Math.floor(z - S.origin.z)) ? S.slabY : -1000; // off the edge: all the way down
  };
  let added = false;
  const addGround = () => { if (!added) { collision.addGround(voidGround); added = true; } };
  const removeGround = () => { if (added) { const k = collision.grounds.indexOf(voidGround); if (k >= 0) collision.grounds.splice(k, 1); added = false; } };
  const resetFx = () => { fx.chroma = fx.warp = fx.fade = fx.roll = fx.stutter = fx.strain = 0; fx.fov = 1; };
  const tp = (x, y, z, yaw, pitch) => { S.selfTp = true; try { player.teleport(vec(x, y, z), yaw, pitch); } finally { S.selfTp = false; } };
  const tv = player.position.clone ? player.position.clone() : { x: 0, y: 0, z: 0 };
  function vec(x, y, z) { tv.x = x; tv.y = y; tv.z = z; return tv; }
  const camFromPlayer = () => { V.x = player.position.x; V.y = player.position.y + (player.eye ?? EYE); V.z = player.position.z; V.yaw = player.yaw; V.pitch = player.pitch; };

  function popOut(g) {
    const p = player.position;
    S.gap = g; S.state = 'pop'; S.t = 0; S.total = 0; S.press = 0; S.pressing = null; S.count++; S.why = null; fx.strain = 0;
    if (g.kind === 'climb') { S.origin.x = g.mouth[0]; S.origin.z = g.mouth[1] + 1; S.slabY = g.y ?? 17.5; }
    else { S.origin.x = g.crack[0] + g.dir[0] * 1.5; S.origin.z = g.crack[1] + g.dir[1] * 1.5; S.slabY = g.y ?? ((safeFloor(g.mouth[0], g.mouth[1]) ?? p.y) - g.under); }
    S.cells = voidCells(S.count * 3 + g.id.length);
    if (g.edge) { const [nx, nz, d] = g.edge; S.cells = S.cells.filter((c) => (S.origin.x + c.i + 0.5 - g.mouth[0]) * nx + (S.origin.z + c.j + 0.5 - g.mouth[1]) * nz <= d); } // a straight cut: the map's edge
    S.cellSet = new Set(S.cells.map((c) => c.i * 1000 + c.j));
    addGround(); camFromPlayer();
    const x0 = V.x, z0 = V.z;
    transitions.ride({ name: 'escape', dur: T.POP, step(t) { // a shove into the gap, the picture tearing
      const k = t / T.POP; fx.chroma = Math.sin(k * Math.PI) * 1.2; fx.warp = Math.sin(k * Math.PI) * 0.6; fx.stutter = 1 - k;
      if (g.kind === 'squeeze') { V.x = x0 + g.dir[0] * 0.5 * k; V.z = z0 + g.dir[1] * 0.5 * k; } else V.y += 0.02;
    }, end() { // through: drop onto the scrap of floor
      const x = g.kind === 'squeeze' ? g.crack[0] + g.dir[0] * 0.6 : g.mouth[0], z = g.kind === 'squeeze' ? g.crack[1] + g.dir[1] * 0.6 : g.mouth[1];
      tp(x, S.slabY, z, player.yaw, player.pitch);
      S.state = 'out'; S.t = 0; S.came.x = x; S.came.z = z; resetFx(); fx.chroma = 0.12;
      if (player.fun) player.fun.glitch = true;
    } });
  }
  function nearestSafe(x, z) { let b = null, bd = Infinity; for (const s of safeSpots) { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; b = s; } } return b; }
  function dropTop(s) { let y = s.y + EYE; while (y < s.y + 9 && caveSDF(s.x, y + 0.3, s.z) < -0.3) y += 0.3; return y; } // as high as there is air
  function retrieve(why = 'manual') {
    if (S.state === 'retrieve') return true;
    if (S.state === 'idle') return false;
    S.state = 'retrieve'; S.why = why; S.t = 0; camFromPlayer();
    const s = S.safe = nearestSafe(S.came.x, S.came.z) ?? nearestSafe(0, 25);
    const x0 = Number.isFinite(V.x) ? V.x : s.x, y0 = Number.isFinite(V.y) ? V.y : s.y + 5, z0 = Number.isFinite(V.z) ? V.z : s.z, yaw0 = V.yaw, p0 = V.pitch;
    const top = dropTop(s), eyeY = s.y + EYE;
    const ok = transitions.ride({ name: 'retrieve', dur: T.RET, step(t) {
      fx.stutter = 0; fx.roll = 0; fx.fov = 1;
      if (t < 0.6) { // the world notices: freeze, stutter, tear
        const k = t / 0.6; fx.stutter = 1; fx.chroma = 0.3 + 1.2 * k; fx.warp = 0.3 * k; V.x = x0; V.y = y0; V.z = z0;
      } else if (t < 1.8) { // reeled up and backwards, spinning, into the dark
        const k = (t - 0.6) / 1.2, e = k * k * k;
        fx.roll = e * Math.PI * 1.5; fx.fov = 1 + 0.45 * e; fx.fade = ease(cl(k * 1.4)); fx.chroma = 1.5 * (1 - k) + 0.4; fx.warp = 0;
        V.x = x0 + Math.sin(yaw0) * 9 * e; V.z = z0 + Math.cos(yaw0) * 9 * e; V.y = y0 + 14 * e; V.pitch = p0 + (-1.2 - p0) * ease(k); V.yaw = yaw0;
      } else if (t < 2.1) { fx.fade = 1; fx.chroma = 0; removeGround(); V.x = s.x; V.z = s.z; V.y = top; V.yaw = s.yaw; V.pitch = 1.1; }
      else { // dropped from the roof onto the floor, looking up where you came from; a thud; look back down
        const u = t - 2.1; fx.fade = Math.max(0, 1 - u / 0.3); fx.chroma = 0;
        V.y = Math.max(eyeY, top - 0.5 * G * u * u);
        const land = Math.sqrt(2 * Math.max(0, top - eyeY) / G);
        if (u > land) { if (!S.landed) { S.landed = true; player.shake = 0.9; S.onLand?.(); } V.pitch = 1.1 * (1 - ease(cl((u - land) / 0.55))) + 0.05; V.y = eyeY - 0.25 * Math.sin(Math.PI * cl((u - land) / 0.35)); }
      }
    }, end: finish });
    S.landed = false;
    if (!ok) finish(); // another (non-ride) transition owns the camera: just put you back
    return true;
  }
  function finish() {
    removeGround();
    const s = S.safe ?? nearestSafe(S.came.x, S.came.z) ?? { x: 0, z: 25.2, yaw: 0, y: 0 };
    tp(s.x, s.y + 0.05, s.z, s.yaw, 0.05);
    S.state = 'idle'; S.gap = null; S.t = 0; S.total = 0; S.press = 0; S.safe = null; S.last = { x: player.position.x, y: player.position.y, z: player.position.z };
    resetFx(); if (player.fun) player.fun.glitch = false;
  }
  /** someone else moved you (a portal, the directory): let go quietly, no teleport */
  function abort() { if (S.state === 'idle') return; removeGround(); S.state = 'idle'; S.gap = null; S.press = 0; S.safe = null; resetFx(); if (player.fun) player.fun.glitch = false; }

  /** per frame, after the player moved. ok = in the cavern, entered, no transition running */
  function update(dt, ok) {
    const p = player.position;
    if (S.state !== 'idle') {
      S.total += dt; S.t += dt;
      if (S.total > T.HARD_LIMIT + T.RET + 1) { S.why = 'limit'; finish(); return; } // even a stuck ride ends here
      if (S.state !== 'out') return;
      const bad = !Number.isFinite(p.x + p.y + p.z);
      if (bad) retrieve('nan');
      else if (p.y < S.slabY - T.CATCH_DROP || p.y < T.WORLD_Y) retrieve('fall');
      else if (Math.hypot(p.x - S.came.x, p.z - S.came.z) > T.CATCH_FAR || Math.hypot(p.x - T.WORLD_C[0], p.z - T.WORLD_C[1]) > T.WORLD_R) retrieve('far');
      else if (S.t > T.ROAM) retrieve('timer');
      else if (S.total > T.HARD_LIMIT) retrieve('watchdog');
      else fx.chroma = 0.12 + 0.08 * Math.sin(S.t * 7.3) * Math.sin(S.t * 2.1);
      return;
    }
    const moved = Math.hypot(p.x - S.prevX, p.z - S.prevZ) / Math.max(dt, 1e-4); S.prevX = p.x; S.prevZ = p.z;
    if (!ok) { S.press = 0; fx.strain = 0; return; }
    // what the hands on the controls are asking for (no allocation)
    const k = player.keys, mv = player.touch?.mv;
    const f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (mv?.y ?? 0);
    const sd = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + (mv?.x ?? 0);
    let wx = -Math.sin(player.yaw) * f + Math.cos(player.yaw) * sd, wz = -Math.cos(player.yaw) * f - Math.sin(player.yaw) * sd; const wl = Math.hypot(wx, wz);
    if (wl > 0.2) { wx /= wl; wz /= wl; } else wx = wz = 0;
    const st = player.state, tight = st === 'squeeze' || st === 'crawl' || st === 'mantle';
    let at = null, need = T.PRESS_TIME;
    for (const g of gaps) {
      if (g.kind === 'climb') {
        const fl = safeFloor(g.mouth[0], g.mouth[1]) ?? 0; // cave floor, not the shelf (or groundAt would cancel the rise)
        if (Math.hypot(p.x - g.mouth[0], p.z - g.mouth[1]) < g.r && p.y - fl >= g.rise) { popOut(g); return; } // any state: mantle, walk, airborne, jump
        continue;
      }
      if (!inGapZone(g, p.x, p.z)) continue;
      const into = wx * g.dir[0] + wz * g.dir[1] > T.INTO;
      if (tight && (into || inCrack)) { at = g; need = T.SQUEEZE_TIME; }
      else if (into && moved < 0.9) at = g;
    }
    if (at) {
      if (S.pressing !== at) { S.pressing = at; S.press = 0; }
      S.press += dt; fx.strain = Math.max(0, (S.press - 0.6) / (need - 0.6)); // a faint shudder: something gives
      if (S.press >= need) popOut(at);
    } else { S.press = 0; S.pressing = null; fx.strain = 0; } // let go even for a moment: it closes again
  }
  return {
    S, T, fx, V, gaps, safeSpots, addGap, addSafeSpot, update, retrieve, abort, finish, voidGround, inGapZone, shaftLedgeGround,
    get state() { return S.state === 'idle' ? 'in' : 'glitch'; },
    get ours() { const n = transitions.active?.name; return n === 'escape' || n === 'retrieve'; },
    onTeleport() { if (!S.selfTp && S.state !== 'idle') abort(); },
    force(id) { const g = gaps.find((x) => x.id === id) ?? gaps[0]; if (S.state === 'idle') popOut(g); },
  };
}
