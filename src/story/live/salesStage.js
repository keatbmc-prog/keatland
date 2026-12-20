import { SCENE_IDS } from './sceneProgress.js';
import { CurvePath, LineCurve3, MathUtils } from 'three';
import { directHand } from '../../characters/rig.js';
import { FLOOR, S } from '../layout.js';
import { V } from '../kit.js';
import { buildLiveDialogue } from './dialogue.js';
import { SceneDirector } from './director.js';
import { salesBeats } from './salesScene.js';
import { buildSalesProps } from './salesProps.js';
import cues from './salesDialogue.json';

const mark = (x, z) => V(x, FLOOR, z);
const deskMark = mark(50.75, -91.11);
const mossDesk = mark(50.70, -90.19);
const keatenDesk = mark(51.76, -90.83);
const daleDesk = mark(49.73, -91.44);
const freedomMoss = mark(90.8, -90.5);
const freedomDale = mark(89.72, -90.22);
const worksMoss = mark(84.63, -89.72);
const worksDale = mark(83.39, -89.82);
const worksKeaten = mark(84, -89.15);
const smooth = t => MathUtils.smoothstep(t, 0, 1);
const near = (a, b, radius) => Math.abs(a.y - FLOOR) < 3 && Math.hypot(a.x - b.x, a.z - b.z) < radius;

const paMark = (context, back) => {
  const local = context.camera.position.clone().sub(S);
  return back.speakerPos.reduce((a, b) => a.distanceToSquared(local) < b.distanceToSquared(local) ? a : b);
};

export function buildSalesStage({ back, dale, moss, keaten, sound, captionSurface, unlocked, collision }) {
  const d = dale.fig;
  const actors = { Moss: moss, Keaten: keaten, Dale: d };
  const cast = Object.values(actors);
  const focus = new Map(), walks = new Map();
  const grips = [];
  const media = Object.values(cues);
  const speech = buildLiveDialogue({
    sound, cues, actors, surface: captionSurface,
    sourceFor: (_, context) => paMark(context, back).clone().add(S),
  });
  let props, active = false, holder, penOffset, carryingPage, hiddenKeaten, camera, runningRoute;
  let deskCollision;
  function keepFurnitureSolid() {
    deskCollision ??= [-.48, 0, .48].map(x =>
      collision.addObstacle({ x: S.x + deskMark.x + x, z: S.z + deskMark.z, r: .31, bottom: S.y + FLOOR, top: S.y + FLOOR + .79, off: true }));
    for (const solid of deskCollision) solid.off = !props.desk.visible || !active || props.desk.rotation.x !== 0;
  }
  const world = (obj, point = V(0, 0, 0)) => obj.localToWorld(point).sub(S);
  const handPoint = (who, index = 1) => world(who.rig.limbs[index].hand);
  const body = (who, x, y, z) => world(who.group, V(x, y, z));
  const pocket = who => body(who, -.23, 1.06, .14);
  function pointAt(who, target) { focus.set(who, target); }
  function turn(who, target, dt) {
    const position = who.group.position;
    const delta = Math.atan2(target.x - position.x, target.z - position.z) - who.group.rotation.y;
    who.group.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * Math.min(1, 10 * dt);
  }
  function place(who, pos, target, pose = 'stand') {
    who.group.position.copy(pos);
    who.pose = pose;
    who.group.visible = true;
    turn(who, target, 1);
    pointAt(who, target.clone().add(V(0, 1.52, 0)));
  }
  function move(who, points, { speed = 1.7, delay = 0, chase = false } = {}) {
    const route = new CurvePath();
    let start = who.group.position.clone();
    for (const point of points) {
      route.add(new LineCurve3(start, point));
      start = point;
    }
    walks.set(who, { route, length: route.getLength(), speed, distance: -delay * speed, chase });
  }
  function advanceWalk(dt, player) {
    for (const [who, travel] of walks) {
      travel.distance += dt * travel.speed;
      if (travel.distance < 0) continue;
      const { route, length, speed, chase } = travel;
      const u = Math.min(1, travel.distance / length);
      const point = route.getPoint(u);
      const ahead = route.getPoint(Math.min(1, u + .012));
      if (point.distanceToSquared(ahead) > .00001) turn(who, who.group.position.clone().add(ahead.clone().sub(point)), dt);
      who.group.position.copy(point);
      if (u < 1 && Math.abs(player.y - point.y) < 1.75 && Math.hypot(point.x - player.x, point.z - player.z) < .4) {
        who.group.position.z += point.z < player.z ? -.16 : .16;
        who.group.position.z = MathUtils.clamp(who.group.position.z, -91.65, -89.34);
      }
      who.pose = u === 1 ? 'stand' : chase && who === d ? 'powerwalk' : 'walk';
      who.speed = speed;
      if (u === 1) walks.delete(who);
    }
  }

  function restore(checkpoint) {
    if (!active) return;
    speech.clear();
    walks.clear(); focus.clear(); grips.length = 0;
    carryingPage = hiddenKeaten = false;
    penOffset = null; holder = null; runningRoute = null;
    const ready = checkpoint !== 'desk';
    const beyond = checkpoint === 'freedomland' || checkpoint === 'complete';
    props.reset({ furniture: ready, pulled: ready, written: ['sale', 'pursuit', 'freedomland', 'complete'].includes(checkpoint), broken: beyond });
    if (beyond) {
      const end = checkpoint === 'complete';
      place(moss, end ? worksMoss : freedomMoss, end ? back.worksDoor : back.freedomDoor);
      place(d, end ? worksDale : freedomDale, moss.group.position);
      place(keaten, worksKeaten, mark(84, -87.9));
      hiddenKeaten = true;
      carryingPage = !end;
      props.money.visible = props.gum.visible = !end;
    } else {
      place(moss, ready ? mossDesk : mark(49.32, -90.15), deskMark, ready && checkpoint !== 'pursuit' ? 'sit' : 'stand');
      place(keaten, keatenDesk, ready ? mossDesk : moss.group.position);
      place(d, ready ? daleDesk : mark(53, -90.1), deskMark);
      if (checkpoint === 'demo' || checkpoint === 'sale') {
        holder = checkpoint === 'sale' ? moss : null;
        props.pen.visible = !!holder;
      }
      if (checkpoint === 'sale' || checkpoint === 'pursuit') props.money.visible = true;
      if (checkpoint === 'pursuit') props.gum.visible = true;
    }
    keaten.group.visible = !hiddenKeaten;
    keepFurnitureSolid();
  }

  function animate(duration, update, done = () => {}) {
    return { duration, update(_, t) { update(smooth(t / duration), t); },
      finish(interrupted) { if (!interrupted) done(); } };
  }
  function grip(who, target, amount = 1, side = 1) { grips.push({ who, target, amount, side }); }
  const gesture = (who, target, duration = .85, side = 1) =>
    animate(duration, (_, t) => grip(who, target(), Math.sin(Math.PI * t / duration), side));
  const lookAtDesk = () => cast.forEach(who => pointAt(who, deskMark.clone().add(V(0, .83, 0))));
  const penFocus = () => cast.forEach(who => pointAt(who, () => props.pen.position));
  const give = (to, from = holder, duration = .58) => {
    const start = props.pen.position.clone();
    const target = () => body(to, -.21, to.pose === 'sit' ? 1.01 : 1.24, .30);
    return animate(duration, u => {
      holder = null;
      const meeting = start.clone().lerp(target(), .55);
      penOffset = start.clone().lerp(meeting, u);
      grip(from, penOffset);
      grip(to, meeting, u);
    }, () => { holder = to; penOffset = null; });
  };
  const showPen = (y, duration = .75) => gesture(keaten, () => body(keaten, -.22, y, .45), duration);
  const click = who => animate(.52, (_, t) => {
    const hand = body(who, -.22, who.pose === 'sit' ? 1.04 : 1.24, .42);
    grip(who, hand);
    grip(who, hand.clone().add(V(.016, .093 - .047 * Math.sin(t * Math.PI / .52), .013)), .78, 0);
  });
  const reachClipboard = who => world(props.clipboard, V(who === d ? -.07 : .08, .11, .10));
  const startChase = () => {
    focus.clear();
    runningRoute = [
      [keaten, [mark(52.1, -89.8), mark(64, -89.8), mark(83.8, -90.22), worksKeaten], 3.98, 0],
      [moss, [mark(51.9, -90.03), mark(64, -90.51), mark(82.6, -90.65), freedomMoss], 3.28, .38],
      [d, [mark(51.7, -90.48), mark(64, -90.84), mark(83, -90.8), freedomDale], 3.34, .55],
    ];
    for (const [who, points, speed, delay] of runningRoute) move(who, points, { speed, delay, chase: true });
  };
  function waitForWalks() {
    return { duration: Math.max(0, ...[...walks.values()].map(w => (w.length - w.distance) / w.speed)) + .18 };
  }
  function worksDoor(opening) {
    for (const { hinge, s } of back.worksLeaves) hinge.rotation.y = -s * opening;
  }

  const blocking = {
    notice() { pointAt(moss, keaten); },
    unpack() {
      const { desk } = props;
      return animate(2.9, (_, t) => {
        const start = pocket(keaten);
        desk.visible = t > .24;
        const lift = MathUtils.smoothstep(t, .24, 1.15);
        const flip = MathUtils.smoothstep(t, .99, 2.03);
        const down = MathUtils.smoothstep(t, 1.9, 2.9);
        const high = deskMark.clone().add(V(.42, 1.37, .10));
        desk.position.copy(start).lerp(high, lift).lerp(deskMark, down);
        desk.rotation.x = Math.PI * (1 - flip);
        desk.scale.setScalar(.055 + .945 * lift);
        grip(keaten, world(desk, V(.52, .70, .13)), .92);
        grip(keaten, world(desk, V(-.4, .70, .15)), lift * .9, 0);
        pointAt(moss, () => desk.position);
        pointAt(keaten, () => desk.position);
      }, () => { keepFurnitureSolid(); sound.hallRattle(deskMark.clone().add(S)); });
    },
    chair() {
      return animate(1.15, u => {
        props.chair.position.z = -.01 + .84 * u;
        props.chair.scale.y = .95 + .05 * u;
        grip(keaten, world(props.chair, V(.19, .75, -.2)));
      });
    },
    'desk-look': lookAtDesk,
    invite() { pointAt(keaten, moss); return gesture(keaten, () => world(props.chair, V(.13, .73, -.14))); },
    bewildered() { pointAt(moss, keaten); return gesture(moss, () => world(props.desk, V(-.56, .84, .25))); },
    beckon() { pointAt(keaten, d); pointAt(d, keaten); return gesture(keaten, () => body(keaten, -.22, 1.67, .5)); },
    approach() { move(d, [mark(52.5, -89.68), mark(49.7, -89.64), daleDesk], { speed: 2.75 }); },
    sit() {
      move(moss, [mark(50.55, -89.94), mossDesk], { speed: 1.2 });
      return { finish(interrupted) { if (!interrupted) place(moss, mossDesk, deskMark, 'sit'); } };
    },
    brochure() {
      const start = pocket(keaten);
      const target = V(.29, .789, .12);
      return animate(1.25, (_, t) => {
        props.brochure.visible = t < .81;
        props.brochureBack.visible = t >= .81;
        props.desk.updateWorldMatrix(true, false);
        const p = props.desk.worldToLocal(start.clone().add(S)).lerp(target, MathUtils.smoothstep(t, 0, .67));
        props.brochure.position.copy(p);
        grip(keaten, world(props.brochure), MathUtils.smoothstep(1 - t, 0, .25));
        pointAt(moss, () => world(props.brochureBack));
      });
    },
    tie() { pointAt(keaten, moss); return gesture(keaten, () => body(moss, 0, moss.pose === 'sit' ? 1.48 : 1.72, .19), .78); },
    listen() { pointAt(moss, mark(51, -90.5).add(V(0, 2.7, 0))); },
    pa() { sound.paCrackle(paMark({ camera }, back).clone().add(S)); },
    grip() { return gesture(moss, () => world(props.desk, V(.24, .79, .37))); },
    lamp() {
      pointAt(d, () => world(props.lamp));
      return animate(1.38, (u, t) => {
        props.bulb.position.y = .29 - u * .077;
        props.bulb.rotation.y = u * 9;
        grip(d, world(props.bulb, V(Math.sin(t * 8) * .025, 0, .024)), .9);
      });
    },
    amused() { pointAt(keaten, () => world(props.brochureBack)); },
    'produce-pen'() {
      holder = keaten;
      props.pen.visible = true;
      penFocus();
      return animate(.8, u => grip(keaten, pocket(keaten).lerp(body(keaten, -.23, 1.57, .45), u)));
    },
    inspect: penFocus,
    lean() { penFocus(); d.pose = 'reach'; return { finish() { d.pose = 'stand'; } }; },
    'raise-pen'() { return showPen(1.83); },
    'pass-moss'() { return give(moss); },
    reach() { return gesture(d, () => props.pen.position.clone()); },
    'keep-away'() { return gesture(moss, () => body(moss, -.36, 1.31, -.08)); },
    clipboard() {
      props.clipboard.visible = true;
      return animate(.65, u => {
        props.clipboard.position.x = .66 - u * .47;
        grip(keaten, world(props.clipboard, V(.14, .045, 0)));
      });
    },
    prompt() { pointAt(keaten, d); return gesture(keaten, () => body(keaten, .19, 1.50, .52), .95, 0); },
    pitch() { pointAt(moss, d); pointAt(d, moss); },
    click() { return click(moss); },
    'write-prophecy'() {
      lookAtDesk();
      return animate(1.35, (u, t) => {
        const sweep = V(-.105 + u * .205, .106, -.098 + Math.floor(u * 2.99) * .084);
        const target = world(props.clipboard, sweep);
        grip(moss, target);
        props.pen.rotation.z = -.28;
        if (t > 1.09) props.prophecy.visible = true;
      });
    },
    shock() {
      d.pose = 'shrug';
      return { duration: .65, finish() { d.pose = 'stand'; } };
    },
    cash() { props.money.visible = true; return gesture(d, () => body(d, .20, 1.40, .39), .88, 0); },
    shush() { pointAt(keaten, moss); return gesture(keaten, () => body(keaten, -.09, 1.78, .21)); },
    'take-pen'() { return give(keaten); },
    'pass-dale'() { return give(d); },
    'fail-write'() {
      return animate(.66, (_, t) => {
        grip(d, reachClipboard(d).add(V(Math.sin(t * 17) * .035, Math.max(0, .10 - t) * .22, 0)));
      });
    },
    'throw-pen'() {
      const start = props.pen.position.clone();
      const end = body(keaten, -.21, 1.44, .34);
      return animate(.64, u => {
        holder = null;
        penOffset = start.clone().lerp(end, u).add(V(0, Math.sin(Math.PI * u) * .38, 0));
        grip(d, start.clone().lerp(end, u * .34), 1 - u);
        grip(keaten, end, u);
      }, () => { holder = keaten; penOffset = null; });
    },
    gum() {
      props.gum.visible = true;
      return animate(1.25, (_, t) => {
        const amount = Math.sin(Math.PI * Math.min(1, t / 1.25) * .9);
        grip(d, body(d, -.31, 1.44, .46), amount);
        grip(d, body(d, .30, 1.30, .35), amount, 0);
      });
    },
    'see-gum'() { pointAt(moss, () => props.money.position); pointAt(keaten, () => props.gum.position); },
    pocket() {
      return animate(.85, u => grip(keaten, props.pen.position.clone().lerp(pocket(keaten), u)),
        () => { holder = null; props.pen.visible = false; });
    },
    lunge() {
      pointAt(d, keaten);
      move(d, [mark(50.05, -91.59)], { speed: 2 });
      return gesture(d, () => body(keaten, -.23, 1.16, .17), 1.1);
    },
    stand() { moss.pose = 'stand'; pointAt(moss, keaten); },
    'back-up'() { move(keaten, [mark(52.02, -90.65)], { speed: 1.35 }); },
    point() { return gesture(d, () => pocket(keaten)); },
    overturn() {
      const pageStart = world(props.prophecy);
      return animate(1.15, (_, t) => {
        const tip = MathUtils.smoothstep(t, .18, .88);
        props.desk.position.y = FLOOR + .81 * tip;
        props.desk.rotation.x = -1.38 * tip;
        keepFurnitureSolid();
        props.chair.position.z = .83 + .13 * tip;
        grip(keaten, world(props.desk, V(.72, .74, .21)), 1 - tip);
        if (t > .37) {
          props.prophecy.visible = false;
          props.loosePage.visible = true;
          const catchAt = body(moss, -.31, 1.25, .34);
          const flying = MathUtils.smoothstep(t, .37, .99);
          props.loosePage.position.copy(pageStart).lerp(catchAt, flying);
          props.loosePage.rotation.x = -1.57 + flying * 2.1;
          grip(moss, catchAt, flying);
        }
        if (t > .57) {
          const jump = MathUtils.smoothstep(t, .57, 1.15);
          moss.group.position.z = -90.19 + jump * .28;
          moss.group.position.y = FLOOR + Math.sin(jump * Math.PI) * .36;
        }
      }, () => { carryingPage = true; });
    },
    chase() { sound.chairCrash(deskMark.clone().add(S)); startChase(); },
    'look-back'() { pointAt(moss, d); },
    arrival: waitForWalks,
    bump() {
      hiddenKeaten = true;
      pointAt(d, moss);
      pointAt(moss, back.freedomDoor);
      const p = d.group.position.clone();
      return animate(.7, (_, t) => {
        d.group.position.copy(p).add(V(Math.sin(t / .7 * Math.PI) * .41, 0, 0));
      });
    },
    handle() {
      const handle = back.freedomDoor.clone().add(V(.51, 1, -.32));
      sound.hallRattle(handle.clone().add(S));
      return gesture(moss, () => handle);
    },
    unfold() {
      carryingPage = true;
      return gesture(moss, () => body(moss, -.22, 1.35, .55), .7);
    },
    'call-back'() { pointAt(moss, d); pointAt(d, moss); },
    'works-crash'() {
      pointAt(moss, back.worksDoor); pointAt(d, back.worksDoor);
      sound.chairCrash(back.worksDoor.clone().add(S));
      return animate(.8, (_, t) => worksDoor(Math.sin(t * 22) * (1 - t / .8) * .21));
    },
    'toward-works'() {
      move(moss, [mark(86.5, -90.65), worksMoss], { speed: 2.4 });
      move(d, [mark(86.1, -90.2), worksDale], { speed: 2.1, delay: .28 });
    },
    threshold: waitForWalks,
    shield() {
      worksDoor(.62);
      return animate(1.4, u => grip(d, body(d, -.10, 1.78, .22), Math.sin(u * Math.PI)),
        () => { worksDoor(0); carryingPage = false; });
    },
  };

  const director = new SceneDirector({
    id: SCENE_IDS.sales,
    beats: salesBeats, restore,
    eligible: ({ player, reading }) => unlocked() && !reading &&
      near(player, checkpointMark(), director.checkpoint === 'freedomland' ? 20 : 16),
    actions: { blocking: ({ name }) => blocking[name](), dialogue: speech.dialogue },
  });
  const checkpointMark = () => director.checkpoint === 'freedomland' ? freedomMoss : deskMark;

  function hint(player) {
    if (!unlocked() || director.running || !near(player, checkpointMark(), 5)) return '';
    const action = director.complete ? 'replay' : director.checkpoint === 'desk' ? 'watch' : 'resume';
    return action + ' Sales Rep 101';
  }
  function start(label, context) {
    if (label !== hint(context.player)) return false;
    props ??= buildSalesProps(back.group, deskMark);
    camera = context.camera;
    active = true;
    props.group.visible = true;
    return director.start(context, { replay: director.complete });
  }
  function leave() {
    director.suspend();
    if (!active) return;
    active = false;
    worksDoor(0);
    props.group.visible = false;
    keepFurnitureSolid();
    speech.clear();
    for (const who of cast) who.group.visible = true;
  }
  function update(dt, context) {
    const { player, camera: view, reading, entered } = context;
    camera = view;
    if (unlocked() && (active || near(player, checkpointMark(), 16))) sound.prepareDialogue(media);
    if (!active && director.complete && entered && unlocked() && near(player, back.worksDoor, 8)) {
      props ??= buildSalesProps(back.group, deskMark);
      active = true;
      props.group.visible = true;
      restore('complete');
    }
    if (!active) return;
    grips.length = 0;
    director.update(dt, context);
    advanceWalk(dt, player);
    if (runningRoute && !walks.has(keaten)) hiddenKeaten = true;
    if (runningRoute && !walks.size) runningRoute = null;
    keaten.group.visible = !hiddenKeaten;
    d.group.visible = true;
    dale.p.copy(d.group.position);
    dale.yaw = d.group.rotation.y;
    dale._place();
    for (const who of cast) {
      const f = focus.get(who);
      const target = typeof f === 'function' ? f() : f?.head ? world(f.head) : f;
      who.lookAt = target?.clone().add(S);
      if (target && who.pose !== 'sit' && !walks.has(who)) turn(who, target, dt);
      who.update(dt, view.position);
    }
    for (const { who, target, amount, side } of grips) directHand(who.rig, side, target.clone().add(S), amount);
    if (holder) {
      props.pen.position.copy(handPoint(holder)).add(V(0, .054, 0));
    } else if (penOffset) {
      props.pen.position.copy(penOffset);
    }
    if (carryingPage) {
      props.loosePage.visible = true;
      props.loosePage.position.copy(handPoint(moss)).add(V(0, .095, 0));
      props.loosePage.rotation.x = -.25;
    }
    if (props.money.visible) props.money.position.copy(handPoint(d, 0)).add(V(0, .031, 0));
    if (props.gum.visible) props.gum.position.copy(handPoint(d)).add(V(0, .036, 0));
    speech.present(view, { hidden: reading, distance: 22 });
  }
  return { director, anchor: checkpointMark, start, leave, update, hint, get active() { return active; } };
}
