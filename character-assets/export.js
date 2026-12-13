import { AnimationClip, BufferAttribute, BufferGeometry, Group, MeshStandardMaterial, QuaternionKeyframeTrack, SkinnedMesh, VectorKeyframeTrack } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createHumanoid, motionDuration, poseHumanoid, poseShadesOff, studies, photonliteStudy, workerStudy } from '../src/characters/rig.js';
import { addSunglasses } from '../src/characters/sunglasses.js';
import { rigidMeshes } from '../src/characters/modelEdits.js';
import { Congregation } from '../src/entities/creatures.js';
import { buildCast } from '../src/zones/works/cast.js';

function splitSkin(rig) {
  const source = rig.mesh.geometry;
  const buckets = new Map();
  for (let i=0;i<source.attributes.position.count;i+=3) {
    const influence = new Map();
    for (let j=i;j<i+3;j++) for (let lane=0;lane<4;lane++) {
      const joint = source.attributes.skinIndex.getComponent(j,lane);
      const weight = source.attributes.skinWeight.getComponent(j,lane);
      influence.set(joint,(influence.get(joint)??0)+weight);
    }
    const joint = [...influence].sort((a,b)=>b[1]-a[1])[0][0];
    if (!buckets.has(joint)) buckets.set(joint,[]);
    buckets.get(joint).push(i,i+1,i+2);
  }
  const material = new MeshStandardMaterial({name:'CastVertexColor',vertexColors:true,roughness:1});
  rig.root.add(rig.pelvis);
  rig.mesh.removeFromParent();
  for (const [joint,vertices] of buckets) {
    const geometry = new BufferGeometry();
    for (const [name,attr] of Object.entries(source.attributes)) {
      const array = new attr.array.constructor(vertices.length*attr.itemSize);
      vertices.forEach((vertex,i)=>{
        const offset = vertex*attr.itemSize;
        array.set(attr.array.subarray(offset,offset+attr.itemSize),i*attr.itemSize);
      });
      geometry.setAttribute(name,new BufferAttribute(array,attr.itemSize,attr.normalized));
    }
    if (source.morphAttributes.position) {
      geometry.morphTargetsRelative = source.morphTargetsRelative;
      geometry.morphAttributes.position = source.morphAttributes.position.map(attr=>{
        const array = new Float32Array(vertices.length*3);
        vertices.forEach((vertex,i)=>array.set(attr.array.subarray(vertex*3,vertex*3+3),i*3));
        const morph = new BufferAttribute(array,3);
        morph.name = attr.name;
        return morph;
      });
    }
    const part = new SkinnedMesh(geometry,material);
    part.name = 'Mesh_'+rig.bones[joint].name;
    rig.root.add(part);
    part.bind(rig.mesh.skeleton,rig.mesh.bindMatrix);
  }
}

function clipsFor(rig) {
  return ['walk','crouch','reach','shrug'].map(action=>{
    const duration = motionDuration(rig.study,action);
    const count = Math.ceil(duration*24);
    const times = [], positions = rig.bones.map(()=>[]), rotations = rig.bones.map(()=>[]);
    for (let i=0;i<=count;i++) {
      const time = duration*i/count;
      times.push(time);
      poseHumanoid(rig,action,time);
      rig.bones.forEach((bone,index)=>{
        positions[index].push(...bone.position.toArray());
        rotations[index].push(...bone.quaternion.toArray());
      });
    }
    return new AnimationClip(action,duration,rig.bones.flatMap((bone,i)=>[
      new VectorKeyframeTrack(bone.name+'.position',times,positions[i]),
      new QuaternionKeyframeTrack(bone.name+'.quaternion',times,rotations[i]),
    ])).optimize();
  });
}

function shareSkin(binary) {
  const view = new DataView(binary);
  const oldSize = view.getUint32(12,true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(binary,20,oldSize)));
  if (json.skins.length < 2) return binary;
  // Every exported part shares the same skeleton and bind matrices.
  for (const node of json.nodes) if (node.skin !== undefined) node.skin = 0;
  json.skins.splice(1);
  const encoded = new TextEncoder().encode(JSON.stringify(json));
  const padded = Math.ceil(encoded.length/4)*4;
  const tail = new Uint8Array(binary,20+oldSize);
  const output = new Uint8Array(20+padded+tail.length);
  output.set(new Uint8Array(binary,0,20));
  const header = new DataView(output.buffer);
  header.setUint32(8,output.length,true);
  header.setUint32(12,padded,true);
  output.fill(32,20,20+padded);
  output.set(encoded,20);
  output.set(tail,20+padded);
  return output.buffer;
}

async function download(root,name,animations=[]) {
  let binary = await new GLTFExporter().parseAsync(root,{binary:true,animations});
  if (animations.length) binary = shareSkin(binary);
  const url = URL.createObjectURL(new Blob([binary]));
  const link = document.createElement('a');
  link.href = url;
  link.download = name+'.glb';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function prepareRigid(root) {
  for (const [name,mesh] of rigidMeshes(root)) {
    mesh.name = name;
    const convert = m => {
      if (!m.isMeshLambertMaterial) return m;
      return new MeshStandardMaterial({
        name:m.name,color:m.color,vertexColors:m.vertexColors,side:m.side,
        map:m.map,emissive:m.emissive,emissiveIntensity:m.emissiveIntensity,roughness:1,
      });
    };
    mesh.material = Array.isArray(mesh.material)?mesh.material.map(convert):convert(mesh.material);
  }
}

function shadesClip(rig,glasses) {
  const nodes = [...rig.bones,glasses];
  const rest = nodes.map(node=>[node.position.clone(),node.quaternion.clone()]);
  const positions = nodes.map(()=>[]), rotations = nodes.map(()=>[]), times = [];
  const duration = 2.45, samples = 98;
  for(let i=0;i<=samples;i++) {
    const t = duration*i/samples;
    times.push(t);
    poseShadesOff(rig,glasses,t);
    nodes.forEach((node,k)=>{
      positions[k].push(...node.position.toArray());
      rotations[k].push(...node.quaternion.toArray());
    });
  }
  nodes.forEach((node,i)=>{
    node.position.copy(rest[i][0]);
    node.quaternion.copy(rest[i][1]);
  });
  return new AnimationClip('shades-off',duration,nodes.flatMap((node,i)=>[
    new VectorKeyframeTrack(node.name+'.position',times,positions[i]),
    new QuaternionKeyframeTrack(node.name+'.quaternion',times,rotations[i]),
  ])).optimize();
}

window.characterExport = async name=>{
  const study = [...studies,photonliteStudy,workerStudy].find(entry=>entry.name===name);
  if (study) {
    const rig = createHumanoid(study,{sceneProps:true});
    const rest = rig.bones.map(bone=>({position:bone.position.clone(),quaternion:bone.quaternion.clone()}));
    const clips = clipsFor(rig);
    rig.bones.forEach((bone,i)=>{
      bone.position.copy(rest[i].position);
      bone.quaternion.copy(rest[i].quaternion);
    });
    splitSkin(rig);
    if (name === photonliteStudy.name) clips.push(shadesClip(rig,addSunglasses(rig)));
    if (name === 'Factory Keat') {
      const {hat,cane} = buildCast(new Group());
      const references = new Group();
      references.name = 'ScriptedPropsReference';
      rig.root.add(references);
      rig.root.updateMatrixWorld(true);
      for (const [prop,joint,label] of [[hat,rig.head,'FactoryHat'],[cane,rig.limbs[1].hand,'FactoryCane']]) {
        const copy = prop.clone();
        copy.name = label;
        copy.visible = true;
        joint.add(copy);
        copy.updateWorldMatrix(true,true);
        references.attach(copy);
      }
    }
    await download(rig.root,name,clips);
    return;
  }
  const world = new Group();
  const model = new Congregation(world,{detail:1}).creatures.find(entry=>entry.name===name)?.root;
  if (!model) throw Error('Unknown character: '+name);
  model.removeFromParent();
  model.position.set(0,0,0);
  model.rotation.set(0,0,0);
  // Sprites and world lights are effects, not editable parts of the character mesh.
  const effects = [];
  model.traverse(node=>{if(node.isSprite||node.isLight)effects.push(node);});
  prepareRigid(model);
  effects.forEach(node=>node.removeFromParent());
  await download(model,name);
};
