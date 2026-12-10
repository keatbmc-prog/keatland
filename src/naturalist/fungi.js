import * as THREE from 'three';
import { part, mergeParts, critterMaterial, mulberry, V } from '../zones/encounters/kit.js';

export const FUNGI = [
  { id: 'trail-bolete', category: 'mushroom', label: 'Red-capped bolete', photo: 'fungi/01_red_cap_yellow_stem.jpeg', note: 'A wine-red dome above a vivid yellow stem. The underside is finely porous.' },
  { id: 'trail-blewit', category: 'mushroom', label: 'Purple wood blewit', photo: 'fungi/02_lavender_gilled_mushroom.jpeg', note: 'Lilac gills run beneath a wavy cap, fading toward a buff center.' },
  { id: 'trail-polypore', category: 'mushroom', label: 'Spongy toothed polypore', photo: 'fungi/03_golden_shelf_colony.jpeg', note: 'Overlapping ochre shelves climb the decaying oak. Ragged teeth hang beneath them.' },
  { id: 'trail-pleurotus', category: 'mushroom', label: 'Pleurotus levis', scientificName: true, photo: 'fungi/04_cream_gilled_fan.jpeg', note: 'Pale gills radiate from the off-center stem across a broad, cream-colored fan.' },
];

const material = critterMaterial({ rim: 0xe7c9ad, rimK: 0.14, roughness: 0.79 });
const geometry = new Map();

function model(index) {
  if (geometry.has(index)) return geometry.get(index);
  const parts = [];
  const add = (shape, color) => parts.push(part(shape, color));
  const bolete = index === 0, colony = index === 2, fan = index === 3;
  const radius = [0.26, 0.27, 0.16, 0.46][index];
  const height = [0.35, 0.13, 0, 0][index];
  const random = mulberry(53 + index);
  if (!colony) {
    const stem = new THREE.CylinderGeometry(bolete ? 0.052 : 0.063, bolete ? 0.087 : 0.086, fan ? 0.26 : height, 14);
    if (fan) stem.rotateX(Math.PI / 2).translate(0, -0.025, 0.12);
    else stem.rotateZ(-0.14).translate(0, height / 2, 0);
    add(stem, bolete ? 0xf5bc19 : fan ? 0xd7c3a1 : 0xa190ad);
  }

  const shelf = (x, y, z, scale, yaw) => {
    const depth = bolete ? 0.16 : colony ? 0.055 : 0.069;
    const top = new THREE.SphereGeometry(1, 36, 9, 0, Math.PI * 2, 0, Math.PI / 2);
    const underside = new THREE.SphereGeometry(1, 36, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    const sided = colony || fan;
    const turn = new THREE.Matrix4().makeRotationY(yaw);
    const shape = (r, angle, rise) => {
      const ripple = 1 + (bolete ? 0.02 : 0.095) * Math.sin(angle * 5 + 1) + 0.035 * Math.cos(angle * 11);
      const u = Math.cos(angle) * r * ripple, v = Math.sin(angle) * r * ripple;
      return V(u * radius * (sided ? 1.16 : 1), rise + (bolete ? 0 : r ** 2 * 0.037 * Math.sin(angle * 5)), v * radius * (sided ? 0.76 : 1) + (sided ? radius * 0.68 : 0))
        .multiplyScalar(scale).applyMatrix4(turn).add(V(x, y, z));
    };
    for (const [surface, isTop] of [[top, true], [underside, false]]) {
      const p = surface.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i), v = p.getZ(i), r = Math.hypot(u, v), a = Math.atan2(v, u);
        const point = shape(r, a, p.getY(i) * (isTop ? depth : 0.039) - (isTop && index === 1 ? 0.055 * (1 - r) ** 4 : 0));
        p.setXYZ(i, point.x, point.y, point.z);
      }
      surface.computeVertexNormals();
    }
    const capColor = new THREE.Color([0xa32222, 0xa77abf, 0xbb7934, 0xe9d8af][index]);
    const buff = new THREE.Color(index === 1 ? 0xc899a7 : 0xf1d7a0);
    add(top, (p, normal, color) => {
      const mottling = Math.sin(p.x * 77) * Math.sin(p.z * 89);
      const center = Math.max(0, 1 - Math.hypot(p.x - x, p.z - z) / (radius * scale));
      return color.copy(capColor).lerp(buff, center * (index === 1 ? 0.55 : 0.13)).multiplyScalar(1 + mottling * 0.075);
    });
    add(underside, [0xd7ad42, 0x72577f, 0xa26329, 0xb5a482][index]);
    if (index === 1 || fan) {
      for (let i = 0; i < 40; i++) {
        const angle = i * Math.PI * 2 / 40;
        const points = [0.13, 0.42, 0.74, 0.97].map((r) => shape(r, angle, -0.006 - 0.039 * Math.sqrt(1 - r * r)));
        const gill = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 5, (fan ? 0.006 : 0.0045) * scale, 3, false);
        add(gill, fan ? 0xf2e3c5 : 0xb49bc7);
      }
    }
    if (colony) {
      for (let i = 0; i < 20; i++) {
        const point = shape(0.54 + random() * 0.41, random() * Math.PI * 2, -0.03);
        const length = (0.025 + random() * 0.045) * scale;
        const tooth = new THREE.ConeGeometry(0.009 * scale, length, 4).rotateZ(Math.PI);
        add(tooth.translate(point.x, point.y - length / 2, point.z), i % 2 ? 0xd29b57 : 0xc68843);
      }
    }
  };

  if (colony) {
    for (let row = 0; row < 7; row++) for (let i = 0; i < 4; i++) {
      const angle = (i - 1.5) * 0.49 + (row % 2) * 0.19;
      shelf(Math.sin(angle) * 0.37, row * 0.235 + random() * 0.12, Math.cos(angle) * 0.37, 0.66 + random() * 0.72, angle);
    }
  } else if (fan) {
    shelf(0, 0, 0.19, 1, 0.16);
  } else {
    shelf(0.027, height, 0, 1, 0);
  }
  const mesh = mergeParts(parts);
  geometry.set(index, mesh);
  return mesh;
}

export function placeFungus(parent, index, position, { yaw = 0, scale = 1 } = {}) {
  const mesh = new THREE.Mesh(model(index), material);
  const entry = FUNGI[index];
  mesh.name = entry.id;
  mesh.position.copy(position);
  mesh.rotation.y = yaw;
  mesh.scale.setScalar(scale);
  mesh.visible = false;
  parent.add(mesh);
  const offset = [V(0.027, 0.39, 0), V(0, 0.16, 0), V(0, 0.86, 0.49), V(0, -0.02, 0.49)][index];
  const target = offset.multiplyScalar(scale).applyAxisAngle(V(0, 1, 0), yaw).add(position);
  return { mesh, entry, target, reach: [1.42, 1.26, 2.2, 1.65][index] };
}

export function fungusAction(specimens, camera, collision, inspect) {
  const forward = camera.getWorldDirection(V());
  const offset = V();
  let best, score = Infinity;
  for (const specimen of specimens) {
    offset.copy(specimen.target).sub(camera.position);
    const distance = offset.length();
    if (distance > specimen.reach || distance < 0.05) continue;
    const aim = offset.dot(forward) / distance;
    const rank = distance + 2 * (1 - aim);
    if (aim <= 0.92 || rank >= score) continue;
    const blocked = collision.probe(camera.position, offset.divideScalar(distance), distance - 0.15);
    if (blocked) continue;
    best = specimen;
    score = rank;
  }
  return best ? { label: 'observe', touchStyle: 'poke', run: () => inspect(best.entry) } : null;
}
