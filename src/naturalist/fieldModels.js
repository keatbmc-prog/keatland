import * as THREE from 'three';
import { V, cap, tube, ell, part, mergeParts, mulberry } from '../zones/encounters/kit.js';

// Radius and rise relative to the cap rim and stem. The points run from underside to crown.
const PROFILES = {
  bell: [[0, -.09], [.52, -.06], [1, 0], [.89, .35], [.65, .61], [.35, .78], [0, .82]],
  flat: [[0, -.23], [.51, -.17], [1, 0], [.84, .13], [.46, .22], [0, .23]],
  bolete: [[0, -.13], [.57, -.16], [.96, -.11], [1, .05], [.8, .44], [.45, .64], [0, .68]],
  funnel: [[0, -.43], [.36, -.34], [.70, -.16], [1, .09], [.93, .18], [.57, .01], [.28, -.13], [0, -.16]],
  shelf: [[0, -.15], [.68, -.13], [1, -.01], [.94, .08], [.62, .18], [0, .25]],
};
const TAU = Math.PI * 2;

function mushroomModels(entry, add, random) {
  const [radius, height] = entry.size ?? [0.26, 0];
  const [top, lower, stalk] = entry.colors.map((value) => new THREE.Color(value));
  const { form } = entry;
  const ruffled = form.startsWith('ruffle-');
  const shape = {
    scaled: 'bolete', amanita: 'flat', veil: 'flat', cluster: 'funnel', lacquered: 'bolete',
    paired: 'flat', pins: 'bell', bracket: 'shelf',
    'ruffle-shelves': 'shelf', 'ruffle-rosette': 'shelf',
  }[form] ?? form;
  const oyster = entry.key === 'pink-oyster';
  const gilled = ['bell', 'funnel', 'flat'].includes(shape) || oyster;

  function capBody(origin, r, yaw, shelf = false) {
    const profile = PROFILES[shape];
    const capGeo = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 24);
    const axis = V(0, 1, 0);
    const scallop = ruffled ? 0.19 : shape === 'funnel' || oyster ? 0.12 : shelf ? 0.10 : 0.037;
    function point(x, y, z) {
      const a = Math.atan2(z, x), rho = Math.hypot(x, z);
      const edge = rho ** 2 * (Math.sin(a * 5 + yaw) + 0.36 * Math.sin(a * 9));
      const ripple = 1 + scallop * edge;
      return V(x * ripple * (shelf ? 1.06 : 1), y + (ruffled ? 0.23 : shape === 'funnel' || shelf ? 0.065 : 0) * edge,
        z * ripple * (shelf ? 0.60 : 1))
        .multiplyScalar(r).applyAxisAngle(axis, yaw).add(origin);
    }
    const pos = capGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const p = point(pos.getX(i), pos.getY(i), pos.getZ(i));
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    capGeo.computeVertexNormals();
    add(capGeo, (p, normal, color) => {
      const distance = p.distanceTo(origin) / r;
      const variation = 0.94 + 0.12 * Math.sin(p.x * 62) * Math.sin((p.z + p.y) * 57);
      color.copy(top);
      if (ruffled) {
        color.lerp(lower, THREE.MathUtils.smoothstep(distance, 0.78, 0.99) * 0.63);
        return color.multiplyScalar(variation * (0.87 + 0.13 * Math.cos(distance * 25)));
      }
      if (shelf) color.lerp(lower, 0.10 + 0.27 * (0.5 + 0.5 * Math.sin(distance * 29)));
      if (form === 'lacquered') color.lerp(lower, 0.86 * THREE.MathUtils.smoothstep(distance, 0.8, 1.04));
      return color.lerp(lower, THREE.MathUtils.smoothstep(-normal.y, 0, 0.75)).multiplyScalar(variation);
    });
    if (gilled) {
      const rim = profile.find(([x]) => x === 1)[1];
      for (let i = 0; i < 24; i++) {
        const a = TAU * i / 24, x = Math.cos(a), z = Math.sin(a);
        const points = [
          point(x * 0.22, profile[0][1] - 0.025, z * 0.22),
          point(x * 0.58, profile[1][1] - 0.02, z * 0.58),
          point(x * 0.93, rim - 0.045, z * 0.93),
        ];
        add(tube(points, () => r * (shape === 'funnel' ? 0.022 : 0.012), { seg: 4, radial: 3 }), lower);
      }
    }
  }

  if (ruffled) {
    const stump = form === 'ruffle-shelves';
    for (let i = 0; i < 10; i++) {
      const a = stump ? (i % 4 - 1.5) * 0.59 : i * 2.4;
      const y = stump ? 0.03 + Math.floor(i / 4) * 0.15 + random() * 0.06 : 0.035 + (i % 3) * 0.055;
      const offset = stump ? 0.16 : 0.11 + random() * 0.09;
      capBody(V(Math.sin(a) * offset, y, Math.cos(a) * offset + (stump ? 0.03 : 0)),
        (stump ? 0.12 : 0.19) + random() * 0.06, -a, true);
    }
    return;
  }
  if (form === 'bracket') {
    capBody(V(0, 0.09, 0.23), 0.23, 0.08, true);
    capBody(V(0.13, 0.22, 0.12), 0.115, -0.28, true);
    return;
  }
  if (form === 'shelf') {
    const offsets = oyster
      ? [[-0.10, 0.08, 0.26, 1.04], [0.12, 0.15, 0.23, 0.96], [-0.03, 0.26, 0.22, 0.93], [0.11, 0.31, 0.15, 0.73]]
      : [[-0.12, 0.03, 0.20, 0.88], [0.13, 0.14, 0.24, 0.97], [-0.06, 0.24, 0.19, 1.02], [0.08, 0.34, 0.14, 0.74]];
    for (const [x, y, z, scale] of offsets) capBody(V(x, y, z), radius * scale, (random() - 0.5) * 0.5, true);
    return;
  }

  function body(x, z, scale, yaw) {
    const h = height * scale, r = radius * scale;
    const slender = shape === 'bell';
    const foot = r * (slender ? 0.115 : form === 'bolete' ? 0.34 : 0.22);
    const leaned = Math.cos(yaw) * (form === 'lacquered' ? r * 0.48 : r * 0.18);
    const tip = V(x + leaned, h, z + (form === 'lacquered' ? 0.08 : 0));
    add(tube([V(x, 0, z), V(x - leaned * 0.35, h * 0.45, z), tip], (t) => foot * (1 - 0.42 * t),
      { seg: 5, radial: 8 }), stalk);
    capBody(tip, r, yaw);
    if (form === 'amanita' || form === 'veil') {
      const skirt = new THREE.CylinderGeometry(foot * 0.95, foot * 1.6, r * 0.10, 12);
      add(skirt.translate(tip.x - leaned * 0.18, h * 0.66, z), lower);
      if (form === 'veil') add(ell(V(x, 0.026 * scale, z), foot * 1.54, 1, 0.68, 0.94), stalk);
    }
    if (form === 'scaled' || form === 'amanita' || entry.flecks) {
      const count = form === 'scaled' ? 56 : 12;
      for (let i = 0; i < count; i++) {
        const a = random() * TAU, u = Math.sqrt(random()) * 0.87;
        const rise = form === 'scaled' ? Math.sqrt(1 - u * u) * 0.69 : 0.22 - 0.16 * u ** 2;
        const p = V(tip.x + Math.sin(a) * r * u, h + r * rise, tip.z + Math.cos(a) * r * u);
        const w = r * (0.05 + 0.07 * random());
        add(ell(p, w, 1, 0.30, 0.63, { seg: 7, rot: [u * 0.6, a, 0] }),
          form === 'scaled' ? (i % 3 ? 0x51453b : 0x665245) : lower);
      }
    }
  }

  body(0, 0, 1, random() * TAU);
  if (form === 'pins') {
    body(0.17, -0.08, 0.81, random() * TAU);
    body(-0.13, 0.11, 0.62, random() * TAU);
  }
  if (form === 'paired') {
    top.setHex(0xe89e4f);
    body(0.32, -0.11, 0.69, random() * TAU);
  }
  if (['cluster', 'amanita', 'lacquered'].includes(form) || entry.key === 'chanterelle') {
    body(radius * 1.16, 0.07, 0.67, random() * TAU);
    if (form === 'cluster') {
      body(-radius * 1.25, -0.05, 0.83, random() * TAU);
      body(0.012, -radius * 1.18, 0.78, random() * TAU);
    }
  }
}

function leaf(add, base, direction, width, color, taper = 0.54) {
  const tip = base.clone().add(direction), axis = direction.clone().normalize();
  const across = axis.clone().cross(V(0, 1, 0)).normalize().multiplyScalar(width);
  const shoulder = base.clone().addScaledVector(direction, taper);
  const ridge = shoulder.clone().add(V(0, width * 0.25, 0));
  const outline = [base, shoulder.clone().add(across), tip, shoulder.clone().sub(across)];
  const points = [];
  for (let i = 0; i < 4; i++) {
    const a = outline[i], b = outline[(i + 1) % 4];
    points.push(...a.toArray(), ...b.toArray(), ...ridge.toArray(), ...b.toArray(), ...a.toArray(), ...shoulder.toArray());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.computeVertexNormals();
  add(g, color);
}

function plantModel(form, add, random) {
  const green = [0x438044, 0x527944, 0x668b47];
  if (form === 'rosette') {
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4, l = 0.20 + random() * 0.20;
      leaf(add, V(), V(Math.sin(a) * l, 0.12 + random() * 0.23, Math.cos(a) * l),
        l * 0.19, green[i % green.length], 0.65);
    }
    return;
  }

  if (form === 'fruiting' || form === 'plum') {
    const plum = form === 'plum';
    const tip = V(0.09, 1.64, -0.01);
    add(cap(V(), tip, 0.034), 0x6d5139);
    for (let i = 0; i < 8; i++) {
      const a = i * 2.39, start = tip.clone().multiplyScalar(0.39 + i * 0.071);
      const branch = V(Math.cos(a) * (0.53 - i * 0.039), 0.36, Math.sin(a) * (0.53 - i * 0.039));
      add(cap(start, start.clone().add(branch), 0.014), 0x5c5940);
      for (let j = 0; j < 5; j++) {
        const p = start.clone().addScaledVector(branch, 0.28 + j * 0.17);
        const angle = a + (j % 2 ? -0.86 : 0.86);
        leaf(add, p, V(0.21 * Math.cos(angle), 0.09 + random() * 0.12, 0.21 * Math.sin(angle)),
          0.057, green[(i + j) % green.length]);
      }
      if (i < 6) {
        const fruit = start.clone().addScaledVector(branch, 0.59).add(V(0, -0.045, 0));
        add(ell(fruit, 0.061, plum ? 0.95 : 0.75, plum ? 0.98 : 1.24, plum ? 0.93 : 0.78, { seg: 10 }),
          plum ? [0xa02e38, 0xb64540, 0xc98942][i % 3] : i % 3 ? 0x924734 : 0xab823c);
      }
    }
    return;
  }

  if (['dayflower', 'coneflower', 'prickly-pear'].includes(form)) {
    meadowFlower(form, add, random);
    return;
  }

  const spike = form === 'spike';
  for (let i = 0; i < (spike ? 4 : 3); i++) {
    const x = (i - 1.4) * 0.116, z = Math.sin(i * 2) * 0.112, h = 0.64 + random() * 0.36;
    const base = V(x * 0.50, 0, z * 0.5), tip = V(x, h, z);
    add(cap(base, tip, 0.013), 0x537445);
    for (let j = 0; j < (spike ? 13 : 6); j++) {
      const a = i + j * 2.4, p = base.clone().lerp(tip, 0.12 + j * (spike ? 0.041 : 0.093));
      const l = spike ? 0.16 - j * 0.006 : 0.23 - j * 0.017;
      leaf(add, p, V(Math.cos(a) * l, l * (spike ? 0.66 : 0.20), Math.sin(a) * l),
        spike ? 0.013 : 0.034, green[j % green.length]);
    }
    for (let row = 0; row < (spike ? 12 : 3); row++) {
      const t = spike ? 0.65 + row * 0.030 : 0.63 + row * 0.161;
      const p = base.clone().lerp(tip, t);
      for (let j = 0; j < 5; j++) {
        const a = j * TAU / 5 + row * 0.6;
        if (!spike) leaf(add, p, V(Math.cos(a) * 0.133, -0.035, Math.sin(a) * 0.133), 0.024, j % 2 ? 0xc5bac4 : 0xd9caca);
        const r = spike ? 0.037 * (1.2 - row / 19) : 0.031;
        const flower = p.clone().add(V(Math.cos(a) * r, 0.018, Math.sin(a) * r));
        add(ell(flower, r * 0.55, 0.82, 1.15, 0.91, { seg: 7 }), spike ?
          (j % 2 ? 0x9b55ad : 0x784490) : (j % 2 ? 0xb68cae : 0xe2cbd0));
      }
    }
  }
}

function meadowFlower(form, add, random) {
  if (form === 'prickly-pear') {
    const pads = [[0, 0.17, 0, 0.26, -0.13], [0.16, 0.40, 0, 0.21, -0.53],
      [-0.16, 0.37, 0.04, 0.20, 0.55], [0.07, 0.59, 0.08, 0.13, 0.34]];
    for (const [x, y, z, r, lean] of pads) {
      add(ell(V(x, y, z), r, 0.58, 1, 0.25, { seg: 15, rot: [0, 0, lean] }), 0x4f7850);
      for (let j = 0; j < 18; j++) {
        const a = j * 2.4, u = Math.sqrt((j + 0.5) / 19);
        const p = V(Math.cos(a) * r * u * 0.58, Math.sin(a) * r * u, r * Math.sqrt(1 - u * u) * 0.25)
          .applyAxisAngle(V(0, 0, 1), lean).add(V(x, y, z));
        add(ell(p, 0.008, 1, 0.82, 0.52, { seg: 5 }), 0xb8a56b);
      }
    }
    const head = V(0.025, 0.69, 0.09);
    for (let i = 0; i < 14; i++) {
      const a = i * TAU / 14;
      add(ell(head.clone().add(V(Math.cos(a) * 0.068, 0.047, Math.sin(a) * 0.068)),
        0.064, 0.43, 1, 0.29, { seg: 9, rot: [0, -a, -0.56] }), i % 2 ? 0xefb530 : 0xf5d04d);
    }
    add(ell(head.clone().setY(0.71), 0.042, 1, 0.6, 1), 0xe4a03e);
    return;
  }

  const blue = form === 'dayflower';
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.17, z = Math.sin(i * 2.1) * 0.15;
    const h = (blue ? 0.17 : 0.59) + random() * (blue ? 0.11 : 0.24);
    const head = V(x, h, z);
    add(cap(V(x * 0.46, 0, z * 0.35), head, blue ? 0.010 : 0.014), 0x4c7137);
    for (let j = 0; j < 5; j++) {
      const a = i + j * 2.4;
      leaf(add, V(x * 0.68, h * (0.14 + j * 0.12), z * 0.7), V(0.15 * Math.cos(a), 0.066, 0.15 * Math.sin(a)),
        blue ? 0.032 : 0.023, j % 2 ? 0x6b9147 : 0x4b7941);
    }
    if (blue) {
      for (const side of [-1, 1]) {
        add(ell(head.clone().add(V(0.038 * side, 0.042, 0.006)), 0.053, 0.86, 0.74, 0.28,
          { seg: 10, rot: [-0.4, i * 0.47, -side * 0.47] }), side === 1 ? 0x406de4 : 0x375ccf);
      }
      add(ell(head.clone().add(V(0, 0.035, 0.037)), 0.014, 1, 0.9, 0.7), 0xe8ca55);
    } else {
      for (let j = 0; j < 13; j++) {
        const a = j * TAU / 13;
        add(ell(head.clone().add(V(0.136 * Math.cos(a), -0.043, 0.136 * Math.sin(a))),
          0.102, 1, 0.095, 0.19, { seg: 9, rot: [0, -a, -0.53] }), j % 2 ? 0xe8c9d0 : 0xd4aebf);
      }
      const cone = ell(head.clone().add(V(0, 0.044, 0)), 0.085, 1, 1.09, 1, { seg: 17 });
      const brown = new THREE.Color(0x6a3521);
      add(cone, (p, n, color) => color.copy(brown).multiplyScalar(0.89 + 0.18 * Math.cos(p.x * 320) * Math.sin(p.z * 260)));
    }
  }
}

export function fieldModel(entry) {
  const parts = [];
  const add = (shape, color) => parts.push(part(shape, color));
  const random = mulberry(entry.page * 31);
  if (entry.plant) {
    plantModel(entry.form, add, random);
  } else if (entry.form === 'coral') {
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4, r = 0.035 + random() * 0.145;
      const fork = V(Math.cos(a) * r, 0.10 + random() * 0.16, Math.sin(a) * r);
      add(cap(V(fork.x * 0.40, 0.025, fork.z * 0.40), fork, 0.023), 0xbca465);
      for (let j = 0; j < 3; j++) {
        const b = a + 2 * j;
        add(cap(fork, fork.clone().add(V(0.042 * Math.cos(b), 0.045 + random() * 0.09, 0.042 * Math.sin(b))),
          0.012), j % 2 ? 0xd9c789 : 0xe1d49b);
      }
    }
  } else if (entry.form === 'candlesnuff') {
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4, r = 0.035 + 0.21 * random(), h = 0.08 + 0.13 * random();
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      const club = tube([V(x, 0, z), V(x * 0.97, h * 0.62, z * 0.93), V(x * 1.09, h, z * 1.07)],
        (t) => 0.015 * (0.95 - t * t * 0.83), { seg: 6, radial: 6 });
      const ash = new THREE.Color(0xc5c2bb);
      add(club, (p, n, color) => color.setHex(0x252530).lerp(ash, THREE.MathUtils.smoothstep(p.y, h * 0.57, h * 0.88)));
    }
  } else if (entry.form === 'pale-growth') {
    for (let i = 0; i < 6; i++) {
      const a = i * 2.39, r = 0.07 + random() * 0.11, h = 0.075 + random() * 0.22;
      const p = V(Math.cos(a) * r, h * 0.54, Math.sin(a) * r);
      add(ell(p, 0.11, 0.75, h / 0.21, 0.61, { seg: 10, rot: [0.28, a, (i % 2 ? -1 : 1) * 0.38] }),
        [0xc1b7b1, 0xd8cdc1, 0xa9958e][i % 3]);
    }
  } else if (entry.form === 'stinkhorn') {
    const stalk = tube([V(), V(-0.035, 0.15, 0), V(0.04, 0.31, 0.02), V(0.08, 0.43, 0.02)],
      (t) => 0.048 * (1 - t ** 2) + 0.003, { seg: 12, radial: 12 });
    const pale = new THREE.Color(0xe5b49d), red = new THREE.Color(0xdd452c), dark = new THREE.Color(0x844925);
    add(stalk, (p, normal, color) => color.copy(pale).lerp(red, THREE.MathUtils.smoothstep(p.y, 0.02, 0.25))
      .lerp(dark, 0.52 * THREE.MathUtils.smoothstep(p.y, 0.36, 0.435)));
    add(ell(V(-0.011, 0.017, 0.01), 0.064, 1, 0.54, 0.88), pale);
  } else {
    mushroomModels(entry, add, random);
  }
  return mergeParts(parts);
}
