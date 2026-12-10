import * as THREE from 'three';
import { critterMaterial, V } from '../zones/encounters/kit.js';

const material = critterMaterial({ rim: 0xe7c9ad, rimK: 0.14, roughness: 0.79 });

export function placeSpecimen(parent, entry, geometry, position, offset, reach, { yaw = 0, scale = 1 } = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = entry.id;
  mesh.userData.noWarp = true; // The marked inspection point stays aligned with the specimen.
  mesh.position.copy(position);
  mesh.rotation.y = yaw;
  mesh.scale.setScalar(scale);
  mesh.visible = false;
  parent.add(mesh);
  const target = parent.localToWorld(offset.clone().multiplyScalar(scale)
    .applyAxisAngle(V(0, 1, 0), yaw).add(position));
  return { mesh, entry, target, reach };
}

export function specimenAction(specimens, camera, collision, inspect) {
  const forward = camera.getWorldDirection(V());
  const offset = V();
  let best, score = Infinity;
  for (const specimen of specimens) {
    if (!specimen.mesh.visible) continue;
    offset.copy(specimen.target).sub(camera.position);
    const distance = offset.length();
    if (distance > specimen.reach || distance < 0.05) continue;
    const aim = offset.dot(forward) / distance;
    const rank = distance + 2 * (1 - aim);
    if (aim <= 0.92 || rank >= score) continue;
    if (collision.probe(camera.position, offset.divideScalar(distance), distance - 0.15)) continue;
    best = specimen;
    score = rank;
  }
  return best ? { label: 'observe', touchStyle: 'poke', run: () => inspect(best.entry) } : null;
}
