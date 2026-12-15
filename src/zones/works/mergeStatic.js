// facility-route: batch the factory hall's static meshes so phones draw fewer calls.
// Meshes that share a material, shadow flags, attributes, render order and layers are merged into one
// mesh in hall space. Anything that moves, is toggled, or supplies its own collision is left alone.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const sig = (m) => {
  const t = m.userData?.toonOpts || {};
  return [m.type, m.map ? 'map' + m.map.id : '', m.color?.getHexString(), m.emissive?.getHexString(), m.emissiveIntensity, m.emissiveMap ? 'em' + m.emissiveMap.id : '',
    m.roughness, m.metalness, m.transparent ? 'tr' + m.opacity : '', m.side, m.vertexColors ? 'vc' : '', m.alphaTest, m.depthWrite ? '' : 'nodw', m.blending,
    m.userData?.role || '', JSON.stringify(t), m.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey ? '' : m.customProgramCacheKey(),
    m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile ? '' : 'obc' + (m.userData?.progKey ?? '')].join('|');
};

export function mergeStaticHall(hall, moving = [], batchName = 'works:hall-batch') {
  if (!hall) return 0;
  hall.updateMatrixWorld(true);
  const dyn = new Set(moving.filter(Boolean));
  const hallInv = hall.matrixWorld.clone().invert();
  const groups = new Map();
  const under = (o) => { for (let q = o; q && q !== hall.parent; q = q.parent) if (dyn.has(q) || q.userData.collisionManaged || q.userData.movable || q.userData.noMerge || !q.visible) return true; return false; };
  hall.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh) return;
    if (Array.isArray(o.material) || o.children.length || o.morphTargetInfluences || !o.geometry?.attributes.position) return;
    if (o.geometry.drawRange.start !== 0 || o.geometry.drawRange.count !== Infinity) return;
    if (under(o)) return;
    const local = hallInv.clone().multiply(o.matrixWorld);
    if (local.determinant() <= 0) return;
    const g = o.geometry;
    const key = [sig(o.material), o.castShadow, o.receiveShadow, Object.keys(g.attributes).sort().join('/'), !!g.index, o.renderOrder, o.layers.mask].join('##');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ o, local });
  });
  let saved = 0;
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const geoms = list.map(({ o, local }) => { const g = o.geometry.clone(); g.clearGroups(); g.applyMatrix4(local); return g; });
    const merged = mergeGeometries(geoms, false);
    geoms.forEach((g) => g.dispose());
    if (!merged) continue;
    const first = list[0].o;
    const m = new THREE.Mesh(merged, first.material);
    m.name = batchName; m.castShadow = first.castShadow; m.receiveShadow = first.receiveShadow;
    m.renderOrder = first.renderOrder; m.layers.mask = first.layers.mask;
    for (const { o } of list) o.removeFromParent();
    hall.add(m);
    saved += list.length - 1;
  }
  return saved;
}
