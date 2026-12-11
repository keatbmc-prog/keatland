import { Group } from 'three';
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
    return {rig,x,z,gesture,time:i*2};
  });

  function update(dt) {
    for (const resident of residents) {
      const {rig,x,z,gesture} = resident;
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
  return {root,residents,update};
}
