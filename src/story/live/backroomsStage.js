import { SCENE_IDS } from './sceneProgress.js';
import { CurvePath, LineCurve3, MathUtils } from 'three';
import { directHand } from '../../characters/rig.js';
import { V } from '../kit.js';
import { S, SL, FLOOR } from '../layout.js';
import { signTexture } from '../paint.js';
import { buildLiveDialogue } from './dialogue.js';
import { SceneDirector } from './director.js';
import { buildSalesStage } from './salesStage.js';
import { backroomsBeats } from './backroomsScene.js';
import cues from './backroomsDialogue.json';

const mark = (x, z, y = FLOOR) => V(x, y, z);
const entrance = mark(9.5, -37);
const tileStop = mark(12.1, -55.25);
const dogleg = [mark(9.5, -47.75), mark(12.5, -48.65)];
const branch = mark(13.6, SL.branchZ, FLOOR + 1.55);
const meeting = mark(12.5, -63.3);
const offstage = mark(8.9, -69.4);
const daleMeeting = mark(12.5, -65.8);
const mossFinish = mark(64.35, -90.35);
const keatenFinish = mossFinish.clone().add(V(1.45, 0, -.60));
const keatenLead = mossFinish.distanceTo(keatenFinish);
const mossWait = mossFinish.clone().add(V(-SL.loop.back, 0, 0));
const keatenWait = keatenFinish.clone().add(V(-SL.loop.back, 0, 0));
const chaseWay = [
  meeting, mark(12.5, -69.5), mark(10.4, -69.5), mark(8, -69.5),
  mark(8.1, -70.85), mark(10.4, -70.35), mark(12.5, -69.5),
  mark(12.5, -80), mark(12.5, -85), mark(23.25, -90.35),
  mark(34, -90.35), mark(49, -90.35), mossFinish, keatenFinish,
];
const loopEdge = SL.loop.seam + .73;
const speed = 3.45;

function path(from, marks) {
  const curve = new CurvePath();
  let last = from.clone();
  for (const point of marks) {
    curve.add(new LineCurve3(last, point.clone()));
    last = point;
  }
  return curve;
}
function turn(actor, target, dt) {
  const p = actor.group.position;
  const turn = Math.atan2(target.x - p.x, target.z - p.z) - actor.group.rotation.y;
  actor.group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, 8 * dt);
}
function aim(actor, target) {
  const point = typeof target === 'function' ? target() : target;
  actor.lookAt = point?.head ? point.head.getWorldPosition(V()) : point?.clone().add(S);
}

export function buildBackroomsStage({ back, dale, moss, keaten, sound, wind, unlocked, captionSurface, collision }) {
  const actor = { Moss: moss, Keaten: keaten, Dale: dale.fig };
  const guides = new Map();
  const chasePath = path(chaseWay[0], chaseWay.slice(1));
  const routeLength = chasePath.getLength();
  const mossDistance = routeLength - keatenLead;
  const daleEntryDistance = meeting.distanceTo(daleMeeting);
  const targetByActor = new Map();
  const hands = [];
  const oldBadge = dale.badge.material.map;
  const oldCig = { position: dale.cig.position.clone(), rotation: dale.cig.rotation.clone() };
  let mossBadge;
  const speech = buildLiveDialogue({
    sound, cues, surface: captionSurface,
    actorFor: cue => cue.speaker === 'Dale and Keaten' ? [actor.Dale, keaten] : [actor[cue.speaker]],
    sourceFor: (_, context) => nearestPA(context.camera),
  });
  const media = Object.values(cues).flatMap(cue => [cue, ...(cue.additionalVoices ?? [])]);
  const audioFiles = [...new Set(media.map(cue => cue.media?.file).filter(Boolean))];
  const idle = (who, p, yaw = Math.PI) => {
    who.group.position.copy(p);
    who.group.rotation.y = yaw;
    who.pose = 'stand';
    who.talkT = 0;
  };

  let active = false, prepared = false, air = null, entryWait = 0;
  let chasing = false, overshooting = false, distance = 0;
  let daleSight = false;
  const wheelGrip = V();
  function nearestPA(camera) {
    const local = camera.position.clone().sub(S);
    return back.speakerPos.reduce((a, b) => a.distanceToSquared(local) <= b.distanceToSquared(local) ? a : b).clone().add(S);
  }
  const look = (who, toward) => targetByActor.set(who, toward);
  const physicsMark = () => dale.fig.group.position;
  function parkRunners() {
    moss.group.position.copy(mossWait);
    keaten.group.position.copy(keatenWait);
    moss.pose = keaten.pose = 'stand';
    look(moss, keaten);
    look(keaten, moss);
  }

  function restore(checkpoint) {
    if (!active) return;
    speech.clear();
    guides.clear(); hands.length = 0;
    targetByActor.clear();
    back.setTile(checkpoint === 'middle-rooms' ? 'up' : 'down');
    back.setIntrusion(checkpoint === 'middle-rooms' || checkpoint === 'building-c' ? 0 : 1);
    back.keaten.group.visible = false;
    mossBadge ??= signTexture(['MOSS', 'KEATLAND HR'], {
      w: 256, h: 360, bg: '#f2efe6', fg: '#222', font: 'Oswald', border: 7,
    });
    dale.badge.material.map = mossBadge;
    dale.cig.position.set(.071, .071, .157);
    dale.cig.rotation.set(0, -.27, -.28);
    chasing = overshooting = false;
    distance = 0;
    air = null; daleSight = false;
    if (checkpoint === 'middle-rooms') {
      idle(keaten, entrance); idle(moss, mark(9.45, -35.25));
      idle(actor.Dale, offstage, Math.PI / 2);
    } else if (checkpoint === 'building-c') {
      idle(keaten, tileStop.clone().add(V(.6, 0, -.8)));
      idle(moss, tileStop);
      idle(actor.Dale, offstage, Math.PI / 2);
    } else if (checkpoint === 'pursuit') {
      idle(keaten, meeting.clone().add(V(-.32, 0, -1.1)));
      idle(moss, meeting);
      idle(actor.Dale, daleMeeting, 0);
      daleSight = true;
    } else {
      parkRunners();
      idle(actor.Dale, keatenWait.clone().add(V(2.1, 0, 0)), -Math.PI / 2);
      look(actor.Dale, moss);
      daleSight = true;
    }
  }

  function move(who, marks, duration, delay = 0) {
    const guide = path(who.group.position, marks);
    guides.set(who, { curve: guide, duration, delay, elapsed: 0 });
  }
  function updateWalks(dt, player) {
    for (const [who, motion] of guides) {
      motion.elapsed += dt;
      if (motion.elapsed < motion.delay) continue;
      const u = Math.min(1, (motion.elapsed - motion.delay) / motion.duration);
      poseOnRoute(who, motion.curve, u, motion.curve.getLength() / motion.duration, dt, player);
      if (u === 1) { who.pose = 'stand'; guides.delete(who); }
    }
  }
  function poseOnRoute(who, curve, u, pace, dt, player, pursuit = false) {
    const point = curve.getPoint(u);
    const ahead = curve.getPoint(Math.min(1, u + .012));
    if (pursuit) {
      if (point.x >= loopEdge) point.x -= SL.loop.back;
      if (ahead.x >= loopEdge) ahead.x -= SL.loop.back;
    }
    const heading = ahead.clone().sub(point);
    if (heading.lengthSq() > .0001 && heading.lengthSq() < 16) {
      turn(who, who.group.position.clone().add(heading), dt);
      if (Math.abs(player.y - point.y) < 1 && player.distanceToSquared(point) < .3) {
        heading.normalize();
        const side = (point.x - player.x) * heading.z - (point.z - player.z) * heading.x;
        point.x += heading.z * (side < 0 ? -.27 : .27);
        point.z -= heading.x * (side < 0 ? -.27 : .27);
      }
    }
    who.group.position.copy(point);
    who.pose = who === actor.Dale && pursuit ? 'powerwalk' : 'walk';
    who.speed = pace;
  }
  function followChase(dt, player) {
    if (!chasing && !overshooting) return;
    if (!overshooting) {
      if (distance >= mossDistance) return;
      distance = Math.min(mossDistance, distance + dt * speed);
      poseOnRoute(keaten, chasePath, (distance + keatenLead) / routeLength, speed, dt, player, true);
      poseOnRoute(moss, chasePath, distance / routeLength, speed, dt, player, true);
      const daleDistance = distance - (4.2 - 2.65 * distance / mossDistance);
      if (daleDistance > daleEntryDistance) {
        poseOnRoute(actor.Dale, chasePath, daleDistance / routeLength, speed + .12, dt, player, true);
      }
      if (distance >= mossDistance) {
        parkRunners();
        actor.Dale.pose = 'stand';
      }
    } else {
      actor.Dale.pose = 'powerwalk';
      actor.Dale.speed = 2.45;
      actor.Dale.group.rotation.y = Math.PI / 2;
      actor.Dale.group.position.x += dt * 2.45;
      if (actor.Dale.group.position.x >= loopEdge) actor.Dale.group.position.x -= SL.loop.back;
    }
  }
  function gesture(who, toward, duration = 1, weight = .86) {
    return { update(_, elapsed) {
      hands.push({ who, toward, weight: weight * Math.sin(Math.PI * MathUtils.smoothstep(elapsed, 0, duration)) });
    } };
  }

  const blocking = {
    listen() { look(moss, branch); look(keaten, branch); },
    'keaten-stops'() { look(keaten, moss); },
    dogleg() {
      look(moss, back.tileMark); look(keaten, tileStop);
      move(keaten, [...dogleg, tileStop.clone().add(V(.66, 0, -.65))], 7.9);
      move(moss, [...dogleg, tileStop], 8.25, .2);
    },
    'study-hall'() { look(keaten, branch); },
    'moss-stops'() { look(moss, keaten); },
    'moss-objects'() { look(moss, keaten); },
    'look-at-moss'() { look(keaten, moss); },
    'point-wall'() {
      const wall = mark(11.1, -55.9, FLOOR + 1.3);
      look(moss, wall);
      return gesture(moss, wall, 1.4);
    },
    'fall-tile'() { back.setTile('falling'); blocking['look-up'](); },
    'look-up'() { look(moss, back.tileMark); look(keaten, back.tileMark); },
    'approach-branches'() {
      look(moss, branch); look(keaten, branch);
      move(keaten, [mark(12.8, -61.75)], 3.9);
      move(moss, [mark(12.1, -61)], 4.1, .18);
    },
    'branch-movement'() {
      look(moss, back.tileMark); look(keaten, moss);
      return { update(_, t) { back.setIntrusion(MathUtils.smoothstep(t, .1, 1.12)); },
        finish(interrupted) { if (!interrupted) back.setIntrusion(1); } };
    },
    'see-branches'() { look(moss, branch); look(keaten, branch); return gesture(moss, branch); },
    suspense() {
      look(moss, offstage); look(keaten, offstage);
      sound.hallRattle(offstage.clone().add(S));
    },
    'near-voice'() { look(moss, actor.Dale); look(keaten, actor.Dale); },
    'back-away'() {
      const m = moss.group.position.clone(); m.z += .43;
      move(moss, [m], .7); look(moss, actor.Dale);
    },
    'dale-emerges'() {
      daleSight = true;
      move(actor.Dale, [mark(11.2, -69.5), mark(12.5, -69.45), daleMeeting], 5.1);
      look(actor.Dale, moss);
      blocking['back-away']();
      blocking['near-voice']();
    },
    'meet-dale'() {
      move(moss, [meeting], 2.1);
      move(keaten, [meeting.clone().add(V(.55, 0, .5))], 2);
      look(moss, actor.Dale); look(keaten, actor.Dale); look(actor.Dale, moss);
    },
    badge() {
      const badge = () => dale.badge.getWorldPosition(V()).sub(S);
      look(moss, badge);
      return gesture(moss, badge, 1.1);
    },
    shrug() { actor.Dale.pose = 'shrug'; return { finish() { actor.Dale.pose = 'stand'; } }; },
    projects() {
      const position = branch.clone().add(V(.6, .7, -1));
      look(keaten, position); look(actor.Dale, position);
      wind(position);
      air = { text: 'prooooojects…', at: position.add(S) };
      return { finish() { air = null; } };
    },
    'study-us'() { look(actor.Dale, moss); look(keaten, actor.Dale); },
    brighten() { actor.Dale.pose = 'reach'; return { finish() { actor.Dale.pose = 'stand'; } }; },
    'grab-keaten'() { look(moss, keaten); return gesture(moss, () => keaten.group.position.clone().add(V(0, 1.17, 0)), .95); },
    'start-chase'() {
      guides.clear(); targetByActor.clear();
      chasing = true; distance = 0;
      look(actor.Dale, moss);
    },
    'look-back'() { look(moss, actor.Dale); },
    shove() { look(moss, keaten); return gesture(moss, () => keaten.group.position.clone().add(V(0, 1.2, 0)), 1.1); },
    'dale-points'() {
      return gesture(actor.Dale, () => actor.Dale.group.position.clone().add(V(.6, 1.42, 0)), 1.3);
    },
    'at-door'() { return { duration: Math.max(0, (mossDistance - distance) / speed) }; },
    'pa-crackle'() { sound.paCrackle(nearestPA(lastCamera)); },
    'stop-chase'() {
      chasing = false;
      if (distance < mossDistance) parkRunners();
      look(keaten, nearestPA(lastCamera).sub(S));
      actor.Dale.pose = 'stand';
    },
    'dale-overshoots'() { overshooting = true; return { finish() { overshooting = false; actor.Dale.pose = 'stand'; look(actor.Dale, moss); } }; },
    end() { speech.clear(); },
  };
  let lastCamera;

  function eligible({ player, reading = false }) {
    return unlocked() && !reading && back.inBackrooms(player) &&
      player.distanceToSquared(anchor()) < 144;
  }
  const director = new SceneDirector({
    id: SCENE_IDS.backrooms,
    beats: backroomsBeats, restore, eligible: c => c.entry || eligible(c),
    actions: { dialogue: speech.dialogue, blocking: ({ name }) => blocking[name]() },
  });

  const sales = buildSalesStage({
    back, dale, moss, keaten, sound, captionSurface, collision,
    unlocked: () => unlocked() && director.hasCompleted && !director.running,
  });
  const anchor = () => director.checkpoint === 'building-c' ? tileStop
    : director.checkpoint === 'pursuit' ? meeting : entrance;
  const inEntryHall = player =>
    player.x >= SL.corridor[0] && player.x <= SL.corridor[1] &&
    player.z <= SL.rz0 + .8 && player.z > -46;
  const atCheckpoint = player => Math.abs(player.y - FLOOR) < 2.5 &&
    (anchor() === entrance ? inEntryHall(player) : player.distanceToSquared(anchor()) < 20);
  function hint(player) {
    const salesHint = sales.hint(player);
    if (salesHint || sales.director.running) return salesHint;
    if (!unlocked() || director.running || !atCheckpoint(player)) return '';
    return director.complete ? 'replay Backrooms' : director.checkpoint === 'middle-rooms' ? 'watch Backrooms' : 'resume Backrooms';
  }
  function guide(player) {
    if (director.complete && !sales.director.running && !sales.director.complete &&
      !atCheckpoint(player) && !sales.hint(player) && back.inBackrooms(player)) {
      return sales.director.checkpoint === 'freedomland' ? 'Resume Sales Rep 101 at the Freedomland door' :
        'Sales Rep 101 starts where Dale overshot in the corridor';
    }
    if (!unlocked() || director.running || atCheckpoint(player) || (active && director.complete)) return '';
    if (director.checkpoint === 'building-c') return 'Resume Backrooms at the fallen ceiling tile';
    if (director.checkpoint === 'pursuit') return 'Resume Backrooms by the branches near Accounting';
    return director.complete ? 'Replay Backrooms from the Reception corridor' : 'Backrooms starts at the Reception corridor';
  }
  function start(label, context) {
    if (label !== hint(context.player)) return false;
    if (label.endsWith('Sales Rep 101')) return sales.start(label, context);
    sales.leave();
    active = true;
    return director.start({ ...context, entry: true }, { replay: director.complete });
  }
  function leave() {
    const owned = active || sales.active;
    sales.leave();
    director.suspend();
    if (owned) {
      dale.group.visible = true;
      dale.badge.material.map = oldBadge;
      dale.cig.position.copy(oldCig.position);
      dale.cig.rotation.copy(oldCig.rotation);
      dale.reset();
      back.keaten.group.visible = true;
    }
    prepared = active = false;
    entryWait = 0;
    speech.clear();
  }

  function update(dt, context) {
    const { player, camera, reading, entered } = context;
    lastCamera = camera;
    if (!prepared) {
      prepared = true;
      const initial = director.checkpoint === 'middle-rooms';
      back.setTile(initial ? 'up' : 'down');
      back.setIntrusion(director.complete || director.checkpoint === 'pursuit' ? 1 : 0);
    }
    sales.update(dt, context);
    if (sales.active) return;
    if (unlocked() && (active || atCheckpoint(player) || player.distanceToSquared(anchor()) < 95)) sound.prepareDialogue(media);
    const entering = entered && !reading && unlocked() && !director.running &&
      !director.hasCompleted && director.checkpoint === 'middle-rooms' &&
      atCheckpoint(player) && player.z < SL.rz0 - .6;
    entryWait = entering ? entryWait + dt : 0;
    if (entered && !reading && unlocked() && !director.running) {
      if (director.complete && !active && player.distanceToSquared(mossWait) < 144) {
        active = true;
        restore('complete');
      } else if (entering && (entryWait >= 1.8 || audioFiles.every(file => sound.dialogueBuffers?.get(file)))) {
        start('watch Backrooms', context);
      }
    }
    if (!active) return;
    if (director.complete && player.distanceToSquared(moss.group.position) > 530) {
      leave();
      return;
    }
    hands.length = 0;
    director.update(dt, context);
    updateWalks(dt, player);
    followChase(dt, player);
    dale.group.visible = daleSight;
    back.keaten.group.visible = false;
    dale.p.copy(physicsMark());
    dale.yaw = dale.group.rotation.y;
    dale._place();
    for (const who of Object.values(actor)) {
      const focus = targetByActor.get(who);
      aim(who, focus);
      if (who.pose === 'stand' && focus?.head) turn(who, focus.group.position, dt);
      who.update(dt, camera.position);
    }
    if (actor.Dale.pose === 'powerwalk') {
      const yaw = actor.Dale.group.rotation.y;
      wheelGrip.set(-.32 * Math.cos(yaw) + .23 * Math.sin(yaw), .95,
        .32 * Math.sin(yaw) + .23 * Math.cos(yaw)).add(dale.p).add(S);
      directHand(actor.Dale.rig, 0, wheelGrip, .88);
    }
    for (const { who, toward, weight } of hands) {
      const target = typeof toward === 'function' ? toward() : toward;
      directHand(who.rig, 1, target.clone().add(S), weight);
    }
    speech.present(camera, { hidden: reading, air, distance: 20 });
  }

  return { director, salesDirector: sales.director, anchor, salesAnchor: sales.anchor, hint, guide, start, update, leave,
    get running() { return director.running || sales.director.running; },
    get ownsCast() { return active || sales.active; } };
}
