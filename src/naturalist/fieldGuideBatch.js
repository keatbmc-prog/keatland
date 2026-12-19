import { V } from '../zones/encounters/kit.js';
import { fieldModel } from './fieldModels.js';
import { placeSpecimen } from './specimens.js';

export function fieldGuideBatch(prefix, folder, records) {
  const entries = records.map((record) => ({
    ...record,
    id: prefix + record.key,
    category: record.plant ? 'plant' : 'mushroom',
    photo: record.photo === null ? null : folder + '/' + record.key + '.jpg',
    place: 'place' in record ? record.place : 'North Texas',
    provisional: record.provisional ?? true,
  }));
  const byKey = new Map(entries.map((entry) => [entry.key, entry]));
  const models = new Map();

  return {
    entries,
    place(parent, key, position, options) {
      const entry = byKey.get(key);
      if (!models.has(key)) models.set(key, fieldModel(entry));
      return placeSpecimen(parent, entry, models.get(key), position, V(...entry.aim), entry.reach ?? 1.55, options);
    },
  };
}
