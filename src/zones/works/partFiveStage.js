import { BoxGeometry, CapsuleGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, MathUtils, CircleGeometry, InstancedMesh, Object3D } from 'three';
import { mulberry32 } from '../../core/noise.js';
import { directHand } from '../../characters/rig.js';
import { cigarette, lawnmowerWheel } from '../../story/figures.js';
import { SceneDirector } from '../../story/live/director.js';
import { SCENE_IDS } from '../../story/live/sceneProgress.js';
import { buildLiveDialogue } from '../../story/live/dialogue.js';
import { V } from '../../story/kit.js';
import { WL, WORKS } from './layout.js';
import { partFiveBeats, partFiveCues } from './partFiveScene.js';

const { clamp, lerp, smoothstep } = MathUtils;
const ease = u => smoothstep(u, 0, 1);
const W = p => p.clone().add(WORKS);
const pipe = V(-5.25, 2.75, 13.55);
const boardMark = V(-3.75, 0, 11.75);
const door = WL.freedom;
const nearDoor = V(15.5, 0, -2.3);
const vatTop = WL.pullVatH + .08;
const seats = [-1.05, -.05, .94].map(x => WL.pullVat.clone().add(V(x,vatTop,.13)));
const stopperSeat = WL.pullVat.clone().add(V(-.3,vatTop + .18,-1.28));
const drain = WL.drain;
const anchors = {
  'future-keat': [V(1.8,2,7), .67],
  freedomland: [V(12.2,2,-.7), -1.24],
  chain: [V(2.85,2,-1.15), -2.3],
  drain: [V(2.85,2,-1.15), -2.3],
  'human-resources': [V(13.1,0,-4.4), -2.0],
  complete: [V(13.1,0,-4.4), -2.0],
};

export function buildPartFive({ root, factory, cast, audio, surface, collision, getFlood, getPen }) {
  const { keaten:k, moss:m, dale:d, worker:w, crew } = cast;
  const trio = [k,m,d];
  const actors = [...trio,w,...crew];
  const recordings = Object.values(partFiveCues).filter(cue => cue.media);
  const byCamera = ({camera}) => factory.speakers.reduce((a,b) =>
    W(a).distanceToSquared(camera.position) < W(b).distanceToSquared(camera.position) ? a : b);
  const speech = buildLiveDialogue({
    sound:audio, cues:partFiveCues, surface, actors:{ Keaten:k.fig, Moss:m.fig, Dale:d.fig },
    sourceFor:(_, context) => W(byCamera(context)),
  });
  const drainGuard = collision.addObstacle({
    x:drain.x+WORKS.x, z:drain.z+WORKS.z, r:1.56, top:WORKS.y+.59, off:true,
  });
  const barricadeBody = collision.addObstacle({
    x:door.x+WORKS.x-1.75, z:door.z+WORKS.z, r:1.38, top:WORKS.y+3.15, off:true,
  });
  const startPile = factory.barricade.position.clone();
  let accessories, active = false, pending, continuous = false, requestedAudio = false;
  let t = 0, braced, boardHeld, hauling, chainVisible, tension, strain, submerged;
  let floating, arm, shaka, scrapAge, scrapGone, driftPile, settling, actorHands, loosePaddle;
  let stagedComplaint = false;

  function props() {
    if (accessories) return accessories;
    const wetCig = cigarette(), wheel = lawnmowerWheel();
    const paddle = new Mesh(new BoxGeometry(.045,1.65,.08), new MeshStandardMaterial({color:0x92603d}));
    d.fig.hold(wetCig,'R',V(0,-.12,.028));
    d.fig.hold(paddle,'R',V(0,-.16,.03));
    d.fig.hold(wheel,'L',V(0,-.13,.06));
    const shakaHand = new Group();
    const skin = new MeshStandardMaterial({ color:0xd99469, roughness:.82 });
    // The cast hand is sculpted as a mitten. Extend the thumb and little finger
    // only; the three curled fingers remain against the palm of the rig mesh.
    for (const [x,y,angle,len] of [[-.061,-.085,-1.08,.056],[.06,-.125,.77,.067]]) {
      const finger = new Mesh(new CapsuleGeometry(.013,len,4,7),skin);
      finger.position.set(x,y,.025); finger.rotation.z=angle; shakaHand.add(finger);
    }
    k.fig.arms[0].hand.add(shakaHand);
    // Most of the barricade is the hall's existing scrap. A chair frame and
    // forked limb make the silhouettes readable from the other side of the vat.
    const junk = new Group(); factory.barricade.add(junk);
    const metal = new MeshStandardMaterial({color:0x8e6d4c, roughness:.82});
    const bark = new MeshStandardMaterial({color:0x624c30, roughness:.97});
    const chair = new Group(); chair.position.set(.08,1.6,.48); chair.rotation.set(.65,.43,.91); junk.add(chair);
    for (const [x,z] of [[-.38,-.36],[.38,-.36],[-.38,.36],[.38,.36]]) {
      const leg = new Mesh(new BoxGeometry(.068,.68,.068),metal); leg.position.set(x,-.29,z); chair.add(leg);
    }
    const seat = new Mesh(new BoxGeometry(.84,.10,.78),metal);
    const back = new Mesh(new BoxGeometry(.82,.64,.08),metal); back.position.set(0,.32,-.35); chair.add(seat,back);
    for (const [x,y,z,angle,len] of [[.46,1.62,-.54,1.07,2.7],[.42,2.2,-.15,-.48,1.05]]) {
      const branch = new Mesh(new CylinderGeometry(.05,.14,len,7),bark);
      branch.position.set(x,y,z); branch.rotation.x=angle; junk.add(branch);
    }
    junk.userData.collisionManaged = true;
    const sludge = new InstancedMesh(new CircleGeometry(1,9), new MeshStandardMaterial({
      color:0x3c2b20, transparent:true, opacity:.46, roughness:.41, depthWrite:false,
    }), 92);
    const rng = mulberry32(501), mark = new Object3D();
    for (let i=0;i<sludge.count;i++) {
      const angle = rng()*Math.PI*2, radius=2.4+rng()*15;
      mark.position.set(drain.x+Math.cos(angle)*radius,.023+i*.00009,drain.z+Math.sin(angle)*radius);
      mark.rotation.set(-Math.PI/2,0,angle+.78);
      mark.scale.set(.45+rng()*1.45,.12+rng()*.51,1);
      mark.updateMatrix(); sludge.setMatrixAt(i,mark.matrix);
    }
    sludge.userData.collisionManaged=true;
    sludge.visible=false;
    root.add(sludge);
    accessories = {wetCig,wheel,paddle,shakaHand,junk,sludge};
    return accessories;
  }

  const flood = () => getFlood();
  const water = p => flood().heightAt(p.x,p.z,t);
  const aim = (a, at) => {
    a.face = at.p ?? at;
    a.fig.lookAt = at.fig ? at.fig.head.getWorldPosition(V()) : W(at);
  };
  const wrist = (a, i) => a.fig.arms[i].hand.getWorldPosition(V());
  const chainGrip = i => seats[i].clone().add(V(-.26-strain*.28,1.18,-.36));
  const hand = (a,i,at,weight=1) => actorHands.push({ a,i,at,weight });
  function place(a,p,pose='stand') {
    a.place(p); a.base = p.y; a.mode = 'ground'; a.attach = null;
    a.fig.pose = pose; a.fig.lookAt = null; a.face = null;
    a.fig.group.rotation.x = a.fig.group.rotation.z = 0;
  }
  function carryPen(owner) {
    const pen = getPen();
    pen.visible = !!owner;
    if (owner) owner.fig.hold(pen,'R',V(0,-.122,.027));
  }
  function pile(on, slumped = false) {
    factory.barricade.visible = on;
    factory.freedomLight.intensity = on ? 16 : 6;
    props().junk.visible = on;
    factory.barricade.position.copy(startPile);
    factory.barricade.rotation.set(0,0,0);
    if (slumped) {
      factory.barricade.position.z += 2.75;
      factory.barricade.position.y = -.48;
      factory.barricade.rotation.x = -.57;
    }
    barricadeBody.x = WORKS.x + factory.barricade.position.x;
    barricadeBody.z = WORKS.z + factory.barricade.position.z;
    barricadeBody.top = WORKS.y + (slumped ? .8 : 3.15);
    barricadeBody.off = !on;
  }
  function openHole(on) {
    factory.grate.visible = !on;
    drainGuard.off = !on;
  }
  function setComplaint(on) {
    if (stagedComplaint !== on) factory.showComplaint(on);
    stagedComplaint = on;
  }
  function clearStage() {
    if (!accessories) return;
    for (const object of Object.values(accessories)) object.visible = false;
    pile(false);
    openHole(false);
    setComplaint(false);
    factory.chain.visible = false;
    factory.plug.position.copy(drain);
    factory.plug.rotation.set(0,0,0);
  }
  function onWater(a,p) {
    place(a,p.clone().setY(water(p)-1.06),'swim');
    floating.add(a);
  }
  function settleCast() {
    const marks = [V(17.1,0,-3.1),V(15.9,0,-4.35),V(14.8,0,-2.7)];
    trio.forEach((a,i) => place(a,marks[i]));
    aim(k,door); aim(m,k); aim(d,k);
  }
  function restore(point) {
    if (!active) return;
    const keepTide = continuous;
    continuous = false;
    speech.clear();
    const F = flood();
    if (!keepTide) { F.reset(); F.full(2.22); }
    clearStage();
    braced = boardHeld = hauling = chainVisible = submerged = false;
    floating = new Set();
    arm = null; shaka = 0; tension = strain = 0;
    scrapAge = null; scrapGone = false;
    driftPile = settling = loosePaddle = null; actorHands = [];
    factory.intakeOpen = 1.42;
    factory.intakeStrain = 0;
    factory.alarm = .13;
    factory.setGauge(.76);
    factory.power = 1;
    cast.hat.visible = cast.cane.visible = false;
    k.visible = true;
    carryPen(null);
    const A = props();
    const wet = point !== 'human-resources' && point !== 'complete';
    if (wet && point !== 'drain') {
      if (point === 'future-keat') {
        onWater(k, keepTide ? k.p.clone() : V(-.4,0,9.28));
        const mark = pipe.clone().add(V(0,0,-.48));
        onWater(m,mark);
        braced = true;
        const daleMark = keepTide ? d.p.clone() : V(3.7,0,7.5);
        F.float('workbench',daleMark,{target:daleMark.clone().add(V(.8,0,0)),speed:.25,spin:.06});
        place(d,daleMark,'sit');
        d.attach = {P:F.props.workbench,off:V(0,0,0),dy:.27};
        carryPen(k); aim(k,m); aim(m,k); aim(d,k);
      } else {
        pile(true);
        if (point === 'freedomland') {
          onWater(k,V(1.1,0,7.6)); onWater(m,V(-2.1,0,9.7));
          F.float('raft',V(5,0,7),{target:V(13.5,0,-.5),speed:1.4,spin:.06});
          place(d,V(5,2,7),'sit');
          d.attach = {P:F.props.raft,off:V(0,0,0),dy:.25};
        } else {
          onWater(k,V(2.45,0,2.2)); onWater(m,V(9.6,0,1.45)); onWater(d,V(10.8,0,2.8));
        }
      }
    } else {
      trio.forEach((a,i) => place(a,seats[i], 'hold'));
      factory.plug.position.copy(stopperSeat);
      factory.plug.rotation.z = -.27;
      if (!wet) {
        F.drained(); openHole(true); pile(true,true);
        factory.alarm = 0; factory.setGauge(.15);
        A.wheel.visible = true; A.sludge.visible = true;
        if (point === 'complete') { settleCast(); setComplaint(true); d.fig.pose = 'stand'; }
      } else pile(true);
    }
  }

  const animate = (duration, fn, done) => ({
    duration,
    update(_, elapsed) { fn(clamp(elapsed/duration,0,1),elapsed); },
    finish(interrupted) { if (!interrupted) done?.(); },
  });
  // Scripted cast travels along hand-authored marks. The player stays on the
  // regular controller and collision world during every one of these moves.
  function travel(moves, seconds) {
    const segments = moves.map(([actor, waypoints, mode]) => {
      const from = actor.p.clone();
      actor.attach = null; actor.path = []; actor.face = null; actor.fig.lookAt = null;
      const path = [from, ...waypoints];
      const lengths = waypoints.map((p,i) => p.distanceTo(path[i]));
      return { actor, path, lengths, total:lengths.reduce((a,b)=>a+b,0), mode };
    });
    return animate(seconds,u => {
      for (const {actor,path,lengths,total,mode} of segments) {
        let distance = total * ease(u), i = 0;
        while (distance > lengths[i] && i < lengths.length - 1) distance -= lengths[i++];
        actor.p.lerpVectors(path[i],path[i+1], lengths[i] > 0 ? distance / lengths[i] : 1);
        if (mode === 'swim') actor.p.y = water(actor.p)-1.04;
        actor.base = actor.p.y;
        actor.yaw = Math.atan2(path[i+1].x-path[i].x,path[i+1].z-path[i].z);
        actor.fig.pose = mode === 'swim' ? 'swim' : 'walk';
        actor.fig.speed = mode === 'swim' ? 1.5 : 1.1;
      }
    }, () => {
      for (const {actor,mode} of segments) {
        actor.fig.pose = mode === 'swim' ? 'swim' : 'stand';
        actor.fig.speed = 0;
        if (mode === 'swim') floating.add(actor); else floating.delete(actor);
      }
    });
  }
  function gesture(a, i, x, y, z, duration=.95) {
    return animate(duration,u => hand(a,i, a.fig.group.localToWorld(V(x,y,z)), Math.sin(Math.PI*u)*.83));
  }
  function pull(dur, force) {
    hauling = true; tension = force;
    const originalY = factory.plug.position.y;
    return animate(dur, (_,e) => {
      strain = force * (.27 + .73*Math.pow(Math.sin(e*5.6),2));
      factory.plug.position.y = originalY + .11*strain;
    }, () => { strain = .1; });
  }
  const blocking = {
    pa(_,context) { audio.paCrackle(W(byCamera(context))); },
    'study-horn'(_,context) { aim(k,byCamera(context)); },
    'face-moss'() { aim(k,m); },
    'look-down'() { aim(k,k.p.clone().add(V(0,-1,.32))); },
    'point-keaten'() { return gesture(m,1,.34,1.37,.45); },
    'swim-board'() {
      const start = V(-7,0,10.8);
      flood().float('whiteboard',start,{target:boardMark.clone(),speed:1.4,spin:.16});
      return travel([[k,[boardMark.clone().add(V(.8,0,-.78))],'swim']],3.1);
    },
    'catch-board'() { boardHeld = true; aim(k,m); audio.tch(W(boardMark),.32); },
    'try-pen'() {
      return animate(2.05,(_,e) => {
        const p = prop('whiteboard').position.clone().add(V(.18*Math.sin(e*7),.08,-.26));
        hand(k,1,W(p),.92);
      });
    },
    'return-pen'() {
      const pen = getPen();
      const from = root.worldToLocal(pen.getWorldPosition(V()));
      root.attach(pen);
      const to = root.worldToLocal(wrist(m,1));
      return animate(1.2,u => {
        if (u < .56) {
          const f=u/.56; pen.position.lerpVectors(from,to,f); pen.position.y += Math.sin(Math.PI*f)*.8;
          hand(m,1,W(to.clone().add(V(0,.04,0))),ease(f));
        } else {
          pen.position.lerpVectors(to,m.p.clone().add(V(.22,.86,0)),ease((u-.56)/.44));
          hand(m,1,W(pen.position),.94);
        }
      }, () => { carryPen(null); braced = true; });
    },
    pedal() { flood().float('pedal', V(-6.5,0,12), {target:V(.7,0,10.0),speed:1.1,spin:.32}); },
    desk() {
      const F = flood();
      const start = d.p.clone();
      F.hide('workbench');
      F.float('raft',start,{target:V(5.9,0,7.5),speed:.62,spin:.04});
      d.attach={P:F.props.raft,off:V(0,0,0),dy:.24};
      const paddle=props().paddle;
      d.fig.hold(paddle,'R',V(0,-.16,.03));
      paddle.rotation.set(.35,0,.27);
      paddle.visible = true;
      return gesture(d,1,.48,.85,.46,1.55);
    },
    'point-dale'() { aim(k,d); return gesture(k,0,-.39,1.56,.46); },
    'release-paddle'() {
      const paddle=props().paddle;
      root.attach(paddle);
      loosePaddle={from:paddle.position.clone(),at:t};
    },
    still() { aim(k,d); aim(m,d); },
    'see-door'() { aim(k,door); pile(true); },
    'approach-door'() {
      braced = boardHeld = false;
      const F = flood();
      F.float('whiteboard',prop('whiteboard').position.clone(),{spin:.07});
      F.float('raft',d.p.clone(),{target:V(14.1,0,.27),speed:1.55,spin:.04});
      d.attach={P:F.props.raft,off:V(0,0,0),dy:.25};
      const deck = WL.pullVat.clone().add(V(.8,vatTop,.44));
      return travel([[k,[V(2.5,0,7),V(7.9,0,4.4),deck],'swim'],
        [m,[V(1.1,0,7.9),V(9.3,0,5.95),nearDoor],'swim']],7.0);
    },
    'weigh-the-flood'() { aim(k, V(2.5, water(k.p), 2.2)); },
    'hang-ten'() {
      return animate(1.55,u => {
        shaka = Math.sin(u*Math.PI);
        hand(k,0,k.fig.group.localToWorld(V(-.45,1.48,.4)),shaka);
        if (u>.5 && k.p.distanceTo(WL.pullVat)<2.8) {
          floating.delete(k); k.base=vatTop; k.p.y=vatTop; k.fig.pose='stand';
        }
      },()=>{shaka=0;});
    },
    dive() {
      floating.delete(k);
      const from=k.p.clone(), to=V(2.5,-.68,2.2);
      audio.clank(W(from));
      return animate(1.12,u => {
        k.p.lerpVectors(from,to,ease(u)); k.p.y+=.49*Math.sin(Math.PI*u);
        k.base=k.p.y; k.fig.pose='swim'; k.fig.group.rotation.x=1.25*ease(u);
      },()=>{ submerged=true; k.visible=false; });
    },
    'wet-cigarette'() {
      props().wetCig.visible=true;
      return gesture(d,1,.31,1.32,.30,2.1);
    },
    under() { aim(m,drain); audio.tch(W(boardMark),.32); },
    'surface-chain'() {
      submerged=false; k.visible=true;
      onWater(k,V(2.45,0,2.2));
      floating.delete(k); chainVisible=true;
      const top=water(k.p);
      return animate(1.45,u=>{
        k.base=lerp(-.62,top-.96,ease(u)); k.p.y=k.base;
        k.fig.group.rotation.x=.5*(1-u); k.fig.pose='hold';
      },()=>floating.add(k));
    },
    knock() { audio.konk(W(drain)); tension=.64; },
    'climb-vat'() {
      props().wetCig.visible=false;
      floating.clear();
      const edges = trio.map(a => {
        const outward = a.p.clone().sub(WL.pullVat).setY(0).normalize();
        return WL.pullVat.clone().addScaledVector(outward,WL.pullVatR+.07);
      });
      const ascent = travel(trio.map((a,i) => {
        const edge = edges[i];
        return [a,[edge.clone().setY(Math.max(.4,water(edge)-.99)),
          edge.clone().setY(vatTop+.03),seats[i]],'walk'];
      }),7.1);
      return {
        duration:ascent.duration,
        update(dt,elapsed) {
          ascent.update(dt,elapsed);
          for (const [i,a] of trio.entries()) {
            const edge = edges[i], radial = edge.clone().sub(WL.pullVat).normalize();
            if (Math.hypot(a.p.x-edge.x,a.p.z-edge.z) > .68 || a.p.y >= vatTop) continue;
            const across=V(-radial.z,0,radial.x);
            const rim=edge.clone().addScaledVector(radial,-.16).setY(vatTop+.065);
            a.fig.pose='hold';
            for (const side of [0,1]) hand(a,side,W(rim.clone().addScaledVector(across,(side-.5)*.37)),.89);
          }
        },
        finish:ascent.finish,
      };
    },
    'gather-chain'() { return pull(2.85,.67); },
    tink() { audio.tink(W(drain)); tension=1; strain=0; },
    heave() { audio.krunk(W(drain)); return pull(2.1,1); },
    'lift-stopper'() {
      const from=factory.plug.position.clone();
      return animate(3.05,u=>{
        strain=.26+Math.sin(u*18)**2*.5;
        factory.plug.position.lerpVectors(from,stopperSeat,ease(u));
        factory.plug.position.y+=Math.sin(u*Math.PI)*1.67;
        factory.plug.rotation.z=-.27*u;
      },()=>{ hauling=false; chainVisible=false; strain=0; });
    },
    'open-drain'() {
      openHole(true);
      flood().drain(20.8);
      driftPile=t;
      factory.alarm=.06;
      audio.whoosh(W(drain));
      aim(k,drain); aim(m,drain); aim(d,drain);
    },
    shrug() { return gesture(k,1,.43,1.27,.2,.95); },
    'last-scrap'() { scrapAge=t; scrapGone=false; aim(k,drain); },
    shoo() { aim(k,drain); return gesture(k,0,-.39,.92,.52,1.1); },
    slurp() { audio.slurp(W(drain)); settling=t; },
    settle() {
      flood().hide('butWhatIf'); flood().drained();
      scrapAge=null; driftPile=null; pile(true,true);
      factory.alarm=0; factory.setGauge(.15); props().sludge.visible=true;
    },
    'climb-down'() {
      props().wheel.visible=true;
      return travel(trio.map((a,i)=>[a,[V(6.95+i*.6,.85,3.7+i*.25),V(8.55+i*.6,0,3.0+i*.4)],'walk']),2.8);
    },
    'walk-door'() {
      return travel([
        [k,[V(12.5,0,2.3),V(18.13,0,door.z+.84)],'walk'],
        [m,[V(11.7,0,2.1),V(16,0,-4.7)],'walk'],
        [d,[V(11.4,0,3.2),V(14.8,0,-2.7)],'walk'],
      ],6.2);
    },
    'try-handle'() {
      aim(k,door);
      let attempts = 0;
      return animate(2.2,(u,e)=>{
        const reach = .5+.5*Math.sin(e*5.5);
        hand(k,1,W(factory.freedomHandle),ease(u*6)*ease((1-u)*5)*(.75+reach*.25));
        if (attempts < 2 && e > .53 + attempts*.9) {
          audio.chnk(W(factory.freedomHandle));
          attempts++;
        }
      });
    },
    'see-drain'() { for (const a of trio) aim(a,drain); },
    'dale-asks'() { aim(d,k); return gesture(d,1,.35,1.26,.43,1.18); },
    'dale-horn'(_,context) { aim(d,byCamera(context)); },
    'check-pocket'() { return gesture(d,1,.29,.87,.1,1.2); },
    complaint() {
      setComplaint(true);
      audio.ding(W(factory.hrTerminal));
      for (const a of trio) aim(a,factory.hrTerminal);
    },
    'all-horns'(_,context) {
      const speakers = [...factory.speakers].sort((a,b)=>W(a).distanceToSquared(context.camera.position)-W(b).distanceToSquared(context.camera.position));
      for (const horn of speakers.slice(0,4)) audio.paCrackle(W(horn));
    },
    shoulders() {
      aim(d,d.p.clone().add(V(0,-.6,.4)));
      d.fig.pose='stand';
      return animate(1.3,u=>{ d.fig.group.rotation.x=.12*ease(u); });
    },
  };
  function prop(name) { return flood().props[name].obj; }

  const director = new SceneDirector({
    id:SCENE_IDS.partFive, beats:partFiveBeats, restore,
    actions:{ dialogue:speech.dialogue, blocking:({name},context) => blocking[name](null,context) },
  });

  function prepare() {
    if (audio.E.ctx && !requestedAudio) { requestedAudio=true; audio.prepareDialogue(recordings); }
  }
  function activate(point = director.checkpoint) { active=true; restore(point); prepare(); }
  function start({ replay = director.complete, seam = false } = {}) {
    if (director.running || pending) return false;
    if (!active) {
      active=true;
      continuous=seam;
      restore(director.checkpoint);
    }
    prepare();
    pending={ replay, seam, time:0 };
    return true;
  }
  function leave() {
    pending=null;
    if (!active) return;
    director.suspend();
    speech.clear();
    clearStage();
    k.visible=true;
    for (const a of trio) { a.attach=null; a.fig.group.rotation.x=a.fig.group.rotation.z=0; }
    active=false;
  }
  function update(dt,time,context) {
    if (!active) return;
    t=time;
    actorHands=[];
    const {camera,busy,reading} = context;
    if (!busy && !reading) {
      if (pending) {
        pending.time+=dt; prepare();
        if (recordings.every(cue=>audio.dialogueBuffers?.get(cue.media.file)) || pending.time>=5) {
          continuous=pending.seam;
          director.start(context,{replay:pending.replay});
          pending=null;
        }
      }
      director.update(dt,context);
    }
    const F=flood();
    F.update(dt,t);
    for (const a of floating) if (a.visible) a.base=water(a.p)-1.03 + .045*Math.sin(t*2.0 + a.yaw);
    if (submerged) k.visible=false;
    props().shakaHand.visible=shaka>.28;
    if (boardHeld) {
      F.hide('whiteboard');
      const board=prop('whiteboard');
      board.visible=true;
      board.position.set(boardMark.x,water(boardMark)+.045,boardMark.z);
      board.rotation.set(.035*Math.sin(t*2),.13,.065*Math.sin(t*1.5));
      hand(k,0,W(board.position.clone().add(V(.56,.03,-.42))),.95);
    }
    if (loosePaddle) {
      const paddle=props().paddle, age=t-loosePaddle.at;
      const f=Math.min(5,age);
      paddle.position.copy(loosePaddle.from).add(V(.49*f,0,-.22*f));
      paddle.position.y=lerp(loosePaddle.from.y,Math.max(.12,water(paddle.position)),ease(age/.6));
      paddle.rotation.set(.06*Math.sin(t*2.3),age*.47,Math.PI/2*ease(age/.55));
    }
    if (driftPile!==null) {
      const u=ease((t-driftPile-3)/16);
      factory.barricade.position.z=startPile.z+u*2.75;
      factory.barricade.position.y=-u*.48;
      factory.barricade.rotation.x=-u*.57;
      barricadeBody.z=WORKS.z+factory.barricade.position.z;
      barricadeBody.top=WORKS.y+lerp(3.15,.8,u);
    }
    if (scrapAge!==null && !scrapGone) {
      const P=prop('butWhatIf'), a=t-scrapAge;
      const r=settling!==null ? lerp(1.8,.11,ease((t-settling)/1.4)) : 1.8+.22*Math.sin(a*2);
      P.visible=true; P.position.set(drain.x+r*Math.cos(a*2.6),Math.max(.10,F.level)+.055,drain.z+r*Math.sin(a*2.6));
      P.rotation.set(.22,a*2.6+.3,.15);
      const s=settling!==null ? ease(r/1.4) : 1;
      P.scale.setScalar(s);
      if (s<.04) { P.visible=false; P.scale.setScalar(1); scrapGone=true; }
    }
    if (braced) hand(m,0,W(pipe.clone().add(V(-.16,-.04,0))),.94);
    if (hauling) {
      trio.forEach((a,i)=>{
        a.fig.pose='hold'; a.fig.group.rotation.x=-.25*strain;
        const mark=chainGrip(i);
        hand(a,0,W(mark),.95);
        hand(a,1,W(mark.clone().add(V(.23,0,0))),.95);
      });
    }
    const local=camera.position.clone().sub(WORKS);
    for (const a of actors) a.update(dt,t,camera.position,local);
    for (const {a,i,at,weight} of actorHands) directHand(a.fig.rig,i,at,weight);
    if (chainVisible) {
      if (!hauling && !submerged) directHand(k.fig.rig,1,k.fig.group.localToWorld(V(.38,1.3,.38)),.92);
      const eye=factory.plug.position.clone().add(V(0,.5,0));
      const grip=hauling ? chainGrip(2).add(V(.26,0,0)) : root.worldToLocal(wrist(k,1)).add(V(0,-.07,0));
      factory.setChain(eye,grip,.64*(1-tension)+.06,hauling ? chainGrip(0) : null);
    } else factory.chain.visible=false;
    speech.present(camera,{hidden:busy||reading,distance:64});
  }

  function arrival() {
    const [pos,yaw]=anchors[director.checkpoint];
    return {pos:W(pos),yaw};
  }
  function prepareJettison() {
    factory.chain.visible = false;
    factory.showComplaint(true);
  }
  return { director, activate, start, leave, update, arrival, prepare, prepareJettison, guardDrain(on) { drainGuard.off = !on; }, pen:getPen,
    get active() { return active; },
    get playing() { return !!pending || director.running; },
    get speaking() { return speech.speaking; },
  };
}
