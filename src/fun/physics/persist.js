import { playerStorage } from '../../core/playerStorage.js';
import { Quaternion, Vector3 } from 'three';
import { applyCondition } from './wear.js';

const PREFIX = 'keatland.movableProps.v1.';
const STRENGTH = PREFIX + 'strength';
const PROPS = PREFIX + 'prop.';
const propKey = (id) => PROPS + id;
const finite = (values, length) => Array.isArray(values) && values.length === length && values.every(Number.isFinite);
const validPose = (pose) => finite(pose?.p, 3) && finite(pose?.q, 4) && pose.q.some((n) => n !== 0);
const vector = (values) => new Vector3().fromArray(values);
const rotation = (values) => new Quaternion().fromArray(values).normalize();
const pose = (p, q) => ({ p: p.toArray(), q: q.toArray() });

export function createPropPersistence(world, realms) {
  const props = new Map(), origins = new Map(), packedOrigins = new Set();
  let gained = 0, pending = false, elapsed = 0;
  const readStrength = () => {
    const amount = Number(playerStorage.getItem(STRENGTH));
    return Number.isFinite(amount) ? Math.max(0, amount) : 0;
  };
  try {
    world.strength = readStrength();
    for (let i = 0; i < playerStorage.length; i++) {
      const key = playerStorage.key(i);
      if (!key?.startsWith(PROPS)) continue;
      let record;
      try { record = JSON.parse(playerStorage.getItem(key)); } catch { continue; }
      if (!realms.has(record?.realm) || !realms.has(record.home) || !validPose(record)) continue;
      if (record.packed === true) { packedOrigins.add(record.home); continue; }
      if (record.home === record.realm) continue;
      if (!origins.has(record.realm)) origins.set(record.realm, new Set());
      origins.get(record.realm).add(record.home);
    }
  } catch { /* Storage can be disabled. */ }

  function encode(b, changes) {
    return JSON.stringify({
      home: b.homeRealm, realm: b.realm, ...pose(b.object.position, b.object.quaternion),
      condition: b.condition || undefined,
      anchored: b.anchored || undefined, falling: !b.sleeping, packed: b.packed || undefined,
      recovery: b.recovery ? pose(b.recovery.p, b.recovery.q) : undefined,
      ...changes,
    });
  }

  function restore(b) {
    let raw = null;
    try {
      raw = playerStorage.getItem(propKey(b.id));
      const record = JSON.parse(raw);
      if (realms.has(record?.realm) && validPose(record)) {
        b.realm = record.realm;
        b.object.position.copy(vector(record.p));
        b.object.quaternion.copy(rotation(record.q));
        b.syncFromObject();
        b.packed = record.packed === true;
        b.condition = [1, 2].includes(record.condition) ? record.condition : 0;
        if (b.condition) applyCondition(b, b.condition);
        b.anchored = !b.packed && record.anchored === true;
        if (!b.packed && !b.anchored && record.falling) b.state = 'awake';
        if (validPose(record.recovery)) b.recovery = { p: vector(record.recovery.p), q: rotation(record.recovery.q) };
      }
    } catch { /* Keep the scene's original pose if storage is unavailable. */ }
    props.set(b, { raw, baseline: encode(b) });
  }

  function checkpoint(b, changes) {
    const previous = props.get(b);
    if (!previous) return false;
    const key = propKey(b.id), next = encode(b, changes);
    try {
      // A stale tab must leave newer ownership and placement records alone.
      if (playerStorage.getItem(key) !== previous.raw) return false;
      playerStorage.setItem(key, next);
      props.set(b, { raw: next, baseline: next });
      return true;
    } catch { return false; }
  }

  function save() {
    try {
      // Commit a prop's realm and pose together. Avoid rewriting untouched props from other tabs.
      for (const [b, previous] of props) {
        if (!b.removed && encode(b) !== previous.baseline) checkpoint(b);
      }
      if (gained > 0) {
        const strength = readStrength() + gained;
        playerStorage.setItem(STRENGTH, String(strength));
        world.strength = Math.max(world.strength, strength);
        gained = 0;
      }
    } catch { /* The running world still owns the current state. */ }
    elapsed = 0;
    pending = false;
  }

  function effort(b, amount) {
    const gain = amount * Math.min(2.5, Math.sqrt(b.mass));
    world.strength += gain;
    gained += gain;
  }

  function update(dt) {
    elapsed += dt;
    if (elapsed >= 1 && (gained > 0 || pending || world.holding?.opts.persist || world.active)) save();
  }

  world.on('effort', (b, { amount }) => effort(b, amount));
  for (const event of ['sleep', 'release', 'lost']) {
    world.on(event, (b) => { if (b.opts.persist) pending = true; });
  }
  world.on('impact', (b, info) => { if (b.opts.persist && info.changed) checkpoint(b); });
  world.on('anchor', (b) => checkpoint(b));
  world.on('reset', (b) => {
    if (!props.has(b)) return;
    checkpoint(b);
  });
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  function spawned(id) {
    try {
      const record = JSON.parse(playerStorage.getItem(propKey(id)));
      if (realms.has(record?.realm) && validPose(record)) return vector(record.p);
    } catch { /* No saved instance. */ }
    return null;
  }
  return { restore, save, effort, update, checkpoint, spawned, packedOrigins, originsFor: (realm) => origins.get(realm) ?? [] };
}
