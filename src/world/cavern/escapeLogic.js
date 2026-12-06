// Intentional boundary escapes: the rules, with no rendering (so tools/test-escapes.mjs can run them in node).
// A few awkward places in the cavern give way if you really work at them: push into the slot behind the
// hall's east column, or the crack behind the column in the cube pocket, long enough (or squeeze into them,
// when the movement controller can squeeze), or get yourself up into the shaft you fell down. You come out
// under (or over) the world, on a scrap of floor that was never meant to be seen, and after a little while
// (or as soon as you fall off it) something takes you back: you drop down the shaft into the landing grotto.
//
// Recovery is guaranteed by construction: the only ways out of 'out' and 'retrieve' end in finish(), which
// puts you on a floor the collision world says is walkable (the landing, else the spawn); and every state
// has a hard time limit.
//
// Movement hook (lane 01): if the controller sets player.moveState = { mode: 'squeeze' | 'crawl' | 'climb' |
// 'mantle' | ... }, a squeeze/crawl at a crack mouth opens it in SQUEEZE_TIME instead of PRESS_TIME; a
// controller can also call escapes.notify('squeeze' | 'climb', position). Either is optional: without them,
// pushing into the gap (blocked, facing in, for PRESS_TIME) works on its own.
import { caveFloor, caveSDF } from './plan.js';

export const ESCAPES = [
  // a 0.3-0.5 m slot between the hall's east column (10.9, 0.6) and the wall behind it
  { id: 'slot', kind: 'squeeze', mouth: [12.55, 2.3], dir: [0, -1], crack: [12.65, 0.6], under: 2.7 },
  // the crack that runs back from behind the column in the cube pocket (-17.5, 18.5)
  { id: 'crack', kind: 'squeeze', mouth: [-19.2, 16.85], dir: [0, 1], crack: [-19.2, 17.5], under: 2.7 },
  // the daylight shaft you fell down, over the landing: get your feet 1.4 m up into it (climb, mantle, a stack)
  { id: 'shaft', kind: 'climb', axis: [0.5, 27.4], r: 1.5, rise: 1.4, over: 17.5, edge: [0, -1, 1.5] }, // floor ends 1.5 m toward the hall
];
export const T = {
  PRESS_TIME: 2.4,      // s of pushing, blocked and unbroken, straight into a mouth (bumping lets go long before)
  SQUEEZE_TIME: 0.45,   // s, when the movement controller says you are squeezing/crawling at a mouth
  NEAR: 0.95,           // m from a mouth
  POP: 0.45,            // s: the lurch out
  ROAM: 14,             // s of being out before you are fetched (the failsafe timer)
  CATCH_DROP: 6,        // m below the scrap of floor = you fell off: fetched
  CATCH_FAR: 30,        // m from where you came out = wandered off: fetched
  HITCH: 0.7, YANK: 1.3, BLACK: 0.35, FALL_MAX: 2.2, SETTLE: 0.6,
  HARD_LIMIT: 40,       // s in any non-idle state, whatever happens: put back
};
export const RETURN = { x: 0.5, z: 27.4, yaw: 0, from: 10.5 }; // under the shaft (walkable), facing the hall
export const FALLBACK = { x: 0, z: 25.2, yaw: 0 };

// the scrap of floor outside: 1 m cells, ragged unloaded edge and a few holes, the same for the mesh and
// the collision (cells() is the single source of truth)
const hash = (i, j, s) => { const h = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); };
export const VOID_R = 9;
export function voidCells(seed) {
  const out = [];
  for (let j = -VOID_R; j < VOID_R; j++) for (let i = -VOID_R; i < VOID_R; i++) {
    const d = Math.hypot(i + 0.5, j + 0.5), h = hash(i, j, seed);
    if (d > 3.5 && d > 4.5 + 4.5 * hash(i >> 1, j >> 1, seed + 9)) continue; // unloaded edge, in 2 m chunks
    if (d > 3.5 && h < 0.04) continue;                             // a missing tile
    out.push({ i, j, miss: h > 0.93 ? 1 : 0 });                   // a few untextured (magenta) tiles
  }
  return out;
}

export function makeEscapeLogic({ collision, player, safeFloor = caveFloor }) {
  const S = {
    state: 'idle', t: 0, total: 0, esc: null, press: 0, pressing: null, notified: null, count: 0,
    origin: null, slabY: 0, cells: null, cellSet: null, fx: { chroma: 0, warp: 0, fade: 0, roll: 0, fov: 1, stutter: 0 },
    from: null, last: null,
  };
  // the floor outside; registered with the collision world only while you are out
  const voidGround = (x, z) => {
    if (S.state !== 'out' && S.state !== 'pop') return null;
    const i = Math.floor(x - S.origin.x), j = Math.floor(z - S.origin.z);
    return S.cellSet.has(i + ',' + j) ? S.slabY : -1000; // off the edge: nothing, all the way down
  };
  let groundAdded = false;
  const addGround = () => { if (!groundAdded) { collision.addGround(voidGround); groundAdded = true; } };
  const removeGround = () => { if (groundAdded) { const k = collision.grounds.indexOf(voidGround); if (k >= 0) collision.grounds.splice(k, 1); groundAdded = false; } };

  const intent = () => {
    const k = player.keys ?? new Set(), mv = player.touch?.mv ?? { x: 0, y: 0 };
    const f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - mv.y;
    const s = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + mv.x;
    const y = player.yaw, x = -Math.sin(y) * f + Math.cos(y) * s, z = -Math.cos(y) * f - Math.sin(y) * s, L = Math.hypot(x, z);
    return L > 0.2 ? { x: x / L, z: z / L } : null;
  };

  function popOut(esc) {
    const p = player.position;
    S.esc = esc; S.state = 'pop'; S.t = 0; S.total = 0; S.press = 0; S.count++;
    if (esc.kind === 'climb') { S.origin = { x: esc.axis[0], z: esc.axis[1] + 1 }; S.slabY = esc.over; }
    else {
      const fl = safeFloor(esc.mouth[0], esc.mouth[1]) ?? p.y;
      S.origin = { x: esc.crack[0] + esc.dir[0] * 1.5, z: esc.crack[1] + esc.dir[1] * 1.5 }; S.slabY = fl - esc.under;
    }
    S.cells = voidCells(S.count * 3 + esc.id.length);
    if (esc.edge) { const [nx, nz, d] = esc.edge, lx = (esc.axis ?? esc.crack)[0], lz = (esc.axis ?? esc.crack)[1]; S.cells = S.cells.filter((c) => (S.origin.x + c.i + 0.5 - lx) * nx + (S.origin.z + c.j + 0.5 - lz) * nz <= d); } // a straight cut: the edge of the map
    S.cellSet = new Set(S.cells.map((c) => c.i + ',' + c.j));
    S.from = { x: p.x, y: p.y, z: p.z };
    addGround();
  }
  function startRetrieve(why) { if (S.state === 'retrieve') return; S.state = 'retrieve'; S.t = 0; S.why = why; S.phase = 'hitch'; S.from = { x: player.position.x, y: player.position.y, z: player.position.z }; S.vy = 0; S.yaw0 = player.yaw; S.pitch0 = player.pitch; }
  function finish() {
    removeGround();
    let { x, z, yaw } = RETURN, f = safeFloor(x, z);
    if (f === null) { ({ x, z, yaw } = FALLBACK); f = safeFloor(x, z) ?? 0; }
    const p = player.position; p.x = x; p.z = z; p.y = f;
    player.yaw = yaw; player.pitch = Math.min(0.15, Math.max(-0.3, player.pitch)); player.vel?.set?.(0, 0, 0); player.vy = 0;
    S.state = 'idle'; S.t = 0; S.total = 0; S.esc = null; S.press = 0; S.last = { x, y: f, z };
    Object.assign(S.fx, { chroma: 0, warp: 0, fade: 0, roll: 0, fov: 1, stutter: 0 });
  }
  /** leave quietly (a portal, the directory, another transition took you): no teleport */
  function abort() { if (S.state === 'idle') return; removeGround(); S.state = 'idle'; S.esc = null; S.press = 0; Object.assign(S.fx, { chroma: 0, warp: 0, fade: 0, roll: 0, fov: 1, stutter: 0 }); }

  /** before player.update: true = we are driving the player (do not update it) */
  function drive(dt) {
    if (S.state === 'idle') return false;
    S.total += dt; S.t += dt;
    if (S.total > T.HARD_LIMIT) { S.why = 'limit'; finish(); return false; }
    const fx = S.fx, p = player.position;
    if (S.state === 'pop') {
      const k = Math.min(1, S.t / T.POP);
      fx.chroma = Math.sin(k * Math.PI) * 1.2; fx.warp = Math.sin(k * Math.PI) * 0.6; fx.stutter = 1 - k;
      if (k >= 1) { // through
        const e = S.esc; let x = S.origin.x, z = S.origin.z;
        if (e.kind === 'squeeze') { x = e.crack[0] + e.dir[0] * 0.6; z = e.crack[1] + e.dir[1] * 0.6; } else { x = e.axis[0]; z = e.axis[1]; }
        p.x = x; p.z = z; p.y = S.slabY + (e.kind === 'climb' ? 0.6 : 1.1); player.vy = 0; // drop onto it (a little lurch)
        S.state = 'out'; S.t = 0; S.came = { x, z }; fx.chroma = 0.15; fx.warp = 0; fx.stutter = 0;
        return false;
      }
      return true;
    }
    if (S.state === 'out') {
      fx.chroma = 0.12 + 0.08 * Math.sin(S.t * 7.3) * Math.sin(S.t * 2.1);
      return false;
    }
    // retrieve
    const ease = (u) => u * u * (3 - 2 * u);
    if (S.phase === 'hitch') { // the world notices: you freeze, stutter
      const k = Math.min(1, S.t / T.HITCH);
      fx.stutter = 1; fx.chroma = 0.3 + 1.2 * k; fx.warp = 0.3 * k;
      p.x = S.from.x; p.y = S.from.y; p.z = S.from.z;
      if (k >= 1) { S.phase = 'yank'; S.t = 0; }
    } else if (S.phase === 'yank') { // reeled up and backwards, spinning, into the dark
      const k = Math.min(1, S.t / T.YANK), e = k * k * k;
      fx.stutter = 0; fx.roll = e * Math.PI * 1.5; fx.fov = 1 + 0.45 * e; fx.fade = ease(Math.min(1, k * 1.4)); fx.chroma = 1.5 * (1 - k) + 0.4;
      const bx = Math.sin(S.yaw0), bz = Math.cos(S.yaw0); // behind you
      p.x = S.from.x + bx * 9 * e; p.z = S.from.z + bz * 9 * e; p.y = S.from.y + 14 * e;
      player.pitch = S.pitch0 + (-1.2 - S.pitch0) * ease(k);
      if (k >= 1) { S.phase = 'black'; S.t = 0; }
    } else if (S.phase === 'black') {
      fx.fade = 1; fx.roll = 0; fx.fov = 1; fx.chroma = 0;
      removeGround();
      if (S.t >= T.BLACK) { S.phase = 'fall'; S.t = 0; p.x = RETURN.x; p.z = RETURN.z; p.y = (safeFloor(RETURN.x, RETURN.z) ?? 0) + RETURN.from; S.vy = 0; player.yaw = RETURN.yaw; player.pitch = 1.1; }
    } else if (S.phase === 'fall') { // down the shaft of daylight, looking up at it
      const f = safeFloor(p.x, p.z) ?? 0;
      fx.fade = Math.max(0, 1 - S.t / 0.35);
      S.vy -= 22 * dt; p.y = Math.max(f, p.y + S.vy * dt);
      if (p.y <= f || S.t > T.FALL_MAX) { p.y = f; S.phase = 'settle'; S.t = 0; player.shake = 0.9; S.landed = true; }
    } else if (S.phase === 'settle') { // a thud, then you look back down at the world
      fx.fade = 0;
      player.pitch = 1.1 * (1 - ease(Math.min(1, S.t / T.SETTLE))) + 0.05;
      if (S.t >= T.SETTLE) { finish(); return false; }
    }
    return true;
  }

  /** after player.update: entry detection while idle, the catches while out */
  function watch(dt, { enabled = true } = {}) {
    const p = player.position;
    if (S.state === 'out') {
      const far = Math.hypot(p.x - S.came.x, p.z - S.came.z) > T.CATCH_FAR;
      if (p.y < S.slabY - T.CATCH_DROP) startRetrieve('fall');
      else if (far) startRetrieve('far');
      else if (S.t > T.ROAM) startRetrieve('timer');
      else if (!Number.isFinite(p.x + p.y + p.z)) startRetrieve('nan');
      return;
    }
    if (S.state !== 'idle' || !enabled) { S.press = 0; return; }
    const mode = player.moveState?.mode, squeezing = mode === 'squeeze' || mode === 'crawl';
    const moved = S.prev ? Math.hypot(p.x - S.prev.x, p.z - S.prev.z) / Math.max(dt, 1e-4) : 0;
    S.prev = { x: p.x, z: p.z };
    const want = intent();
    let at = null;
    for (const e of ESCAPES) {
      if (e.kind === 'climb') {
        const f = safeFloor(e.axis[0], e.axis[1]) ?? 0;
        const inShaft = Math.hypot(p.x - e.axis[0], p.z - e.axis[1]) < e.r;
        if (inShaft && (p.y - f > e.rise || (S.notified?.type === 'climb' && p.y - f > e.rise * 0.6))) { popOut(e); return; }
        continue;
      }
      if (Math.hypot(p.x - e.crack[0], p.z - e.crack[1]) < 0.45) { popOut(e); return; } // squeezed right in
      if (Math.hypot(p.x - e.mouth[0], p.z - e.mouth[1]) > T.NEAR) continue;
      const into = want && want.x * e.dir[0] + want.z * e.dir[1] > 0.85;
      const blocked = moved < 0.9;
      if ((into && blocked) || (squeezing && into) || (S.notified?.type === 'squeeze')) at = { e, need: squeezing || S.notified ? T.SQUEEZE_TIME : T.PRESS_TIME };
    }
    S.notified = null;
    if (at) {
      if (S.pressing !== at.e) { S.pressing = at.e; S.press = 0; }
      S.press += dt;
      S.fx.strain = Math.max(0, (S.press - 0.6) / (at.need - 0.6)); // something gives a little (a faint shudder)
      if (S.press >= at.need) { S.fx.strain = 0; popOut(at.e); }
    } else { S.press = 0; S.fx.strain = 0; S.pressing = null; } // let go, even for a moment: it closes again
  }

  return {
    S, ESCAPES, drive, watch, abort, finish, voidGround,
    get out() { return S.state !== 'idle'; },
    get driving() { return S.state === 'pop' || S.state === 'retrieve'; },
    notify(type) { S.notified = { type }; },
    /** debug/tests: pop out of escape `id` right now; fetch() starts the retrieval */
    force(id) { const e = ESCAPES.find((x) => x.id === id) ?? ESCAPES[0]; popOut(e); },
    fetch(why = 'debug') { if (S.state === 'out' || S.state === 'pop') { if (S.state === 'pop') S.state = 'out', S.came = { ...S.origin }; startRetrieve(why); } },
  };
}
export { caveSDF };
