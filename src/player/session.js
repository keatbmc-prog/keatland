import { Vector3, MathUtils } from 'three';
import { playerStorage } from '../core/playerStorage.js';
import { CAPSULE } from '../fun/move/controller.js';

const KEY = 'keatland.player-session.v1';
export const SAVE_INTERVAL = 4;
export const REALMS = Object.freeze({
  cemetery: 70, hub: 310, gallery: 80, jungle: 180, story: 240,
  works: 125, encounters: 90, smithy: 85, garden: 150,
});

const positionOK = pos => Array.isArray(pos) && pos.length === 3 &&
  pos.every(n => Number.isFinite(n) && Math.abs(n) < 10000);

export function loadSession() {
  try {
    const data = JSON.parse(playerStorage.getItem(KEY));
    if (!data || !Object.hasOwn(REALMS, data.realm)) return null;
    return {
      realm: data.realm,
      visited: Array.isArray(data.visited) ? data.visited.filter(id => Object.hasOwn(REALMS, id)) : [],
      pos: positionOK(data.pos) ? new Vector3(...data.pos) : null,
      yaw: Number.isFinite(data.yaw) ? data.yaw % (2 * Math.PI) : 0,
      pitch: Number.isFinite(data.pitch) ? MathUtils.clamp(data.pitch, -1.45, 1.45) : 0,
      encounter: typeof data.encounter === 'string' ? data.encounter : null,
      arrival: data.arrival,
    };
  } catch { return null; }
}

export function hasVisited() {
  try {
    return Number(playerStorage.getItem('keatland.fallen')) > 0 || playerStorage.getItem(KEY) !== null;
  } catch { return false; }
}

export function writeSession({ realm, pos, yaw, pitch, encounter, arrival, visited }) {
  try {
    playerStorage.setItem(KEY, JSON.stringify({ realm, pos: pos.toArray(), yaw, pitch, encounter, arrival, visited }));
  } catch { /* Storage may be disabled or full. */ }
}

const body = { r: CAPSULE.walk.r, h: CAPSULE.crawl.h };

export function safePosition(collision, pos, rise = .18, drop = .35) {
  const { x, y, z } = pos;
  const floor = collision.groundAt(x, z, y, rise, body);
  if (floor === null || y - floor > drop || !collision.canStandAt(x, floor, z, body)) return null;
  const support = collision.getSurfaceUnder(x, z, floor, .04, body);
  return support.mover ? null : new Vector3(x, floor, z);
}

function recoveryFooting(collision, pos) {
  const safe = safePosition(collision, pos, 1.2, 1.5);
  if (!safe) return null;
  // A relocated player needs footing around their feet. The analytic floor
  // can extend slightly past a wall, leaving a narrow strip on its far side.
  for (const [dx, dz] of [[-.25, 0], [.25, 0], [0, -.25], [0, .25]]) {
    const floor = collision.groundAt(safe.x + dx, safe.z + dz, safe.y, .45, body);
    if (floor === null || safe.y - floor > .45) return null;
  }
  return safe;
}

export function restorePosition(collision, saved, anchor) {
  if (saved) {
    const exact = safePosition(collision, saved);
    if (exact) return exact;
  }
  for (const pos of [saved, anchor]) {
    if (!pos) continue;
    // Try the same column first, then scan outward for a clear capsule.
    const vertical = recoveryFooting(collision, pos);
    if (vertical) return vertical;
    const towardArrival = Math.atan2(anchor.z - pos.z, anchor.x - pos.x);
    for (const radius of [.55, 1.1, 2.2, 3.5]) {
      for (let i = 0; i < 12; i++) {
        const angle = towardArrival + i * Math.PI / 6;
        const candidate = pos.clone().add(new Vector3(radius * Math.cos(angle), 0, radius * Math.sin(angle)));
        const safe = recoveryFooting(collision, candidate);
        if (safe) return safe;
      }
    }
  }
  return null;
}
