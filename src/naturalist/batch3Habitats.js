import * as THREE from 'three';
import { getTextures } from '../materials/library.js';
import { V, cap } from '../zones/encounters/kit.js';
import { placeBatch3Specimen } from './batch3.js';
import { placeFungus } from './fungi.js';

let wood;
function woodFragment(parent, base, { length, radius, yaw = 0, slope = 0 }) {
  wood ??= new THREE.MeshStandardMaterial({ color: 0x594337, roughness: 0.94,
    normalMap: getTextures().barkNormal, normalScale: new THREE.Vector2(1.35, 1.35) });
  const shape = cap(V(-length / 2, 0, 0), V(length / 2, slope, 0), radius, 9);
  const fragment = new THREE.Mesh(shape, wood);
  fragment.userData.noWarp = true;
  fragment.position.copy(base);
  fragment.rotation.y = yaw;
  parent.add(fragment);
}

export function hubFieldGuide(root, floor) {
  const at = (x, z, lift = 0) => V(x, floor(x, z) + lift, z);
  const boot = at(17.47, 23.40, 0.028);
  woodFragment(root, boot, { length: 0.38, radius: 0.06, yaw: 1.1, slope: -0.02 });

  const deadwood = at(15.05, 24.66, 0.15);
  woodFragment(root, deadwood, { length: 0.54, radius: 0.18, yaw: 0.46, slope: 0.04 });

  return [
    // A low sightline off the boot's rear quarter catches the clubs on the scrap.
    placeBatch3Specimen(root, 'candlesnuff', boot.clone().add(V(0.015, 0.059, 0)), { yaw: -0.3, scale: 0.83 }),
    placeBatch3Specimen(root, 'stump-ruffles', deadwood.clone().add(V(0.07, 0.01, 0.095)), { yaw: 0.77, scale: 0.94 }),
    placeBatch3Specimen(root, 'small-pink-gill', at(1.73, 16.67, 0.02), { yaw: -1.1 }),
    placeBatch3Specimen(root, 'pale-fungal-growth', at(-1.86, -19.86, 0.015), { yaw: 1.8 }),
    placeBatch3Specimen(root, 'charcoal-rosette', at(-17.02, 1.71, 0.01), { yaw: 1.39, scale: 1.12 }),
    placeFungus(root, 0, at(-13.48, 15.80, 0.015), { scale: 0.85 }),
  ];
}

export function galleryFieldGuide(root, center, radius) {
  const rim = (angle, inset, height = 0.02) =>
    center.clone().add(V(Math.cos(angle) * (radius - inset), height, Math.sin(angle) * (radius - inset)));

  // Trapped wood beneath the picture ribs supports a shelf close to the floor.
  const shelf = rim(5.52, 2.12, 0.13);
  const yaw = -5.52 - Math.PI / 2;
  woodFragment(root, shelf, { length: 0.61, radius: 0.14, yaw, slope: 0.09 });
  return [
    placeBatch3Specimen(root, 'orange-pin-caps', center.clone().add(V(2.72, 0.021, 1.72)), { scale: 0.87 }),
    placeBatch3Specimen(root, 'large-white-cap', rim(2.78, 2.21), { yaw: 1.35, scale: 1.02 }),
    placeBatch3Specimen(root, 'orange-red-bolete', rim(4.62, 2.55), { yaw: -0.85 }),
    placeBatch3Specimen(root, 'orange-milky', rim(0.52, 2.45), { yaw: 1.59, scale: 0.83 }),
    placeFungus(root, 3, shelf.clone().add(V(-0.07, -0.015, 0.10)), { yaw, scale: 0.81 }),
  ];
}

export function receptionFieldGuide(root, trees) {
  const verge = trees.filter((t) => t.z > -37 && t.z < 19)
    .sort((a, b) => b.x - a.x);
  const nearTree = (index, fallback) => {
    const tree = verge[index];
    return tree ? V(tree.x + 1.28, 0.01, tree.z + (index % 2 ? -1.48 : 0.97)) : V(...fallback);
  };

  return [
    // Asphalt seams, the west cottonwood verge and soil beyond the parking lines.
    placeBatch3Specimen(root, 'dayflower', V(18.75, 0.02, -12.45), { yaw: -0.40, scale: 1.15 }),
    placeBatch3Specimen(root, 'prickly-pear', V(44.85, 0.01, 1.4), { yaw: -0.32, scale: 1.12 }),
    placeBatch3Specimen(root, 'coneflower', V(-20.83, 0.01, -16.45), { yaw: 1.32 }),
    placeBatch3Specimen(root, 'red-wild-plums', V(-48.5, 0.01, -20.6), { yaw: -0.5, scale: 1.26 }),
    placeBatch3Specimen(root, 'brown-gilled', nearTree(0, [-53, 0.01, -7.8]), { yaw: 1.02 }),
    placeBatch3Specimen(root, 'white-amanita', nearTree(1, [-57, 0.01, -22.1]), { yaw: -0.6 }),
    placeBatch3Specimen(root, 'yellow-amanita', nearTree(2, [-56, 0.01, 5.2]), { yaw: 0.25 }),
    placeBatch3Specimen(root, 'purple-orange-pair', V(-18.42, 0.01, -30.55), { yaw: -1.32 }),
  ];
}

export function worksFieldGuide(root) {
  // Damp packing wood on the far side of the spiral foot, beneath the first turn.
  const wood = V(24.31, 0.12, -35.82);
  woodFragment(root, wood, { length: 0.57, radius: 0.15, yaw: 1.77, slope: 0.035 });
  return [placeBatch3Specimen(root, 'orange-bracket', wood.clone().add(V(0.10, 0.01, 0.01)),
    { yaw: Math.PI / 2, scale: 0.82 })];
}
