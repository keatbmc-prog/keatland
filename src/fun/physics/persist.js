import { playerStorage } from '../../core/playerStorage.js';
import { Quaternion, Vector3 } from 'three';
import { applyCondition } from './wear.js';

const PREFIX = 'keatland.movableProps.v1.';
const STRENGTH = PREFIX + 'strength';
const PROPS = PREFIX + 'prop.';
const SNAPSHOT = 'keatland.movableProps.v2';
export const finite = (values, length) => Array.isArray(values) && values.length === length && values.every(Number.isFinite);
const validPose = (pose) => finite(pose?.p, 3) && finite(pose?.q, 4) && pose.q.some((n) => n !== 0);
const vector = (values) => new Vector3().fromArray(values);
const rotation = (values) => new Quaternion().fromArray(values).normalize();
const pose = (p, q) => ({ p: p.toArray(), q: q.toArray() });

export function createPropPersistence(world, realms) {
  const props = new Map(), records = new Map();
  let raw = null, joints = [], gained = 0, pending = false, elapsed = 0;
  let savedStrength = 0;
  const valid = (r) => realms.has(r?.realm) && realms.has(r.home) && validPose(r);

  try {
    raw = playerStorage.getItem(SNAPSHOT);
    // The legacy records remain readable for players who have not saved in this version.
    for (let i = 0; i < playerStorage.length; i++) {
      const key = playerStorage.key(i);
      if (!key?.startsWith(PROPS)) continue;
      try {
        const r = JSON.parse(playerStorage.getItem(key));
        if (valid(r)) records.set(key.slice(PROPS.length), r);
      } catch { /* Skip a malformed record. */ }
    }
    const saved = JSON.parse(raw);
    for (const [id, record] of Object.entries(saved?.props ?? {})) if (valid(record)) records.set(id, record);
    if (Array.isArray(saved?.joints)) joints = saved.joints;
    const strength = Number(saved?.strength ?? playerStorage.getItem(STRENGTH));
    savedStrength = Number.isFinite(strength) ? Math.max(0, strength) : 0;
    world.strength = savedStrength;
  } catch { /* Storage can be disabled. */ }

  function encode(b, changes) {
    const root = b.assembly ?? b;
    return {
      home: b.homeRealm, realm: root.realm, ...pose(b.object.position, b.object.quaternion),
      condition: b.condition || undefined, stock: b.stock,
      anchored: b.anchored || undefined, falling: !root.sleeping, packed: root.packed || undefined,
      recovery: b.recovery ? pose(b.recovery.p, b.recovery.q) : undefined,
      ...changes,
    };
  }

  function restore(b) {
    const record = records.get(b.id);
    if (record) {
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
      if (b.opts.stock && Number.isInteger(record.stock)) b.stock = Math.max(0, Math.min(b.opts.stock, record.stock));
    }
    props.set(b, JSON.stringify(encode(b)));
  }

  // A single write covers topology, component ownership, materials and every realm change.
  // A second tab observing a different revision must leave that revision intact.
  function save(changes = new Map(), nextJoints = joints) {
    const updates = new Map();
    for (const [b, previous] of props) {
      if (b.removed) continue;
      const record = encode(b, changes.get(b));
      const encoded = JSON.stringify(record);
      if (encoded !== previous || changes.has(b)) updates.set(b, { record, encoded });
    }
    if (!updates.size && !gained && nextJoints === joints) return true;
    const next = new Map(records);
    for (const [b, { record }] of updates) next.set(b.id, record);
    try {
      if (playerStorage.getItem(SNAPSHOT) !== raw) return false;
      const strength = savedStrength + gained;
      const snapshot = JSON.stringify({ strength, props: Object.fromEntries(next), joints: nextJoints });
      playerStorage.setItem(SNAPSHOT, snapshot);
      raw = snapshot;
      savedStrength = strength;
    } catch { return false; }
    for (const [b, { record, encoded }] of updates) { records.set(b.id, record); props.set(b, encoded); }
    joints = nextJoints;
    gained = 0; elapsed = 0; pending = false;
    return true;
  }

  function checkpoint(b, changes) {
    if (props.has(b)) return save(new Map([[b, changes]]));
    if (!b.parts) return false;
    const p = changes?.p && vector(changes.p);
    const shift = p && p.sub(b.object.position);
    const batch = new Map(b.parts.map(({ body }) => {
      const update = { ...changes };
      delete update.q;
      if (shift) {
        update.p = body.object.position.clone().add(shift).toArray();
        update.recovery = { p: update.p, q: body.object.quaternion.toArray() };
      }
      return [body, update];
    }));
    return save(batch);
  }

  function effort(b, amount) {
    const gain = amount * Math.min(2.5, Math.sqrt(b.mass));
    world.strength += gain;
    gained += gain;
  }

  function update(dt) {
    elapsed += dt;
    if (elapsed >= 1 && (gained > 0 || pending || world.carried.some(b => b.opts.persist) || world.active)) {
      elapsed = 0;
      save();
    }
  }

  world.on('effort', (b, { amount }) => effort(b, amount));
  for (const event of ['sleep', 'release', 'lost', 'reset']) {
    world.on(event, (b) => { if (b.opts.persist) pending = true; });
  }
  world.on('impact', (b, info) => { if (b.opts.persist && info.changed) checkpoint(b); });
  world.on('anchor', (b) => checkpoint(b));
  addEventListener('pagehide', () => save());
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  const origins = (filter) => new Set([...records.values()].filter(filter).map(r => r.home));
  return {
    restore, save, effort, update, checkpoint, joints: () => joints,
    spawned: (id) => records.has(id) ? vector(records.get(id).p) : null,
    packedOrigins: origins(r => r.packed),
    originsFor: (realm) => origins(r => r.realm === realm && r.home !== realm && !r.packed),
  };
}
