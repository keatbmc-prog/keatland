import { SCENE_IDS } from '../../story/live/sceneProgress.js';
import { MathUtils, Mesh, Group, CylinderGeometry, BoxGeometry, MeshStandardMaterial, SpotLight } from 'three';
import { directHand } from '../../characters/rig.js';
import { Figure } from '../../story/figures.js';
import { V } from '../../story/kit.js';
import { SceneDirector } from '../../story/live/director.js';
import { buildLiveDialogue } from '../../story/live/dialogue.js';
import { Actor, buildCast } from './cast.js';
import { WORKS, WL, spiralPoint } from './layout.js';
import { worksBeats } from './openingScene.js';
import cues from './openingDialogue.json';

const gantry = V(.8, WL.catwalkY, WL.bridgeZ - .23);
const mossEntry = V(3.35, 0, -18.4);
const daleEntry = V(7.05, 0, -18.1);
const mossLine = V(5.55, 0, 6.75);
const keatenLine = V(2.1, 0, 9.25);
const daleValve = WL.spots.daleValve;
const valveCenter = WL.norPipe.clone().add(V(0, 1.25, -.64));
const workerRail = V(7.1, WL.catwalkY, WL.bridgeZ + .55);
const intake = V(-WL.hx, 3.9, 0);
const lineLook = V(0, 1.52, WL.conveyor.z);
const near = (a, b, r) => Math.hypot(a.x - b.x, a.z - b.z) < r && Math.abs(a.y - b.y) < 11;
const ease = f => MathUtils.smoothstep(f, 0, 1);
const media = Object.values(cues);
const files = [...new Set(media.flatMap(cue => cue.media ? [cue.media.file] : []))];

function safetyGoggles(actor) {
  const frame = new MeshStandardMaterial({ color:0x282d32, metalness:.3, roughness:.64 });
  const lens = new MeshStandardMaterial({ color:0xe4b551, metalness:.39, roughness:.48 });
  const goggles = new Group();
  for (const x of [-.074,.074]) {
    const rim = new Mesh(new BoxGeometry(.131,.102,.043),frame);
    rim.position.x = x;
    goggles.add(rim);
    const glass = new Mesh(new BoxGeometry(.102,.075,.015),lens);
    glass.position.set(x,0,.025); goggles.add(glass);
  }
  goggles.position.set(0,.186,.179);
  actor.fig.head.add(goggles);
}

export function buildWorksOpening({ root, factory, audio, surface }) {
  const cast = buildCast(root, { openingOnly:true });
  const { keaten:k, dale:d, worker:w, hat, cane } = cast;
  const m = new Actor(new Figure('moss', { seed:44 }), root);
  const crew = [45,46].map(seed => new Actor(new Figure('worker', { seed }), root));
  for (const worker of [w,...crew]) safetyGoggles(worker);
  const shovel = new Group(), steel = new MeshStandardMaterial({ color:0x899b9d, metalness:.56, roughness:.4 });
  const haft = new Mesh(new CylinderGeometry(.019,.019,.91,7),new MeshStandardMaterial({color:0x785537}));
  const blade = new Mesh(new BoxGeometry(.29,.31,.036),steel);
  haft.position.y = -.35; blade.position.y = -.89; shovel.add(haft, blade);
  crew[0].fig.hold(shovel,'R',V(0,-.086,.02));

  const keyLight = new SpotLight(0xffdb9a,0,12,.24,.72,1.55);
  keyLight.name = 'Gantry reveal';
  keyLight.position.copy(gantry).add(V(2,4,-3.6));
  keyLight.target.position.copy(gantry).add(V(0,1.18,0));
  root.add(keyLight, keyLight.target);

  const actors = [k,m,d,w,...crew];
  const speech = buildLiveDialogue({ sound:audio, cues, surface, actors:{Keaten:k.fig,Moss:m.fig,Dale:d.fig,Worker:w.fig} });
  let grip = false, wheelAngle = 0, alarmAge = 0, armGesture, hands = [];
  let revealLight = 0;
  let descent, inspectionTime = 0, welcomeWait = null, focusHold, alarmRunning = false;
  const stage = (actor, p) => {
    actor.place(p);
    actor.onArrive = null;
    actor.rest = actor.fig.pose = 'stand';
    actor.fig.talkT = 0;
    actor.fig.talkLevel = undefined;
    actor.face = null;
    actor.fig.lookAt = null;
  };
  const focus = (actor, target) => {
    actor.face = target?.p ?? target;
    actor.fig.lookAt = target?.fig?.head.getWorldPosition(V()) ?? target?.p?.clone().add(WORKS) ??
      target?.clone().add(WORKS);
  };
  const body = (actor,x,y,z) => actor.fig.group.localToWorld(V(x,y,z));
  const hand = (actor, side, target, weight = 1) => hands.push({actor,side,target,weight});
  const gesture = (actor, target, seconds = 1, side = 1) => ({
    duration:seconds,
    update(_,t) { hand(actor,side,target(),Math.sin(Math.PI*Math.min(1,t/seconds))); },
  });
  const timed = (duration, update, finish) => ({
    duration, update(_,t) { update(Math.min(1, t/duration), t); },
    finish(interrupted) { if (!interrupted) finish?.(); },
  });
  const go = (actor, points, speed, onArrive) => {
    actor.face = null;
    actor.go(points,{speed,rest:'stand',onArrive});
  };
  function setValve(radians) {
    factory.wheel.rotation.z = wheelAngle = radians;
  }
  function setAlarm(on) {
    alarmRunning = on;
    factory.alarm = on ? 1 : 0;
    alarmAge = 0;
  }
  function restore(checkpoint) {
    speech.clear();
    hands.length = 0;
    armGesture = descent = focusHold = null;
    inspectionTime = 0;
    revealLight = keyLight.intensity = 0;
    const initial = checkpoint === 'gantry', done = checkpoint === 'complete';
    stage(k, initial ? gantry : done ? V(4.2,0,6.2) : keatenLine);
    stage(m, initial ? mossEntry : done ? V(3.5,0,7.02) : mossLine);
    stage(d, initial ? daleEntry : daleValve);
    stage(w, done ? workerRail : V(8.3,WL.catwalkY,WL.bridgeZ-.35));
    for (const [i, worker] of crew.entries()) {
      const target = factory.stationTargets[i];
      stage(worker,target.clone().setY(0).add(V(0,0,-.62)));
      worker.yaw = 0;
    }
    hat.visible = initial || done;
    cane.rotation.set(0,0,0);
    focus(k, initial ? mossEntry : done ? intake : lineLook);
    focus(m, initial ? V(2,1,-10) : done ? intake : d);
    focus(d, initial ? m : done ? intake : valveCenter);
    focus(w, done ? valveCenter : V(8.3,WL.catwalkY,WL.bridgeZ+1));
    grip = !initial;
    setValve(done ? 3.25 : checkpoint === 'bypass' ? Math.PI / 2 : 0);
    setAlarm(done);
    factory.setGauge(done ? .97 : checkpoint === 'bypass' ? .27 : .1);
    factory.intakeStrain = done ? 1 : 0;
    factory.cancelBatch();
  }

  function guideAlongStairs(dt) {
    if (!descent) return;
    const prev = descent.u;
    descent.u = Math.min(1, prev + dt / 12.4);
    const p = spiralPoint(descent.u), next = spiralPoint(Math.min(1, descent.u + .012));
    k.place(p, next.distanceToSquared(p) > .0001 ? Math.atan2(next.x-p.x,next.z-p.z) : k.yaw);
    k.fig.pose = 'walk';
    k.fig.speed = 1.5;
    if (Math.floor(prev * 31) !== Math.floor(descent.u * 31)) audio.tch(p.clone().add(WORKS), .22);
    if (descent.u === 1) {
      descent = null;
      go(k, [WL.stairFoot,V(-8.3,0,-5.25)], 1.85, () => focus(k,m));
    }
  }

  function turnValve(to, duration, pressure = null) {
    audio.squeak(valveCenter.clone().add(WORKS));
    const start = wheelAngle, gauge = factory.pressure;
    return timed(duration, u => {
      setValve(MathUtils.lerp(start,to,ease(u)));
      if (pressure !== null) factory.setGauge(MathUtils.lerp(gauge,pressure,ease(u)));
    });
  }

  const blocking = {
    reveal() {
      audio.gantryKnock(gantry.clone().add(V(0,.22,0)).add(WORKS));
      focus(m,k);
      return timed(3.9,(_,t) => {
        revealLight = 255 * ease((t-.18)/.9);
        if (t > .62) focus(d,k);
        if (t > .56 && t < 2.65) {
          const point = body(m,-.34,1.7,.49);
          point.y += .24;
          hand(m,1,point,Math.sin(Math.PI*(t-.56)/2.09)*.83);
        }
        if (t > 1.5) armGesture = 'welcome';
      });
    },
    welcome() {
      armGesture = 'welcome';
      return {};
    },
    'hold-welcome'() { armGesture = 'welcome'; },
    descend() {
      armGesture = null;
      revealLight = 0;
      go(k, [V(-8.8,WL.catwalkY,WL.bridgeZ),V(-11,WL.catwalkY,WL.bridgeZ),spiralPoint(0)], 2.95, () => {
        descent = { u:0 };
        k.fig.lookAt = null;
      });
      focus(m,k);
      go(m,[V(2.8,0,-14.3),V(1.15,0,-10.4),V(1.45,0,-6.1)],1.25, () => focus(m,k));
      go(d,[V(8.85,0,-14),V(9.3,0,-9.45)],1.75,() => {
        focus(d,factory.inspection);
        inspectionTime = 1.75;
      });
    },
    source() { focus(m,k); },
    question() { focus(m,k); return gesture(m,() => body(m,.43,1.48,.36),1.05,0); },
    floor() { return { duration:12.7 }; },
    tyrosine() {
      hat.visible = false;
      focus(k,m);
      return gesture(k,() => body(k,-.34,1.36,.47),.68);
    },
    'notice-dale'() {
      focus(m,d);
      go(m,[V(4,0,-4.15),V(3.4,0,-.7),V(3.5,0,4.2),mossLine],2.6, () => focus(m,d));
      return gesture(m,() => body(m,-.37,1.66,.47),1.0);
    },
    'grab-wheel'() { grip = true; focus(d,m); },
    'show-hand'() { focus(m,d); return gesture(m,() => body(m,-.39,1.35,.53)); },
    inspect() { focus(d,valveCenter); },
    protest() { focus(m,d); return gesture(m,() => body(m,-.5,1.55,.42),1.05); },
    manufacture() {
      go(k,[V(-5.3,0,-5.65),V(.5,0,-5.58),V(3.1,0,-2),V(3.3,0,5),keatenLine],2.87, () => focus(k,lineLook));
      focus(m,k);
      return { duration:9.6 };
    },
    products() { factory.showBatch(); focus(k,lineLook); focus(m,lineLook); focus(d,valveCenter); },
    agree() { focus(k,m); },
    'check-dale'() { focus(m,d); focus(k,lineLook); },
    'look-back'() { focus(d,m); },
    machine() { focus(k,lineLook); },
    'first-squeak'() { return turnValve(.12,.58,.13); },
    'quarter-turn'() { focus(k,d); return turnValve(Math.PI/2,1.1,.27); },
    caught() { focus(m,d); focus(d,m); },
    hesitate() {
      return timed(1.4, (_,t) => { if (t < .38 || t > .97) focus(d,valveCenter); else focus(d,m); });
    },
    'open-bypass'() { focus(d,valveCenter); return turnValve(3.25,1.3,.35); },
    alarms() {
      setAlarm(true);
      audio.clank(valveCenter.clone().add(WORKS));
      go(w,[workerRail],2.9,() => focus(w,valveCenter));
      focus(k,d); focus(m,d);
    },
    worker() {
      focus(m,w);
      return gesture(w,() => body(w,-.34,1.62,.63),1.2);
    },
    deny() { focus(d,m); focus(m,d); return gesture(d,() => body(d,.42,1.54,.31),1.0,0); },
    pressure() { focus(d,factory.gauge.position); },
    gauge() { focus(d,factory.gauge.position); },
    warn() { focus(m,d); return gesture(m,() => body(m,-.2,1.66,.46)); },
    'free-hand'() { focus(d,m); return gesture(d,() => body(d,.38,1.44,.37),1.4,0); },
    rumble() {
      factory.intakeStrain = 1;
      audio.mmmng(intake.clone().add(WORKS),4.1);
      go(k,[V(4.2,0,6.2)],2.25,() => focus(k,intake));
      go(m,[V(3.5,0,7.02)],2.25,() => focus(m,k));
      return timed(1.75, u => {
        if (u < .78) hand(k,0,body(k,.14,1.83,.08),Math.sin(u/.78*Math.PI));
        if (u > .46) hat.visible = true;
      });
    },
    confront() {
      focus(k,m); focus(m,k);
      return timed(2.8, u => {
        const weight = ease(u*5)*.86;
        hand(m,0,body(k,-.26,1.46,.01),weight);
        hand(m,1,body(k,.26,1.46,.01),weight);
      });
    },
    doors() {
      focus(k,intake); focus(m,intake); focus(d,intake);
      focusHold = intake;
      audio.krunk(intake.clone().add(WORKS));
    },
  };

  const director = new SceneDirector({
    id:SCENE_IDS.works, beats:worksBeats, restore,
    eligible:({reading}) => !reading,
    actions:{ dialogue:speech.dialogue, blocking:({name}) => blocking[name]() },
  });
  const anchor = () => director.checkpoint === 'line' ? V(3,0,8.3) :
    director.checkpoint === 'bypass' ? daleValve : WL.arrival;
  function hint(player) {
    if (director.running || !near(player,anchor(),director.complete ? 4 : 7.8)) return '';
    return (director.complete ? 'replay' : director.checkpoint === 'gantry' ? 'watch' : 'resume') + ' Catecholamine Works';
  }
  function enter({ autoWelcome = true } = {}) {
    audio.prepareDialogue(media);
    restore(director.checkpoint);
    welcomeWait = autoWelcome && !director.hasCompleted && director.checkpoint === 'gantry' ? 0 : null;
  }
  function leave() {
    welcomeWait = null;
    director.suspend();
    speech.clear();
  }
  function start(label, context) {
    if (!label || label !== hint(context.player)) return false;
    const started = director.start(context,{replay:director.complete});
    if (started) welcomeWait = null;
    return started;
  }

  function update(dt,t,context) {
    const { camera, player, busy, reading } = context;
    audio.prepareDialogue(media);
    if (!busy && !reading && welcomeWait !== null && !director.running && near(player,WL.arrival,8)) {
      welcomeWait += dt;
      if (welcomeWait > .45 && (files.every(file => audio.dialogueBuffers?.get(file)) || welcomeWait > 2.8)) {
        start(hint(player),context);
      }
    }
    hands = [];
    if (!busy) director.update(dt,context);
    keyLight.intensity = MathUtils.damp(keyLight.intensity,revealLight,4.5,dt);
    guideAlongStairs(dt);
    if (inspectionTime > 0) {
      inspectionTime = Math.max(0,inspectionTime-dt);
      if (inspectionTime === 0) {
        go(d,[V(9.1,0,-4.1),V(9.15,0,1),V(8.95,0,4.1),daleValve],1.9,() => focus(d,valveCenter));
      } else {
        const reach = Math.sin(Math.PI * inspectionTime/1.75);
        hand(d,1,factory.inspection.clone().add(V(-.29,0,0)).add(WORKS),reach*.75);
      }
    }
    if (alarmRunning) {
      alarmAge += dt;
      const rise = ease((alarmAge-.3)/9);
      const value = Math.min(.982,.35+rise*.63+(Math.sin(t*22)*.008)*rise);
      factory.setGauge(director.complete ? .974 : value);
    }
    const localCam = camera.position.clone().sub(WORKS);
    if (focusHold) for (const actor of [k,m,d]) focus(actor,focusHold);
    for (const actor of actors) actor.update(dt,t,camera.position,localCam);
    if (armGesture === 'welcome') {
      for (const side of [0,1]) hand(k,side,body(k,side ? -.74 : .74,1.54,.21),.96);
    }
    if (grip) hand(d,1,factory.wheel.localToWorld(V(-.32,.255,.04)),.98);
    if (descent) cane.rotation.x = -.22 + .53*Math.sin(descent.u*31*2*Math.PI);
    else cane.rotation.x *= Math.max(0,1-dt*6);

    // Independent work cycles at the feed hopper and filler controls.
    for (const [i, actor] of crew.entries()) {
      const target = factory.stationTargets[i];
      const phase = (t / (i ? 4.1 : 5.3) + i*.41) % 1;
      if (alarmRunning) {
        hand(actor,0,body(actor,.15,1.55,.12),.7);
      } else if (i === 0) {
        const lift = Math.pow(Math.max(0,Math.sin(Math.PI*phase)),1.65);
        hand(actor,1,target.clone().add(V(-.27,.25+lift*.61,-.31+lift*.58)).add(WORKS),.95);
        hand(actor,0,target.clone().add(V(.12,.1+lift*.58,-.29+lift*.49)).add(WORKS),.73);
        shovel.rotation.x = -1 + lift*2.3;
      } else {
        const press = Math.pow(.5+.5*Math.sin(phase*4*Math.PI),4);
        hand(actor,1,target.clone().add(V(.25,-.18,-.14)).add(WORKS),press*.92);
        hand(actor,0,body(actor,.22,1.2,.38),.71);
      }
    }
    for (const {actor,side,target,weight} of hands) directHand(actor.fig.rig,side,target,weight);
    speech.present(camera,{hidden:busy || reading,distance:64});
  }

  return { cast:{...cast,moss:m,crew},director, anchor, enter, leave, start, update, hint, get speaking() { return speech.speaking; } };
}
