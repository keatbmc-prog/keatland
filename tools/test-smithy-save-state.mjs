import assert from 'node:assert/strict';
import { Workpiece } from '../src/smithy/metal.js';
import { W } from '../src/smithy/layout.js';
import { KEY, openSmithySave, pieceRecord } from '../src/smithy/persist.js';
import { isolatePlayerStorage } from '../src/core/playerStorage.js';

const backup = KEY + ':previous';
const disk = new Map();
let unavailable = false;
Object.defineProperty(globalThis, 'localStorage', { value: {
  getItem(name) { if (unavailable) throw Error('unavailable'); return disk.get(name) ?? null; },
  setItem(name, value) { disk.set(name, value); },
} });

const wp = new Workpiece('bar', { quality: { mobile: true } });
wp.mesh.position.copy(W(-1.5, 0.83, -1.15));
wp.body = {};
wp.hardened = true;
wp.ground = 1.4;
const work = { pieces: [wp] };
const previous = {
  v: 2, savedAt: Date.now(), lights: true, empty: false, pieces: [pieceRecord(wp)],
  resident: { score: 275, seen: 1, event: 9, visit: 13, crumbs: [[-1.2, 0.025, -1.1]] },
  scrap: { count: 2 }, extension: { retain: true },
};
const write = value => disk.set(KEY, JSON.stringify(value));
const read = () => JSON.parse(disk.get(KEY));

write(previous);
const first = openSmithySave();
const stale = openSmithySave();
assert.deepEqual(first.loaded.resident, previous.resident);
assert.equal(first.loaded.pieces[0].id, wp.id);
assert.equal(first.loaded.pieces[0].hardened, true);
assert.equal(first.loaded.lights, true);
assert.equal(first.save(work, { ...previous, resident: { ...previous.resident, score: 276 } }), true);
assert.equal(read().extension.retain, true);
assert.equal(JSON.parse(disk.get(backup)).resident.score, 275);
assert.equal(stale.save(work, previous), false);
assert.equal(first.save(work, { ...previous, resident: { score: 0 } }), false);
assert.equal(read().resident.score, 276);

write({ ...previous, resident: { score: 0 }, scrap: { count: 9 } });
const repair = openSmithySave();
assert.deepEqual(repair.loaded.resident, previous.resident);
assert.equal(repair.loaded.scrap.count, 9);
assert.equal(repair.save(work, { resident: repair.loaded.resident, scrap: repair.loaded.scrap }), true);
assert.equal(read().resident.score, 275);

write({ ...previous, pieces: [previous.pieces[0], previous.pieces[0]] });
const repeated = openSmithySave();
assert.equal(repeated.loaded.pieces.length, 1);
assert.equal(repeated.save(work, previous), true);
assert.equal(read().pieces.length, 1);

write({ ...previous, pieces: [{ ...previous.pieces[0], p: [0.57, 126.8, -4.24] }] });
const lost = openSmithySave();
assert.equal(lost.loaded.pieces[0].id, wp.id);
assert.equal(lost.loaded.pieces[0].p, null);

for (const bad of [
  { ...previous, v: 99 },
  { ...previous, pieces: [{ kind: 'bar' }] },
  { ...previous, pieces: [previous.pieces[0], { ...previous.pieces[0], ground: 3 }] },
  { ...previous, resident: { score: 'unknown' } },
]) {
  write(bad);
  assert.equal(openSmithySave().save(work, previous), false);
  assert.equal(disk.get(KEY), JSON.stringify(bad));
}
write(previous);
unavailable = true;
const blocked = openSmithySave();
unavailable = false;
assert.equal(blocked.save(work, previous), false);
assert.equal(disk.get(KEY), JSON.stringify(previous));

const legacy = { ...previous, v: 1 };
delete legacy.resident;
disk.delete(backup);
write(legacy);
const migrated = openSmithySave();
assert.equal(migrated.loaded.pieces[0].id, wp.id);
assert.equal(migrated.save(work, { resident: { score: 0 } }), true);
assert.equal(read().v, 2);
assert.equal(JSON.parse(disk.get(backup)).v, 1);

const permanent = disk.get(KEY);
isolatePlayerStorage();
const temporary = openSmithySave();
assert.equal(temporary.loaded, null);
assert.equal(temporary.save(work, { resident: { score: 3 } }), true);
assert.equal(openSmithySave().loaded.resident.score, 3);
assert.equal(disk.get(KEY), permanent);
console.log('Smithy save migration, checkpoint recovery, monotonic growth, blocked storage, and isolated playtest passed.');
