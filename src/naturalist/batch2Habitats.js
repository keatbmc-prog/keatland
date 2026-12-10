import * as THREE from 'three';
import { blobGeometry } from '../geometry/sweep.js';
import { getTextures } from '../materials/library.js';
import { EN } from '../zones/encounters/layout.js';
import { V, cap } from '../zones/encounters/kit.js';
import { placeFieldGuideSpecimen } from './batch2.js';

export function woodlandFieldGuide(root, biome, height) {
  const ground = [
    ['blazing-star', 17.1, 24.1, -0.4],
    ['jujube', 22.4, 18.9, -1.2],
    ['bee-balm', 7.4, 18, 0.7],
    ['old-man-of-woods', -7.7, 4.2, -0.7],
    ['brown-bolete', -8.4, -3.8, 0.6],
    ['orange-amanita', -16.4, 15.3, -0.4],
    ['chanterelle', -12.2, -10.9, 1.3],
    ['pale-gilled', 8.7, 2.7, 0.25],
    ['coral-fungus', -6.5, 14.8, -1.0],
  ].map(([key, x, z, yaw]) =>
    placeFieldGuideSpecimen(root, key, V(x, height(x, z), z).add(EN), { yaw }));

  // A small split in the loose limestone at the foot of the outcrop holds the rosette.
  const crevice = V(-19.5, height(-19.5, 3.3), 3.3).add(EN);
  const limestone = new THREE.MeshStandardMaterial({ color: 0xa79a83, roughness: 0.97, normalMap: getTextures().stoneNormal });
  for (const [side, scale, yaw] of [[-1, 1, 0.41], [1, 0.82, 1.14]]) {
    const stone = new THREE.Mesh(blobGeometry(0.39, { detail: 2, noise: 0.18, ridge: 0.12, seed: 113 + side }), limestone);
    stone.position.copy(crevice).add(V(side * 0.37, 0, side * 0.06));
    stone.scale.set(0.85 * scale, 0.43 * scale, 0.90 * scale);
    stone.rotation.set(0.16 * side, yaw, 0.24 * side);
    root.add(stone);
  }
  ground.push(placeFieldGuideSpecimen(root, 'rock-rosette', crevice, { yaw: -0.2 }));

  const fallen = biome.F.logs[0], outside = V(-Math.sin(fallen.a), 0, Math.cos(fallen.a));
  const bracketSpot = biome.logTops[1].clone().add(EN).addScaledVector(outside, fallen.r * 0.99);
  bracketSpot.y -= 0.28;
  ground.push(placeFieldGuideSpecimen(root, 'wood-brackets', bracketSpot,
    { yaw: Math.atan2(outside.x, outside.z), scale: 0.85 }));

  return ground;
}

export function jungleFieldGuide(root, { path, ground, trunks, collision, barkMaterial, occupiedTrunk }) {
  const groundSpots = [
    ['brown-wood-agaric', 0.092, 1.88, -0.4],
    ['stinkhorn', 0.255, -1.98, 0.5],
    ['gray-gilled', 0.322, 1.92, -0.9],
    ['brown-cluster', 0.423, -2.16, 0.9],
    ['pale-funnel', 0.596, 1.73, -1.0],
    ['dark-bellcap', 0.745, -2.0, 0.1],
    ['orange-lacquered', 0.88, 2.0, 0.53],
  ].map(([key, along, side, yaw]) => {
    const p = path.getPointAt(along), direction = path.getTangentAt(along);
    const settled = collision.resolve(p.x + side * direction.z, p.z - side * direction.x, 0.41, p.y, 0.9);
    p.set(settled.x, ground(settled.x, settled.z) ?? p.y, settled.z);
    if (key === 'brown-wood-agaric' || key === 'orange-lacquered') {
      const fragment = new THREE.Mesh(cap(V(-0.30, 0, -0.055), V(0.27, 0.018, 0.086), 0.10, 8), barkMaterial);
      fragment.position.copy(p);
      fragment.rotation.y = yaw;
      root.add(fragment);
      p.y += 0.094;
    }
    return placeFieldGuideSpecimen(root, key, p, { yaw });
  });

  const bend = path.getPointAt(0.53);
  const trunksInRange = trunks.filter((tree) => tree !== occupiedTrunk && ground(tree.x, tree.z) !== null);
  const host = trunksInRange.reduce((nearest, tree) =>
    !nearest || Math.hypot(tree.x - bend.x, tree.z - bend.z) < Math.hypot(nearest.x - bend.x, nearest.z - bend.z)
      ? tree : nearest, null);
  if (host) {
    const trail = path.getSpacedPoints(100).reduce((nearest, p) =>
      Math.hypot(p.x - host.x, p.z - host.z) < Math.hypot(nearest.x - host.x, nearest.z - host.z) ? p : nearest);
    const yaw = Math.atan2(trail.x - host.x, trail.z - host.z);
    const radius = host.r * 1.21 + 0.05;
    const mount = V(host.x + Math.sin(yaw) * radius, ground(host.x, host.z) + 1.32, host.z + Math.cos(yaw) * radius);
    groundSpots.push(placeFieldGuideSpecimen(root, 'pink-oyster', mount, { yaw, scale: 1.13 }));
  }
  return groundSpots;
}
