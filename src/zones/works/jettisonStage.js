import * as THREE from 'three';
import { directHand } from '../../characters/rig.js';
import { mulberry32 } from '../../core/noise.js';
import { cigarette } from '../../story/figures.js';
import { V } from '../../story/kit.js';
import { canvasTexture } from '../../materials/textures.js';
import { SceneDirector } from '../../story/live/director.js';
import { SCENE_IDS } from '../../story/live/sceneProgress.js';
import { buildLiveDialogue } from '../../story/live/dialogue.js';
import { WL, WORKS } from './layout.js';
import { buildChairProps } from './cast.js';
import { buildHold } from './hold.js';
import { jettisonBeats, jettisonCues } from './jettisonScene.js';
import { handText } from './paint.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const ease = u => smoothstep(u,0,1);
const W = p => p.clone().add(WORKS);
const up = V(0,1,0);
const panel = WL.cjp;
const drop = WL.chairDrop;
const drain = WL.drain;
const under = W(drain.clone().setY(-2));
const pastDoor = W(WL.freedom.clone().add(V(.6,1.9,0)));
const rim = [V(-6.7,0,-1.15),V(-6.85,0,.13),V(-7.02,0,1.76)];
const panelMarks = [V(-8.83,0,6.95), V(-7.95,0,5.7), V(-9.15,0,5.05)];
const hrMarks = [V(17.1,0,-3.1), V(15.9,0,-4.35), V(14.8,0,-2.7)];
const officeMarks = [drop.clone(), V(-7.65,0,-4.05),V(-4.55,0,-3.4)];
const runEnd = V(5.2,0,-6.8);
const relay = V(-10.55,3.05,-5.6);
const arrivals = {
  'control-panel':[V(-7.3,0,7.6),1.01],
  activation:[V(-7.3,0,5.15),1.68],
  'jettison-hold':[V(-6.55,0,2.75),-1.51,-.31],
  'chair-keat':[V(-8.3,0,-1.6),-.52],
  employment:[V(-7.8,0,-2.9),-.73],
  complete:[V(-7.8,0,-2.9),-.73],
};

export function buildJettison({ root,factory,cast,audio,surface,quality,collision,partFive }) {
  const { keaten:k, moss:m, dale:d } = cast;
  const actors = [k,m,d];
  let stage, running = false, active = false, recordQueue = false;
  let hands = [], chairLanded = false, upwardLook = 0;
  const ceilingMark = drop.clone().setY(factory.chairDropHeight);
  const nearestPA = camera => factory.speakers.reduce((a,b) =>
    W(a).distanceToSquared(camera.position) < W(b).distanceToSquared(camera.position) ? a : b);
  const speech = buildLiveDialogue({
    sound:audio, cues:jettisonCues, surface, actors:{ Keaten:k.fig, Moss:m.fig, Dale:d.fig },
    sourceFor:(cue,{ camera }) => cue.speaker === 'Distant voice'
      ? W(drain.clone().setY(-19)) : W(nearestPA(camera)),
  });
  const recordings = Object.values(jettisonCues).filter(cue => cue.media);

  function props() {
    if (stage) return stage;
    const furniture = buildChairProps(root,{ mobile:quality.mobile });
    const { office, ceiling, cookie, dollar, pack } = furniture;
    const hold = buildHold({root,quality});
    for (const o of [office,ceiling,cookie,dollar,pack]) o.userData.collisionManaged = true;
    office.position.copy(drop); office.name = 'works:chair-keat-office';
    const ash = cigarette(), stolen = cigarette();
    const secondPack = pack.clone();
    secondPack.visible = false;
    const fortune = new THREE.Mesh(new THREE.PlaneGeometry(.15,.05),new THREE.MeshStandardMaterial({
      color:0xeee2b9,roughness:1,side:THREE.DoubleSide,map:handText(['TO TRULY BE HIRED','YOU MUST FIRST BE FIRED'],
        { w:512,h:160,size:38,color:'#2c201c',bg:'#ebe0c3',font:'Oswald' }),
    }));
    const wallet = new THREE.Group();
    const bill = new THREE.BoxGeometry(.138,.002,.062);
    const money = new THREE.MeshStandardMaterial({ color:0x8e9e69,roughness:.88 });
    // Twelve crumpled singles before the sale; eleven remain in Dale's hand.
    const bills = Array.from({length:12},(_,i)=>{
      const mesh = new THREE.Mesh(bill,money);
      mesh.position.set(Math.sin(i*8)*.006,i*.003,0);
      mesh.rotation.y=Math.sin(i*4)*.15;
      wallet.add(mesh);
      return mesh;
    });
    for (const o of [fortune,wallet,secondPack,ash,stolen]) {
      o.visible=false; o.userData.collisionManaged=true; root.add(o);
    }
    const impact = new THREE.PointLight(0xffe5b9,0,9,1.5);
    impact.position.copy(drop).y=3; root.add(impact);
    const hole = new THREE.Mesh(new THREE.BoxGeometry(3.65,1.15,3.31),
      new THREE.MeshBasicMaterial({ color:0x151211, side:THREE.BackSide }));
    hole.position.copy(drop).setY(factory.chairDropHeight+.66); hole.visible=false;
    hole.userData.collisionManaged=true; root.add(hole);
    const crackPath = [[-1.7,-.12],[-.93,.04],[-.54,-.25],[.13,.14],[.55,.02],[1.05,.38],[1.61,.29]];
    const crackPoints = crackPath.map(([x,z])=>V(x,x*2.5/WL.hx-.038,z));
    const crack = new THREE.Line(new THREE.BufferGeometry().setFromPoints(crackPoints),
      new THREE.LineBasicMaterial({color:0xc4a989, transparent:true, opacity:0}));
    crack.name='works:ceiling-fracture';
    crack.position.copy(ceilingMark); crack.visible=false; root.add(crack);
    const rng=mulberry32(606);
    const coverGeo=new THREE.BufferGeometry();
    const points=Array.from({length:quality.mobile ? 105 : 220},()=>V((rng()-.5)*4, rng()*2.85, (rng()-.5)*3.1));
    coverGeo.setFromPoints(points);
    const cover=new THREE.Points(coverGeo,new THREE.PointsMaterial({
      color:0xaba195,transparent:true,opacity:0,size:.32,depthWrite:false,
    }));
    const cloudMap=canvasTexture(64,64,(ctx,w,h)=>{
      const gradient=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
      gradient.addColorStop(0,'rgba(181,171,155,.94)');
      gradient.addColorStop(.47,'rgba(181,171,155,.8)');
      gradient.addColorStop(1,'rgba(181,171,155,0)');
      ctx.fillStyle=gradient; ctx.fillRect(0,0,w,h);
    },{wrap:false});
    const cloud=new THREE.Sprite(new THREE.SpriteMaterial({
      map:cloudMap,transparent:true,depthWrite:false,opacity:0,
    }));
    cloud.position.y=.95; cloud.scale.set(3,2.8,1); cover.add(cloud);
    cover.position.copy(rim[0]); cover.visible=false; root.add(cover);
    const officeBody=collision.addObstacle({x:drop.x+WORKS.x,z:drop.z+WORKS.z+.87,
      r:.86,top:WORKS.y+.78,off:true});
    stage={...furniture,hold,ash,stolen,secondPack,fortune,wallet,bills,impact,hole,cover,cloud,crack,officeBody};
    return stage;
  }

  const target = who => who.p ?? who;
  function aim(actor, at, height=1.45) {
    actor.face = target(at);
    actor.fig.lookAt = W(target(at).clone().add(V(0,height,0)));
  }
  function place(actor, at, pose='stand', yaw=actor.yaw) {
    actor.path=[]; actor.attach=null; actor.mode='ground';
    actor.face=null; actor.fig.lookAt=null;
    actor.rest=actor.fig.pose=pose; actor.fig.speed=0;
    actor.fig.group.rotation.x=actor.fig.group.rotation.z=0;
    actor.place(at,yaw);
  }
  function go(actor, points, speed, face, rest='stand') {
    actor.attach = null;
    actor.go(points,{speed,rest,onArrive:face ? () => aim(actor,face) : null});
  }
  const wrist = (actor,i=1) => root.worldToLocal(actor.fig.arms[i].hand.getWorldPosition(V()));
  const head = actor => root.worldToLocal(actor.fig.head.getWorldPosition(V()));
  const deskAt = (x,y,z) => root.worldToLocal(stage.desk.localToWorld(V(x,y,z)));
  const setHands = (a,i,p,weight=1) => hands.push([a,i,W(p),weight]);

  function animate(duration,frame,finish) {
    return { duration, update(_,elapsed) { frame(clamp(elapsed/duration,0,1),elapsed); },
      finish(interrupted) { if (!interrupted) finish?.(); } };
  }
  function sequence(seconds,events,frame,finish) {
    let index=0;
    return animate(seconds,(u,age)=>{
      while (events[index]?.[0] <= age + 1e-6) events[index++][1]();
      frame?.(u,age);
    },finish);
  }
  function reach(actor,point,seconds=.86,side=1) {
    return animate(seconds,u=>setHands(actor,side,point(),ease(u*5)*ease((1-u)*4)));
  }
  const click = gain => () => audio.tch(under,gain);
  const atPanel = (x=0,y=1.5,z=.14) => root.worldToLocal(factory.cjp.localToWorld(V(x,y,z)));

  function showHold(on) {
    factory.pit.open=on;
    factory.grate.visible=false;
    partFive.guardDrain(!on);
    factory.throat.visible=!on;
    factory.drainRing.visible=!on;
    factory.holdRim.visible=on;
    stage.hold.group.visible=on;
  }
  function setOffice(on) {
    stage.office.visible=on; stage.hole.visible=on; factory.roofHatch.visible=!on;
    stage.officeBody.off=!on;
    if (on) stage.office.position.copy(drop);
  }
  function penTo(owner) {
    const pen=partFive.pen();
    pen.visible=!!owner;
    if (owner) owner.fig.hold(pen,'R',V(0,-.122,.027));
  }
  function displayOfficeGoods() {
    for (const [name,item] of Object.entries(stage.items)) item.visible=name !== 'slip';
  }
  function seatKeaten() {
    place(k,drop,'lounge',0);
    aim(k,m);
    k.face=null;
    k.fig.update(.18);
  }
  function aimRim() {
    actors.forEach((a,i)=>{
      if (a.p.distanceTo(rim[i])>.12) go(a,[rim[i]],1.85,drain);
      aim(a,drain,-5);
    });
  }
  function jacketPacks(on) {
    for (const [i,pack] of [stage.pack,stage.secondPack].entries()) {
      pack.position.set(-.14+i*.11,-.15,.205);
      pack.rotation.set(.15,0,i*.25);
      d.fig.pelvis.add(pack);
      pack.visible=on;
    }
  }
  function putOnFloor(obj,p) {
    root.add(obj); obj.position.copy(p); obj.visible=true;
  }
  function screens(state) {
    factory.showPersonnel(state);
  }

  function resetStage() {
    if (!stage) return;
    const {items,drawer,bits,cover,ceiling,dust,impact,fortune,wallet,pack,secondPack,ash,stolen,cookie,dollar}=stage;
    restoreKeys();
    setOffice(false); showHold(false);
    for (const obj of [...Object.values(items),ceiling,cover,fortune,wallet,pack,secondPack,ash,stolen,cookie,dollar]) obj.visible=false;
    dust.material.opacity=0; impact.intensity=0;
    stage.crack.visible=false; upwardLook=0;
    audio.duckMachinery(0);
    for (const {m:bit} of bits) { bit.visible=false; bit.scale.setScalar(1); }
    stage.chair.rotation.set(0,0,0); stage.office.rotation.set(0,0,0);
    drawer.position.z=stage.slipDrawer.position.z=-.10;
    factory.button.position.z=.14; factory.button.visible=true;
    factory.bolts.forEach(b=>{b.open=0;});
    factory.cjpValves.forEach(v=>{v.rotation.z=0;});
    factory.plates.forEach(p=>{p.open=0;});
    factory.power=1; factory.conveyorPower=null; factory.alarm=0; factory.setGauge(.15);
    screens('normal'); factory.setClock('3:16 AM');
    chairLanded=false;
    stage.bills.forEach(b=>{b.visible=true;});
    hands=[]; penTo(null);
  }

  // A checkpoint rebuilds the physical tableau from that beat's entry state.
  function restore(checkpoint) {
    if (!active) return;
    props(); speech.clear(); resetStage();
    partFive.prepareJettison();
    const index=jettisonBeats.findIndex(beat=>beat.id===checkpoint);
    const step=index<0 ? jettisonBeats.length : index;
    actors.forEach((actor,i)=>{ actor.visible=true; place(actor,(step===0?hrMarks:step===1?panelMarks:rim)[i]); });
    if (step===0) {
      aim(k,WL.freedom); aim(d,k); aim(m,k);
    } else if (step===1) {
      for (const a of actors) aim(a,panel,2);
    } else {
      factory.button.position.z=.006; factory.button.visible=false;
      factory.bolts.forEach(b=>{b.open=1;});
      factory.cjpValves.forEach(v=>{v.rotation.z=-Math.PI*.5;});
      factory.plates.forEach(p=>{p.open=1;});
      factory.setGauge(0); factory.power=.31; factory.conveyorPower=0;
      showHold(true); aimRim();
    }
    if (step>=4) {
      setOffice(true); chairLanded=true; settleRubble(); seatKeaten();
      displayOfficeGoods(); place(m,officeMarks[1]); place(d,officeMarks[2]);
      aim(m,k); aim(d,k); aim(k,d); k.face=null;
      stage.drawer.position.z=-.38;
      k.fig.hold(stage.ash,'R',V(.014,-.071,.048)); stage.ash.visible=true;
      jacketPacks(true); penTo(null);
      putOnFloor(stage.pack,officeMarks[2].clone().add(V(.3,.024,.15)));
    }
    if (checkpoint==='complete') {
      stage.items.slip.visible=true; stage.items.slip.rotation.z=.14;
      place(k,deskAt(.94,0,.24)); aim(k,runEnd);
      place(d,runEnd); aim(d,k);
      factory.setClock('3:17 AM'); stage.bills.at(-1).visible=false;
      factory.power=0; factory.alarm=.36;
      screens('error');
    }
  }

  function slidePlates(age) {
    factory.plates.forEach((plate,i)=>{
      if (i!==5) plate.open=ease((age-i*.29)/2.9);
    });
  }
  function openDrawer(u) { stage.drawer.position.z=lerp(-.10,-.40,ease(u)); }
  function pickUp(actor,item,offset=V(0,-.10,.04)) {
    actor.fig.hold(item,'R',offset); item.visible=true;
  }
  function tossKeys(from,to) {
    const keys=stage.items.keys;
    const local=keys.userData.deskPoint ??= keys.position.clone();
    root.add(keys); keys.visible=true;
    const start=wrist(from), end=wrist(to).add(V(0,.16,.06));
    return animate(.72,u=>{
      keys.position.lerpVectors(start,end,u);
      keys.position.y+=Math.sin(u*Math.PI)*.72;
      keys.rotation.set(u*5,u*8,u*3);
      setHands(from,1,start.clone().lerp(end,ease(u*4)*.23),ease((1-u)*4));
      setHands(to,1,end,ease(u*3));
    },()=>{
      if (to===m) pickUp(m,keys);
      else { stage.desk.add(keys); keys.position.copy(local); keys.rotation.set(0,0,0); }
    });
  }
  function settleRubble() {
    stage.ceiling.position.copy(drop);
    stage.ceiling.visible=true;
    for (const [i,b] of stage.bits.entries()) {
      b.m.visible=true;
      b.m.position.set(b.off.x*1.23,.03+i%3*.012,b.off.z*1.23);
      b.m.rotation.set(.08+.13*Math.sin(i),b.spin.y,.12*Math.cos(i));
    }
  }

  function anticipate(camera) {
    const roof = W(ceilingMark);
    const facing = camera.getWorldDirection(V()).dot(roof.clone().sub(camera.position).normalize());
    const duration = facing < .05 ? 2.65 : 2;
    const positions = stage.dust.geometry.attributes.position;
    return sequence(duration,[
      [0,()=>{
        stage.crack.visible=true;
        stage.ceiling.visible=true; stage.ceiling.position.copy(drop);
        audio.ceilingFracture(roof);
      }],
      [.14,()=>{
        for (const actor of [m,d]) aim(actor,drop,factory.chairDropHeight);
      }],
      [.37,()=>audio.ceilingStrain(roof,duration-.37)],
      [.92,()=>audio.ceilingDebris(W(ceilingMark.clone().setY(7)),.13)],
    ],(u,age)=>{
      upwardLook=ease((age-.13)/.2);
      stage.crack.material.opacity=.56+u*.39;
      const dustAge=Math.max(0,age-.12);
      stage.dust.material.opacity=.48*ease(dustAge/.35);
      for (let i=0;i<positions.count;i++) {
        const v=stage.dustV[i];
        const drift=(dustAge*(1.5+Math.abs(v.x)*.36)+i*.021)%3.25;
        positions.setXYZ(i,v.x*.48,ceilingMark.y-.13-drift*drift*.96,v.z*.45);
      }
      positions.needsUpdate=true;
      for (let i=0;i<5;i++) {
        const bit=stage.bits[i];
        const fall=age-.2-i*.16;
        bit.m.visible=fall>0;
        bit.m.scale.setScalar(.25);
        bit.m.position.set(bit.off.x*.68,.075+Math.max(0,ceilingMark.y-4.9*fall*fall),bit.off.z*.68);
        bit.m.rotation.set(bit.spin.x*fall,bit.spin.y*fall,bit.spin.z*fall);
      }
    });
  }

  function flight(player) {
    const fall=1.74;
    const events=[
      [0,()=>{ factory.roofHatch.visible=false; stage.hole.visible=true; stage.ceiling.visible=true;
        stage.ceiling.position.copy(drop);
        stage.crack.visible=false; stage.dust.material.opacity=0;
        for (const {m:bit} of stage.bits) bit.scale.setScalar(1);
        audio.duckMachinery(2.45);
        stage.cover.visible=true; stage.cover.position.copy(rim[0]); stage.cover.material.opacity=.96;
        audio.ceilingBreak(W(ceilingMark)); }],
      [.19,()=>{ stage.office.visible=true; seatKeaten(); }],
      [.55,()=>audio.ceilingDebris(W(ceilingMark.clone().setY(11)),.38)],
      [1.27,()=>audio.ceilingDebris(W(drop.clone().add(V(.9,1,-.6))),.47)],
      [fall,()=>{
        chairLanded=true; stage.officeBody.off=false; stage.office.position.copy(drop);
        place(k,drop,'lounge',0); k.face=null;
        const impactPoint = W(drop);
        audio.furnitureImpact(impactPoint);
        const distance = player.position.distanceTo(impactPoint);
        player.impactShake=Math.max(player.impactShake,.11*(1-ease(distance/23)));
        upwardLook=0;
        m.fig.flinch(-1); d.fig.flinch(1);
        aim(m,drop,1.4); aim(d,drop,1.4);
      }],
      [1.84,()=>audio.ceilingDebris(W(drop.clone().add(V(-.7,.2,.8))),.43)],
      [2.1,()=>audio.ceilingDebris(W(drop.clone().add(V(1.2,.2,-.3))),.26)],
    ];
    return sequence(2.8,events,(_,age)=>{
      const u=clamp((age-.19)/(fall-.19),0,1);
      const y=(1-u*u)*(factory.chairDropHeight-.74);
      if (!chairLanded && age>=.19) {
        stage.office.position.copy(drop).y=y;
        k.base=y;
        k.fig.group.rotation.z=.075*Math.sin(u*Math.PI);
        stage.office.rotation.z=k.fig.group.rotation.z;
      }
      for (const [i,b] of stage.bits.entries()) {
        const v=clamp((age-b.delay*.62)/fall,0,1);
        b.m.visible=true;
        b.m.position.copy(b.off).multiplyScalar(.8+.43*v);
        b.m.position.y=Math.max(.045,(1-v*v)*factory.chairDropHeight+b.off.y*(1-v));
        b.m.rotation.set(b.spin.x*v,b.spin.y*v,b.spin.z*v);
        if (age>fall) b.m.position.y=Math.max(.045,b.m.position.y-(age-fall)*(5+i%3));
      }
      const puff=clamp((age-fall)/1.25,0,1);
      const positions=stage.dust.geometry.attributes.position;
      if (age>=fall) {
        for (let i=0;i<positions.count;i++) {
          const v=stage.dustV[i];
          positions.setXYZ(i,v.x*puff,.08+v.y*puff,v.z*puff);
        }
        positions.needsUpdate=true;
      }
      stage.dust.material.opacity=age>=fall ? .68*(1-puff) : 0;
      stage.cover.material.opacity=.96*(1-ease((age-fall)/.9));
      stage.cloud.material.opacity=ease(age/.16)*(1-ease((age-.19)/1.08));
      stage.impact.intensity=age>=fall ? (1-puff)*18 : 2;
    },()=>{
      stage.office.rotation.z=0; stage.cover.visible=false; stage.impact.intensity=0; settleRubble();
      stage.dust.material.opacity=0; k.fig.group.rotation.z=0;
    });
  }

  const actions = {
    wander() {
      go(d,[V(11.4,0,-5),V(8.3,0,-6.2),V(-7.4,0,-6.2),V(-8,0,1.3),panelMarks[2]],3.05,panel);
      aim(m,d); aim(k,m);
      return sequence(12.7,[[2.6,()=>go(m,[V(11.4,0,-5),V(8.3,0,-6.8),V(-7.5,0,-7.0),panelMarks[1]],2.6,panel)]]);
    },
    'read-panel'() { aim(d,panel,2.92); d.fig.pose='crouch'; aim(k,d); },
    'bezel-tap'() {
      const bezel=atPanel(.48,1.32,.2);
      aim(d,panel,1.38);
      return sequence(.82,[[.18,()=>audio.tink(W(bezel))],[.38,()=>audio.tink(W(bezel))]],u=>setHands(d,1,bezel,ease(u*6)*ease((1-u)*5)));
    },
    'keaten-approach'() {
      go(k,[V(11.4,0,-5.5),V(8.3,0,-6.2),V(-7.6,0,-6.2),panelMarks[0]],3.1,d);
    },
    'read-plaque'() { aim(d,panel,3.28); d.fig.pose='stand'; },
    recoil() { d.fig.flinch(1); aim(d,panel,2.5); },
    'back-away'() { go(d,[V(-8.0,0,5.25)],1.2,panel); },
    'point-bezel'() { return reach(d,()=>atPanel(.43,1.49,.3),1); },
    'inspect-warning'() { aim(k,panel,2.8); aim(m,panel,2.8); aim(d,k); },
    'ask-moss'() { aim(k,m); aim(m,k); },
    'study-horn'(_,ctx) { const horn=nearestPA(ctx.camera); aim(m,horn,0); aim(k,horn,0); },
    'door-clang'() {
      return sequence(2.55,[[.35,()=>{ audio.clank(pastDoor); for (const a of actors) aim(a,WL.freedom,1.8); }]]);
    },
    'watch-door'() { aim(d,WL.freedom,1.1); },
    gears() {
      const strikes=[.34,1.21,1.85,2.25,2.6,2.91,3.19,3.47,3.72];
      aim(d,panel,1.32);
      return sequence(4.1,strikes.map((at,i)=>[at,()=>{
        audio.tch(under,.19+.025*i);
        factory.button.position.z=.14-(i+1)*.0025;
      }]),(_,age)=>{
        factory.alarm=.76*ease((age-.33)/.75)*(1-ease((age-2.65)/1.45));
      });
    },
    'pull-back'() { d.fig.flinch(1); aim(d,m); },
    bolts() {
      const onsets=[.98,2.65,3.48];
      aim(k,panel,1.32); aim(m,k);
      return sequence(5.65,[[.15,click(.47)],[.39,click(.52)],[.66,()=>audio.krang(under)],
        ...onsets.map((at,i)=>[at,()=>i===0 ? audio.skree(under) : audio.thoom(under)])],
      (_,age)=>{
        factory.bolts.forEach((bolt,i)=>{ bolt.open=ease((age-onsets[i])/(i===0?1.48:.52)); });
        factory.button.position.z=.117-.023*ease(age/5.65);
      });
    },
    'ask-keaten'() { aim(m,k); },
    shaken() {
      aim(k,panel,1.32); k.fig.flinch(-1);
      return animate(2,u=>{ k.fig.group.rotation.x=-.105*ease(u); });
    },
    'half-recess'() {
      return sequence(1.5,Array.from({length:7},(_,i)=>[.12+i*.14,()=>{
        audio.tch(under,.33); factory.button.position.z=.094-(i+1)*.0037;
      }]));
    },
    valves() {
      const at=[.4,1.36,2.3];
      return sequence(3.1,at.map((time,i)=>[time,()=>audio.konk(W(atPanel((i-1)*.55,1.95)))]),
        (_,age)=>factory.cjpValves.forEach((valve,i)=>{ valve.rotation.z=-Math.PI*.5*ease((age-at[i])/.56); }));
    },
    'reverse-pressure'() {
      return sequence(5.2,[[.05,()=>{ audio.mmmng(under,6.2); audio.whoosh(W(V(-4,4,4))); }],
        [1.3,()=>audio.krunk(W(V(-7,2.5,9)))]],(u)=>{
        factory.button.position.z=lerp(.068,.006,ease(u));
        factory.setGauge(.15*(1-ease(u)));
        factory.power=lerp(1,.31,ease(u));
        factory.conveyorPower=1-ease(u);
      },()=>{factory.button.visible=false;});
    },
    'retract-plates'() {
      factory.grate.visible=true;
      actors.forEach((a,i)=>{ go(a,[rim[i]],1.8,drain); });
      return sequence(6,[[0,()=>audio.clank(under)],[1.1,()=>{ showHold(true); audio.krang(under); }],
        [2.5,()=>audio.skree(under)],[4.2,()=>audio.thoom(under)]],(_,age)=>slidePlates(age-1.1));
    },
    'study-opening'() {
      aimRim(); k.fig.group.rotation.x=.13;
      return reach(k,()=>k.p.clone().lerp(drain,.17).setY(1.03),1.2);
    },
    'last-plate'() {
      return sequence(2.8,[[.28,()=>audio.skree(under)],[2.45,()=>audio.clank(under)]],
        u=>{ factory.plates[5].open=ease(u); });
    },
    'look-into-hold'() {
      aimRim();
      return animate(9.4,u=>{
        d.fig.group.rotation.x=.22*ease(u*2);
        m.fig.group.rotation.x=.12*ease(u*3);
      });
    },
    intercom(_,ctx) { audio.paCrackle(W(nearestPA(ctx.camera))); },
    'cargo-gears'() { return sequence(2.65,[.2,.56,.88,1.15,1.39,1.59,1.78,1.95].map(t=>[t,click(.28)])); },
    'address-hold'() { aim(d,drain,-1); d.fig.group.rotation.x=.28; },
    'ceiling-warning'(_,ctx) { return anticipate(ctx.camera); },
    'ceiling-break'(_,ctx) { return flight(ctx.player); },
    'moss-checks-space'() {
      aim(m,rim[0],1.3);
      return sequence(1.5,[[.93,()=>aim(m,k,1.2)]]);
    },
    drawer() {
      aim(k,deskAt(-.6,0,-.3),.8);
      k.face=null;
      const handle=()=>deskAt(-.6,.6,stage.drawer.position.z-.28);
      return sequence(1.6,[[.17,()=>audio.drawer(W(handle()))]],
        u=>{openDrawer(u*2); setHands(k,0,handle(),ease(u*8)*ease((1-u)*5));});
    },
    carton() {
      stage.items.carton.visible=true;
      go(d,[officeMarks[2]],1.75,stage.office.position);
      go(m,[officeMarks[1]],1.5,stage.office.position);
      return reach(k,()=>deskAt(-.45,.83,.04),1.15,0);
    },
    'drawer-goods'() {
      const goods=['keys','cash','sticker0','sticker1','sticker2','sticker3'];
      return sequence(4.3,goods.map((name,i)=>[.34+i*.51,()=>{
        const item=stage.items[name]; item.visible=true;
        if (i===0) audio.tink(W(drop.clone().setY(.88)));
      }]),(_,age)=>{
        const phase=clamp((age-.14)/.51,0,goods.length-.01);
        const item=stage.items[goods[Math.floor(phase)]];
        const p=item.position.clone();
        setHands(k,0,deskAt(p.x,p.y+.025,p.z),.95*Math.sin((phase%1)*Math.PI));
      });
    },
    'light-up'() {
      pickUp(k,stage.ash,V(.014,-.071,.048));
      return sequence(1.1,[[.34,()=>audio.lighter(W(head(k)))]],u=>{
        const p=head(k).add(V(.06,-.08,.13).applyAxisAngle(up,k.yaw)); setHands(k,1,p,ease(u*5)*ease((1-u)*3));
      });
    },
    'lean-back'() { k.fig.pose='lounge'; aim(k,m,1.35); k.face=null; },
    'steal-packs'() {
      return sequence(2.65,[[.67,()=>jacketPacks(true)],[2,()=>{aim(d,m); d.fig.pose='stand';}]],
        (u)=>setHands(d,0,d.p.clone().lerp(deskAt(-.45,.82,.05),.67).setY(lerp(.85,1.14,u)),Math.sin(u*Math.PI)));
    },
    survey({cue}) {
      const { seconds,subtitles }=jettisonCues[cue];
      return sequence(seconds,[
        [0,()=>aim(m,drain,-3)],
        [subtitles[1].at,()=>aim(m,WL.freedom,3)],
        [subtitles[2].at,()=>aim(m,drop,10)],
        [subtitles[3].at,()=>aim(m,d)],
        [seconds-1.1,()=>aim(m,k,1.12)],
      ]);
    },
    'keys-to-moss'() { aim(m,k,1.1); return tossKeys(k,m); },
    drag() {
      return reach(k,()=>head(k).add(V(.09,-.105,.11).applyAxisAngle(up,k.yaw)),1.28);
    },
    'keys-to-keaten'() { return tossKeys(m,k); },
    'drop-pack'() {
      const start=root.worldToLocal(stage.pack.getWorldPosition(V()));
      d.fig.group.rotation.x=.11;
      putOnFloor(stage.pack,start);
      return sequence(1.4,[[.54,()=>audio.tink(W(d.p))]],(_,age)=>{
        const u=clamp(age/.54,0,1);
        stage.pack.position.copy(start).add(V(.22*u,0,.09*u));
        stage.pack.position.y=lerp(start.y,.023,u*u);
        stage.pack.rotation.z=u*2.3;
        d.fig.group.rotation.x=.12*Math.sin(age*16)*(1-clamp(age/1.4,0,1));
      });
    },
    'point-moss'() { return reach(k,()=>k.p.clone().lerp(m.p,.26).setY(1.21),1.06,0); },
    'take-cigarette'() {
      return sequence(1,[[.51,()=>pickUp(m,stage.stolen)]],u=>{
        const p=m.p.clone().lerp(d.p,.38).setY(1); setHands(m,1,p,Math.sin(Math.PI*u));
      });
    },
    'distant-voice'() { return sequence(.55,[[.38,()=>aim(d,drain,-4)]]); },
    'back-to-chair'() { aim(d,k,1.2); },
    cookie() {
      const start=d.p.clone().add(V(-.09,.42,.25));
      putOnFloor(stage.cookie,start);
      return sequence(1.3,[[.36,()=>{ audio.tch(W(start),.18); aim(d,start,0); }]],u=>{
        const v=ease(u*2.7);
        stage.cookie.position.copy(start).add(V(v*.12,0,v*.27));
        stage.cookie.position.y=.026+.40*(1-v)*(1-v);
        stage.cookie.rotation.set(v*7,v*5,0);
      });
    },
    'grab-cookie'() {
      const point=stage.cookie.position.clone();
      d.fig.pose='crouch';
      return sequence(1.05,[[.65,()=>{pickUp(d,stage.cookie);d.fig.pose='stand';}]],
        u=>setHands(d,1,point,Math.sin(Math.PI*u)));
    },
    'extract-fortune'() {
      const lips=()=>head(d).add(V(.025,-.125,.10).applyAxisAngle(up,d.yaw));
      return sequence(5,[[.18,()=>{ stage.cookie.visible=false;audio.cronch(W(lips())); }],
        [2.05,()=>{d.fig.talk(1.28);d.fig.talkLevel=.37;}],
        [2.9,()=>putOnFloor(stage.fortune,lips())],[4.30,()=>pickUp(d,stage.fortune)]],(_,age)=>{
        const u=ease((age-2.85)/1.45);
        if (age>=2.9 && age<4.3) {
          const from=lips(), to=wrist(d).add(V(-.02,.035,.04));
          stage.fortune.position.lerpVectors(from,to,u);
          stage.fortune.rotation.set(0,u*2.8,.28);
          setHands(d,1,from,Math.sin(u*Math.PI));
        }
      },()=>{d.fig.talkLevel=undefined;});
    },
    'read-fortune'({cue}) {
      d.fig.lookAt=stage.fortune.getWorldPosition(V());
      return reach(d,()=>d.p.clone().add(V(-.13,1.34,-.18)),jettisonCues[cue].seconds);
    },
    'lower-cigarette'() { aim(k,d); k.face=null; },
    onboarding() {
      aim(d,relay,0); aim(k,relay,0); k.face=null;
      return sequence(4,[[.09,()=>{factory.power=.19;}],
        [.23,()=>{factory.power=.31;screens('onboard');audio.ding(W(relay));}]]);
    },
    'warn-keaten'() { aim(m,k); return reach(m,()=>m.p.clone().lerp(k.p,.22).setY(1.35),.68); },
    'pink-slip'() {
      return sequence(1.4,[[.13,()=>audio.drawer(W(drop))],[.72,()=>{stage.items.slip.visible=true;}]],
        u=>stage.slipDrawer.position.z=lerp(-.1,-.4,ease(u*1.5)));
    },
    'back-from-slip'() { go(d,[officeMarks[2].clone().add(V(.28,0,.4))],.95,k); },
    rise() {
      go(k,[deskAt(.98,0,.23)],1.55,d);
      aim(k,d);
    },
    'lay-slip'() {
      stage.items.slip.visible=true;
      aim(k,d);
      return reach(k,()=>deskAt(.36,.81,.17),1.28,0);
    },
    'reach-pen'() {
      stage.fortune.visible=false; penTo(m); aim(d,m);
      go(d,[deskAt(.07,0,.82)],1.55,m);
      go(m,[deskAt(-.86,0,.57)],1.1,d);
    },
    'pull-pen'() {
      aim(m,d);
      return reach(m,()=>m.p.clone().add(V(-.10,1.29,.15)),.73);
    },
    transaction() {
      let from, to;
      return sequence(5.5,[
        [.55,()=>pickUp(d,stage.wallet)],
        [1.48,()=>{ from=wrist(d);to=wrist(m,0);stage.bills.at(-1).visible=false;putOnFloor(stage.dollar,from); }],
        [2.4,()=>{
          m.fig.hold(stage.dollar,'L',V(.03,-.078,.075)); penTo(d);
          factory.setClock('3:17 AM');
        }],
        [3.05,()=>{ stage.dollar.visible=false; aim(d,stage.items.slip.getWorldPosition(V()).sub(WORKS),0); }],
        [4.63,()=>{ penTo(m); stage.items.slip.rotation.z=.14; }],
        [5.05,()=>penTo(null)],
      ],(_,age)=>{
        if (age>=1.48 && age<2.4) {
          const u=ease((age-1.48)/.92);
          stage.dollar.position.lerpVectors(from,to,u);
          stage.dollar.position.y+=Math.sin(u*Math.PI)*.14;
          stage.dollar.rotation.set(.42,u*2,0);
          setHands(m,0,to,.93);
        }
        if (age>=3.05 && age<4.63) setHands(d,1,deskAt(.37+.043*Math.sin(age*13),.825,.16),.98);
      });
    },
    'count-eleven'() {
      pickUp(d,stage.wallet);
      return sequence(2.6,[[.24,()=>aim(d,d.p.clone().add(V(.14,0,-.3)),1.16)],
        [1.45,()=>{aim(k,m);k.fig.lookAt=W(deskAt(-.44,.8,.1));}],
        [2.32,()=>{stage.wallet.visible=false;aim(d,deskAt(.35,0,.15),.84);}]],
        (u,age)=>{
          if(age<1.75) setHands(d,1,d.p.clone().add(V(.06,1.2,.23+.04*Math.sin(u*26))),.95);
          const current=Math.floor(ease(u*1.6)*11);
          stage.bills.forEach((bill,i)=>{bill.rotation.x=i<current ? -.4 : .04;});
        });
    },
    bolt() { go(d,[V(-3.3,0,-5.65),runEnd],4.75); aim(m,d); },
    'procedural-error'() {
      screens('error'); factory.alarm=.58;
      aim(k,runEnd); aim(m,runEnd);
      return sequence(6.2,[[1.05,click(.4)],[3.64,click(.34)]],
        u=>{factory.power=lerp(.31,.105,ease(u));factory.alarm=lerp(.58,.39,ease(u));});
    },
    'stop-running'() { aim(d,k); d.fig.group.rotation.x=.10; },
    'last-clicks'() {
      return sequence(6.6,[[.18,click(.37)],[1.29,click(.30)],[3.08,click(.25)],[5.37,click(.19)],
        [6.26,()=>audio.chnk(under)]],u=>{
        factory.power=lerp(.105,0,ease(u)); factory.alarm=lerp(.39,.36,ease(u));
      });
    },
  };

  const director=new SceneDirector({
    id:SCENE_IDS.jettison, beats:jettisonBeats, restore,
    actions:{ dialogue:speech.dialogue,blocking:({name,cue},ctx)=>actions[name]({cue},ctx) },
  });

  function activate(checkpoint=director.checkpoint) {
    if (active && checkpoint===director.checkpoint) return;
    stage=props(); active=true;
    restore(checkpoint);
  }
  function start(context,{replay=director.complete}={}) {
    if (director.running || running) return false;
    activate();
    prepare();
    if (recordings.every(cue=>audio.dialogueBuffers?.get(cue.media.file))) return director.start(context,{replay});
    running={replay,age:0}; return true;
  }
  function prepare() {
    if (audio.E.ctx && !recordQueue) { recordQueue=true; audio.prepareDialogue(recordings); }
  }
  function leave() {
    running=false;
    if (!active) return;
    director.suspend();
    restoreKeys();
    resetStage(); speech.clear();
    active=false;
  }
  function restoreKeys() {
    if (!stage) return;
    const key=stage.items.keys;
    if (key.userData.deskPoint) {
      stage.desk.add(key); key.position.copy(key.userData.deskPoint);
      key.rotation.set(0,0,0);
    }
  }
  function update(dt,t,context) {
    if (!active) return;
    const { camera,player,busy,reading }=context;
    if (factory.pit.open && player.position.y<WORKS.y-2.35) {
      const dx=player.position.x-WORKS.x-drain.x, dz=player.position.z-WORKS.z-drain.z;
      if (Math.hypot(dx,dz)<WL.plateR+.2) {
        // Use a clear rim landing in the same hall and keep the player's look direction.
        player.teleport(W(V(-6.35,0,3.07)),player.yaw,player.pitch,{grounded:true});
      }
    }
    hands=[];
    if (!busy && !reading) {
      if (running) {
        running.age+=dt;
        if (running.age>3 || recordings.every(cue=>audio.dialogueBuffers?.get(cue.media.file))) {
          director.start(context,{replay:running.replay});
          running=false;
        }
      }
      director.update(dt,context);
    }
    stage.hold.update(dt,t);
    const local=camera.position.clone().sub(WORKS);
    for (const a of actors) a.update(dt,t,camera.position,local);
    if (upwardLook) {
      for (const actor of [m,d]) actor.fig.head.rotation.x=lerp(actor.fig.head.rotation.x,-.93,upwardLook);
    }
    for (const [a,i,at,weight] of hands) directHand(a.fig.rig,i,at,weight);
    speech.present(camera,{hidden:busy||reading,distance:64});
  }
  function arrival() {
    const [pos,yaw,pitch]=arrivals[director.checkpoint];
    return {pos:W(pos),yaw,pitch};
  }

  let hiddenTableau;
  function showTableau(show) {
    if(show && hiddenTableau) {
      for(const mesh of hiddenTableau) mesh.visible=true;
      hiddenTableau=null;
      if(stage)stage.officeBody.off=!stage.office.visible;
    } else if(!show && stage && !hiddenTableau) {
      hiddenTableau=[stage.office,stage.hole,stage.ceiling,stage.hold.group,stage.ash,stage.pack,stage.secondPack]
        .filter(mesh=>mesh.visible);
      for(const mesh of hiddenTableau)mesh.visible=false;
      stage.officeBody.off=true;
    }
  }
  return {director,activate,start,leave,update,arrival,prepare,showTableau,
    get active(){return active;}, get playing(){return !!running||director.running;},
    get speaking(){return speech.speaking;},
  };
}
