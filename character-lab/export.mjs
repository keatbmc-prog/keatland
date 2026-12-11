import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { AnimationClip, MeshStandardMaterial, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createHumanoid, motionDuration, poseHumanoid, studies } from '../src/characters/rig.js';

// The exporter uses FileReader for binary buffers. Provide the browser method it needs in Node.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};

const destination = resolve(process.argv[2] ?? 'dist/character-lab/models');
await mkdir(destination, { recursive: true });
const exporter = new GLTFExporter();
const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1 });

for (const study of studies) {
  const rig = createHumanoid(study);
  rig.mesh.material = material;
  const clips = ['walk', 'crouch', 'reach', 'shrug'].map(action => {
    const duration = motionDuration(study, action);
    const count = Math.ceil(duration * 24);
    const times = [];
    const rotations = rig.bones.map(() => []);
    const positions = rig.bones.map(() => []);
    for (let frame = 0; frame <= count; frame++) {
      const time = frame * duration / count;
      times.push(time);
      poseHumanoid(rig, action, time);
      rig.bones.forEach((bone, i) => {
        rotations[i].push(...bone.quaternion.toArray());
        positions[i].push(...bone.position.toArray());
      });
    }
    return new AnimationClip(action, duration, rig.bones.flatMap((bone, i) => [
      new QuaternionKeyframeTrack(bone.name + '.quaternion', times, rotations[i]),
      new VectorKeyframeTrack(bone.name + '.position', times, positions[i]),
    ])).optimize();
  });

  for (const bone of rig.bones) bone.rotation.set(0, 0, 0);
  rig.pelvis.position.set(0, study.hip, 0);
  for (const limb of rig.limbs) limb.collar.position.y = study.chest - .28;
  const binary = await exporter.parseAsync(rig.root, { binary: true, animations: clips });
  await writeFile(resolve(destination, study.name + '.glb'), new Uint8Array(binary));
}
