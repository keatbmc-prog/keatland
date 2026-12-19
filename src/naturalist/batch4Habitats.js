import { EN } from '../zones/encounters/layout.js';
import { V } from '../zones/encounters/kit.js';
import { placeBatch4Specimen } from './batch4.js';

// Encounters-local spots (x east, z south), snapped to the terrain.
const SPOTS = [
  ['roughstem-rosinweed', 12.3, 20.6, -0.5, 1.0],     // meadow, north edge
  ['showy-prairie-gentian', 5.9, 13.6, 0.8, 1.0],     // meadow, west side
  ['maryland-senna', 19.2, 19.6, -1.1, 1.0],          // clearing by the departure trail
  ['stiffleaf-false-foxglove', -20.2, -7.6, 0.3, 1.0], // limestone outcrop slope
  ['great-plains-ragwort', -11.4, 12.3, 1.2, 1.0],    // oak mott edge
  ['prickly-lettuce', -16.3, 21.2, -0.7, 1.0],        // creek bank
  ['arkansas-leastdaisy', 1.4, 14.9, 0.4, 1.15],      // open ground west of the meadow
  ['field-madder', -3.4, 24.3, 1.6, 1.2],             // clearing south-west of the arrival
  ['white-clover', 14.6, 25.3, -0.3, 1.2],            // food-plant patch edge
  ['spotted-medick', 17.9, 26.9, 0.9, 1.2],           // food-plant patch edge
];

export function woodlandSeekPlants(root, height) {
  return SPOTS.map(([key, x, z, yaw, scale]) =>
    placeBatch4Specimen(root, key, V(x, height(x, z), z).add(EN), { yaw, scale }));
}
