import { Quaternion, Vector3 } from 'three';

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
  const props = new Map(), origins = new Map();
  let gained = 0, pending = false, elapsed = 0;
  const readStrength = () => {
    const amount = Number(localStorage.getItem(STRENGTH));
    return Number.isFinite(amount) ? Math.max(0, amount) : 0;
  };
  try {
    world.strength = readStrength();
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(PROPS)) continue;
      let record;
      try { record = JSON.parse(localStorage.getItem(key)); } catch { continue; }
      if (!realms.has(record?.realm) || !realms.has(record.home) || record.home === record.realm || !validPose(record)) continue;
      if (!origins.has(record.realm)) origins.set(record.realm, new Set());
      origins.get(record.realm).add(record.home);
    }
  } catch { /* Storage can be disabled. */ }

  function encode(b) {
    return JSON.stringify({
      home: b.homeRealm, realm: b.realm, ...pose(b.object.position, b.object.quaternion),
      falling: !b.sleeping,
      recovery: b.recovery ? pose(b.recovery.p, b.recovery.q) : undefined,
    });
  }

  function restore(b) {
    try {
      const record = JSON.parse(localStorage.getItem(propKey(b.id)));
      if (realms.has(record?.realm) && validPose(record)) {
        b.realm = record.realm;
        b.object.position.copy(vector(record.p));
        b.object.quaternion.copy(rotation(record.q));
        b.syncFromObject();
        if (record.falling) b.state = 'awake';
        if (validPose(record.recovery)) b.recovery = { p: vector(record.recovery.p), q: rotation(record.recovery.q) };
      }
    } catch { /* Keep the scene's original pose if storage is unavailable. */ }
    props.set(b, encode(b));
  }

  function save() {
    try {
      // Commit a prop's realm and pose together. Avoid rewriting untouched props from other tabs.
      for (const [b, previous] of props) {
        if (b.removed) continue;
        const next = encode(b);
        if (next === previous) continue;
        localStorage.setItem(propKey(b.id), next);
        props.set(b, next);
      }
      if (gained > 0) {
        const strength = readStrength() + gained;
        localStorage.setItem(STRENGTH, String(strength));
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
  world.on('reset', (b) => {
    if (!props.has(b)) return;
    try { localStorage.removeItem(propKey(b.id)); } catch { /* Storage can be disabled. */ }
    props.set(b, encode(b));
  });
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  return { restore, save, effort, update, originsFor: (realm) => origins.get(realm) ?? [] };
}
