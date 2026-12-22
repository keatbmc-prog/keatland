import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONTACT_GAP, anchorAt, jointMethods, surfacePoint, rootOf } from './assembly.js';
import { toolPose } from './tools.js';

const REACH = 2.3;
const names = { nail: 'Drive nail', adhesive: 'Apply adhesive' };

export function makeSupplies(group, groundAt, register) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
  const put = (id, label, x, z, meshes, options) => {
    const pieces = meshes.map(([size, offset, tint]) => {
      const geometry = new THREE.BoxGeometry(...size).translate(...offset);
      const color = new THREE.Color(tint), rgb = new Float32Array(geometry.attributes.position.count * 3);
      for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i);
      geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
      return geometry;
    });
    const geometry = pieces.length === 1 ? pieces[0] : mergeGeometries(pieces);
    if (pieces.length > 1) for (const piece of pieces) piece.dispose();
    const model = new THREE.Mesh(geometry, material);
    model.name = label;
    model.receiveShadow = true;
    const base = new THREE.Box3().setFromObject(model).min.y;
    model.position.set(x, (groundAt(x, z) ?? 0) - base + 0.004, z);
    group.add(model);
    return register(model, { id: 'construction:' + id, kind: label, ...options }, 'hub');
  };
  const at = [0, 0, 0];
  const wood = 0xa78354, metal = 0x6b7880, grip = 0x7b5436;
  for (let i = 0; i < 6; i++) {
    const size = i < 4 ? [0.66, 0.055, 0.18] : [0.46, 0.055, 0.23];
    put('board-' + i, 'Board', -1.08 + (i % 2) * 0.72, 20.08 + Math.floor(i / 2) * 0.22,
      [[size, at, wood]], { surface: 'wood', mass: 0.55 });
  }
  for (let i = 0; i < 4; i++) {
    put('scrap-' + i, 'Scrap metal', -1.05 + (i % 2) * 0.38, 20.86 + Math.floor(i / 2) * 0.25,
      [[[0.32, 0.038, 0.21], at, metal]], { surface: 'metal', mass: 0.8 });
  }
  const hold = { dist: 0.62, drop: 0.28, side: 0.26, q: toolPose(-0.42), passive: true };
  const hammer = put('hammer', 'Claw hammer', -1.9, 20.25, [
    [[0.04, 0.032, 0.28], at, grip], [[0.15, 0.058, 0.07], [0, 0.02, -0.14], metal],
    [[0.04, 0.036, 0.046], [0.091, 0.012, -0.14], metal],
  ], { surface: 'metal', mass: 0.65, hold, assemblyExcluded: true });
  const nails = put('nails', 'Box of nails', -1.87, 20.56, [
    [[0.18, 0.065, 0.14], at, 0x8e6840],
    ...[-0.055, -0.015, 0.024, 0.057].map(x => [[0.011, 0.009, 0.098], [x, 0.035, 0], metal]),
  ], { surface: 'wood', mass: 0.35, stock: 48, assemblyExcluded: true });
  const adhesive = put('adhesive', 'Adhesive', -1.86, 20.81, [
    [[0.075, 0.07, 0.21], at, 0xba963e], [[0.032, 0.037, 0.065], [0, 0, -0.13], 0xe9dab4],
  ], { surface: 'plastic', mass: 0.25, stock: 48, hold, assemblyExcluded: true });
  const scraper = put('scraper', 'Scraper', -1.89, 21.05, [
    [[0.054, 0.028, 0.15], at, grip], [[0.11, 0.012, 0.11], [0, 0, -0.11], metal],
  ], { surface: 'metal', mass: 0.27, hold, assemblyExcluded: true });
  return { hammer, nails, adhesive, scraper };
}

export function createWorkbench({ scene, world, camera, assembly, tools, supplies, canHandle, audio, touch }) {
  const mark = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), new THREE.MeshBasicMaterial({
    color: 0xffd596, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false,
  }));
  mark.visible = false; mark.renderOrder = 5; scene.add(mark);
  const hint = document.createElement('div');
  hint.className = 'manipulation-note';
  hint.hidden = true;
  document.body.appendChild(hint);
  const direction = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const eligible = () => world.bodies.filter(b => !b.parts && assembly.eligible(b));
  const inReach = (b) => world.inRealm(b) && surfacePoint(b, camera.position).distanceTo(camera.position) <= REACH;
  const nailSupply = () => supplies.nails.stock > 0 && inReach(supplies.nails);
  let notice = '', until = 0, wasActive = false;
  const message = (text) => { notice = text; until = world.t + 2.4; };

  function contact(method) {
    const bodies = eligible(), hits = [];
    const origin = camera.position;
    camera.getWorldDirection(direction);
    let nearest = REACH;
    for (const b of bodies) {
      const distance = world.rayBody(b, origin, direction, REACH);
      if (distance === null) continue;
      hits.push({ b, distance });
      nearest = Math.min(nearest, distance);
    }
    let best = null, score = touch ? 0.15 : 0.115;
    for (const { b: a, distance } of hits) {
      if (distance - nearest > 0.14) continue;
      aim.copy(direction).multiplyScalar(distance).add(origin);
      for (const b of bodies) {
        if (!assembly.accessible(a, b, method) || b.center.distanceTo(aim) > b.half.length() + 0.24) continue;
        // Start at the aimed face, then project toward its nearest candidate seam.
        const atB = surfacePoint(b, aim), atA = surfacePoint(a, atB);
        const gap = atA.distanceTo(atB), miss = aim.distanceTo(atA);
        const nearRay = atB.distanceTo(aim);
        const s = miss + gap * 0.55 + nearRay * 0.2;
        if (gap > CONTACT_GAP || s >= score || nearRay > 0.18) continue;
        const buried = (piece, at) => {
          const local = at.clone().sub(piece.center).applyQuaternion(piece.inverse);
          return Math.min(piece.half.x - Math.abs(local.x), piece.half.y - Math.abs(local.y), piece.half.z - Math.abs(local.z));
        };
        if (buried(b, atA) > 0.018 || buried(a, atB) > 0.018) continue;
        score = s;
        best = { a, b, atA, atB, point: atA.clone().lerp(atB, 0.5) };
      }
    }
    return best;
  }

  function removal(kind) {
    const origin = camera.position;
    camera.getWorldDirection(direction);
    let best = null, score = touch ? 0.12 : 0.085;
    for (const root of assembly.roots) {
      if (!world.inRealm(root)) continue;
      for (const joint of root.links) {
        if (jointMethods[joint.method].removeWith !== kind) continue;
        const point = anchorAt(assembly.component(joint.a), joint.atA);
        aim.copy(point).sub(origin);
        const distance = aim.dot(direction);
        if (distance < 0.15 || distance > REACH) continue;
        const miss = aim.addScaledVector(direction, -distance).length();
        if (miss >= score) continue;
        score = miss;
        best = { root, joint, point };
      }
    }
    return best;
  }

  function action(body) {
    if (body === supplies.hammer) {
      const cut = removal('claw hammer');
      if (cut) return { ...cut, label: 'Pull nail' };
      if (!nailSupply()) return null;
      const join = contact('nail');
      if (join) return { ...join, label: names.nail, method: 'nail' };
    } else if (body === supplies.adhesive && body.stock > 0) {
      const join = contact('adhesive');
      if (join) return { ...join, label: names.adhesive, method: 'adhesive' };
    } else if (body === supplies.scraper) {
      const cut = removal('scraper');
      if (cut) return { ...cut, label: 'Pry bond' };
    }
    return null;
  }

  function use(body) {
    const target = action(body);
    if (!target) {
      if (body === supplies.hammer && !nailSupply()) message('Bring the nail box within reach.');
      else if (body === supplies.adhesive && !body.stock) message('The adhesive tube is empty.');
      else if (body === supplies.scraper) message('Aim at an adhesive seam.');
      else message('Bring two surfaces together and aim at their seam.');
      return false;
    }
    const ok = target.joint ? assembly.detach(target.root, target.joint) :
      assembly.attach(target, target.method, target.method === 'nail' ? supplies.nails : supplies.adhesive);
    if (!ok) message('Connection could not be saved or exceeds the construction limit.');
    else audio?.touch?.('poke', 0.65);
    return ok;
  }

  for (const [body, kind] of [[supplies.hammer, 'claw hammer'], [supplies.adhesive, 'adhesive'], [supplies.scraper, 'scraper']]) {
    tools.registerTool(body, { kind, use: () => use(body) });
  }

  return {
    update(candidate, alignment, selectedSide) {
      const on = canHandle();
      const find = (b) => b === supplies.hammer || b === supplies.adhesive || b === supplies.scraper;
      const side = find(world.hand(selectedSide)) ? selectedSide : find(world.holding) ? 'right' : 'left';
      const tool = world.hand(side);
      const target = on && find(tool) ? action(tool) : null;
      mark.visible = !!target;
      if (target) {
        mark.position.copy(target.point);
        mark.material.color.set(target.joint ? 0xffa485 : 0xffd596);
      }
      let content = '';
      if (on) {
        if (target) content = target.label + (touch ? (side === 'left' ? ' · Use L' : ' · Use R') : side === 'left' ? ' · Alt+F' : ' · F');
        else if (until > world.t) content = notice;
        else if (tool === supplies.hammer) content = nailSupply() ? 'Claw hammer · aim at a seam' : 'Claw hammer · bring the nail box closer';
        else if (tool === supplies.adhesive) content = 'Adhesive · ' + tool.stock + ' uses left';
        else if (tool === supplies.scraper) content = 'Scraper · aim at a bonded seam';
        else if (alignment && !touch) content = 'Align ' + (selectedSide === 'left' ? 'left' : 'right') + ' · arrows move · PgUp/PgDn depth · wheel turns · B steadies';
        else if (!touch && (candidate || world.carried.length)) content = 'Q left · E right · Z swap · X brace · V align';
        else if (candidate?.opts.kind) content = candidate.opts.kind;
      }
      if (hint.textContent !== content) hint.textContent = content;
      if (!!content !== wasActive) { hint.hidden = !content; wasActive = !!content; }
    },
    use,
  };
}
