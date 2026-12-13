import * as T from 'three';
import { batch, surface, tau, v, ink } from './forms.js';
import { SQUID } from './layout.js';

const scale = 0.0116,
  skin = 0xe4d9bd,
  crease = 0x565c53,
  flint = 0x444b44;
// Coordinates follow the marks on drawing 10, in its original photographic crop.
const point = (x, y, z = 0) => [(x - 350) * scale, (385 - y) * scale, z * scale];
const pt = (...p) => v(...point(...p));
function line(b, pts, width, color) {
  b.stroke(
    pts.map((p) => point(...p)),
    width.map((w) => w * scale),
    color,
    7,
  );
}
function bead(b, p, s, col) {
  b.oval(
    point(...p),
    s.map((r) => r * scale),
    col,
    [0, 0, 0],
    20,
  );
}
function patch(b, outline, center, depth, color) {
  const pts = [],
    idx = [],
    n = outline.length;
  for (let i = 0; i <= 16; i++) {
    const theta = (Math.PI * i) / 16,
      r = Math.max(0.002, Math.sin(theta)),
      z = center[2] + depth * Math.cos(theta);
    for (let j = 0; j < n; j++) {
      const p = outline[j];
      pts.push(...point(center[0] + (p[0] - center[0]) * r, center[1] + (p[1] - center[1]) * r, z));
      if (i < 16) {
        const a = i * n + j,
          c = i * n + ((j + 1) % n);
        idx.push(a, a + n, c, c, a + n, c + n);
      }
    }
  }
  b.add(surface(pts, idx), color);
}
// Each cross-section follows the eccentric width of the drawn limb, including its flat tips.
function limb(parent, keys, color) {
  const pivot = new T.Group(),
    b = batch();
  pivot.position.copy(pt(...keys[0]));
  parent.add(pivot);
  const centers = new T.CatmullRomCurve3(keys.map(([x, y, z]) => pt(x, y, z)));
  const pts = [],
    idx = [],
    n = (keys.length - 1) * 5,
    sides = 14;
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      p = centers.getPoint(t),
      tan = centers.getTangent(t);
    const u = v(-tan.y, tan.x, 0).normalize(),
      w = v().crossVectors(tan, u).normalize();
    const f = t * (keys.length - 1),
      k = Math.min(Math.floor(f), keys.length - 2),
      a = keys[k],
      d = keys[k + 1];
    const width = T.MathUtils.lerp(a[3], d[3], f - k) * scale,
      depth = T.MathUtils.lerp(a[4], d[4], f - k) * scale;
    for (let j = 0; j < sides; j++) {
      const phi = (tau * j) / sides;
      const q = p
        .clone()
        .addScaledVector(u, width * Math.cos(phi))
        .addScaledVector(w, depth * Math.sin(phi))
        .sub(pivot.position);
      pts.push(q.x, q.y, q.z);
      if (i < n) {
        const h = i * sides + j,
          l = i * sides + ((j + 1) % sides);
        idx.push(h, h + sides, l, l, h + sides, l + sides);
      }
    }
  }
  b.add(surface(pts, idx), color);
  b.finish(pivot);
  return pivot;
}
export function buildSquid(parent) {
  const root = new T.Group(),
    body = new T.Group();
  root.position.set(...SQUID);
  root.add(body);
  parent.add(root);
  const b = batch();
  // Broad triangular mantle pinches into a low corner behind the eye.
  patch(
    b,
    [
      [335, 165],
      [347, 154],
      [366, 149],
      [406, 145],
      [448, 145],
      [492, 146],
      [502, 148],
      [520, 149],
      [501, 163],
      [486, 186],
      [464, 214],
      [440, 244],
      [434, 243],
      [423, 225],
      [405, 207],
      [387, 197],
      [361, 188],
      [342, 180],
    ],
    [421, 183, -1],
    26,
    skin,
  );
  line(
    b,
    [
      [515, 149, 1],
      [491, 157, 12],
      [461, 170, 23],
      [437, 184, 25],
    ],
    [0.45, 1.1, 1.3, 0.22],
    crease,
  );
  // The rear skin joins the shoulders and both hips; the ribs stand proud of a recessed belly.
  patch(
    b,
    [
      [302, 180],
      [336, 162],
      [367, 172],
      [390, 186],
      [406, 200],
      [422, 223],
      [418, 244],
      [405, 246],
      [395, 264],
      [385, 281],
      [386, 300],
      [367, 314],
      [347, 299],
      [328, 289],
      [305, 287],
      [302, 265],
      [310, 247],
      [315, 215],
    ],
    [358, 235, -13],
    10,
    skin,
  );
  // A saddle of skin over the near hip keeps the leg attached as it folds behind the ribs.
  bead(b, [357, 279, -1], [22, 21, 14], skin);
  // Localized belly window. The close-set ribs and the little leaf-like patch have different depths.
  const n = 64,
    pts = [],
    idx = [];
  function belly(a, r, z) {
    const x = r * 31 * Math.cos(a),
      y = r * 43 * Math.sin(a);
    return point(357 + x + 0.36 * y, 229 - y, z);
  }
  for (let i = 0; i <= 10; i++) {
    const a = (tau * i) / 10,
      r = 1.12 + 0.21 * Math.cos(a);
    for (let j = 0; j < n; j++) {
      pts.push(...belly((tau * j) / n, r, 6 + 11 * Math.sin(a)));
      if (i < 10) {
        const k = i * n + j,
          l = i * n + ((j + 1) % n);
        idx.push(k, l, k + n, l, l + n, k + n);
      }
    }
  }
  b.add(surface(pts, idx), skin);
  patch(
    b,
    [
      [331, 219],
      [342, 200],
      [373, 190],
      [390, 200],
      [386, 225],
      [375, 246],
      [353, 264],
      [329, 256],
    ],
    [357, 226, 1],
    3.2,
    0x879080,
  );
  for (let i = 0; i < 8; i++) {
    const y = 209 + i * 6.6,
      half = Math.sqrt(Math.max(0, 1 - ((y - 229) / 40) ** 2)) * 28,
      x = 357 - (y - 229) * 0.35;
    line(
      b,
      [
        [x - half, y - 5, 8],
        [x - half * 0.45, y - 2, 7],
        [x + half * 0.35, y + 6, 10],
        [x + half * 0.78, y + 13, 9],
      ],
      [1.4, 2.1, 1.9, 0.8],
      0xd6c9ac,
    );
  }
  patch(
    b,
    [
      [343, 210],
      [358, 197],
      [376, 192],
      [390, 197],
      [379, 207],
      [364, 210],
    ],
    [367, 202, 13],
    1.5,
    0x434c46,
  );
  line(
    b,
    [
      [349, 207, 16],
      [367, 201, 16],
      [386, 197, 14],
    ],
    [0.7, 1.4, 0.4],
    0xd9cdb4,
  );
  for (let i = 0; i < 4; i++)
    line(
      b,
      [
        [361 + i * 4, 204 - i * 1.2, 16],
        [364 + i * 4, 198 - i * 0.55, 16],
      ],
      [0.85, 0.28],
      0x969986,
    );
  // The visible eye is a small wet interruption in otherwise matte paper-coloured skin.
  bead(b, [413, 182, 23], [13.5, 11, 5], crease);
  bead(b, [412, 181, 27], [10, 8.7, 4], 0xb5b9a5);
  const pupil = new T.Group();
  pupil.position.copy(pt(413, 181, 30));
  body.add(pupil);
  const eye = batch();
  eye.oval([0, 0, 0], [0.077, 0.082, 0.043], 0x202e2c);
  eye.oval([-0.023, 0.035, 0.039], [0.02, 0.014, 0.012], 0xf3ead2);
  eye.finish(pupil);
  line(
    b,
    [
      [396, 164, 21],
      [404, 170, 25],
      [416, 172, 25],
      [426, 179, 23],
    ],
    [0.3, 1.6, 1.5, 0.3],
    flint,
  );
  for (let i = 0; i < 6; i++)
    bead(b, [353 + i * 5.1, 159 - (i % 3) * 2.1, 12 + i * 0.85], [1.2 + (i % 2), 1.0, 1.0], flint);
  // Independent rear and near appendages retain the four incompatible bends of the drawing.
  const hook = limb(
    body,
    [
      [340, 174, -6, 12, 10],
      [308, 174, -10, 10, 8],
      [275, 170, -16, 8, 6],
      [279, 147, -12, 6, 5],
      [284, 122, -6, 4, 3],
      [280, 108, 1, 1.1, 1],
    ],
    0xbcb69d,
  );
  const fork = batch();
  line(
    fork,
    [
      [284, 133, -7],
      [289, 123, -4],
      [287, 113, -3],
    ],
    [2.7, 2, 0.45],
    0xc4bda6,
  );
  const forkMesh = fork.finish(hook);
  forkMesh.position.copy(hook.position).multiplyScalar(-1);
  const far = limb(
    body,
    [
      [338, 266, -11, 17, 13],
      [296, 273, -17, 22, 15],
      [246, 271, -22, 18, 13],
      [227, 272, -20, 18, 13],
      [225, 310, -12, 17, 11],
      [229, 354, -4, 8, 7],
      [241, 365, 1, 8, 7],
      [212, 370, 8, 6, 5],
      [188, 376, 12, 1.2, 1],
    ],
    0xbfb99f,
  );
  const near = limb(
    body,
    [
      [360, 275, 4, 16, 14],
      [367, 301, 10, 26, 19],
      [386, 340, 13, 20, 13],
      [401, 370, 12, 12, 10],
      [428, 370, 5, 10, 8],
      [470, 355, 1, 10, 7],
      [496, 354, 4, 6, 5],
      [476, 365, 12, 6, 5],
      [458, 384, 20, 2, 2],
    ],
    skin,
  );
  const feeler = limb(
    body,
    [
      [407, 224, 0, 10, 8],
      [420, 251, 7, 10, 8],
      [426, 287, 13, 8, 7],
      [451, 296, 19, 6, 5],
      [482, 303, 20, 4.2, 4],
      [500, 321, 22, 1.1, 1],
    ],
    skin,
  );
  b.finish(body);
  // Keep the original nearly blank skin. The geological hatch belongs to the rock alone.
  const skinMaterial = ink.clone();
  root.traverse((o) => {
    if (o.isMesh) o.material = skinMaterial;
  });
  let age = 0,
    time = 0,
    mode = 'braced',
    visits = 0,
    rest = 19;
  function release() {
    if (mode !== 'braced') return false;
    mode = 'slip';
    age = 0;
    visits++;
    return true;
  }
  function update(dt, viewer, reduced) {
    time += dt;
    age += dt;
    const nearVisitor = viewer.distanceTo(root.position) < 5.7;
    if (mode === 'braced' && age > rest && !nearVisitor) {
      mode = 'slip';
      age = 0;
      rest = 17 + 5 * Math.sin(time * 0.23);
    }
    if (mode === 'slip' && age > 2.3) {
      mode = 'recover';
      age = 0;
    }
    if (mode === 'recover' && age > 3.1) {
      mode = 'braced';
      age = 0;
    }
    const glide =
      mode === 'slip'
        ? Math.sin((age / 2.3) * Math.PI * 0.5)
        : mode === 'recover'
          ? 0.5 + 0.5 * Math.cos((age / 3.1) * Math.PI)
          : 0;
    const idle = nearVisitor ? 0.32 : 1,
      amp = reduced ? 0.38 : 1;
    // It tests the foothold, leans its mass after the tip, then rests there to watch.
    const probe = T.MathUtils.smoothstep(Math.sin(time * 0.64), 0.05, 0.84) * idle;
    const follow = T.MathUtils.smoothstep(Math.sin((time - 0.45) * 0.64), 0.05, 0.85) * idle;
    root.position.x = SQUID[0] + (0.11 * follow - 0.94 * glide) * amp;
    root.position.z = SQUID[2] - 0.66 * glide * amp;
    root.position.y = SQUID[1] + (0.07 * Math.sin(time * 1.17) * idle + 0.2 * glide) * amp;
    body.rotation.z = (0.055 * Math.sin(time * 0.66) * idle + 0.18 * glide) * amp;
    body.rotation.y = (0.19 * Math.sin(time * 0.46) - 0.32 * glide) * amp;
    hook.rotation.z = (0.095 * Math.sin(time * 0.9) * idle + 0.23 * probe + 0.48 * glide) * amp;
    far.rotation.x = (0.14 * Math.sin(time * 0.7) - 0.36 * glide) * amp;
    near.rotation.z = (0.07 * Math.sin(time * 0.81 + 1.5) - 0.23 * glide) * amp;
    feeler.rotation.x = (0.18 * Math.sin(time * 1.05) + 0.62 * glide) * amp;
    pupil.position.x =
      point(413, 181, 30)[0] + T.MathUtils.clamp((viewer.x - root.position.x) * 0.009, -0.024, 0.024);
  }
  const target = v(),
    fw = v(),
    dir = v();
  function canTouch(camera) {
    body.localToWorld(target.copy(pt(359, 228, 10)));
    dir.copy(target).sub(camera.position);
    return (
      mode === 'braced' && dir.length() < 3.3 && dir.normalize().dot(camera.getWorldDirection(fw)) > 0.72
    );
  }
  return {
    root,
    update,
    canTouch,
    release,
    get mode() {
      return mode;
    },
    get visits() {
      return visits;
    },
  };
}
