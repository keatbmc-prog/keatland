import { playerStorage } from '../core/playerStorage.js';
export const BACKPACK = 'backpack';
export const JOURNAL = 'observation-journal';
const ITEMS = 'keatland.inventory.v1';
const OBSERVATIONS = 'keatland.encounters.found.v1';
const SPECIES_NOTES = 'keatland.encounters.species.v1';
const NOTE_FIELDS = ['id', 'appearance', 'size', 'habitat', 'behavior', 'note'];

function fieldNote(value) {
  if (!value || !NOTE_FIELDS.every((key) => typeof value[key] === 'string' && value[key].length > 0)) return null;
  return Object.fromEntries(NOTE_FIELDS.map((key) => [key, value[key]]));
}

function readSpeciesNotes() {
  const species = new Map();
  try {
    const value = JSON.parse(playerStorage.getItem(SPECIES_NOTES));
    if (!value || Array.isArray(value) || typeof value !== 'object') return species;
    for (const [id, entries] of Object.entries(value)) {
      if (!Array.isArray(entries)) continue;
      const records = new Map();
      for (const entry of entries) {
        const note = fieldNote(entry);
        if (note && !records.has(note.id)) records.set(note.id, note);
      }
      if (records.size) species.set(id, records);
    }
  } catch { /* leave the journal's ordinary observations intact */ }
  return species;
}

function saveSpeciesNotes(species) {
  const data = Object.fromEntries([...species].map(([id, entries]) => [id, [...entries.values()]]));
  try { playerStorage.setItem(SPECIES_NOTES, JSON.stringify(data)); } catch { /* keep playing in memory */ }
}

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
  species = readSpeciesNotes();

  has(id) { return this.items.has(id); }

  acquire(id) {
    this.items.add(id);
    saveSet(ITEMS, this.items);
  }

  hasObservation(id, form) {
    return form ? this.species.get(id)?.has(form) === true : this.found.has(id) || this.species.has(id);
  }

  observations(id) { return [...(this.species.get(id)?.values() ?? [])]; }

  record(id, observation) {
    if (observation) {
      const note = fieldNote(observation);
      if (!note || this.hasObservation(id, note.id)) return;
      if (!this.species.has(id)) this.species.set(id, new Map());
      this.species.get(id).set(note.id, note);
      saveSpeciesNotes(this.species);
      return;
    }
    if (this.found.has(id)) return;
    this.found.add(id);
    saveSet(OBSERVATIONS, this.found);
  }

  resetFound() {
    this.species.clear();
    saveSpeciesNotes(this.species);
    this.found.clear();
    saveSet(OBSERVATIONS, this.found);
  }
}
