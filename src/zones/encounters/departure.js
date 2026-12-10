import * as THREE from 'three';
import { buildLeafPortal } from '../leafPortal.js';
import { organicMaterial, getTextures } from '../../materials/library.js';
import { placeFungus } from '../../naturalist/fungi.js';
import { vergePoint } from './trailSurface.js';
import { EN, DEPARTURE, STUMP, hAt } from './layout.js';
import { critterMaterial, V, part, mergeParts, ell, cap, mulberry } from './kit.js';

export function woodlandPoint(x, z, lift = 0) {
  return V(x, hAt(x, z) + lift, z).add(EN);
}

export function buildBackpack(root) {
  const olive = 0x736747, leather = 0x4d2e22, buckle = 0xc0a475;
  const bag = new THREE.Mesh(mergeParts([
    part(ell(V(0, 0.25, 0), 0.25, 0.93, 1.04, 0.50, { seg: 18 }), olive),
    part(ell(V(0, 0.35, 0.047), 0.23, 1, 0.46, 0.50), 0x938258),
    part(ell(V(0, 0.17, 0.116), 0.15, 1, 0.64, 0.37), 0x887553),
    ...[-0.115, 0.115].flatMap((x) => [
      part(cap(V(x, 0.19, 0.156), V(x, 0.39, 0.145), 0.019), leather),
      part(new THREE.BoxGeometry(0.047, 0.035, 0.012).translate(x, 0.25, 0.177), buckle),
      part(ell(V(x, 0.25, -0.084), 0.2, 0.18, 1.05, 0.34), leather),
    ]),
    part(cap(V(-0.059, 0.49, -0.018), V(0.059, 0.49, -0.018), 0.021), leather),
  ]), critterMaterial({ rimK: 0.16, roughness: 0.85 }));
  bag.position.copy(woodlandPoint(STUMP.x - 0.57, STUMP.z + 0.48));
  bag.rotation.set(-0.13, 0.35, -0.16);
  bag.name = 'field-backpack';
  root.add(bag);
  return bag;
}

export function buildDeparture({ root, ground, collision, quality, mats }) {
  const random = mulberry(708);
  const wood = organicMaterial({
    color: 0x564137, color2: 0x292522, veinAmount: 0.02, roughness: 0.94,
    normalMap: getTextures().barkNormal, normalScale: 1.9,
  });
  const oak = woodlandPoint(33.6, -4.34);
  const snag = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.44, 3.4, 11, 4), wood);
  trunk.position.y = 1.62;
  const trunkVertices = trunk.geometry.attributes.position;
  for (let i = 0; i < trunkVertices.count; i++) {
    const x = trunkVertices.getX(i), z = trunkVertices.getZ(i), y = trunkVertices.getY(i);
    const jag = Math.sin(Math.atan2(z, x) * 7 + 2);
    trunkVertices.setXYZ(i, x * (1 + jag * 0.08), y + jag * (y > 1.4 ? 0.23 : 0.045), z * (1 + jag * 0.08));
  }
  trunk.geometry.computeVertexNormals();
  snag.position.copy(oak);
  snag.add(trunk);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    const rootWood = new THREE.Mesh(cap(V(0, 0.31, 0), V(Math.sin(a) * 0.84, 0.015, Math.cos(a) * 0.84), 0.12), wood);
    snag.add(rootWood);
  }
  root.add(snag);
  collision.addObstacle({ x: oak.x, z: oak.z, r: 0.45, top: oak.y + 3.2 });
  const branch = woodlandPoint(42.85, -7.08, 0.53);
  const timber = new THREE.Mesh(cap(V(-1.65, -0.24, -0.19), V(1.48, -0.28, -0.64), 0.36, 10), wood);
  timber.position.copy(branch);
  root.add(timber);
  for (let i = -1.25; i <= 1.5; i += 0.45) {
    collision.addObstacle({ x: branch.x + i, z: branch.z - 0.43 - i * 0.14, r: 0.33, top: branch.y + 0.06 });
  }

  const stonePatches = [[0.044, 1], [0.195, -1], [0.328, 1], [0.468, 1], [0.563, -1], [0.737, -1], [0.937, 1]];
  const stonesPerPatch = 7;
  const gravel = new THREE.IcosahedronGeometry(1, 0);
  const stones = new THREE.InstancedMesh(gravel,
    new THREE.MeshStandardMaterial({ roughness: 0.94, flatShading: true }), stonePatches.length * stonesPerPatch);
  const leaf = new THREE.CircleGeometry(0.1, 5).rotateX(-Math.PI / 2);
  const litter = new THREE.InstancedMesh(leaf,
    new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), quality.mobile ? 150 : 300);
  const dummy = new THREE.Object3D(), color = new THREE.Color();
  let i = 0;
  // Small clusters of exposed limestone sit where runoff has washed the edges of the tread.
  for (const [t, side] of stonePatches) {
    for (let j = 0; j < stonesPerPatch; j++) {
      const p = vergePoint(t + (random() - 0.5) * 0.055, side * (1.30 + random() * 1.05));
      const size = 0.055 + 0.19 * random() ** 2;
      dummy.position.copy(woodlandPoint(p.x, p.z, 0.015));
      dummy.rotation.set((random() - 0.5) * 0.5, random() * Math.PI * 2, 0);
      dummy.scale.set(size * 1.5, size * 0.57, size);
      dummy.updateMatrix();
      stones.setMatrixAt(i, dummy.matrix);
      stones.setColorAt(i++, color.setHSL(0.087 + 0.03 * random(), 0.15 + 0.13 * random(), 0.24 + 0.19 * random()));
    }
  }
  for (let j = 0; j < litter.count; j++) {
    const side = (random() < 0.5 ? -1 : 1) * (1.32 + 1.8 * random() ** 2);
    const p = vergePoint(random(), side);
    dummy.position.copy(woodlandPoint(p.x, p.z, 0.027));
    dummy.rotation.set((random() - 0.5) * 0.25, random() * Math.PI * 2, 0);
    dummy.scale.set(1.4 * random() + 0.4, 1, random() + 0.3);
    dummy.updateMatrix();
    litter.setMatrixAt(j, dummy.matrix);
    litter.setColorAt(j, color.setHSL(0.055 + 0.085 * random(), 0.31, 0.16 + 0.27 * random()));
  }
  root.add(stones, litter);

  const end = DEPARTURE.getPoint(1);
  const towardPath = DEPARTURE.getTangent(1).negate();
  const portal = buildLeafPortal({
    parent: root, mats, collision, ground, base: woodlandPoint(end.x, end.z),
    facing: Math.atan2(towardPath.x, towardPath.z), width: 2.8, height: 3.1,
    glow: 0xc4a6f7, seed: 71, detail: quality.detail, leaves: 150,
  });
  const specimens = [
    placeFungus(root, 0, woodlandPoint(21.55, 12.5)),
    placeFungus(root, 1, woodlandPoint(25.1, 2.1)),
    placeFungus(root, 2, oak),
    placeFungus(root, 3, branch),
  ];
  return { portal, specimens };
}
