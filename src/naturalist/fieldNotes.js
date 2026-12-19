import { playerStorage } from '../core/playerStorage.js';
export const BACKPACK = 'backpack';
export const JOURNAL = 'observation-journal';
const ITEMS = 'keatland.inventory.v1';
const OBSERVATIONS = 'keatland.encounters.found.v1';

function readSet(key) {
  try {
    const value = JSON.parse(playerStorage.getItem(key));
    return new Set(Array.isArray(value) ? value.filter((id) => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

function saveSet(key, ids) {
  try { playerStorage.setItem(key, JSON.stringify([...ids])); } catch { /* keep playing in memory */ }
}

export class FieldNotes {
  items = readSet(ITEMS);
  found = readSet(OBSERVATIONS);

  has(id) { return this.items.has(id); }

  acquire(id) {
    this.items.add(id);
    saveSet(ITEMS, this.items);
  }

  record(id) {
    if (this.found.has(id)) return;
    this.found.add(id);
    saveSet(OBSERVATIONS, this.found);
  }

  resetFound() {
    this.found.clear();
    saveSet(OBSERVATIONS, this.found);
  }
}
