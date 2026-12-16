// The player uses the cast's faceted mesh, weighted joints and foot planting.
// Cast rigs face +Z; the movement controller and first-person camera face -Z.
import * as THREE from 'three';
import { createHumanoid, directHand, motionDuration, plantLeg, poseHumanoid, studies } from '../characters/rig.js';
import { toonify } from '../story/style/toon.js';

export const playerStudy = {
  ...studies[0],
  name: 'Player',
  motion: 'Keat',
  outfit: 'player',
  width: 1,
  hip: 1.24,
  knee: .67,
  chest: .68,
  head: [.164, .234, .150],
  skin: 0xb98159,
  shirt: 0x396e63,
  pants: 0x393b4d,
  boot: 0x50372f,
  hair: 0x332622,
};

const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;

export class PlayerAvatar {
  constructor() {
    const rig = this.rig = createHumanoid(playerStudy, { sceneProps: true });
    this.root = rig.root;
    this.root.name = 'fp:body';
    this.root.scale.setScalar(.75);
    this.root.visible = false;
    rig.mesh.castShadow = false;
    this.mat = toonify(new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: .83, emissive: 0x160a04,
    }), { rim: 0xf0b8a2, rimK: .12, bands: 3, shadeK: .18 });
    rig.mesh.material = this.mat;

    // Order the triangles so one draw call can omit the head and the viewmodel's
    // right arm. Review cameras use the whole mesh and the very same skeleton.
    const geometry = rig.mesh.geometry;
    const [headStart, headEnd] = rig.headRange;
    const [armStart, armEnd] = rig.armRanges[0];
    const n = geometry.attributes.position.count;
    const indices = [];
    for (let i = 0; i < n; i++) {
      if ((i < headStart || i >= headEnd) && (i < armStart || i >= armEnd)) indices.push(i);
    }
    this.withoutViewArm = indices.length;
    for (let i = armStart; i < armEnd; i++) indices.push(i);
    this.withoutHead = indices.length;
    for (let i = headStart; i < headEnd; i++) indices.push(i);
    geometry.setIndex(indices);
    this.mark = new THREE.Vector3();
    this.lastFeet = new THREE.Vector3();
    this.phase = 0;
    this.walkDuration = motionDuration(playerStudy, 'walk');
  }

  update(dt, player, { external, viewArm, reach, grip, swing, charge, thrown }) {
    const { rig, root, mark } = this;
    const yaw = player.yaw;
    const speed = Math.hypot(player.vel.x, player.vel.z);
    const height = player.height;
    const crouch = 1 - smooth(height, 1.18, 1.76);
    const prone = 1 - smooth(height, .72, 1.10);
    const mantle = player.ctl.mantle;
    const upright = crouch < .12 && !mantle;
    const grounded = player.grounded && !mantle;
    const forward = -Math.sin(yaw) * player.vel.x - Math.cos(yaw) * player.vel.z;
    const side = Math.cos(yaw) * player.vel.x - Math.sin(yaw) * player.vel.z;
    const travel = this.lastFeet.distanceTo(player.position);
    this.lastFeet.copy(player.position);
    const moving = speed > .08 && travel < 1;
    const stride = moving ? clamp(speed / 3.8, .15, 1.4) : 0;
    this.phase = (this.phase + dt * (.8 + speed * .48)) % 1;
    poseHumanoid(rig, upright && moving && grounded ? 'walk' : 'idle',
      this.phase * this.walkDuration * (forward < -.2 ? -1 : 1) + this.walkDuration, stride);

    const clearance = external ? 0 : .18;
    const setback = clearance + .11 * crouch + .45 * prone;
    root.position.copy(player.position);
    root.position.x += Math.sin(yaw) * setback;
    root.position.z += Math.cos(yaw) * setback;
    root.rotation.y = yaw + Math.PI;
    rig.head.rotation.set(-clamp(player.pitch * .55, -.6, .6), 0, 0);
    rig.mesh.geometry.setDrawRange(0, external ? Infinity : viewArm ? this.withoutViewArm : this.withoutHead);

    if (!upright || !grounded) {
      const phase = this.phase * Math.PI * 2;
      const rise = mantle ? Math.sin(Math.PI * clamp(mantle.t, 0, 1)) : 0;
      rig.pelvis.position.y = mix(playerStudy.hip - .49 * crouch, .37, prone) - .36 * rise;
      rig.spine.rotation.x = .48 * crouch + .97 * prone + .53 * rise;
      rig.head.rotation.x -= .46 * crouch + .85 * prone;
      for (const [i, limb] of rig.limbs.entries()) {
        const step = Math.sin(phase + i * Math.PI);
        const footZ = mix(.12, -1.07, prone) + step * stride * mix(.22, .18, prone);
        plantLeg(limb, rig.pelvis, limb.side * mix(.08, .12, prone), footZ,
          .34, Math.max(0, step) * stride * .15 + (grounded ? 0 : .11) + rise * .19);
      }
    }
    if (upright && grounded && moving) rig.pelvis.rotation.y = -clamp(side / 5, -.52, .52);

    // These goals follow the same gesture and prop state as the camera hand.
    // Right is rig limb 0 because this mesh faces +Z in bind space.
    const shoulderY = rig.pelvis.position.y + playerStudy.chest - .16;
    const action = Math.max(reach, grip, charge, thrown, swing);
    if (mantle) {
      const release = 1 - smooth(mantle.t, .63, 1);
      for (const i of [0, 1]) {
        const side = i === 0 ? .22 : -.22;
        mark.set(mantle.x1 + side * Math.cos(yaw), mantle.y1 + (mantle.rung ? .48 : .045),
          mantle.z1 - side * Math.sin(yaw));
        directHand(rig, i, mark, release);
      }
    } else if (prone > .15) {
      for (const i of [0, 1]) {
        const step = Math.cos(this.phase * Math.PI * 2 + i * Math.PI) * stride;
        mark.set(i === 0 ? -.33 : .33, .24 + .04 * step, .68 + .19 * step);
        directHand(rig, i, root.localToWorld(mark), prone);
      }
    }
    if (action > .001 && !mantle) {
      mark.set(mix(-.35, -.16, reach + swing * (1 - reach)),
        mix(shoulderY - .46, shoulderY + .12, Math.max(charge, thrown)),
        mix(.43, .74, Math.max(reach, thrown, swing)) - .42 * charge + .23 * prone);
      directHand(rig, 0, root.localToWorld(mark), action);
      rig.spine.rotation.y += .21 * charge - .22 * thrown;
    }
  }
}
