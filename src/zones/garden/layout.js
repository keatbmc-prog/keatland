import { smooth } from './forms.js';

export const WATER = 0.07;
export const SQUID = [6.35, 0.16, 5.9];
export const views = {
  arrival: { label: 'Walk in', feet: [-4.4, 0, -8.3], look: [-2.0, 2.86, -3.9] },
  frog: { label: '09 · Frog profile', feet: [-1.8, 0, 15.2], look: [-0.4, 4.6, -0.5] },
  squid: { label: '10 · Squid study', feet: [6.45, 0, 10.5], look: [6.35, 1.7, 5.9] },
  cave: { label: 'Inside the cave', feet: [0.12, 0, -1.15], look: [1.7, 2.54, 3.5] },
};
export const channel = (z) => 4.6 + 2.1 * Math.sin(z * 0.25) - 2.4 * Math.exp(-((z - 2.7) ** 2) / 6.8);
export function floor(x, z) {
  const d = Math.abs(x - channel(z));
  const bank = smooth(d, 1.5, 4.7);
  let y = -0.42 + bank * (0.86 + 0.11 * Math.sin(z * 0.63) + 0.1 * Math.cos(x * 0.7));
  const spine = tunnel(z).x;
  const shelf =
    (1 - smooth(Math.abs(x - spine), 2.05, 4.3)) * (1 - smooth(z, 2.3, 7.3)) * smooth(z, -10, -4.3);
  const cut = 1 - smooth(x, 1.0, 2.1) * smooth(z, 2.08, 2.62) * (1 - smooth(z, 4.6, 6.5));
  y += (1.46 - y) * shelf * cut;
  // The lip is a walkable sloping shelf, with a break below the main stream.
  const lip =
    smooth(z, 0.7, 1.8) * (1 - smooth(z, 2.04, 3.3)) * smooth(x, -0.8, 1.3) * (1 - smooth(x, 3.36, 3.64));
  y += lip * 0.47;
  return y;
}
export function tunnel(z) {
  const t = Math.max(0, Math.min(1, (z + 4.3) / 6.05));
  return { x: -2.15 + 3.85 * smooth(t, 0.06, 0.91), y: 2.03, rx: 1.65 + 0.6 * t, ry: 1.98 + 0.3 * t };
}
export function registerGround(collision, { x: ox = 0, z: oz = 0 } = {}) {
  const addWall = ({ x1, z1, x2, z2, r }) =>
    collision.addWall({ x1: x1 + ox, z1: z1 + oz, x2: x2 + ox, z2: z2 + oz, r });
  collision.addGround((wx, wz) => {
    const x = wx - ox, z = wz - oz;
    return Math.abs(x) < 19 && z > -15 && z < 22 ? floor(x, z) : null;
  });
  collision.addCeiling((wx, wz) => {
    const x = wx - ox, z = wz - oz;
    if (z < -4.4 || z > 1.82) return null;
    const a = tunnel(z),
      f = (x - a.x) / a.rx;
    return Math.abs(f) < 1 ? a.y + a.ry * Math.pow(1 - f * f, 0.39) : null;
  });
  // The vault and side walls use the same cross-sections as the visual tunnel.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const z1 = -4.3 + (i * 6.05) / 12,
        z2 = z1 + 6.05 / 12;
      const a = tunnel(z1),
        b = tunnel(z2);
      addWall({ x1: a.x + side * a.rx * 0.9, z1, x2: b.x + side * b.rx * 0.9, z2, r: 0.12 });
    }
  }
  // Close the body outside the openings, front and back, and both outer flanks.
  for (const z of [-4.3, 1.75]) {
    const a = tunnel(z);
    for (const [l, r] of [
      [-4.5, a.x - a.rx * 0.92],
      [a.x + a.rx * 0.92, 4.7],
    ])
      addWall({ x1: l, z1: z, x2: r, z2: z, r: 0.16 });
  }
  for (const x of [-4.55, 4.7]) addWall({ x1: x, z1: -4.3, x2: x, z2: 1.75, r: 0.15 });
  addWall({ x1: 1.84, z1: 2.21, x2: 3.65, z2: 2.21, r: 0.07 });
  collision.addObstacle({ x: ox - 4.4, z: oz + 0.6, r: 1.45 });
  collision.addObstacle({ x: ox - 1.48, z: oz + 1.75, r: 0.67 });
}
