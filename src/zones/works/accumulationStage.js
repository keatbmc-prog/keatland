import { SCENE_IDS } from '../../story/live/sceneProgress.js';
import { BoxGeometry, Mesh, MeshStandardMaterial, MathUtils } from 'three';
import { directHand } from '../../characters/rig.js';
import { V } from '../../story/kit.js';
import { SceneDirector } from '../../story/live/director.js';
import { buildLiveDialogue } from '../../story/live/dialogue.js';
import { buildFlood } from './flood.js';
import { WORKS, WL } from './layout.js';
import { buildPartFive } from './partFiveStage.js';
import { accumulationBeats } from './accumulationScene.js';
import cues from './accumulationDialogue.json';

const { clamp, lerp, smoothstep } = MathUtils;
const rise = x => smoothstep(x,0,1);
const rail = V(2.75,0,10.95);
const catchMark = V(2.13,0,9.98);
const pipe = V(-5.25,WL.dopaPipeY,13.55);
const intake = V(-WL.hx,2.1,0);
const swimMark = V(-.4,0,9.28);
const benchMark = V(2.6,0,7.0);
const height = 2.22;
const trainingSpeaker = V(-2.1,1.1,4.9);

export function buildAccumulation({root,quality,collision,factory,cast,audio,surface}) {
  const { keaten:k, moss:m, dale:d, worker:w, crew } = cast;
  const speech = buildLiveDialogue({
    sound:audio,cues,surface,actors:{Keaten:k.fig,Moss:m.fig,Dale:d.fig},
    sourceFor:() => trainingSpeaker.clone().add(WORKS),
  });
  let flood, pen, active = false, time = 0, age = 0, queued;
  let swimming, raft, mossHold, penOwner, brace, slide, twirl, kick, point, pocketAt, duke;
  const recordings = [...new Map(Object.values(cues).map(cue => [cue.media.file, cue])).values()];
  let requestedAudio = false;
  function prepare() {
    if (requestedAudio || !audio.E.ctx) return;
    requestedAudio = true;
    audio.prepareDialogue(recordings);
  }
  const hands = [];
  const waterline = (x,z) => flood.heightAt(x,z,time);
  const body = (a,x,y,z) => a.fig.group.localToWorld(V(x,y,z));
  const hand = (a,i,target,weight=1) => hands.push({a,i,target,weight});
  function place(a,mark,yaw=a.yaw) {
    a.place(mark,yaw);
    a.face = null; a.fig.lookAt = null; a.fig.group.rotation.x = a.fig.group.rotation.z = 0;
    a.fig.pose = 'stand'; a.fig.speed = 0;
  }
  function focus(a,target) {
    a.face = target.p ?? target;
    a.fig.lookAt = target.fig?.head.getWorldPosition(V()) ?? target.clone().add(WORKS);
  }
  function move(a,mark,y) {
    a.p.copy(mark).setY(y);
    a.base = y;
  }
  const animate = (duration,fn,done) => ({
    duration, update(_,t) { fn(clamp(t/duration,0,1),t); },
    finish(interrupted) { if (!interrupted) done?.(); },
  });
  const turn = (a,target) => Math.atan2(target.x-a.p.x,target.z-a.p.z);
  const prop = name => flood.props[name].obj;
  function float(name,from,target,speed,spin) {
    return flood.float(name,from,{target,speed,spin});
  }
  function showProp(name,mark,tilt=0) {
    const p = prop(name);
    p.position.copy(mark); p.rotation.set(.04,tilt,.03); p.visible = true;
  }
  function equip(owner) {
    penOwner = owner;
    pen.visible = !!owner;
    if (!owner) return;
    const grip = owner === 'dale' ? d.fig.arms[1].hand : owner === 'mouth' ? k.fig.head : k.fig.arms[1].hand;
    grip.add(pen);
    if (owner === 'mouth') pen.position.set(.006,.09,.166);
    else pen.position.set(.013,-.095,.03);
    pen.rotation.z = owner === 'mouth' ? 0 : -.8;
  }
  function initialize() {
    if (flood) return;
    flood = buildFlood({root,quality});
    pen = new Mesh(new BoxGeometry(.158,.018,.018),new MeshStandardMaterial({color:0x204c8e,roughness:.28,metalness:.34}));
    pen.name = 'Moss v3.5 pen';
    const penClip = new Mesh(new BoxGeometry(.047,.023,.022),new MeshStandardMaterial({color:0xc2bfb2,metalness:.7,roughness:.3}));
    penClip.position.x = .056;
    pen.add(penClip);
    pen.visible = false;
    root.add(pen);
    collision.addGround((x,z,maxY) => {
      if (!active || !flood.S.running) return null;
      const px=x-WORKS.x,pz=z-WORKS.z;
      if (Math.abs(px)>WL.hx || Math.abs(pz)>WL.hz) return null;
      const top=WORKS.y+Math.max(0,waterline(px,pz))-.2;
      return top > WORKS.y && top <= maxY ? top : null;
    });
  }

  function restore(checkpoint) {
    if (!active) return;
    speech.clear();
    flood.reset();
    time = age = 0;
    swimming = raft = mossHold = brace = slide = twirl = kick = point = pocketAt = duke = null;
    equip(null);
    cast.hat.visible = false;
    cast.cane.visible = false;
    const dry = checkpoint==='intake';
    factory.intakeOpen = dry ? 0 : 1.42;
    factory.intakeStrain = dry ? 1 : 0;
    factory.alarm = 1;
    factory.setGauge(.974);
    for (const [i,a] of [w,...crew].entries()) {
      place(a,V(5.8+i*1.15,WL.catwalkY,WL.bridgeZ+.35));
      focus(a,intake);
    }
    place(k,rail,Math.PI);
    place(m,catchMark,1);
    place(d,V(WL.norPipe.x,0,WL.norPipe.z-1.25),-Math.PI/2);
    brace = true;
    if (!dry) {
      flood.full(height);
      move(d,d.p,1.32);
      d.fig.pose = 'hold';
    }
    if (['swimming','training','complete'].includes(checkpoint)) {
      mossHold = 'pipe';
      swimming = checkpoint === 'swimming' ? 'tread' : 'finish';
      brace = false;
      move(k,swimMark,height-1.1);
      move(m,pipe.clone().add(V(0,0,-.48)),height-.85);
      focus(m,k);
      if (checkpoint === 'swimming') {
        raft = {name:'raft',from:V(4.4,0,8.55),to:V(6.6,0,9.5),age:0,duration:4};
        equip('dale');
      } else {
        raft = {name:'workbench',from:benchMark,to:benchMark.clone().add(V(1.8,0,.7)),age:2,duration:9};
        equip(checkpoint === 'complete' ? 'keaten' : 'mouth');
      }
    }
  }

  function drift(name,from,to,duration=8) {
    raft = {name,from,to,age:0,duration};
    d.fig.pose = 'sit';
    if (name === 'workbench') flood.hide('raft');
  }
  function gesture(a,target,secs=.9,side=1) {
    return animate(secs,(u)=>hand(a,side,target(),Math.sin(Math.PI*u)*.83));
  }
  const blocking = {
    burst() {
      factory.intakeStrain = 0;
      audio.doorsBurst(intake.clone().add(WORKS));
      flood.surge(8,height);
      brace = true;
      focus(k,intake); focus(m,intake); focus(d,intake);
      let impact = false;
      return animate(6,(_,t)=>{
        factory.intakeOpen = 1.42*rise(t/.78);
        if (t>2.8 && !impact) { impact=true; audio.krunk(V(-9,1,-2).add(WORKS)); }
      });
    },
    brace() { focus(k,d); focus(d,k); return gesture(k,()=>body(k,-.6,1.34,.31),1.35,0); },
    argue() { focus(d,k); return animate(1,u=>{
      for (const i of [0,1]) hand(d,i,body(d,i ? -.52 : .52,1.35,.28),Math.sin(u*Math.PI)*.86);
    }); },
    'point-valve'() { focus(k,d); return gesture(k,()=>V(WL.norPipe.x,1.4,WL.norPipe.z).add(WORKS),1.25,0); },
    guitar() {
      const p=V(-5,0,4.5);
      audio.guitar(p.clone().add(WORKS));
      float('guitar',p,V(6,0,7),2.8,1.2);
    },
    survey() { focus(d,intake); },
    hoop() {
      focus(m,intake);
      const from=V(-3,0,9.84), to=V(4.6,0,10.06);
      return animate(1.25,(u)=>{
        const p=from.clone().lerp(to,u);
        p.y=.12+.32*rise((u-.65)/.35);
        showProp('hoop',p,Math.PI/2 + u*.68);
        prop('hoop').rotation.z=-.26+u*.56;
        if (u>.64) {
          const hit = rise((u-.64)/.36);
          move(m,catchMark.clone().add(V(hit*.36,0,hit*.28)),waterline(m.p.x,m.p.z)-hit*.86);
          m.fig.group.rotation.x = -hit*.96;
        }
      });
    },
    catch() {
      audio.konk(m.p.clone().add(WORKS));
      float('hoop',prop('hoop').position,V(9,0,12),3.7,1.3);
      mossHold = 'wrist';
      m.fig.pose='hold';
      focus(m,k); focus(k,m);
    },
    tin() {
      float('tin',V(-2,0,10.7),rail.clone().add(V(.7,0,.31)),5,1.1);
      return animate(1.15,()=>{},()=>{
        audio.clank(rail.clone().add(WORKS));
        focus(k,prop('tin').position.clone());
      });
    },
    'watch-keaten'() { focus(m,k); },
    'point-tin'() { return gesture(k,()=>prop('tin').getWorldPosition(V()),1.5,0); },
    'pull-back'() { return animate(1.2,u=>{ m.fig.group.rotation.z = .24*Math.sin(u*Math.PI); focus(m,k); }); },
    cardboard() { drift('raft',V(5.3,0,6.1),V(4.2,0,9.1),4.7); focus(d,k); },
    wave() { return gesture(d,()=>body(d,.46,1.56,.25),.95,0); },
    'show-pen'() { equip('dale'); point = 'pen'; focus(k,d); focus(m,d); },
    release() { mossHold = null; point = null; focus(k,d); },
    'grab-sleeve'() { return gesture(m,()=>body(k,-.25,1.12,.02)); },
    dive() {
      brace = false;
      const from=k.p.clone();
      return animate(1.4,u=>{
        const p=from.clone().lerp(swimMark,u);
        const y=waterline(p.x,p.z)-.25 + .47*Math.sin(u*Math.PI) - 1.6*rise((u-.32)/.68);
        move(k,p,y);
        k.fig.pose='swim';
        k.fig.group.rotation.x=1.25*rise(u*3);
        k.yaw=turn(k,d.p);
      },()=>{swimming='under';});
    },
    wash() {
      const from=m.p.clone(), to=pipe.clone().add(V(0,0,-.5));
      return animate(2.15,u=>{
        const p=from.clone().lerp(to,rise(u));
        move(m,p,waterline(p.x,p.z)-.86);
        m.fig.pose='swim';
        m.fig.group.rotation.x=.78*Math.sin(u*Math.PI);
        m.yaw=turn(m,pipe);
      },()=>{mossHold='pipe'; move(m,to,waterline(to.x,to.z)-.89);});
    },
    surface() { swimming='tread'; focus(k,m); },
    backstroke() { swimming='back'; focus(k,m); },
    bucket() { float('bucket',V(-5,0,9),V(5,0,9.3),7,5); },
    'clamp-pipe'() { focus(m,k); },
    glide() { slide={at:age,from:k.p.clone(),to:V(.75,0,7.85),dur:2.35}; swimming='back'; },
    kick() { kick=age; },
    prepare() { swimming='tread'; },
    rise() {
      swimming='ballet';
      kick=age;
      duke=age;
      k.face=null;
    },
    bench() { drift('workbench',V(5.5,0,5.55),benchMark,6.3); equip(null); focus(d,k); },
    turn() { twirl={from:k.yaw, at:age}; },
    'moss-objects'() { focus(m,d); return gesture(m,()=>body(m,.49,1.44,.37),.9,0); },
    pockets() { pocketAt=age; },
    under() { swimming='under'; k.face=null; twirl=null; duke=age; },
    'pen-up'() { swimming='finish'; duke=age; equip('mouth'); },
    stare() { focus(m,k); focus(d,k); },
    'take-pen'() { return animate(.44,u=>hand(k,1,body(k,-.09,1.62,.18),rise(u)*.93),()=>equip('keaten')); },
    training() {
      audio.paCrackle(trainingSpeaker.clone().add(WORKS));
      focus(k,trainingSpeaker);
    },
    finish() { swimming='tread'; focus(m,k); focus(d,k); },
  };

  const director = new SceneDirector({
    id:SCENE_IDS.accumulation,beats:accumulationBeats,restore,
    actions:{dialogue:speech.dialogue,blocking:({name})=>blocking[name]()},
  });

  const continuation = buildPartFive({
    root, factory, cast, audio, surface, collision, getFlood: () => flood, getPen: () => pen,
  });
  function activate() {
    continuation.leave();
    initialize();
    active=true;
    restore(director.checkpoint);
    prepare();
  }
  function start(replay=false) {
    if (queued || director.running || continuation.playing) return false;
    continuation.leave();
    if (!active) activate();
    // Named playtest checkpoints can start on the audio-unlock gesture.
    // Give the recorded clips time to decode before starting the first line.
    queued = { replay, wait: 0 };
    return true;
  }
  function leave() {
    continuation.leave();
    queued = null;
    if (!active) return;
    director.suspend();
    speech.clear();
    flood.reset();
    factory.intakeOpen=0;
    for (const a of [k,m,d]) a.fig.group.rotation.x=a.fig.group.rotation.z=0;
    equip(null);
    cast.cane.visible=true;
    active=false;
  }

  function performance(dt,camera) {
    const floor=waterline(k.p.x,k.p.z);
    if (brace) {
      move(k,rail,Math.max(.08,floor-.45));
      k.fig.pose='hold';
    }
    if (!raft && flood.S.running) {
      const y=waterline(d.p.x,d.p.z);
      d.base=Math.max(0,y-.91);
      d.fig.pose=y>.65 ? 'hold' : 'stand';
    }
    if (mossHold==='wrist') {
      move(m,catchMark.clone().add(V(.36,0,.12)),waterline(m.p.x,m.p.z)-.85);
      m.fig.group.rotation.x=-.53;
      m.fig.pose='hold';
    }
    if (mossHold==='pipe') {
      m.fig.group.rotation.x=.04;
      m.yaw=turn(m,pipe);
      m.face=null;
      m.fig.pose='hold';
      m.base=Math.min(pipe.y-1.17,waterline(m.p.x,m.p.z)-.67);
    }
    if (raft) {
      raft.age+=dt;
      const u=rise(raft.age/raft.duration);
      const mark=raft.from.clone().lerp(raft.to,u);
      mark.z+=Math.sin(raft.age*.65)*.24;
      mark.y=waterline(mark.x,mark.z)-.12;
      const yaw=-.45+Math.sin(raft.age*.76)*.22;
      showProp(raft.name,mark,yaw);
      move(d,mark,mark.y+.28);
      d.yaw=turn(d,k.p); d.face=null;
      d.fig.pose='sit';
      d.fig.group.rotation.z=Math.sin(raft.age*1.3)*.045;
    }
    if (swimming) {
      if (slide) {
        const u=rise((age-slide.at)/slide.dur);
        k.p.lerpVectors(slide.from,slide.to,u);
        if (u>=1) slide=null;
      }
      const h=waterline(k.p.x,k.p.z);
      const elapsed=age-(duke??age);
      k.fig.pose=swimming==='ballet' || swimming==='finish' ? 'ballet' : 'swim';
      const bodyY=swimming==='under' ? lerp(h-.35,h-2.2,rise(elapsed/1.18)) :
        swimming==='finish' ? lerp(h-2,h-.23,rise(elapsed/.74)) :
        swimming==='ballet' ? lerp(h-1.05,h-.18,rise(elapsed/.95)) :
        swimming==='back' ? h-.42 : h-1.08;
      k.base=bodyY + (kick!==null && age-kick<1.3 ? Math.sin((age-kick)*17)*.09 : 0);
      k.fig.group.rotation.x=MathUtils.damp(k.fig.group.rotation.x,swimming==='back' ? -1.46 : swimming==='under' ? .72 : 0,8,dt);
      if (twirl) k.yaw=twirl.from+Math.PI*2*rise((age-twirl.at)/9.5);
    }

    const localCamera=camera.position.clone().sub(WORKS);
    for (const a of [k,m,d,w,...crew]) a.update(dt,time,camera.position,localCamera);
    if (kick!==null && age-kick<1.6) {
      for (const [i,leg] of k.fig.legs.entries()) {
        const beat=Math.sin((age-kick)*17+i*Math.PI);
        leg.hip.rotation.x=-.12+beat*.45;
        leg.knee.rotation.x=.2+Math.max(0,-beat)*.84;
      }
    }
    if (brace && mossHold!=='wrist') hand(k,1,V(rail.x,1.13,WL.conveyor.z-.55).add(WORKS),.9);
    if (mossHold==='wrist') {
      const meet=body(k,-.28,1.05,.42);
      hand(k,1,meet,.96); hand(m,1,meet,.95); hand(m,0,meet.clone().add(V(.09,-.045,0)),.9);
    }
    if (mossHold==='pipe') {
      hand(m,0,pipe.clone().add(V(.16,0,0)).add(WORKS),1);
      hand(m,1,pipe.clone().add(V(-.16,-.025,0)).add(WORKS),1);
    }
    if (point==='pen' && penOwner==='dale') hand(d,1,body(d,-.23,1.37,.31),.96);
    if (pocketAt!==null && age-pocketAt<3.65) {
      const elapsed=age-pocketAt;
      const moves=[[1,-.25,.91],[0,.24,.91],[1,-.23,.49],[0,.24,.49],[1,-.23,.91]];
      const [i,x,y]=moves[Math.min(4,Math.floor(elapsed/.73))];
      hand(d,i,body(d,x,y,.12),Math.sin(Math.PI*((elapsed/.73)%1))*.94);
    }
    for (const {a,i,target,weight} of hands) directHand(a.fig.rig,i,target,weight);
  }

  function floatPlayer(player,dt) {
    const p=player.position,x=p.x-WORKS.x,z=p.z-WORKS.z;
    if (!flood.S.running || Math.abs(x)>WL.hx || Math.abs(z)>WL.hz) return;
    const depth=waterline(x,z), y=WORKS.y+depth-.2;
    if (depth<.32 || p.y>y+.32 || player.vy>0 || player.ctl.mantle) return;
    const headroom=collision.clearanceAbove(p.x,p.y,p.z,player.height+1);
    const lift=Math.min(Math.max(0,y-p.y),dt*2.7,Math.max(0,headroom-player.height-.025));
    if (lift>0) { p.y+=lift; player.vy=0; }
    if (flood.S.frontSpeed && p.y<y+.09) {
      const c=collision.resolve(p.x+dt*.58,p.z+Math.sin(z*.32+time)*dt*.24,player.radius,p.y,player.height);
      p.x=c.x; p.z=c.z;
    }
    if (lift>0 || flood.S.frontSpeed) player.applyCamera(0);
  }
  function update(dt,t,context) {
    const {player,camera,busy,reading} = context;
    if (!active) return;
    time=t;
    if (continuation.active) {
      continuation.update(dt,t,context);
      if (!busy && !reading) floatPlayer(player,dt);
      return;
    }
    age+=dt;
    hands.length=0;
    if (!busy && !reading) {
      if (queued) {
        queued.wait += dt;
        prepare();
        const ready = audio.E.ctx?.state === 'running' &&
          recordings.every(cue => audio.dialogueBuffers?.get(cue.media.file));
        if (ready || queued.wait >= 5) {
          director.start({player,camera}, { replay: queued.replay });
          queued = null;
        }
      }
      const completing = director.running && !director.complete;
      director.update(dt,{player,camera});
      if (completing && director.complete) {
        if (continuation.director.complete) continuation.activate();
        else continuation.start({seam:continuation.director.checkpoint === 'future-keat'});
        return;
      }
    }
    flood.update(dt,t);
    performance(dt,camera);
    if (!busy && !reading) floatPlayer(player,dt);
    speech.present(camera,{hidden:busy||reading,distance:64});
  }
  return {
    director,activate,leave,start,update,prepare,continuation,
    get active() { return active; },
    get playing() { return !!queued || director.running; },
    get speaking() { return continuation.active ? continuation.speaking : speech.speaking; },
    get flood() { return flood; },
  };
}
