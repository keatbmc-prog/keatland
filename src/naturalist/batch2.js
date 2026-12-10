import { V } from '../zones/encounters/kit.js';
import { fieldModel } from './fieldModels.js';
import { placeSpecimen } from './specimens.js';

const records = [
  { key: 'blazing-star', page: 2, plant: true, label: 'Blazing star', note: 'Purple florets crowd narrow spikes above grasslike leaves. The guide suggests Liatris.', form: 'spike', aim: [0, 0.70, 0] },
  { key: 'rock-rosette', page: 3, plant: true, label: 'Rock-crevice rosette', note: 'Long green leaves radiate from a low crown tucked into a pocket in the rock. The plant is unidentified.', form: 'rosette', aim: [0, 0.19, 0] },
  { key: 'pink-oyster', page: 4, label: 'Pink oyster-like fungus', note: 'Coral-pink fans overlap in a cluster, with pale gills underneath. The guide suggests Pleurotus djamor or a similar oyster mushroom.', form: 'shelf', colors: [0xdb425a, 0xf18da1], aim: [0, 0.18, 0.28], reach: 1.8 },
  { key: 'jujube', page: 5, plant: true, label: 'Jujube', note: 'Oval fruits deepen to reddish brown among glossy leaves. The guide suggests Ziziphus jujuba.', form: 'fruiting', aim: [0.07, 1.10, 0] },
  { key: 'bee-balm', page: 6, plant: true, label: 'Bee balm', note: 'Pale pointed bracts surround stacked flower heads. The guide suggests lemon or spotted bee balm.', form: 'whorls', aim: [0, 0.61, 0] },
  { key: 'stinkhorn', page: 7, label: 'Red stinkhorn', note: 'A slim red spike curves upward from a paler base in the litter. The guide suggests Mutinus elegans or a similar stinkhorn.', form: 'stinkhorn', aim: [0.04, 0.26, 0] },
  { key: 'brown-wood-agaric', page: 8, label: 'Small brown agaric on wood', note: 'A narrow stem holds a small brown bell with a finely lined margin. The guide proposes Mycena or Panaeolus.', form: 'bell', colors: [0x9f7653, 0xa28a72, 0xc6aa83], size: [0.135, 0.41], aim: [0.02, 0.4, 0] },
  { key: 'coral-fungus', page: 9, label: 'Yellow coral fungus', note: 'Pale yellow branches fork into blunt tips. The guide suggests a Ramaria or Clavulina type.', form: 'coral', aim: [0, 0.24, 0] },
  { key: 'old-man-of-woods', page: 10, label: 'Old Man of the Woods', note: 'Shaggy dark scales break up a pale, broad cap above a charcoal stem. The guide suggests Strobilomyces floccopus.', form: 'scaled', colors: [0xa79880, 0x827566, 0x51473b], size: [0.25, 0.27], aim: [0, 0.31, 0] },
  { key: 'gray-gilled', page: 11, label: 'Large gray gilled mushroom', note: 'The gray cap has a finely lined edge and patches of pale tissue. The guide suggests the Amanita vaginata group or a Russula.', form: 'flat', colors: [0x828483, 0xc5c4ae, 0xb5b4a8], size: [0.30, 0.24], aim: [0, 0.26, 0] },
  { key: 'brown-bolete', page: 12, label: 'Brown bolete', note: 'A smooth chestnut dome sits on a stout stem. The guide suggests Tylopilus or a similar bolete.', form: 'bolete', colors: [0x9d5b4a, 0xcbb291, 0x836445], size: [0.27, 0.32], aim: [0, 0.37, 0] },
  { key: 'orange-amanita', page: 13, label: 'Orange Amanita-like mushrooms', note: 'Orange caps with pale streaks shade yellow stems. The guide suggests Amanita, with the species uncertain.', form: 'amanita', colors: [0xf4a32b, 0xeacb83, 0xe4bb61], size: [0.24, 0.38], aim: [0, 0.43, 0] },
  { key: 'brown-cluster', page: 14, label: 'Cluster of brown mushrooms', note: 'Overlapping brown caps turn up at the margins and show closely spaced gills. The cluster is unidentified.', form: 'cluster', colors: [0x8b6044, 0xb38b6a, 0x8b7461], size: [0.18, 0.19], aim: [0, 0.25, 0] },
  { key: 'chanterelle', page: 15, label: 'Chanterelle-like mushrooms', note: 'Pale golden folds run down the stems under wavy caps. The guide suggests Cantharellus.', form: 'funnel', colors: [0xecbd72, 0xdca558, 0xc99b5d], size: [0.18, 0.25], aim: [0, 0.28, 0] },
  { key: 'pale-funnel', page: 16, label: 'Pale funnel mushroom', note: 'A small buff funnel rises above the dark litter on a narrow stem. The identification is open.', form: 'funnel', colors: [0xdbc28f, 0xc7a878, 0x9f815c], size: [0.185, 0.27], aim: [0, 0.29, 0] },
  { key: 'wood-brackets', page: 17, label: 'Pale brackets on deadwood', note: 'Layered cream shelves hug the bark with subdued bands across the caps. The guide suggests Trametes or a similar bracket fungus.', form: 'shelf', colors: [0xd6bb90, 0xe9ddbc], aim: [0, 0.14, 0.25], reach: 1.8 },
  { key: 'pale-gilled', page: 18, label: 'Pale gilled mushroom', note: 'A broad buff-pink cap turns upward above a pale stalk. The guide suggests a possible rose-gill type.', form: 'flat', colors: [0xd1a387, 0xe4c9b2, 0xc1a38a], size: [0.25, 0.27], aim: [0, 0.3, 0] },
  { key: 'dark-bellcap', page: 19, label: 'Dark bellcap in litter', note: 'A smoke-gray bell sits on a wiry stem among leaf fragments. The guide suggests a Panaeolus-like mushroom. The substrate is unclear.', form: 'bell', colors: [0x6e7068, 0x817a6e, 0xa28563], size: [0.12, 0.46], aim: [0.02, 0.46, 0] },
  { key: 'orange-lacquered', page: 21, label: 'Orange cap with a pale rim', note: 'The rounded orange cap has a light margin and a curved stalk. The guide suggests Ganoderma, though the growth surface is unclear in the photo.', form: 'lacquered', colors: [0xd47528, 0xeac98a, 0xa0502b], size: [0.21, 0.18], aim: [0, 0.24, 0.08] },
];

export const BATCH2 = records.map((record) => ({
  ...record,
  id: 'field2-' + record.key,
  category: record.plant ? 'plant' : 'mushroom',
  photo: 'field-guide-2/' + record.key + '.jpg',
  place: 'North Texas',
  provisional: true,
}));
const byKey = new Map(BATCH2.map((entry) => [entry.key, entry]));
const models = new Map();

export function placeFieldGuideSpecimen(parent, key, position, options) {
  const entry = byKey.get(key);
  if (!models.has(key)) models.set(key, fieldModel(entry));
  return placeSpecimen(parent, entry, models.get(key), position, V(...entry.aim), entry.reach ?? 1.55, options);
}
