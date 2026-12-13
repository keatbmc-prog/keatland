import * as T from 'three';
import { batch, tau, surface } from './forms.js';
import { tunnel } from './layout.js';
import { mulberry32 } from '../../core/noise.js';

const chalk = 0xdad8c9,
  shale = 0x686f68,
  seam = 0x4a5551,
  ash = 0x929789;
function opening(a, z) {
  const p = tunnel(z);
  const c = Math.cos(a),
    s = Math.sin(a);
  const y = s >= 0 ? p.y + p.ry * Math.pow(s, 0.78) : p.y + 0.83 * s;
  return [p.x + c * p.rx + 0.12 * s * s, y, z];
}
function rind(a, z, belly = 1) {
  const c = Math.cos(a),
    s = Math.sin(a);
  const nick = 0.07 * Math.sin(a * 11 + z * 0.45) + 0.04 * Math.sin(a * 17 - z * 0.4);
  return [
    -0.12 + c * (4.84 + nick) * belly,
    2.58 + s * (3.12 + nick) * belly + 0.36 * c + 0.12 * Math.sin(3 * a),
    z,
  ];
}
function stoneShell(b, detail) {
  const profiles = [];
  // One continuous shell: shaded cave lining, worn rim, forehead, back and rear lip.
  for (let k = 0; k <= 10; k++) {
    const z = -4.3 + k * 0.605;
    profiles.push({ at: (a) => opening(a, z), tone: k < 2 ? 0x62685f : k > 8 ? 0x464c49 : 0x303c3b });
  }
  for (let k = 1; k <= 8; k++) {
    const u = k / 8;
    profiles.push({
      at: (a) => {
        const p = opening(a, 1.75),
          q = rind(a, 1.15);
        return [
          T.MathUtils.lerp(p[0], q[0], u),
          T.MathUtils.lerp(p[1], q[1], u),
          1.75 - 0.6 * u + 0.54 * Math.sin(Math.PI * u),
        ];
      },
      tone: k === 1 ? 0x858879 : k < 4 ? 0xc5c1aa : 0xcfcab3,
    });
  }
  for (let k = 1; k <= 10; k++) {
    const t = k / 10,
      z = 1.15 - t * 5.45;
    profiles.push({
      at: (a) => rind(a, z, 1 + 0.11 * Math.sin(t * Math.PI) - 0.09 * t),
      tone: k > 8 ? ash : chalk,
    });
  }
  const n = detail ? 112 : 72,
    points = [],
    indices = [],
    colors = [];
  profiles.forEach((p, i) => {
    for (let j = 0; j < n; j++) {
      const a = (tau * j) / n,
        pt = p.at(a);
      points.push(...pt);
      const grain = 0.96 + 0.025 * Math.sin(13 * a + pt[2]) + 0.04 * Math.cos(7 * a - pt[2] * 0.7);
      const c = new T.Color(p.tone).multiplyScalar(grain);
      colors.push(c.r, c.g, c.b);
      const k = i * n + j,
        l = i * n + ((j + 1) % n),
        next = ((i + 1) % profiles.length) * n;
      indices.push(k, next + j, l, l, next + j, next + ((j + 1) % n));
    }
  });
  b.add(surface(points, indices, colors));
  for (const z of [-4.22, -3.3, -2.0, -0.65, 0.5, 1.55]) {
    const pts = Array.from({ length: 25 }, (_, j) => opening(Math.PI * (0.015 + (j * 0.97) / 24), z));
    b.stroke(pts, [0.01, 0.045, 0.032, 0.012], z === 1.55 ? shale : 0x444e48, 5);
  }
}
function ledges(b, rng) {
  // Broken sediment bands follow the vault. Leave paper-coloured gaps between runs.
  for (let i = 0; i < 55; i++) {
    const a = 0.04 + rng() * 3.05,
      u = 0.12 + rng() * 0.87,
      len = 0.04 + rng() * 0.26;
    const pts = Array.from({ length: 6 }, (_, j) => {
      const h = a + (len * j) / 5,
        f = u + 0.016 * Math.sin(j * 0.7 + i),
        p = opening(h, 1.75),
        q = rind(h, 1.15);
      return [
        p[0] + (q[0] - p[0]) * f,
        p[1] + (q[1] - p[1]) * f,
        1.78 - 0.6 * f + 0.54 * Math.sin(Math.PI * f),
      ];
    });
    b.stroke(pts, [0.002, 0.014 + rng() * 0.025, 0.006], i % 4 === 0 ? 0xe0dac2 : ash, 4, 8);
  }
}
function willow(b, rng, mobile) {
  const wood = 0x696d5c,
    twig = 0x848775;
  b.stroke(
    [
      [0.05, 5.1, -0.55],
      [0.87, 5.85, -0.78],
      [1.73, 6.65, -1.05],
      [2.1, 7.82, -1],
      [2.9, 8.6, -1.2],
    ],
    [0.59, 0.49, 0.32, 0.21, 0.055],
    wood,
    10,
  );
  for (let i = 0; i < 7; i++) {
    const a = i * 0.99;
    b.stroke(
      [
        [0.86, 5.8, -0.8],
        [0.24 + Math.cos(a) * 0.7, 5.58, -0.7 + Math.sin(a) * 0.7],
        [-0.1 + Math.cos(a) * 2, 5.4, -0.65 + Math.sin(a) * 1.3],
      ],
      [0.28, 0.16, 0.01],
      wood,
    );
  }
  // A drooping canopy drawn as scallops with long, irregular vertical pen strokes.
  for (let i = 0; i < (mobile ? 17 : 24); i++) {
    const a = i * 2.4,
      rad = 1.55 + rng() * 2;
    const x = 2.35 + Math.cos(a) * rad,
      z = -1.45 + Math.sin(a) * rad * 0.67,
      y = 8.9 + rng() * 1.6;
    const cx = (x + 2.1) * 0.5,
      cz = (z - 1) * 0.5;
    b.stroke(
      [
        [1.6, 6.5, -1],
        [2.1, 7.45, -1],
        [cx, y - 0.5, cz],
        [x, y, z],
        [x + 0.18, y - 0.43, z + 0.04],
      ],
      [0.15, 0.115, 0.08, 0.048, 0.012],
      i % 3 ? wood : twig,
      6,
    );
    for (let j = 0; j < (mobile ? 5 : 8); j++) {
      const dx = (rng() - 0.5) * 0.82,
        dz = (rng() - 0.5) * 0.65,
        h = 1.1 + rng() * 2.15;
      if (j % 2 === 0) {
        b.oval(
          [x + dx * 0.7, y - 0.39, z + dz * 0.7],
          [0.23, 0.42, 0.15],
          j % 4 ? 0x7c8377 : 0x979b86,
          [0, a, dx * 0.6],
          9,
        );
      }
      b.stroke(
        [
          [x, y - 0.15, z],
          [x + dx * 0.7, y + 0.1 - rng() * 0.27, z + dz * 0.6],
          [x + dx, y - 0.27, z + dz],
          [x + dx + 0.04, y - h * 0.63, z + dz + 0.07],
          [x + dx - 0.045, y - h, z + dz + 0.025],
        ],
        [0.027, 0.045, 0.05, 0.028, 0.003],
        j % 4 === 0 ? 0x545f54 : twig,
        4,
        12,
      );
    }
  }
}
function orchard(b, rng) {
  const start = [-3.5, 3.2, -0.3];
  function fork(p, dir, len, r, level) {
    const q = p.map((x, i) => x + dir[i] * len);
    b.stroke(
      [p, [(p[0] + q[0]) / 2 + 0.06, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], q],
      [r, r * 0.78, r * 0.48],
      seam,
      6,
      6,
    );
    if (!level) {
      b.oval(q, [0.14, 0.16, 0.14], rng() > 0.5 ? 0xbcc0a7 : 0xdcd6b8);
      return;
    }
    for (const s of [-1, 1])
      fork(
        q,
        [dir[0] * 0.55 + s * (0.38 + rng() * 0.45), 0.4 + rng() * 0.6, dir[2] * 0.3 + (rng() - 0.5) * 0.75],
        len * 0.65,
        r * 0.61,
        level - 1,
      );
  }
  fork(start, [-0.3, 0.9, 0.04], 1.38, 0.23, 5);
}
export function buildFrog(parent, mobile) {
  const b = batch(),
    rng = mulberry32(209);
  stoneShell(b, !mobile);
  ledges(b, rng);
  // A folded haunch, a tucked ankle and separate paddle-thin toes fix the sitting weight.
  b.oval([-4.15, 1.91, 0.17], [2.18, 2.1, 2.24], 0xbab9a3, [0, 0, -0.31], 28);
  b.oval([-4.52, 0.8, 1.62], [1.88, 0.54, 0.84], ash, [0, -0.2, -0.06]);
  b.stroke(
    [
      [-4.5, 2.94, 1.85],
      [-3.4, 2.68, 2.05],
      [-3.1, 1.88, 2.21],
      [-3.58, 1.08, 2.17],
      [-4.68, 0.74, 2.16],
    ],
    [0.025, 0.05, 0.055, 0.035, 0.006],
    shale,
  );
  b.stroke(
    [
      [-2.18, 3.5, 1.46],
      [-2.36, 2.43, 1.78],
      [-2.31, 1.27, 2.08],
      [-2.12, 0.62, 2.59],
    ],
    [0.66, 0.59, 0.32, 0.22],
    chalk,
    12,
  );
  for (const [x, z] of [
    [-2.12, 2.59],
    [-4.72, 2.05],
  ]) {
    for (let i = 0; i < 3; i++)
      b.stroke(
        [
          [x, 0.66, z],
          [x - 0.34 + i * 0.29, 0.54, z + 0.42],
          [x - 0.65 + i * 0.56, 0.5, z + 0.77],
        ],
        [0.14, 0.105, 0.028],
        0xa5a99b,
        7,
      );
  }
  // The dark, inset circular eye is enclosed by eroded concentric lids.
  b.oval([-1.41, 4.05, 2.0], [1.06, 1.14, 0.44], shale, [0, 0, -0.22], 32);
  b.oval([-1.4, 4.07, 2.27], [0.79, 0.87, 0.3], 0x464e4b, [0, 0, -0.19], 32);
  b.oval([-1.36, 4.0, 2.48], [0.57, 0.61, 0.16], 0x3b4542, [0, 0, -0.16], 24);
  for (let i = 0; i < 4; i++) {
    const pts = Array.from({ length: 13 }, (_, j) => {
      const a = 0.18 + (j / 12) * 2.76;
      return [
        -1.42 + (0.69 + 0.08 * i) * Math.cos(a),
        4.02 + (0.73 + 0.09 * i) * Math.sin(a),
        2.49 - i * 0.065,
      ];
    });
    b.stroke(pts, [0.01, 0.055, 0.042, 0.01], i % 2 ? ash : 0x687268, 6);
  }
  b.stroke(
    [
      [-2.39, 3.99, 2.07],
      [-2.0, 4.74, 2.19],
      [-1.43, 5.04, 2.08],
      [-0.85, 4.77, 2.07],
      [-0.62, 4.49, 2.17],
    ],
    [0.09, 0.15, 0.12, 0.08, 0.018],
    0xbcc0ad,
    9,
  );
  b.oval([-1.58, 4.32, 2.59], [0.135, 0.044, 0.035], 0xa9ac95);
  for (let i = 0; i < 40; i++) {
    const x = -1.9 + rng() * 0.95,
      y = 3.05 + rng() * 0.34;
    b.stroke(
      [
        [x, y, 1.96],
        [x - 0.02, y - 0.13, 1.99],
        [x + 0.015, y - 0.2 - rng() * 0.44, 1.97],
      ],
      [0.015, 0.019, 0.002],
      ash,
      4,
      4,
    );
  }
  // The lower jaw is a broken shelf. Its pale edge and vertical runnels interrupt the dark cave.
  b.stroke(
    [
      [-0.54, 1.7, 1.78],
      [0.4, 1.77, 1.82],
      [1.55, 1.86, 1.87],
      [2.7, 1.99, 1.84],
      [3.57, 2.11, 1.79],
      [4.04, 2.16, 1.62],
    ],
    [0.055, 0.09, 0.14, 0.16, 0.21, 0.12],
    0xb5b8a7,
    9,
  );
  // Leave the walking notch at the left of the lip. Water-cut columns fall away on the right cheek.
  for (let i = 0; i < 57; i++) {
    const u = i / 56,
      x = 2.65 + u * 1.81,
      yt = 1.85 + 0.36 * u + 0.13 * rng(),
      h = 0.28 + rng() * 1.33;
    const z = 1.77 + 0.17 * Math.sin(u * 3) - 0.13 * u;
    b.stroke(
      [
        [x, yt, z],
        [x + 0.04, yt - 0.17, z + 0.09],
        [x + 0.015, yt - h * 0.68, z + 0.12],
        [x + 0.06, yt - h, z + 0.1],
      ],
      [0.012, 0.015 + rng() * 0.032, 0.016, 0.003],
      i % 4 ? 0x808984 : 0xbabeb1,
      5,
      7,
    );
  }
  // A dark angular fold follows the back of the knee and divides thigh from belly.
  for (let i = 0; i < 13; i++) {
    const u = i / 12;
    b.stroke(
      [
        [-5.78 + u * 0.5, 1.02 + u * 0.18, 1.67],
        [-5.15 + u * 0.32, 0.92 + u * 0.21, 2.27],
        [-4.32 + u * 0.38, 0.98 + u * 0.22, 2.52],
        [-3.65 + u * 0.25, 1.35 + u * 0.26, 2.37],
      ],
      [0.004, 0.026, 0.018, 0.002],
      i % 3 ? 0x77817a : 0xb1b5a7,
      5,
    );
  }
  // At the front the lower jaw breaks out of the bank as a draped limestone face.
  for (let i = 0; i < 35; i++) {
    const u = i / 34,
      x = 1.83 + u * 1.81,
      y = 1.73 + 0.36 * u + 0.045 * Math.sin(i * 1.4);
    const z = 2.17 + 0.09 * Math.sin(u * 4.9),
      drop = 0.8 + 0.51 * Math.sin(Math.PI * u) + 0.2 * rng();
    b.stroke(
      [
        [x, y, z - 0.38],
        [x, y - 0.03, z],
        [x + 0.025, y - 0.16, z + 0.13],
        [x - 0.012, y - drop * 0.73, z + 0.16],
        [x + 0.035, y - drop, z + 0.13],
      ],
      [0.072, 0.073, 0.059, 0.047, 0.009],
      i % 6 === 2 ? 0x717f78 : i % 4 === 1 ? 0xb8beb1 : 0xa3aea3,
      6,
      12,
    );
  }
  willow(b, rng, mobile);
  orchard(b, rng);
  b.finish(parent);
}
