import { playerStorage } from '../core/playerStorage.js';
// The Smithy remembers your steel: every bar, blade and spike in the shop (where it lies, how it is turned, its shape
// ring by ring, its heat, whether it was quenched, how far it was ground and polished) and whether the work lights
// are on, in localStorage, between visits and browser sessions.
//   save(work, extra) / load() -> { pieces: [...], lights, savedAt } | null       (never throws)
// Versioned (KEY + v); anything unreadable, the wrong shape or out of range is dropped (a bad piece alone, or the
// whole record when it cannot be parsed), so a corrupt record can never stop the Smithy from loading. Heat left in
// the steel cools toward the air while you are away. At most CAP pieces are kept (the least recently touched go).
import { SM, BAY, APRON } from './layout.js';
import { KINDS, RING_FIELDS } from './metal.js';

export const KEY = 'keatland:smithy', VERSION = 2, CAP = 24;
let memory = null; // when localStorage is not there (private modes, blocked storage): this session only
const store = {
  get() { try { const s = playerStorage.getItem(KEY); return s ?? memory; } catch { return memory; } },
  set(s) { memory = s; try { playerStorage.setItem(KEY, s); return true; } catch { return false; } },
  clear() { memory = null; try { playerStorage.removeItem(KEY); } catch { /* nothing to clear */ } },
};
export const clearSaved = () => store.clear();

const R5 = (v) => Math.round(v * 1e5) / 1e5;
const arr = (a, k = R5) => Array.from(a, k);
/** the record for one workpiece (local position, so the record does not care where the Smithy stands in the scene) */
export function pieceRecord(wp, attached = false) {
  const m = wp.mesh, p = m.position, q = m.quaternion;
  return { kind: wp.kind, id: wp.id, mass: R5(wp.mass), hardness: arr(wp.hardness), holes: arr(wp.holes), damage: arr(wp.damage),
    heatCredit: wp.heatCredit, quenchCredit: wp.quenchCredit, transformed: wp.transformed === true, finish: R5(wp.finish || 0), displayed: wp.displayed ?? null,
    components: attached ? [] : wp.components.map((c) => ({ joint: c.joint, at: c.at, piece: pieceRecord(c.piece, true) })), ds: arr(wp.ds), w: arr(wp.w), t: arr(wp.t), eL: arr(wp.eL, (v) => Math.round(v * 1e4) / 1e4), eR: arr(wp.eR, (v) => Math.round(v * 1e4) / 1e4), bend: arr(wp.bend), temp: arr(wp.temp, Math.round), polish: arr(wp.polish, (v) => Math.round(v * 1e3) / 1e3), temperC: arr(wp.temperC, (v) => Math.round(v * 1e3) / 1e3),
    mid: [R5(wp.centers[wp.n >> 1].x), R5(wp.centers[wp.n >> 1].z)], hardened: !!wp.hardened, strikes: wp.strikes | 0, ground: R5(wp.ground || 0), fromDemo: !!wp.fromDemo, touched: wp.touched || 0,
    p: [R5(p.x - (attached ? 0 : SM.x)), R5(p.y - (attached ? 0 : SM.y)), R5(p.z - (attached ? 0 : SM.z))], q: [R5(q.x), R5(q.y), R5(q.z), R5(q.w)] };
}
export function save(work, extra = {}) {
  if (globalThis.__smithyNoSave) return false; // (tests: leave a planted record alone)
  try {
    const list = work.pieces.filter((wp) => !wp.demo && wp.body && !wp.body.removed).sort((a, b) => (b.touched || 0) - (a.touched || 0)).slice(0, CAP);
    return store.set(JSON.stringify({ v: VERSION, savedAt: Date.now(), ...extra, empty: list.length === 0, pieces: list.map((wp) => pieceRecord(wp)) }));
  } catch { return false; }
}

// ---------------------------------------------------------------- reading it back (strictly)
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
function nums(a, len, lo, hi) {
  if (!Array.isArray(a) || a.length !== len) throw 0;
  const out = new Float32Array(len); for (let i = 0; i < len; i++) { const v = a[i]; if (!fin(v) || v < lo || v > hi) throw 0; out[i] = v; } return out;
}
function readPiece(r, coolK, attached = false) {
  if (!r || typeof r !== 'object' || !Object.hasOwn(KINDS, r.kind)) throw 0;
  const n = KINDS[r.kind].n, R = n + 1;
  const s = { kind: r.kind, ds: nums(r.ds, n, 0.00001, 0.2), w: nums(r.w, R, 0.001, 0.2), t: nums(r.t, R, 0.001, 0.1), eL: nums(r.eL, R, 0.01, 1.01), eR: nums(r.eR, R, 0.01, 1.01), bend: nums(r.bend, R, -4, 4),
    temp: nums(r.temp, R, -50, 1600), polish: nums(r.polish, R, 0, 1.01), temperC: nums(r.temperC, R, 0, 1.01), hardened: r.hardened === true, strikes: fin(r.strikes) ? Math.max(0, r.strikes | 0) : 0, ground: fin(r.ground) ? Math.max(0, r.ground) : 0, fromDemo: r.fromDemo === true, touched: fin(r.touched) ? r.touched : 0 };
  s.id = typeof r.id === 'string' && /^[\w-]{1,72}$/.test(r.id) ? r.id : null;
  s.mass = fin(r.mass) && r.mass > 0 && r.mass < 100 ? r.mass : null;
  s.hardness = r.hardness ? nums(r.hardness, R, 0, 1) : new Float32Array(R).fill(s.hardened ? 0.82 : r.kind === 'wood' ? 0.16 : 0.35);
  s.holes = r.holes ? nums(r.holes, n, 0, 1) : new Float32Array(n);
  s.damage = r.damage ? nums(r.damage, R, 0, 1) : new Float32Array(R);
  s.heatCredit = r.heatCredit === true; s.quenchCredit = r.quenchCredit ?? s.hardened;
  s.transformed = r.transformed === true;
  s.finish = fin(r.finish) ? Math.max(0, r.finish) : 0;
  s.displayed = !attached && Number.isInteger(r.displayed) && r.displayed >= 0 && r.displayed < 5 ? r.displayed : null;
  s.components = [];
  for (const c of !attached && Array.isArray(r.components) ? r.components.slice(0, 12) : []) {
    try { s.components.push({ joint: c.joint === 'link' ? 'link' : 'rivet', at: Array.from(nums(c.at, 3, -5, 5)), piece: readPiece(c.piece, coolK, true) }); } catch { /* keep the parent */ }
  }
  for (let i = 0; i < R; i++) s.temp[i] = 22 + (Math.max(22, s.temp[i]) - 22) * coolK; // it cooled while you were away
  s.mid = Array.isArray(r.mid) ? nums(r.mid, 2, -8, 8) : null;
  const p = nums(r.p, 3, -50, 50), q = nums(r.q, 4, -1.01, 1.01), ql = Math.hypot(q[0], q[1], q[2], q[3]); if (ql < 0.5) throw 0;
  const inside = p[0] > BAY.x0 + 0.1 && p[0] < Math.max(BAY.x1, APRON.x1) - 0.1 && p[2] > BAY.z0 + 0.1 && p[2] < APRON.z1 - 0.1 && p[1] > -0.3 && p[1] < 3.2;
  s.p = attached || inside ? p : null; s.q = [q[0] / ql, q[1] / ql, q[2] / ql, q[3] / ql];
  return s;
}
/** the saved Smithy, or null (nothing saved, another version, unreadable) */
export function load(now = Date.now()) {
  let o; try { const s = store.get(); if (!s) return null; o = JSON.parse(s); } catch { return null; }
  if (!o || typeof o !== 'object' || (o.v !== 1 && o.v !== VERSION)) return null;
  const away = fin(o.savedAt) ? Math.max(0, Math.min(1e8, (now - o.savedAt) / 1000)) : 1e8, coolK = Math.exp(-away / 90);
  const pieces = []; for (const r of Array.isArray(o.pieces) ? o.pieces.slice(0, CAP) : []) { try { pieces.push(readPiece(r, coolK)); } catch { /* a bad piece is left out */ } }
  return { pieces, empty: o.v === VERSION && o.empty === true && Array.isArray(o.pieces) && o.pieces.length === 0, resident: o.resident, scrap: o.scrap, lights: o.lights === true, savedAt: fin(o.savedAt) ? o.savedAt : 0, away };
}
/** a loaded record onto a fresh Workpiece of the same kind (its shape rebuilt from the rings) */
export function applyRecord(wp, s, attached = false) {
  for (const k of RING_FIELDS) wp[k].set(s[k]);
  if (s.id) wp.id = s.id;
  wp.mass = s.mass ?? wp.volume() * (wp.material === 'wood' ? 690 : 7850);
  wp.heatCredit = s.heatCredit; wp.quenchCredit = s.quenchCredit; wp.transformed = s.transformed; wp.finish = s.finish; wp.displayed = s.displayed;
  wp.reindex();
  wp.hardened = s.hardened; wp.strikes = s.strikes; wp.ground = s.ground; wp.fromDemo = s.fromDemo; wp.touched = s.touched;
  const m = wp.n >> 1; if (s.mid) wp.centers[m].set(s.mid[0], 0, s.mid[1]); wp.rebuild(m); wp.writeAttrs(true); // (the middle ring where it was in the piece)
  if (s.p) wp.mesh.position.set((attached ? 0 : SM.x) + s.p[0], (attached ? 0 : SM.y) + s.p[1], (attached ? 0 : SM.z) + s.p[2]);
  wp.mesh.quaternion.set(s.q[0], s.q[1], s.q[2], s.q[3]); wp.mesh.updateMatrixWorld(true);
  return !!s.p;
}
