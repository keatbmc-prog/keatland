import { Box3, Vector3 } from 'three';

const position = new Vector3(), foot = new Vector3(), scale = new Vector3();

export function isVisible(object) {
  for (let o = object; o; o = o.parent) if (!o.visible) return false;
  return true;
}

// The body collision follows the root and the top follows the animated pose.
// Inhabitants continue using their own scene updates and navigation.
export function inhabitantSurface(root, { head, crown, radius, standRadius, onRide } = {}) {
  root.userData.collisionManaged = true;
  let height;
  const ob = { id: root.name, r: radius, standR: standRadius, onRide, playerOnly: true };
  ob.mover = ob;
  return () => {
    if (!isVisible(root)) return null;
    root.getWorldPosition(foot);
    if (head) {
      head.getWorldPosition(position);
      scale.setFromMatrixScale(head.matrixWorld);
      ob.top = position.y + crown * scale.y;
    } else {
      height ??= new Box3().setFromObject(root).max.y - foot.y;
      ob.top = foot.y + height;
    }
    ob.x = foot.x; ob.z = foot.z; ob.bottom = foot.y; ob.yaw = root.rotation.y;
    return ob;
  };
}
