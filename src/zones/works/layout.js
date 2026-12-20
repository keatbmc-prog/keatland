import { Vector3 } from 'three';

// Factory-local dimensions. The intake, drain plates and west-to-east aisle leave space
// for the later accumulation. The bridge and ring are reachable from the same staircase.
export const WORKS = new Vector3(-500, -300, -600);
const V = (x, y, z) => new Vector3(x, y, z);

export const WL = {
  hx: 19, hz: 22, roof: 16.5,
  catwalkY: 9.2,
  bridgeZ: -11,
  door: V(5, 0, -22),
  arrival: V(5, 0, -19.4), arrivalYaw: Math.PI - .19,
  stair: { c: V(-11, 0, -7.92), r: 2.08, y0: 9.2, turns: 2.5, aTop: -Math.PI / 2, treadsPerTurn: 20 },
  stairFoot: V(-10.2, 0, -5.12),
  drain: V(-1, 0, 1.4), plateR: 5.2, holdDepth: 130,
  pullVat: V(6.0, 0, 1.9), pullVatR: 1.72, pullVatH: 2.2,
  conveyor: { x0: -9, x1: 9, z: 12.0, y: 1.08 },
  bottler: V(-7, 0, 9.65), bottlerTop: 1.65,
  dopaPipeY: 2.75,
  norPipe: V(8.8, 0, 7.85),
  bigDoors: { x: -19, z0: -4.6, z1: 4.6, h: 7.7 },
  freedom: V(19, 0, -3.8),
  cjp: V(-10, 0, 5.4), cjpYaw: -2.3,
  chairDrop: V(-5.7, 0, -6.1),
  monitors: V(0, 7.3, 16.4),
  gantry: V(-1.5, 9.2, -11.5),
  vats: [[-14.4,-16.2,3.25,8],[-14.55,12.1,3.38,8.5],[-7.8,17.8,2.6,6.7],
    [13.9,-15.5,3.4,9],[14.4,2.8,3.35,8.3],[14.4,17.1,2.75,6.8]],
  columns: [[-17.1,-8.7],[-17.4,8.4],[16.8,-8.1],[17.2,8.5],[7.0,18.3],[-2.7,18.4],[-5.6,-17.6],[10.0,-19.9]],
  windows: [-13, 0, 13],
  spots: {
    keatenTour: V(4, 0, 9.6), daleValve: V(8.8, 0, 6.56), mossStand: V(5.6, 0, 7),
    keatenRail: V(-5.2, 0, 10.5), daleWaist: V(2, 0, 10), chair: V(0, 0, 9),
  },
};

export function spiralPoint(u, radius = WL.stair.r * .65) {
  const { c, y0, aTop, turns } = WL.stair;
  const a = aTop - u * turns * Math.PI * 2;
  return V(c.x + Math.cos(a) * radius, y0 * (1 - u), c.z + Math.sin(a) * radius);
}
