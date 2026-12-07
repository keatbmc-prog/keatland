// The cavern's oddities, placed by config (hub world coordinates, see src/world/cavern/plan.js).
// from: a floor point, dir: toward the wall, h: height above that floor. Nothing here is explained.
export const ODDITIES = [
  { kind: 'eye', from: [-0.2, 16.5], dir: [-1, 0], h: 1.62 },        // the stair passage from the landing to the hall, west wall
  { kind: 'hole', from: [-1.5, 26.5], dir: [-0.64, 0.77], h: 0.6 },  // a rock against the landing grotto's back wall (clear of the mossy log's mouth)
  { kind: 'knocker', from: [-1.3, -10], dir: [1, 0], h: 1.3 },       // the north passage toward the bridge, east wall
  { kind: 'dispenser', from: [2, 24.6], dir: [1, 0], h: 1.0 },       // the landing grotto: the stool podium stands ~1.7 m out from this east wall point
];
