import * as THREE from 'three';
import { Figure, cigarette } from '../figures.js';
import { FLOOR, S, SL } from '../layout.js';
import { V, box, std } from '../kit.js';
import { signTexture, signPlane } from '../paint.js';
import { directHand } from '../../characters/rig.js';

const C = SL.counter;
const H = SL.hrDesk;
const curb = SL.emptySpot;
const phoneAt = V(C.x - .22, FLOOR + 1.65, C.z - .87);
const sphereAt = V(C.x - .18, FLOOR + 1.14, C.z + .24);
const presenter = V(C.x + 1.52, FLOOR, C.z + 1.7);
const seat = V(H.x, FLOOR, H.z - .83);
const visitor = V(H.x - .7, FLOOR, H.z + 1.42);
const corridor = V(9.5, FLOOR, -37.2);
const smooth = THREE.MathUtils.smoothstep;

function documentProp(lines, width, height) {
  return signPlane(signTexture(lines, {
    w: 512, h: 384, bg: '#e6e3d2', fg: '#2b334a', font: 'Special Elite', weather: .12, border: 8,
  }), width, height, { side: THREE.DoubleSide });
}

export function buildRiskBlocking({ parent, actors, reception, effects, mossMark, keatenMark, face }) {
  const { Moss: moss, Keaten: keaten } = actors;
  const props = new THREE.Group();
  props.name = 'risk-management-props';
  props.userData.noMerge = true;
  props.visible = false;
  parent.add(props);
  const attendant = new Figure('worker', { seed: 37 });
  const stub = cigarette();
  stub.position.set(.07, .085, .15);
  stub.rotation.z = 1.23;
  attendant.head.add(stub);
  props.add(attendant.group);
  const sphere = reception.doro.clone();
  sphere.geometry = new THREE.SphereGeometry(.075, 20, 14);
  const converter = reception.converter.clone(true);
  const map = documentProp(['FACILITIES MAP', 'PLANET BULLSHIT', 'THIS SUCKS DONKEY DICK', 'NEAREST EXIT   →   TOMORROW'], .47, .33);
  const card = documentProp(['HUMANE REALIZATIONS'], .20, .11);
  const handset = box(.17, .04, .045, std({ color: 0x262427 }), 0, 0, 0, { parent: props });
  props.add(sphere, converter, map, card);
  const originals = [reception.doro, reception.converter, reception.appraisal, reception.converterTag];

  let lookM, lookK, converterHolder, sphereHolder, autoTurn, inspect, mapOpen, phone, usingPhone, sealed, chairT, airCaption;
  let active = false;
  const carryPoint = (actor, y, forward, right = 0) => V(right, y, forward)
    .applyAxisAngle(THREE.Object3D.DEFAULT_UP, actor.group.rotation.y).add(actor.group.position);
  const pointBoth = (actor, mark, half, weight = 1) => {
    for (const i of [0, 1]) {
      const wrist = V((i === 0 ? -1 : 1) * half, -.028, -.035)
        .applyAxisAngle(THREE.Object3D.DEFAULT_UP, actor.group.rotation.y).add(mark).add(S);
      directHand(actor.rig, i, wrist, weight);
    }
  };
  const wrist = (actor, mark, weight = .9) => directHand(actor.rig, 1, mark.clone().add(S), weight);

  function travel(actor, marks, seconds, delay = 0) {
    const path = new THREE.CurvePath();
    let prev = actor.group.position.clone();
    for (const end of marks) {
      const next = end.clone();
      path.add(new THREE.LineCurve3(prev, next));
      prev = next;
    }
    const speed = path.getLength() / seconds;
    return {
      update(dt, t, { player }) {
        if (t < delay) return;
        const u = Math.min(1, (t - delay) / seconds);
        const p = path.getPoint(u);
        const heading = path.getPoint(Math.min(1, u + .035)).sub(p);
        if (heading.lengthSq() > .002) face(actor, actor.group.position.clone().add(heading), dt);
        const gap = p.clone().sub(player);
        if (Math.abs(gap.y) < .85 && Math.hypot(gap.x, gap.z) < .8 && heading.lengthSq() > .002) {
          heading.normalize();
          const side = gap.x * heading.z - gap.z * heading.x;
          const space = (.8 - Math.hypot(gap.x, gap.z)) * (side >= 0 ? 1 : -1);
          p.x += heading.z * space;
          p.z -= heading.x * space;
        }
        actor.group.position.lerp(p, Math.min(1, dt * 12));
        actor.pose = u < 1 ? 'walk' : 'stand';
        actor.speed = speed;
      },
      finish(interrupted) {
        if (!interrupted) actor.group.position.copy(marks.at(-1));
        actor.pose = 'stand';
      },
    };
  }
  function together(...motions) {
    return {
      update: (dt, t, context) => motions.forEach(motion => motion.update(dt, t, context)),
      finish: interrupted => motions.forEach(motion => motion.finish(interrupted)),
    };
  }
  function propMove(prop, from, to, seconds, moveHands = null) {
    prop.visible = true;
    return { update(_, t) {
      const u = smooth(t, 0, seconds);
      prop.position.lerpVectors(from, to, u);
      moveHands?.();
    }, finish(interrupted) {
      if (!interrupted) prop.position.copy(to);
    } };
  }
  function pointAt(actor, target, seconds = 1) {
    return { update(_, t) {
      const mark = carryPoint(actor, 1.33, .52, .22);
      mark.lerp(target, .22);
      wrist(actor, mark, .9 * Math.sin(Math.PI * smooth(t, 0, seconds)));
    } };
  }
  // Clip IK after the skinned poses are updated. Active motions set prop state;
  // the resulting hand targets are continuous during both dialogue and movement.
  let handMarks = [];
  function gesture(actor, mark, weight) { handMarks.push(() => wrist(actor, mark, weight)); }
  function lookAt(actor, target) {
    if (target?.isVector3) actor.lookAt = target.clone().add(S);
    else if (target?.head) actor.lookAt = target.head.getWorldPosition(V());
  }
  function reset(checkpoint) {
    active = true;
    props.visible = true;
    originals.forEach(prop => { prop.visible = false; });
    reception.resetFurniture();
    const atDesk = checkpoint === 'humane-realizations' || checkpoint === 'tomorrow';
    const ending = checkpoint === 'tomorrow' || checkpoint === 'complete';
    moss.group.position.copy(ending ? visitor : mossMark);
    keaten.group.position.copy(ending ? seat : keatenMark);
    moss.group.rotation.y = Math.PI;
    keaten.group.rotation.y = 0;
    moss.pose = keaten.pose = 'stand';
    lookM = keaten;
    lookK = moss;
    inspect = 0;
    autoTurn = true;
    phone = usingPhone = mapOpen = sealed = false;
    chairT = 0;
    airCaption = null;
    handMarks = [];
    handset.visible = map.visible = card.visible = attendant.group.visible = false;
    sphere.position.copy(sphereAt);
    sphere.visible = atDesk || ending;
    sphereHolder = null;
    converter.rotation.set(0, 0, 0);
    converterHolder = checkpoint === 'converter' ? null : moss;
    converter.visible = !!converterHolder;
    if (ending) {
      reception.plaque.rotation.y = Math.PI;
      reception.collapse();
      for (let i = 0; i < 90; i++) reception.scatter(1 / 60);
    }
    if (checkpoint === 'complete') end();
  }
  function end() {
    phone = usingPhone = sealed = false;
    reception.setSealed(false);
    attendant.group.visible = handset.visible = map.visible = card.visible = false;
    converterHolder = sphereHolder = null;
    converter.position.set(H.x + .27, FLOOR + .92, H.z - .14);
    keaten.group.position.copy(corridor);
    moss.group.position.copy(V(9.5, FLOOR, -34.8));
    autoTurn = false;
    lookK = lookM = corridor.clone().add(V(0, 1.5, -3));
    keaten.group.rotation.y = moss.group.rotation.y = Math.PI;
  }
  function deactivate() {
    if (!active) return;
    active = false;
    airCaption = null;
    phone = false;
    props.visible = false;
    originals.forEach(prop => { prop.visible = true; });
    reception.resetFurniture();
  }

  function atmosphere(word, at, seconds = word === 'growth' ? 3.55 : 3.15) {
    airCaption = { text: word === 'growth' ? 'groooowth…' : 'proooojects…', at };
    effects.wind(word, at);
    return { duration: seconds, finish() { airCaption = null; } };
  }
  function delayedGesture(actor, target, seconds) {
    const movement = pointAt(actor, target, seconds);
    return { update(_, t) { handMarks.push(() => movement.update(0, t)); } };
  }
  const blocking = {
    curb() { lookM = curb; },
    'to-keaten'() { autoTurn = true; lookM = keaten; },
    'to-moss'() { autoTurn = true; lookK = moss; },
    'hold-music'() {
      phone = true;
    },
    phone() {
      usingPhone = handset.visible = true;
      lookK = reception.phonePos;
      return { finish() { usingPhone = handset.visible = phone = false; lookK = moss; } };
    },
    'attendant-enters'() {
      attendant.group.visible = converter.visible = true;
      attendant.group.position.set(3.2, FLOOR, -12.2);
      attendant.group.rotation.y = Math.PI;
      converterHolder = attendant;
      lookM = lookK = attendant;
      return travel(attendant, [V(3.2, FLOOR, -16.1), V(-2.5, FLOOR, -18.2), presenter], 6.1);
    },
    'return-converter'() {
      const from = carryPoint(attendant, 1.02, .39);
      const to = carryPoint(moss, 1.08, .39);
      converterHolder = null;
      const move = propMove(converter, from, to, 1.48, () => {
        handMarks.push(() => {
          pointBoth(attendant, converter.position, .17, .8);
          pointBoth(moss, converter.position, .17, .85);
        });
      });
      return {
        update: move.update,
        finish(interrupted) { move.finish(interrupted); if (!interrupted) converterHolder = moss; },
      };
    },
    weigh() {
      inspect = 1;
      lookM = converter.position;
      lookK = moss;
      const leaving = travel(attendant, [V(-2.5, FLOOR, -18.2), V(3.2, FLOOR, -16.1), V(3.2, FLOOR, -12.2)], 5);
      attendeeExit = leaving;
    },
    projects() { lookM = curb; return atmosphere('projects', effects.trees()); },
    'corridor-projects'() { return atmosphere('projects', V(9.5, 1.5, -44)); },
    platinum() { lookM = curb; inspect = .32; },
    grinder() { effects.grind(); },
    question() { lookM = keaten; lookK = moss; inspect = 0; },
    shape() { inspect = .4; return delayedGesture(moss, keaten.group.position, 4.5); },
    burnish() { return delayedGesture(moss, keaten.group.position, 3.4); },
    'window-point'() { lookM = curb; return delayedGesture(moss, curb, 1.2); },
    'offer-sphere'() { sphere.visible = true; sphereHolder = keaten; inspect = 0; lookM = sphere.position; lookK = moss; },
    'take-sphere'() {
      const from = sphere.position.clone();
      const to = carryPoint(moss, 1.16, .39);
      sphereHolder = null;
      const move = propMove(sphere, from, to, 1.25, () => {
        handMarks.push(() => { wrist(keaten, sphere.position, .76); pointBoth(moss, sphere.position, .052, .9); });
      });
      return { update: move.update, finish(interrupted) {
        move.finish(interrupted);
        if (!interrupted) { sphereHolder = moss; converter.rotation.y = .34; }
      } };
    },
    'inspect-sphere'() { lookM = sphere.position; inspect = .65; },
    'watch-sphere'() { lookK = sphere.position; },
    'freeze-sphere'() { inspect = 0; lookM = sphere.position; },
    'put-sphere-down'() {
      sphereHolder = null;
      return propMove(sphere, sphere.position.clone(), sphereAt, .72, () => gesture(moss, sphere.position, .95));
    },
    'second-card'() {
      return propMove(card, carryPoint(keaten, 1.23, .29), V(C.x + .26, FLOOR + 1.08, C.z + .18), 1.03, () => gesture(keaten, card.position, .9));
    },
    'to-desk'() {
      autoTurn = false;
      lookM = H; lookK = H;
      return together(
        travel(keaten, [V(-3.3, FLOOR, -22.6), V(2.95, FLOOR, -27.9), seat], 5.1),
        travel(moss, [V(-2.8, FLOOR, -20.3), V(2.7, FLOOR, -24.1), visitor], 5, .8),
      );
    },
    sit() {
      autoTurn = true;
      lookM = keaten;
      lookK = moss;
      face(keaten, moss.group.position, .65);
      keaten.pose = 'sit';
    },
    'turn-plaque'() {
      lookM = lookK = reception.plaque.position;
      return { update(_, t) {
        reception.plaque.rotation.y = Math.PI * smooth(t, .16, 1.18);
        gesture(keaten, reception.plaque.position.clone().add(V(0, .08, 0)), .95);
      } };
    },
    'read-plaque'() { lookM = reception.plaque.position; lookK = moss; },
    'gesture-desk'() { return delayedGesture(moss, H, 2); },
    survey() { lookM = keaten; lookK = moss; },
    collapse() {
      reception.collapse();
      chairT = 2.15;
      keaten.pose = 'floor';
      effects.crash(seat);
    },
    growth() { return atmosphere('growth', effects.trees()); },
    stand() { keaten.pose = 'stand'; },
    'try-leaving'() {
      autoTurn = false;
      return travel(keaten, [seat.clone().add(V(.56, 0, .06))], .65);
    },
    'stop-keaten'() { autoTurn = true; lookM = keaten; lookK = moss; },
    seal() { sealed = true; lookM = curb; },
    'scan-room'() { lookK = curb; },
    'unfold-map'() {
      map.visible = mapOpen = true;
      lookM = map.position;
      return { update(_, t) { map.scale.x = .17 + .83 * smooth(t, 0, .95); } };
    },
    'read-map'() { lookM = map.position; },
    'fold-map'() {
      return { update(_, t) { map.scale.x = 1 - .83 * smooth(t, 0, .65); },
        finish() { map.visible = mapOpen = false; } };
    },
    'to-corridor'() {
      autoTurn = false;
      lookM = lookK = corridor;
      sealed = false;
      return together(
        travel(keaten, [V(7.8, FLOOR, -29.8), V(9.5, FLOOR, -33), corridor], 6.4),
        travel(moss, [V(8.8, FLOOR, -26.0), V(9.5, FLOOR, -32.5), V(9.5, FLOOR, -34.8)], 6.5, 1.5),
      );
    },
    end,
  };

  let attendeeExit = null, exitTime = 0;
  function update(dt, context) {
    const { player, camera } = context;
    if (attendeeExit) {
      exitTime += dt;
      attendeeExit.update(dt, exitTime, context);
      if (exitTime >= 5) {
        attendeeExit.finish(false);
        attendant.group.visible = false;
        attendeeExit = null;
        exitTime = 0;
      }
    }
    if (chairT > 0) { chairT -= dt; reception.scatter(dt); }
    // Preserve the doorway under a player who is already using it and only
    // place the wall once they are safely inside the lobby.
    const atDoor = Math.abs(player.x - 3.2) < 1.85 && Math.abs(player.z - SL.rz1) < 1.15;
    reception.setSealed(sealed && !atDoor && player.z < SL.rz1 - 1);
    if (autoTurn) {
      if (moss.pose === 'stand') face(moss, keaten.group.position, dt);
      if (keaten.pose === 'stand') face(keaten, moss.group.position, dt);
    }
    if (moss.flinchT >= 0) lookAt(moss, camera.position.clone().sub(S));
    else lookAt(moss, lookM);
    lookAt(keaten, lookK);
    lookAt(attendant, converter.position);
    moss.update(dt);
    if (keaten.group.visible) keaten.update(dt);
    if (attendant.group.visible) attendant.update(dt);
    if (usingPhone) {
      handset.position.copy(carryPoint(keaten, 1.57, .12, .18)).lerp(phoneAt, .12);
      handset.rotation.z = .93;
      wrist(keaten, handset.position);
    }
    if (converterHolder) {
      converter.position.copy(carryPoint(converterHolder, 1.0 + .14 * inspect, .44));
      converter.rotation.y = converterHolder.group.rotation.y;
      converter.rotation.z = .32 * inspect * Math.sin(moss.t * 4);
      if (!sphereHolder && !mapOpen) pointBoth(converterHolder, converter.position, .17);
      else {
        converter.position.copy(carryPoint(moss, .86, .23, -.23));
        converter.rotation.z = .86;
      }
    }
    if (sphereHolder) {
      sphere.position.copy(carryPoint(sphereHolder, 1.23 + .12 * inspect, .4));
      sphere.rotation.z += dt * inspect;
      if (sphereHolder === moss) pointBoth(moss, sphere.position, .051, .95);
      else wrist(keaten, sphere.position, .98);
    }
    if (mapOpen) {
      map.position.copy(carryPoint(moss, 1.19, .44));
      map.rotation.set(-.52, moss.group.rotation.y, 0, 'YXZ');
      pointBoth(moss, map.position, .20, .96);
    }
    for (const setHand of handMarks) setHand();
    handMarks = [];
  }

  function clearExit() { attendeeExit = null; exitTime = 0; }
  return {
    blocking,
    update,
    reset(checkpoint) { clearExit(); reset(checkpoint); },
    deactivate() { clearExit(); deactivate(); },
    get phone() { return phone; },
    get airCaption() { return airCaption; },
  };
}
