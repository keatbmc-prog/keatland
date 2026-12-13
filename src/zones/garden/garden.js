import * as THREE from 'three';
import { buildBend } from './bend.js';
import { buildFrog } from './frog.js';
import { buildSquid } from './squid.js';
import { floor, registerGround, views } from './layout.js';
import { waterSound } from './waterSound.js';

// Keep the original terrain coordinates while giving the shared scene a separate footprint.
const ORIGIN = new THREE.Vector3(-1040, 0, 540);
const returnMarker = new THREE.Vector3(-5.5, floor(-5.5, -10.4) + 1, -10.4);

export function buildGarden({ scene, collision, quality, camera, audio }) {
  const root = new THREE.Group();
  root.name = 'living-sculpture-garden';
  root.position.copy(ORIGIN);
  root.visible = false;
  scene.add(root);
  registerGround(collision, ORIGIN);

  const bend = buildBend(root, quality.mobile);
  const squid = buildSquid(root);
  buildFrog(root, quality.mobile);

  const marker = new THREE.Mesh(
    new THREE.TorusGeometry(0.58, 0.075, 8, 36),
    new THREE.MeshBasicMaterial({ color: 0x83c5bc, fog: true }),
  );
  marker.scale.y = 1.65;
  marker.position.copy(returnMarker);
  root.add(marker);

  const sound = waterSound(audio);
  const position = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const [x, , z] = views.arrival.feet;
  const feet = new THREE.Vector3(x, floor(x, z), z);
  const look = new THREE.Vector3(...views.arrival.look).sub(feet);
  const arrival = { pos: feet.add(ORIGIN), yaw: Math.atan2(-look.x, -look.z) };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function setActive(active) {
    if (root.visible === active) return;
    root.visible = active;
    if (active) sound.start();
    else sound.suspend();
  }

  function action(returnToHub) {
    aim.copy(returnMarker).add(ORIGIN).sub(camera.position);
    if (aim.length() < 3.5 && aim.normalize().dot(camera.getWorldDirection(direction)) > 0.7) {
      return { label: 'return to the hub', travel: true, touchStyle: 'poke', run: returnToHub };
    }
    if (!squid.canTouch(camera)) return null;
    return { label: 'touch the squid', touchStyle: 'poke', run() {
      if (!squid.release()) return;
      bend.ripple(squid.root.position.x, squid.root.position.z);
      sound.splash();
    } };
  }

  function update(dt, player) {
    position.copy(player.position).sub(ORIGIN);
    squid.update(dt, position, reduced);
    bend.update(dt);
    sound.update(position, player.yaw);
  }

  return { root, arrival, sunOffset: new THREE.Vector3(-9, 14, 8), setActive, action, update, squid };
}
