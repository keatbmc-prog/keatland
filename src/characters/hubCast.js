import { Group, Vector3 } from 'three';
import { createHumanoid, motionDuration, poseHumanoid, studies, walkPath, walkPathDuration } from './rig.js';

export function buildHubCast(scene, floor) {
  const root = new Group();
  root.name = 'hub cast';
  scene.add(root);
  const spots = [[-5.5,7,'shrug'],[-2.9,5,'reach'],[4.4,7,'crouch']];
  const residents = spots.map(([x,z,gesture],i) => {
    const study = studies[i];
    const rig = createHumanoid(study);
    rig.root.scale.setScalar(.75);
    root.add(rig.root);
    return { rig, x, z, gesture, time: i * 2, reaction: null, cooldown: 0 };
  });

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
        const d = motionDuration(rig.study, react.move);
        if (react.elapsed < Math.min(1.35, d)) {
          const dx = react.at.x - rig.root.position.x, dz = react.at.z - rig.root.position.z;
          const yaw = Math.atan2(dx, dz) - rig.root.rotation.y;
          rig.root.rotation.y += Math.atan2(Math.sin(yaw), Math.cos(yaw)) * Math.min(1, dt * 8);
          poseHumanoid(rig, react.move, react.elapsed * d / Math.min(1.35, d), 0);
          continue;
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
    }
  }
  update(0);
  return {root,residents,update,disturb};
}
