// Tag the scene's own mesh (or a group of its parts) before physics takes ownership.
export function movableScenery(object, id, mass, lift = 0, opts = {}) {
  object.name = 'prop:' + id;
  object.userData.movable = { id, mass, lift, ...opts };
  object.userData.noWarp = true;
}
