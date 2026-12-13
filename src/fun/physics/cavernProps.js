// The loose things lying about the cavern: crates, a slab, a pebble, a clay jar, a plank and a standing
// stone. None of them does anything in particular; each is a GrabbableWorld body (src/physics/grabbable.js),
// so they can be carried, stacked, stood on, thrown, kicked or knocked over in whatever order.
import * as THREE from 'three';
import { getTextures } from '../../materials/library.js';
import { mulberry32 } from '../../core/noise.js';

function rough(geo, amt, seed) { // jitter the vertices a little (shared corners stay shared: merge by position)
  const rnd = mulberry32(seed), p = geo.attributes.position, seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let d = seen.get(k); if (!d) { d = [(rnd() - 0.5) * amt, (rnd() - 0.5) * amt, (rnd() - 0.5) * amt]; seen.set(k, d); }
    p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
  }
  geo.computeVertexNormals(); return geo;
}

/** build the props into `group`; returns [{ mesh, opts }] to hand to GrabbableWorld.add once the world exists */
export function buildCavernProps({ group, quality, groundAt }) {
  const T = getTextures();
  const wood = new THREE.MeshStandardMaterial({ color: 0x93714f, roughness: 0.9, normalMap: T.barkNormal, normalScale: new THREE.Vector2(0.8, 0.8) });
  const clay = new THREE.MeshStandardMaterial({ color: 0x9a5a3e, roughness: 0.8, normalMap: T.stoneNormal, normalScale: new THREE.Vector2(0.3, 0.3) });
  const stone = new THREE.MeshStandardMaterial({ color: 0x6b655d, roughness: 0.9, normalMap: T.stoneNormal, normalScale: new THREE.Vector2(0.8, 0.8) });
  // the standing stone takes the cave's own warm rock (amber-lit umber), not the cool grey of the loose stones
  const rock = stone.clone(); rock.color.set(0x7b6652);
  const out = [];
  const put = (id, mesh, x, z, opts = {}, { yaw = 0, on = null } = {}) => {
    mesh.name = 'prop:' + id; mesh.castShadow = !!quality.shadows; mesh.receiveShadow = true;
    mesh.geometry.computeBoundingBox(); const bb = mesh.geometry.boundingBox;
    mesh.rotation.y = yaw; group.add(mesh);
    const floor = on ? on.position.y + on.geometry.boundingBox.max.y : groundAt(x, z) ?? 0;
    mesh.position.set(x, floor - bb.min.y + 0.002, z); mesh.updateMatrixWorld();
    out.push({ mesh, opts: { id, surface: mesh.material === wood ? 'wood' : mesh.material === clay ? 'ceramic' : 'stone', ...opts } }); return mesh;
  };
  const crateGeo = () => { const g = new THREE.BoxGeometry(0.5, 0.5, 0.5, 1, 1, 1); return rough(g, 0.02, 7); };
  // crates: by the landing, two side by side and one already up on top
  put('crate-a', new THREE.Mesh(crateGeo(), wood), -2.3, 21.4, { mass: 1 }, { yaw: 0.3 });
  const cb = put('crate-b', new THREE.Mesh(crateGeo(), wood), -2.1, 22.4, { mass: 1 }, { yaw: -0.15 });
  put('crate-c', new THREE.Mesh(crateGeo(), wood), -2.1, 22.4, { mass: 1 }, { yaw: 0.2, on: cb });
  // a flat stone slab: something to stand on, or a lid
  put('slab', new THREE.Mesh(rough(new THREE.BoxGeometry(0.9, 0.16, 0.6, 2, 1, 2), 0.04, 11), stone), 2.4, 21.2, { mass: 1.6 }, { yaw: -0.4 });
  // a pebble to kick
  put('pebble', new THREE.Mesh(rough(new THREE.IcosahedronGeometry(0.13, 1), 0.05, 3), stone), 1.2, 19.6, { mass: 0.4, roll: 'round' });
  // a clay jar: tall enough to fall over
  const prof = [[0, 0], [0.14, 0], [0.18, 0.08], [0.19, 0.24], [0.15, 0.42], [0.1, 0.5], [0.11, 0.56], [0.0, 0.56]].map(([r, y]) => new THREE.Vector2(r, y));
  put('jar', new THREE.Mesh(new THREE.LatheGeometry(prof, quality.mobile ? 10 : 16), clay), 2.9, 22.7, { mass: 0.8, tip: true, standable: false });
  // a long plank
  put('plank', new THREE.Mesh(rough(new THREE.BoxGeometry(1.7, 0.07, 0.3, 3, 1, 1), 0.015, 5), wood), -3.2, 14.2, { mass: 1.2 }, { yaw: 1.2 });
  // a standing stone in the hall: too heavy to lift, not too heavy to knock over (and then to stand on)
  put('menhir', new THREE.Mesh(rough(new THREE.BoxGeometry(0.55, 1.6, 0.45, 2, 4, 2), 0.07, 19), rock), 3.6, 11.8, { mass: 3, lift: 14, tip: true }, { yaw: 0.5 });
  return out;
}
