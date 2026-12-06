// Minimal, robust spatial collision for a walking player:
//   grounds   : analytic height providers fn(x,z) -> height | null (null = no floor here)
//   obstacles : vertical cylinders {x, z, r} (pillars, stones, creatures - dynamic ones update)
//   walls     : vertical slabs along a segment {x1, z1, x2, z2, r} (r = half thickness), for rooms
// Any obstacle or wall with `off: true` is ignored (doors that open, walls that appear).
// Walking off any edge into the void is prevented; small steps are climbed automatically.
export class CollisionWorld {
  constructor() { this.grounds = []; this.obstacles = []; this.dynamic = []; this.walls = []; this.wallShift = null; this._all = []; }
  // wallShift(x, z) -> {x, z} | null: how far the walls round (x, z) are displaced right now (the story
  // realm's breathing architecture warp bends its walls ~0.3 m; colliding in the wall's rest space keeps
  // your face out of a bulge, and since door jambs bend with their walls, doorways stay as wide as before)
  addWall(w) { this.walls.push(w); return w; }
  addGround(fn) { this.grounds.push(fn); return fn; }
  addObstacle(o) { this.obstacles.push(o); return o; }
  addDynamic(getter) { this.dynamic.push(getter); }
  /** Reuse one array: static obstacles plus this frame's dynamic providers (no concat / flatMap). */
  _bodies() {
    const all = this._all; all.length = 0;
    const obs = this.obstacles; for (let i = 0, n = obs.length; i < n; i++) all.push(obs[i]);
    const dyn = this.dynamic;
    for (let i = 0, n = dyn.length; i < n; i++) {
      const list = dyn[i]();
      if (list) for (let j = 0, m = list.length; j < m; j++) all.push(list[j]);
    }
    return all;
  }
  groundAt(x, z, nearY = Infinity, step = 0.7) {
    let best = null;
    for (const g of this.grounds) {
      const h = g(x, z);
      if (h === null || h === undefined) continue;
      if (h > nearY + step) continue; // too high to step onto
      if (best === null || h > best) best = h;
    }
    return best;
  }
  /**
   * What is in front of you, within arm's reach: march along the view ray and report the first floor,
   * obstacle or wall it meets ({ kind: 'floor' | 'obstacle' | 'wall', d, r? }) or null (only air).
   * Used to pick a slap or a poke when you touch something that does nothing.
   */
  probe(o, dir, maxD = 1.5) {
    const all = this._bodies();
    for (let s = 0.12; s <= maxD; s += 0.08) {
      const x = o.x + dir.x * s, y = o.y + dir.y * s, z = o.z + dir.z * s;
      const g = this.groundAt(x, z, y + 0.4, 0);
      if (g !== null && y <= g + 0.03) return { kind: 'floor', d: s };
      for (const ob of all) if (!ob.off && Math.hypot(x - ob.x, z - ob.z) < ob.r) return { kind: 'obstacle', d: s, r: ob.r };
      const sh = this.wallShift ? this.wallShift(x, z) : null; // walls live in shifted space, as in resolve()
      const wx = sh ? x - sh.x : x, wz = sh ? z - sh.z : z;
      for (const w of this.walls) {
        if (w.off) continue;
        const ex = w.x2 - w.x1, ez = w.z2 - w.z1, L2 = ex * ex + ez * ez || 1e-9;
        const t = Math.max(0, Math.min(1, ((wx - w.x1) * ex + (wz - w.z1) * ez) / L2));
        if (Math.hypot(wx - (w.x1 + ex * t), wz - (w.z1 + ez * t)) < w.r + 0.03) return { kind: 'wall', d: s };
      }
    }
    return null;
  }
  /** Push a circle of radius r at (x,z) out of all obstacles. Returns corrected {x,z}. */
  resolve(x, z, r) {
    const all = this._bodies();
    for (let iter = 0; iter < 3; iter++) {
      for (const o of all) {
        if (o.off) continue;
        const dx = x - o.x, dz = z - o.z; const d = Math.hypot(dx, dz); const m = r + o.r;
        if (d < m && d > 1e-5) { x = o.x + (dx / d) * m; z = o.z + (dz / d) * m; }
      }
      const sh = this.wallShift ? this.wallShift(x, z) : null;
      if (sh) { x -= sh.x; z -= sh.z; }
      for (const w of this.walls) {
        if (w.off) continue;
        const ex = w.x2 - w.x1, ez = w.z2 - w.z1, L2 = ex * ex + ez * ez;
        const t = Math.max(0, Math.min(1, ((x - w.x1) * ex + (z - w.z1) * ez) / L2));
        const px = w.x1 + ex * t, pz = w.z1 + ez * t, dx = x - px, dz = z - pz, d = Math.hypot(dx, dz), m = r + w.r;
        if (d < m) {
          if (d > 1e-5) { x = px + (dx / d) * m; z = pz + (dz / d) * m; }
          else { const L = Math.sqrt(L2); x = px - ez / L * m; z = pz + ex / L * m; }
        }
      }
      if (sh) { x += sh.x; z += sh.z; }
    }
    return { x, z };
  }
}
