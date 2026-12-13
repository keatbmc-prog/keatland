import { Matrix4, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
let manifest;
const rigidNames = new WeakMap();

// Stable keys for procedural parts which originally have no object names.
export function rigidMeshes(root) {
  const meshes = new Map();
  function visit(node,path) {
    if (node.isMesh) {
      if (!rigidNames.has(node)) rigidNames.set(node,node.name || 'part_' + path.join('_'));
      meshes.set(rigidNames.get(node),node);
    }
    node.children.forEach((child,index)=>visit(child,[...path,index]));
  }
  visit(root,[]);
  return meshes;
}

async function loadEdit(name,install) {
  const base = globalThis.document?.baseURI;
  if (!base || !/^https?:/.test(base)) return;
  manifest ??= fetch(new URL('models/characters/manifest.json',base))
    .then(response=>response.ok?response.json():{}).catch(()=>({}));
  const file = (await manifest)[name];
  if (!file) return;
  try {
    const url = new URL(file,new URL('models/characters/',base));
    const {scene} = await loader.loadAsync(url.href);
    install(scene);
  } catch (error) {
    console.warn('[keatland] Character edit rejected for '+name,error);
  }
}

export function registerRigidEdit(name, root) {
  const originals = rigidMeshes(root);
  root.updateWorldMatrix(true,true);
  const parentInverse = root.parent?.matrixWorld.clone().invert() ?? new Matrix4();
  const rest = new Map([...originals].map(([key,mesh])=>[key,new Matrix4().multiplyMatrices(parentInverse,mesh.matrixWorld)]));
  loadEdit(name,scene=>{
    const edited = rigidMeshes(scene);
    if (edited.size !== originals.size || [...originals.keys()].some(key=>!edited.has(key))) {
      throw Error('The rigid part names must match the exported model.');
    }
    scene.updateMatrixWorld(true);
    for (const [key,mesh] of edited) {
      if (rest.get(key).elements.some((value,i)=>Math.abs(value-mesh.matrixWorld.elements[i])>.002)) {
        throw Error('Rigid part transform changed: '+key);
      }
    }
    // Keep the actual objects which gameplay rotates, scales, hides, or attaches props to.
    for (const [key,mesh] of originals) {
      const replacement = edited.get(key);
      mesh.geometry = replacement.geometry;
      mesh.material = replacement.material;
    }
  });
}

export function bindSkinEdit(rig,scene) {
  scene.getObjectByName('ScriptedPropsReference')?.removeFromParent();
  if (rig.sunglasses) scene.getObjectByName('Sunglasses')?.removeFromParent();
  const targetBones = new Map();
  const speaking = [];
  let meshes = 0;
  scene.traverse(node=>{
    if (node.isBone) targetBones.set(node.name,node);
    if (node.isSkinnedMesh) {
      meshes++;
      if (node.morphTargetDictionary?.speak !== undefined) speaking.push(node);
      node.castShadow = rig.mesh.castShadow;
      node.receiveShadow = rig.mesh.receiveShadow;
      node.frustumCulled = false;
    }
  });
  if (!meshes || targetBones.size !== rig.bones.length) throw Error('Expected the original 17-bone armature and weighted meshes.');
  scene.updateMatrixWorld(true);
  const links = rig.bones.map((source,index)=>{
    const target = targetBones.get(source.name);
    if (!target || (source.parent.isBone && target.parent !== targetBones.get(source.parent.name))) {
      throw Error('Bone name or parent changed: '+source.name);
    }
    const sourceBind = rig.mesh.skeleton.boneInverses[index];
    const sourcePivot = new Vector3().setFromMatrixPosition(sourceBind.clone().invert());
    if (sourcePivot.distanceTo(new Vector3().setFromMatrixPosition(target.matrixWorld)) > .004) {
      throw Error('Rest pivot moved: '+source.name);
    }
    return {source,target,offset:new Matrix4().multiplyMatrices(sourceBind,target.matrixWorld)};
  });
  const inverseRoot = new Matrix4(), desired = new Matrix4(), parentInverse = new Matrix4();
  rig.root.add(scene);
  rig.mesh.visible = false;
  return ()=>{
    for (const mesh of speaking) mesh.morphTargetInfluences[mesh.morphTargetDictionary.speak] = rig.mesh.morphTargetInfluences?.[0] ?? 0;
    rig.root.updateWorldMatrix(true,true);
    inverseRoot.copy(rig.root.matrixWorld).invert();
    for (const {source,target,offset} of links) {
      desired.copy(inverseRoot).multiply(source.matrixWorld).multiply(offset);
      parentInverse.copy(target.parent.matrixWorld).invert().multiply(rig.root.matrixWorld);
      desired.premultiply(parentInverse).decompose(target.position,target.quaternion,target.scale);
      target.updateWorldMatrix(false,false);
    }
  };
}

export function registerSkinEdit(rig) {
  loadEdit(rig.study.name,scene=>{
    rig.updateEdit = bindSkinEdit(rig,scene);
    rig.updateEdit();
  });
}
