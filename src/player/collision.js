// Minimal, robust spatial collision for a walking player:
//   grounds   : analytic height providers fn(x,z) -> height | null (null = no floor here)
//   obstacles : vertical cylinders {x, z, r} (pillars, stones, creatures - dynamic ones update)
//   walls     : vertical slabs along a segment {x1, z1, x2, z2, r} (r = half thickness), for rooms
// Any obstacle or wall with `off: true` is ignored (doors that open, walls that appear).
// Walking off any edge into the void is prevented; small steps are climbed automatically.
//
// FUN:move (mission 01, physical freedom): things you can stand on, rock overhead, and body queries.
//   - An obstacle (static, or from a dynamic provider) may carry `top` (absolute y of its upper surface) and
//     `bottom` (absolute y of its underside; default: down to the floor), `standR` (footing radius, default r)
//     and `id`. With `top` it is standable: groundAt() offers its top to a moving body, resolve() lets you
//     pass once your feet are within STEP_OVER of the top, probe() lets the view ray pass above it. Without
//     `top` it is an infinite pillar exactly as before (the congregation, portals...).
//     Static solids hold you anywhere; dynamic ones only over a floor (a carried stool never holds you up over
//     the void). addSolid() is a readable alias of addObstacle.
//   - Ground providers are called g(x, z, maxY, body): maxY = the highest floor the caller can use, body =
//     { r, h } (radius, lowest height the body may crouch to). Old (x, z) providers keep working. Solid tops
//     are only offered when a body is passed (plain floor lookups for placing things stay plain).
//   - addCeiling(fn(x, z, yFrom, maxH) -> absolute y of rock overhead | Infinity | null): low rock.
//   - Queries: clearanceAbove(x, y, z, cap=3), getSurfaceUnder(x, z, y, step), canStandAt(x, y, z, capsule).
//   - The obstacle list (static + dynamic providers) is concatenated at most once per frame (refresh()).
import { GeometryCollision } from './geometry.js';

export const STEP_OVER = 0.45;
const SURF = { y: 0, kind: 'none', id: undefined, mover: null }; // (getSurfaceUnder's reused result)
const DEF_BODY = { r: 0.45, h: 0.7 };
export class CollisionWorld {
  constructor() { this.grounds = []; this.obstacles = []; this.dynamic = []; this.walls = []; this.ceilings = []; this.wallShift = null; this._all = []; this._stamp = -1; this.frame = 0; this.geometry = new GeometryCollision(); }
  addGeometry(root, realm) { this.geometry.add(root, realm); }
  setRealm(realm) { this.geometry.realm = realm; this.refresh(); }
  addSolid(o) { return this.addObstacle(o); }
  addCeiling(fn) { this.ceilings.push(fn); return fn; }
  /** next frame: the combined obstacle list is rebuilt on its next use (Player.update calls this) */
  refresh() { this.frame++; }
  /** Reuse one array: static obstacles plus this frame's dynamic providers (no concat / flatMap). Cached until refresh(). */
  allObstacles() {
    if (!this.dynamic.length) return this.obstacles;
    if (this._stamp !== this.frame) {
      const a = this._all; a.length = 0;
      const obs = this.obstacles; for (let i = 0, n = obs.length; i < n; i++) a.push(obs[i]);
      const dyn = this.dynamic;
      for (let i = 0, n = dyn.length; i < n; i++) {
        const l = dyn[i]();
        if (l) for (let j = 0, m = l.length; j < m; j++) a.push(l[j]);
      }
      this._stamp = this.frame;
    }
    return this._all;
  }
  hasMover(mover) { return this.allObstacles().some(o => !o.off && o.mover === mover); }
  _bodies() { return this.allObstacles(); } // FUN:core alias
  /** metres of clear air above (x, y, z), capped: rock ceilings and the undersides of solids overhead */
  clearanceAbove(x, y, z, cap = 3) {
    let h = cap;
    const underside = this.geometry.vertical(x, z, y + 0.025, y + h, true);
    if (underside !== null) h = underside - y;
    for (const c of this.ceilings) { const v = c(x, z, y, h); if (v !== null && v !== undefined && v - y < h) h = Math.max(0, v - y); }
    for (const o of this.allObstacles()) {
      if (o.off || o.bottom === undefined || o.bottom <= y + 0.05) continue;
      if (contains(o, x, z) && o.bottom - y < h) h = o.bottom - y;
    }
    return h;
  }
  /** what holds you up at (x, z) from height y: { y, kind: 'ground' | 'body' | 'none', id } (a reused object) */
  getSurfaceUnder(x, z, y, step = 0.8, body = DEF_BODY) {
    const g = this.groundAt(x, z, y, step, body);
    SURF.y = g ?? -Infinity; SURF.kind = g === null ? 'none' : this._lastSolid ? 'body' : 'ground'; SURF.id = this._lastSolid?.id; SURF.mover = this._lastSolid?.mover ?? null;
    return SURF;
  }
  /** can a capsule ({ h, r }) stand with its feet at (x, y, z)? floor there, room overhead, no pillar in the way */
  canStandAt(x, y, z, capsule = DEF_BODY) {
    const g = this.groundAt(x, z, y + 0.05, 0.1, capsule);
    if (g === null || y - g > 0.15) return false;
    if (this.clearanceAbove(x, g, z, capsule.h + 0.05) < capsule.h) return false;
    const r = this.resolve(x, z, capsule.r, g, capsule.h);
    return Math.hypot(r.x - x, r.z - z) < 0.02;
  }
  // wallShift(x, z) -> {x, z} | null: how far the walls round (x, z) are displaced right now (the story
  // realm's breathing architecture warp bends its walls ~0.3 m; colliding in the wall's rest space keeps
  // your face out of a bulge, and since door jambs bend with their walls, doorways stay as wide as before)
  addWall(w) { this.walls.push(w); return w; }
  addGround(fn) { this.grounds.push(fn); return fn; }
  addObstacle(o) { this.obstacles.push(o); return o; }
  addDynamic(getter) { this.dynamic.push(getter); }
  // Static contacts are shared by the player and the loose-object simulation.
  geometryFloor(x, z, minY, maxY) { return this.geometry.vertical(x, z, minY, maxY); }
  groundAt(x, z, nearY = Infinity, step = 0.7, body, solidStep = step) {
    let best = null;
    const maxY = nearY + step;
    this._lastSolid = null;
    for (const g of this.grounds) {
      const h = g(x, z, maxY, body);
      if (h === null || h === undefined) continue;
      if (h > maxY) continue; // too high to step onto
      if (best === null || h > best) best = h;
    }
    if (!body) return best;
    const floor = best, solidMax = nearY + solidStep;
    const geometric = this.geometryFloor(x, z, best === null ? nearY - 12 : best + 0.015, solidMax);
    if (geometric !== null && (best === null || geometric > best)) {
      best = geometric;
      this._lastSolid = GEOMETRY;
    }
    const all = this.allObstacles(), nStatic = this.obstacles.length;
    for (let i = 0; i < all.length; i++) {
      const o = all[i];
      if (o.off || o.top === undefined || o.bottom > solidMax || (i >= nStatic && floor === null && !o.mover)) continue;
      if (o.standR === 0 || !contains(o, x, z, true)) continue;
      const top = o.surface ? o.surface(x, z) : o.top;
      if (top === null || top > solidMax || (best !== null && top <= best)) continue;
      if (o.kind === 'rubble' && this.clearanceAbove(o.x, top, o.z, 0.8) < 0.78) continue;
      best = top; this._lastSolid = o;
    }
    return best;
  }
  /**
   * What is in front of you, within arm's reach: march along the view ray and report the first floor,
   * obstacle or wall it meets ({ kind: 'floor' | 'obstacle' | 'wall', d, r? }) or null (only air).
   * Used to pick a slap or a poke when you touch something that does nothing.
   */
  probe(o, dir, maxD = 1.5) {
    const all = this.allObstacles();
    const meshHit = this.geometry.probe(o, dir, maxD);
    for (let s = 0.12; s <= (meshHit ?? maxD); s += 0.08) {
      const x = o.x + dir.x * s, y = o.y + dir.y * s, z = o.z + dir.z * s;
      const g = this.groundAt(x, z, y + 0.4, 0);
      if (g !== null && y <= g + 0.03) return { kind: 'floor', d: s };
      for (const ob of all) if (!ob.off && !ob.navigationOnly && !(ob.top !== undefined && y > ob.top) && !(ob.bottom !== undefined && y < ob.bottom) && contains(ob, x, z)) return { kind: 'obstacle', d: s, r: ob.r };
      const sh = this.wallShift ? this.wallShift(x, z) : null; // walls live in shifted space, as in resolve()
      const wx = sh ? x - sh.x : x, wz = sh ? z - sh.z : z;
      for (const w of this.walls) {
        if (w.off || y > w.top || y < w.bottom) continue;
        const ex = w.x2 - w.x1, ez = w.z2 - w.z1, L2 = ex * ex + ez * ez || 1e-9;
        const t = Math.max(0, Math.min(1, ((wx - w.x1) * ex + (wz - w.z1) * ez) / L2));
        if (Math.hypot(wx - (w.x1 + ex * t), wz - (w.z1 + ez * t)) < w.r + 0.03) return { kind: 'wall', d: s };
      }
    }
    return meshHit === null ? null : { kind: 'obstacle', d: meshHit };
  }
  /**
   * Push a circle of radius r at (x,z) out of all obstacles. Returns corrected {x,z}. Given the feet's y (and
   * the body's height), solids you are on or above (y >= top - STEP_OVER) or under (bottom >= y + h) are skipped.
   */
  resolve(x, z, r, y, h = 1.8) {
    const all = this.allObstacles();
    const vert = y !== undefined;
    for (let iter = 0; iter < 3; iter++) {
      for (const o of all) {
        if (o.off || (vert ? o.navigationOnly : o.playerOnly)) continue;
        if (vert && (((o.surface?.(x, z) ?? o.top) <= y + STEP_OVER) || (o.bottom !== undefined && o.bottom >= y + h))) continue;
        if (o.hx !== undefined) {
          const dx = x - o.x, dz = z - o.z;
          const px = Math.max(-o.hx, Math.min(o.hx, dx)), pz = Math.max(-o.hz, Math.min(o.hz, dz));
          const ex = dx - px, ez = dz - pz, d = Math.hypot(ex, ez);
          if (d >= r) continue;
          if (d > 1e-5) { x += ex * (r / d - 1); z += ez * (r / d - 1); }
          else if (o.hx - Math.abs(dx) < o.hz - Math.abs(dz)) x = o.x + (o.hx + r) * Math.sign(dx || 1);
          else z = o.z + (o.hz + r) * Math.sign(dz || 1);
          continue;
        }
        const dx = x - o.x, dz = z - o.z; const d = Math.hypot(dx, dz); const m = r + o.r;
        if (d < m) {
          if (d > 1e-5) { x = o.x + dx / d * m; z = o.z + dz / d * m; }
          else x = o.x + m;
        }
      }
      const sh = this.wallShift ? this.wallShift(x, z) : null;
      if (sh) { x -= sh.x; z -= sh.z; }
      for (const w of this.walls) {
        if (w.off || (vert && (w.top <= y + STEP_OVER || w.bottom >= y + h))) continue;
        const ex = w.x2 - w.x1, ez = w.z2 - w.z1, L2 = ex * ex + ez * ez;
        const t = Math.max(0, Math.min(1, ((x - w.x1) * ex + (z - w.z1) * ez) / L2));
        const px = w.x1 + ex * t, pz = w.z1 + ez * t, dx = x - px, dz = z - pz, d = Math.hypot(dx, dz), m = r + w.r;
        if (d < m) {
          if (d > 1e-5) { x = px + (dx / d) * m; z = pz + (dz / d) * m; }
          else { const L = Math.sqrt(L2); x = px - ez / L * m; z = pz + ex / L * m; }
        }
      }
      if (sh) { x += sh.x; z += sh.z; }
      if (vert && iter === 0) {
        const hit = this.geometry.resolve(x, z, r, y + STEP_OVER, y + h);
        x = hit.x; z = hit.z;
      }
    }
    return { x, z };
  }
}

const GEOMETRY = {};
function contains(o, x, z, footing = false) {
  if (o.hx !== undefined) return Math.abs(x - o.x) <= o.hx && Math.abs(z - o.z) <= o.hz;
  return (x - o.x) ** 2 + (z - o.z) ** 2 < (footing ? o.standR ?? o.r : o.r) ** 2;
}
