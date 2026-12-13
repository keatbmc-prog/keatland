import { Group, Vector3 } from 'three';
import { addSunglasses } from './sunglasses.js';
import { registerSkinEdit } from './modelEdits.js';
import { createHumanoid, motionDuration, poseHumanoid, poseShadesOff, photonliteStudy, studies, walkPath, walkPathDuration } from './rig.js';

export function buildHubCast(scene, floor) {
  const root = new Group();
  root.name = 'hub cast';
  scene.add(root);
  const spots = [[studies[0],-5.5,7,'shrug'],[studies[1],-2.9,5,'reach'],
    [studies[2],4.4,7,'crouch'],[photonliteStudy,2.4,6,'shrug']];
  const residents = spots.map(([study,x,z,gesture],i) => {
    const rig = createHumanoid(study);
    rig.root.scale.setScalar(.75);
    root.add(rig.root);
    if (study === photonliteStudy) rig.sunglasses = addSunglasses(rig,{compact:true});
    registerSkinEdit(rig);
    return { rig, x, z, gesture, time: i * 2, reaction: null, cooldown: 0 };
  });

  const photon = residents.find(r=>r.rig.sunglasses);
  function greetPhoton(at) {
    if (photon.cooldown>0) return;
    photon.reaction = { at:at.clone(), move:'shades', elapsed:0 };
    photon.cooldown = 5;
  }

  function disturb(at, force) {
    for (const r of residents) {
      const dist = r.rig.root.position.distanceTo(at);
      if (r.cooldown > 0 || dist > Math.min(3.1, force * .37)) continue;
      const move = dist < .9 || force > 9 ? 'crouch' : force > 5 ? 'reach' : 'shrug';
      r.reaction = { at: new Vector3().copy(at), move, elapsed: 0 };
      r.cooldown = 1.65 + Math.abs(r.x) * .07;
    }
  }

  function update(dt) {
    for (const resident of residents) {
      const {rig,x,z,gesture} = resident;
      resident.cooldown = Math.max(0, resident.cooldown - dt);
      const react = resident.reaction;
      if (react) {
        react.elapsed += dt;
        const shades = react.move==='shades';
        const duration = shades ? 3.35 : 1.35;
        if (react.elapsed < duration) {
          const dx = react.at.x - rig.root.position.x, dz = react.at.z - rig.root.position.z;
          const yaw = Math.atan2(dx, dz) - rig.root.rotation.y;
          rig.root.rotation.y += Math.atan2(Math.sin(yaw), Math.cos(yaw)) * Math.min(1, dt * 8);
          if (shades) {
            // Let the glasses rest in his hand, then put them back before resuming his route.
            const t = react.elapsed<2.35 ? Math.min(2.12,react.elapsed) : 2.12*(duration-react.elapsed);
            poseShadesOff(rig,rig.sunglasses,t);
          } else poseHumanoid(rig,react.move,react.elapsed*motionDuration(rig.study,react.move)/duration,0);
          rig.updateEdit?.();
          continue;
        }
        if (shades) {
          rig.sunglasses.position.set(0,rig.study.head[1]*.83,.171);
          rig.sunglasses.rotation.set(0,0,0);
        }
        resident.reaction = null;
      }
      const walkTime = walkPathDuration(rig.study);
      const phase = resident.time = (resident.time+dt) % (walkTime+motionDuration(rig.study,gesture));
      const path = walkPath(rig.study,Math.min(phase,walkTime));
      const walking = phase < walkTime;
      const depth = z+path.z;
      rig.root.position.set(x,floor(x,depth) ?? 0,depth);
      rig.root.rotation.y = path.yaw;
      poseHumanoid(rig,walking?'walk':gesture,walking?phase:phase-walkTime,path.pace);
      rig.updateEdit?.();
    }
  }
  update(0);
  return {root,residents,update,disturb,photon,greetPhoton};
}
