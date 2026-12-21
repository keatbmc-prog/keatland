import * as THREE from 'three';
import { V } from '../../story/kit.js';
import { SceneDirector } from '../../story/live/director.js';
import { SCENE_IDS } from '../../story/live/sceneProgress.js';
import { buildLiveDialogue } from '../../story/live/dialogue.js';
import { directHand } from '../../characters/rig.js';
import { cigarette } from '../../story/figures.js';
import { buildRockBottomFilm } from './rockBottomFilm.js';
import { buildRockBottomScenery, placard, slab, QUARRY_X, quarryArrival, quarryMarks, roadArrival } from './rockBottomScenery.js';
import { rockBottomBeats, rockBottomCues } from './rockBottomScene.js';
import { WL, WORKS } from './layout.js';

const W=p=>p.clone().add(WORKS);
const q=p=>p.clone().add(V(QUARRY_X,0,0));
const ease=t=>THREE.MathUtils.smoothstep(t,0,1);
const mix=THREE.MathUtils.lerp;
const lane=WL.freedom.z;
const entry=V(17.45,0,lane);
const roadStop=V(39,0,lane);
const factoryMarks=[V(7.9,0,-5.3),V(6.1,0,-7.4),V(9.5,0,-7.2)];
const loungeMarks=[V(-5.7,0,-6.1),V(-7.65,0,-4.05),V(5.2,0,-6.8)];
const pit=V(-2,0,-11.2);

export function buildRockBottom({root,factory,cast,collision,quality,audio,surface,jettison}) {
  const {keaten:k,moss:m,dale:d}=cast;
  const actors=[k,m,d];
  const byRole={Keaten:k,Moss:m,Dale:d};
  const recordings=rockBottomBeats.map(beat=>beat.steps.flatMap(step=>step.actions
    .filter(action=>action.type==='dialogue')
    .flatMap(({id})=>{
      const cue=rockBottomCues[id];
      return cue.media?[cue,...(cue.additionalVoices??[])]:[];
    })));
  let props, active=false, mode='factory', filmPanel='title', filmCaption='', filmTime=0;
  let slideAge=null, blastAge=null, filmReveal=null, door=0;
  let heldMotion, pending=null, prepared=-1;
  let handTargets=[];
  const voice=buildLiveDialogue({
    cues:rockBottomCues,sound:audio,surface,actors:{Keaten:k.fig,Moss:m.fig,Dale:d.fig},
    actorFor:cue=>cue.projected?[]:cue.speaker==='Keaten and Moss'?[k.fig,m.fig]:[byRole[cue.speaker]?.fig],
    sourceFor(cue,{camera}) {
      if (props?.film.group.visible) return W(props.film.lens.clone().add(props.film.group.position));
      if (mode==='road') return W(V(15,9,lane));
      if (mode==='quarry') return W(q(cue.speaker==='Distant voice'?pit:V(2,2,-8.9)));
      return W(factory.speakers.reduce((a,b)=>W(a).distanceToSquared(camera.position)<W(b).distanceToSquared(camera.position)?a:b));
    },
  });

  collision.addGround((x,z)=>{
    if (!active || !props?.quarry.visible) return null;
    const lx=x-WORKS.x-QUARRY_X, lz=z-WORKS.z;
    return Math.abs(lx)<19.25&&lz>-11.42&&lz<21 ? WORKS.y : null;
  });
  collision.addGround((x,z)=>{
    if (!active || !props?.road.visible) return null;
    const lx=x-WORKS.x, lz=z-WORKS.z;
    if(lx<18.94||lx>57||Math.abs(lz-lane)>13.9) return null;
    return WORKS.y+.047*(Math.abs(lz-lane)<3.08?1:0);
  });

  function setup() {
    if (props) return;
    const scenery=buildRockBottomScenery(root,quality);
    const film=buildRockBottomFilm(root,quality.mobile);
    const mat=color=>new THREE.MeshStandardMaterial({color,roughness:.76});
    const shovel=new THREE.Group();
    slab(shovel,V(0,.12,0),V(.052,.93,.052),mat(0x785435));
    slab(shovel,V(0,-.46,0),V(.22,.29,.065),mat(0x696967));
    const clone=shovel.clone();
    for (const [actor,tool] of [[k,shovel],[d,clone]]) actor.fig.hold(tool,'R',V(.02,-.13,.06));
    const foil=slab(root,V(),V(.12,.12,.07),mat(0xb0b0a5));
    const looseCigarette=cigarette();
    const smokeStack=new THREE.Group();
    for(let i=0;i<3;i++) {
      const stick=cigarette();stick.position.set((i-1)*.026,0,0);smokeStack.add(stick);
    }
    d.fig.head.add(smokeStack); smokeStack.position.set(0,-.11,.21);
    const badge=placard(root,V(),.27,['DALE','REGIONAL EXECUTIVE DEPUTY','OF SOMEDAT'],{bg:'#c6aa76'});
    const printer=new THREE.Group(); printer.position.set(12.3,0,-5); root.add(printer);
    slab(printer,V(0,.74,0),V(.92,.42,.63),mat(0x676862));
    slab(printer,V(0,.34,0),V(.81,.68,.55),mat(0x4c4740));
    const motto=placard(printer,V(.35,1.34,.2),2.7,['KEATLAND','WE FUNKT TONNE SHIT UP.','It’s doing jobs.']);
    const vest=slab(root,V(),V(.30,.37,.035),mat(0xdf702e));
    const remote=slab(root,V(),V(.13,.06,.1),mat(0x242929));
    const glasses=actors.map(actor=>{
      const obj=new THREE.Group();
      const shade=mat(0x191d21);
      for(const side of [-1,1]) slab(obj,V(side*.085,0,0),V(.148,.082,.027),shade);
      actor.fig.head.add(obj); obj.position.set(0,.03,.21);
      return obj;
    });
    const bookletTruck=placard(root,V(),.40,['MINING FIELD GUIDE','EXCAVATOR / FIG. 6'],{bg:'#9d7d49'});
    props={...scenery,film,paper:motto,printer,shovel,clone,bookletTruck,foil,looseCigarette,smokeStack,badge,vest,remote,glasses};
    for(const obj of [printer,foil,vest,remote,bookletTruck,badge]) obj.userData.collisionManaged=true;
  }

  function stand(actor,point,face) {
    actor.visible=true; actor.mode='ground'; actor.attach=null;
    actor.rest=actor.fig.pose='stand'; actor.fig.speed=0;
    actor.fig.group.rotation.set(0,0,0);
    actor.place(point);
    aim(actor,face);
  }
  function aim(actor,to) {
    const point=to?.p??to;
    if (!point) { actor.face=null; actor.fig.lookAt=null; return; }
    actor.face=point;
    actor.fig.lookAt=W(point.clone().add(V(0,1.35,0)));
  }
  function walk(actor,points,speed,target) {
    actor.go(points,{speed,rest:'stand',onArrive:()=>aim(actor,target)});
  }
  function hold(actor,obj,offset=V(.03,-.10,.05)) {
    actor.fig.hold(obj,'R',offset); obj.visible=true;
  }
  function tween(duration,frame,finish) {
    return {duration,update(_,time){frame(ease(time/duration),time);},
      finish(interrupted){if(!interrupted)finish?.();}};
  }
  function quarryCast() {
    actors.forEach((actor,i)=>stand(actor,q(quarryMarks[i]),q(V(-5,0,-13))));
    props.shovel.visible=props.clone.visible=true;
  }
  function swapWorld(next,player) {
    const prev=mode;
    mode=next;
    props.quarry.visible=mode==='quarry';
    props.road.visible=mode==='road';
    factory.group.visible=mode!=='quarry';
    jettison.showTableau(mode!=='quarry');
    props.film.group.position.x=mode==='quarry'?QUARRY_X:0;
    if (!player || (prev==='quarry')===(mode==='quarry')) return;
    const p=player.position.clone().sub(WORKS);
    if (mode==='quarry') {
      p.x=QUARRY_X+THREE.MathUtils.clamp(p.x,-18.5,18.5);
      p.z=THREE.MathUtils.clamp(p.z,-11,20);
    } else {
      p.x=THREE.MathUtils.clamp(p.x-QUARRY_X,-18.5,18.5);
      p.z=THREE.MathUtils.clamp(p.z,-20,20);
      // The central Works shaft is still open.
      if (Math.hypot(p.x-WL.drain.x,p.z-WL.drain.z)<6) p.x=-7.8;
    }
    p.y=0;
    const safe=collision.canStandAt(p.x+WORKS.x,WORKS.y,p.z+WORKS.z);
    player.teleport(W(safe?p:mode==='quarry'?q(quarryArrival):quarryArrival),player.yaw,player.pitch,{grounded:true});
  }
  function reset() {
    setup();
    filmReveal=slideAge=blastAge=null; filmTime=door=0;
    handTargets=[]; heldMotion=null;
    filmPanel='title'; filmCaption=''; props.film.screen.material.color.setScalar(1);
    const p=props;
    for (const item of [p.film.group,p.quarry,p.road,p.sign,p.shovel,p.clone,p.bookletTruck,p.foil,p.smokeStack,p.cords,
      p.vest,p.badge,p.remote,p.printer,p.paper,p.scrap,p.bubble,p.fissure,p.rubble,p.trade,p.desk,p.ladder,p.handbook,p.highway,
      p.cloud,p.end,...p.fragments.map(f=>f.m),...p.trucks,p.looseCigarette,...p.glasses].filter(Boolean)) item.visible=false;
    p.headquarters.visible=true; p.wreckage.visible=false;
    p.cloud.position.copy(p.headquarters.position); p.cloud.scale.setScalar(1);
    p.cords.position.set(-8,1,-9.7);
    p.flash.intensity=0; p.stairs.visible=true; p.stairs.scale.y=1; p.banks.scale.y=1;
    p.detector.visible=true;
    if (p.detector.parent!==p.booth) p.booth.add(p.detector);
    p.detector.position.set(.7,1.5,-.18); p.detector.rotation.set(Math.PI/2,0,0);
    factory.setFreedomDoor(0);
    factory.power=0;factory.conveyorPower=0;factory.alarm=0;
    swapWorld('factory');
  }
  function trashAt(count) {
    props.scrap.visible=true;
    props.trash.forEach(({obj,to,yaw},i)=>{
      obj.visible=i<count;
      obj.position.copy(to); obj.rotation.set(i*.3,yaw,i*.11);
    });
  }
  function charactersAt(points) { actors.forEach((actor,i)=>stand(actor,points[i],points[(i+1)%3])); }
  function restore(checkpoint) {
    if(!active) return;
    voice.clear();
    reset();
    const index=rockBottomBeats.findIndex(beat=>beat.id===checkpoint);
    if (index===0) { charactersAt(loungeMarks); return; }
    if(index>0&&index<=4) {
      swapWorld('quarry'); quarryCast();
      props.sign.visible=true;
      if(index>=3) trashAt(19);
      if(index>=4) props.desk.visible=true;
      return;
    }
    if(index===5) {
      factory.power=.12;factory.alarm=0;charactersAt(factoryMarks); return;
    }
    swapWorld('road');
    charactersAt([V(24,0,lane),V(22.5,0,lane+.75),V(23.3,0,lane-.85)]);
    door=1;factory.setFreedomDoor(1);
    if(checkpoint==='complete') {
      door=.02; factory.setFreedomDoor(door);
      props.headquarters.visible=false; props.wreckage.visible=true;
      props.cloud.visible=props.end.visible=true; props.cloud.scale.setScalar(1.7);
      charactersAt([V(45,0,lane),V(44,0,lane+.75),V(44.6,0,lane-.85)]);
    }
  }

  function dig(actor=d) {
    const at=actor.p.clone();
    aim(actor,q(pit));
    heldMotion={actor,age:0,duration:.65};
    audio.chnk(W(at));
  }
  function carryTo(actor,obj,point,seconds) {
    const from=actor.fig.arms[1].hand.getWorldPosition(V()).sub(WORKS);
    root.add(obj);
    obj.visible=true;
    return tween(seconds,u=>{
      obj.position.lerpVectors(from,point,u);
      obj.position.y+=Math.sin(u*Math.PI)*1.35; obj.rotation.y=u*4;
    });
  }
  const filmChange=panel=>()=>{filmPanel=panel;};
  const actions={
    'thread-film'() {
      filmTime=0;filmPanel='title';props.film.group.visible=true;
      audio.chnk(W(props.film.lens));
      actors.forEach(actor=>aim(actor,props.film.screen.position));
    },
    'film-mess':filmChange('mess'),
    'film-depth':filmChange('depth'),
    'film-deeper':filmChange('deeper'),
    'film-spiral':filmChange('spiral'),
    'film-stairs'(_,ctx) {
      filmPanel='stairs';filmReveal=0;
      swapWorld('quarry',ctx.player); quarryCast();
      props.banks.scale.y=.56;props.stairs.scale.y=.22;
      audio.chnk(W(q(quarryMarks[0])));
    },
    'film-strike'() { audio.chnk(W(props.film.screen.position)); },
    'film-end'() {
      filmPanel='end';filmCaption='';
      return tween(2.2,u=>props.film.screen.material.color.setScalar(1-.72*u),
        ()=>{props.film.group.visible=false;audio.chnk(W(q(quarryMarks[0])));});
    },
    sign() { props.sign.visible=true; dig(k); },
    'point-wall'() { aim(k,q(V(-8,2,-12))); },
    booklet() {
      hold(k,props.bookletTruck);
      const flight=carryTo(k,props.bookletTruck,d.p.clone().add(V(0,1.04,0)),.68);
      return {...flight,finish(interrupted){if(!interrupted)hold(d,props.bookletTruck);}};
    },
    dig() { props.bookletTruck.visible=false; dig(); },
    crack() { props.fissure.visible=true;audio.skree(W(q(pit))); },
    foil() { hold(d,props.foil); aim(d,k); },
    slide() {
      props.fissure.visible=props.rubble.visible=true;
      slideAge=0; props.foil.visible=false; audio.krang(W(q(pit)));
      walk(d,[q(V(-.6,0,-7.5))],3.6,k);
      walk(m,[q(V(-7,0,-6.5))],1.9,d);
    },
    pockets() {
      return tween(2.7,u=>trashAt(Math.floor(u*6)));
    },
    fill() {
      const start=props.trash.filter(item=>item.obj.visible).length;
      return tween(2.05,(u,time)=>{
        const count=Math.min(18,start+7);
        props.scrap.visible=true;
        for(let i=start;i<count;i++) {
          const item=props.trash[i], t=ease((time-(i-start)*.18)/.65);
          if(!t)continue;
          item.obj.visible=true;
          item.obj.position.lerpVectors(V(-6.1,1,-8.4),item.to,t);
          item.obj.position.y+=Math.sin(t*Math.PI)*1.15;
          item.obj.rotation.set(t*i,t*item.yaw,.3*t);
        }
      },()=>audio.thoom(W(q(pit))));
    },
    cords() { props.cords.visible=true; aim(k,q(V(-8,0,-9.7))); },
    'toss-cords'() {
      return tween(1.15,u=>{
        props.cords.position.lerpVectors(V(-8,1,-9.7),V(-2,.25,-11.2),u); props.cords.position.y+=2*Math.sin(Math.PI*u);
      },()=>{props.cords.visible=false;});
    },
    settle() { slideAge=null;trashAt(19);audio.konk(W(q(pit))); },
    bubble() {
      props.bubble.visible=true; audio.slurp(W(q(pit)));
      return tween(1.1,u=>props.bubble.scale.setScalar(.2+.85*u));
    },
    lighter() { hold(d,props.looseCigarette); audio.lighter(W(d.p)); },
    swat() {
      const flying=carryTo(d,props.looseCigarette,d.p.clone().add(V(.6,.04,.4)),.4);
      audio.tch(W(d.p)); return flying;
    },
    'move-away'() {
      props.looseCigarette.visible=false;
      actors.forEach((actor,i)=>walk(actor,[q(V(-6.6+i*1.75,0,-6+i*.45))],1.7,d));
    },
    projects() { aim(d,q(pit)); },
    'show-smokes'() { props.smokeStack.visible=true; },
    detector() {
      walk(d,[q(V(2.4,0,-7.9))],2.35,q(V(2,0,-9)));
      props.smokeStack.visible=false;
      return tween(2.8,()=>{},()=>{hold(d,props.detector);audio.drawer(W(d.p));});
    },
    'trade-slip'() { props.trade.visible=true; aim(m,q(V(2,0,-9))); audio.tink(W(d.p)); },
    'put-back'() {
      props.booth.add(props.detector);
      props.detector.position.set(.7,1.5,-.18); props.detector.rotation.set(Math.PI/2,0,0);
    },
    highway() {
      props.highway.visible=true; hold(d,props.vest);
      for(const actor of actors)aim(actor,q(V(1,0,16)));
    },
    trucks() {
      audio.whoosh(W(q(V(3,.3,16))));
      return tween(1.35,u=>props.trucks.forEach((truck,i)=>{truck.visible=true;truck.position.x=-17+u*35-i*2;}),
        ()=>props.trucks.forEach(truck=>{truck.visible=false;}));
    },
    hr() {
      props.highway.visible=false; props.vest.visible=false; props.desk.visible=true;
      stand(k,q(V(-6.6,1,-8.8)),d);
      stand(m,q(V(-8.7,0,-6.3)),k);
      stand(d,q(V(-4.8,0,-6.6)),k);
      audio.ding(W(q(V(-6,2,-8.8))));
    },
    handbook() { props.handbook.visible=true; aim(m,q(V(-6.7,.1,-8.7))); },
    ladder() { props.ladder.visible=true; aim(d,q(V(-6.7,1.3,-8.7))); },
    badge() {
      hold(d,props.badge); audio.drawer(W(d.p));
      return tween(1.5,()=>{},()=>{
        d.fig.pelvis.add(props.badge);
        props.badge.position.set(-.15,.36,.23); props.badge.rotation.set(0,0,-.12);
      });
    },
    return(_,ctx) {
      audio.tch(W(q(pit)),.54);
      return tween(2.45,(u)=>{
        props.banks.scale.y=1-.65*u;
        if(u>.57&&mode==='quarry'){
          swapWorld('factory',ctx.player);factory.power=.12;factory.alarm=0;charactersAt(factoryMarks);
          audio.tch(W(V(-1,0,1.4)),.57);
        }
      },()=>audio.tch(W(V(-1,0,1.4)),.41));
    },
    'notice-door'() {
      aim(k,WL.freedom);
      factory.freedomLight.intensity=11;
      factory.setClock('3:17 AM');
    },
    arms() {
      k.fig.pose='shrug';
      return tween(1.1,u=>{
        handTargets.push([k,0,k.p.clone().add(V(-.65,1.55,.35)),Math.sin(u*Math.PI)]);
        handTargets.push([k,1,k.p.clone().add(V(.65,1.55,.35)),Math.sin(u*Math.PI)]);
      },()=>{k.fig.pose='stand';});
    },
    'toward-door'() {
      walk(k,[V(13.7,0,-6.4),V(17.1,0,lane-1.05)],2.7,m);
      walk(m,[V(13.9,0,-5.5),V(16.1,0,lane+.1)],1.75,k);
      walk(d,[V(13.1,0,-7.5),V(15.1,0,lane-1.5)],1.8,k);
    },
    motto() { props.printer.visible=true;audio.drawer(W(props.printer.position));return tween(2,()=>{},()=>{props.paper.visible=true;}); },
    handle() {
      swapWorld('road');
      aim(k,WL.freedom);
      audio.chnk(W(factory.freedomHandle));
      return tween(2.7,u=>{
        door=.36*u;
        handTargets.push([k,1,factory.freedomHandle,1-u*.65]);
      });
    },
    squeeze() {
      walk(k,[entry,V(20.5,0,lane),V(24,0,lane)],3.85,V(28,0,lane));
      return tween(1.6,u=>{door=mix(.36,.77,u);});
    },
    follow() {
      walk(m,[entry,V(20.1,0,lane),V(22.5,0,lane+.75)],3.9,k);
      walk(d,[entry,V(20.5,0,lane),V(23.3,0,lane-.85)],4.25,k);
      return tween(1.45,u=>{door=mix(.77,1,u);});
    },
    sky() { return tween(2.8,()=>{},()=>{door=.04;audio.clank(W(WL.freedom));}); },
    walk() {
      for(const [i,actor] of actors.entries())walk(actor,[V(Math.min(47,actor.p.x+7.5+i),0,lane+(i-1)*.72)],2.37,V(53,0,lane));
    },
    stop() {
      audio.clank(W(V(52,1,lane)));
      for(const [i,actor] of actors.entries()){actor.path=[];aim(actor,V(16,9,lane+i));}
    },
    glasses() { props.glasses.forEach(obj=>{obj.visible=true;});hold(k,props.remote); },
    blast() {
      props.headquarters.visible=false;props.wreckage.visible=props.cloud.visible=true;
      blastAge=0;audio.krunk(W(V(17,9,lane)));audio.thoom(W(V(21,8,lane)));
    },
    platty() { hold(d,props.foil);audio.tink(W(d.p)); },
    'end-card'() { props.end.visible=true; aim(d,V(15,5,lane)); },
  };

  function playDialogue(args,ctx) {
    const cue=rockBottomCues[args.id];
    if(props.film.group.visible) filmCaption=cue.subtitles?.[0].text??cue.text;
    else {
      const speaker=byRole[cue.speaker];
      if(speaker) for(const actor of actors) if(actor!==speaker&&!actor.path.length) aim(actor,speaker);
    }
    const dialogue=voice.dialogue(args,ctx);
    let piece=0;
    return {...dialogue,
      update(dt,elapsed) {
        dialogue.update(dt,elapsed);
        if (!props.film.group.visible) return;
        while (cue.subtitles?.[piece+1]?.at<=elapsed) filmCaption=cue.subtitles[++piece].text;
      },
      finish(interrupted){dialogue.finish(interrupted);filmCaption='';},
    };
  }

  const director = new SceneDirector({
    id:SCENE_IDS.rockBottom,beats:rockBottomBeats,restore,
    actions:{stage:({action},ctx)=>actions[action](null,ctx),dialogue:playDialogue},
  });
  // Keep the current and next beat available without decoding every master on entry.
  function prepare(index) {
    if (!audio.E.ctx || prepared===index) return;
    prepared=index;
    const batch=[...(recordings[index]??[]),...(recordings[index+1]??[])];
    audio.prepareDialogue(batch);
    const keep=new Set(batch.map(cue=>cue.media.file));
    releasePacks(keep);
  }
  function releasePacks(keep) {
    for (const [file,buffer] of audio.dialogueBuffers??[]) {
      if (buffer && file.startsWith('story/audio/works-rock-bottom-') && !keep.has(file)) audio.dialogueBuffers.delete(file);
    }
  }
  function activate() {
    if(active)return;
    active=true; restore(director.checkpoint);
  }
  function start(ctx) {
    if(playing())return false;
    activate();
    const replay=director.complete;
    prepare(replay?0:director.index);
    if(replay && ctx.player.position.x>WORKS.x+19) {
      ctx.player.teleport(W(quarryArrival),ctx.player.yaw,ctx.player.pitch,{grounded:true});
    }
    pending={replay,elapsed:0};
    return true;
  }
  function playing() { return !!pending||director.running; }
  function leave() {
    if(!active)return;
    pending=null;director.suspend();voice.clear();reset();active=false;
    prepared=-1;releasePacks(new Set());
  }
  function update(dt,t,ctx) {
    if(!active)return;
    const {camera,player,busy,reading}=ctx;
    handTargets=[];
    if(!busy&&!reading) {
      if(pending) {
        pending.elapsed+=dt;
        if(pending.elapsed>=3||(recordings[pending.replay?0:director.index]??[]).every(cue=>audio.dialogueBuffers?.get(cue.media.file))) {
          director.start(ctx,pending);pending=null;
        }
      }
      director.update(dt,ctx);
      if (director.running) prepare(director.index);
    }
    if(props.film.group.visible) {
      filmTime+=dt;
      props.film.draw(filmTime,filmPanel,filmCaption);
      audio.projectorTick(dt,W(props.film.lens.clone().add(props.film.group.position)));
    }
    if(filmReveal!==null) {
      filmReveal+=dt;
      props.banks.scale.y=mix(.56,1,ease(filmReveal/12));props.stairs.scale.y=mix(.22,1,ease(filmReveal/7));
    }
    if(heldMotion) {
      const {actor,duration}=heldMotion;
      heldMotion.age+=dt;
      const u=Math.min(1,heldMotion.age/duration);
      handTargets.push([actor,1,actor.p.clone().add(V(.28,1.02+.6*Math.sin(Math.PI*u),-.56)),Math.sin(Math.PI*u)]);
      if(u===1)heldMotion=null;
    }
    if(slideAge!==null) {
      slideAge+=dt;
      for(const item of props.chunks) {
        const s=Math.min(1,slideAge*.52);
        item.m.position.set(item.x,.21+(item.y-.21)*(1-s*s),item.z+s*2);
        item.m.scale.setScalar(item.scale);item.m.rotation.x=s*item.spin;
      }
    }
    if(blastAge!==null) {
      blastAge+=dt;
      props.cloud.scale.setScalar(.45+Math.min(1.9,blastAge*.75));
      props.cloud.position.y=9+Math.min(10,blastAge*.9);
      props.flash.intensity=360*Math.exp(-blastAge*5);
      for(const {m:piece,vel,size} of props.fragments) {
        piece.visible=blastAge<3.8;
        piece.position.copy(props.headquarters.position).addScaledVector(vel,blastAge);
        piece.position.y=Math.max(.32,piece.position.y-blastAge*blastAge*4);
        piece.scale.setScalar(size);piece.rotation.set(blastAge*3,blastAge*2,0);
      }
    }
    if(mode==='road') {
      const p=player.position.clone().sub(WORKS);
      // The road sees the collapsed exterior. Keep the traversal geometry
      // available to a player who is still inside or returns through the door.
      factory.group.visible=props.headquarters.visible||p.x<WL.hx+.45;
      const near=Math.abs(p.x-WL.freedom.x)<1.7&&Math.abs(p.z-lane)<1.1;
      factory.setFreedomDoor(Math.max(door,near && director.index>=6 ? 1 : 0));
    }
    const camLocal=camera.position.clone().sub(WORKS);
    actors.forEach(actor=>actor.update(dt,t,camera.position,camLocal));
    for(const [actor,index,at,weight] of handTargets)directHand(actor.fig.rig,index,W(at),weight);
    voice.present(camera,{hidden:busy||reading,distance:85});
  }
  function arrival() {
    const beat=director.checkpoint;
    const pos=beat==='projection'?quarryArrival:
      beat==='road'?roadArrival:
      beat==='complete'?roadStop:
      beat==='escape'?V(5,0,-7.5):q(quarryArrival);
    return {pos:W(pos),yaw:beat==='escape'||beat==='road'||beat==='complete'?-Math.PI/2:0};
  }
  return {director,activate,start,leave,update,arrival,prepare,
    get active(){return active;},get mode(){return mode;},get playing(){return playing();},get speaking(){return voice.speaking;},
    get projecting(){return props?.film.group.visible??false;},
  };
}
