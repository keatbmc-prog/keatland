// Run against a served production build with Playwright and Chromium installed.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';

const require=createRequire(import.meta.url);
const { chromium,devices }=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { defaultBrowserType,...phone }=devices['iPhone 13'];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const base=process.argv[2] || 'http://127.0.0.1:4176/';
const errors=[];
const key='keatland:scene:motors-works-jettison-v1';
const pickups=JSON.parse(await readFile(new URL('../src/zones/works/jettisonRecordings.json',import.meta.url)));
const files=[...new Set(Object.values(pickups).map(cue=>cue.media.file))];
const decoded=names=>{
  const {wAudio}=window.__keatland.works;
  return wAudio.E.ctx?.state==='running' && names.every(name=>wAudio.dialogueBuffers?.get(name));
};

async function open(context,path) {
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.stack));
  await page.goto(new URL(path,base).href);
  await page.waitForFunction(()=>window.__keatland?.ready ||
    /went wrong/.test(document.querySelector('#enter-status').textContent),null,{timeout:120_000});
  assert.equal(await page.evaluate(()=>!!window.__keatland?.ready),true,errors.join('\n'));
  await page.evaluate(()=>window.__keatland.pause());
  return page;
}

try {
  const desktop=await browser.newContext({viewport:{width:1060,height:690},deviceScaleFactor:1});
  const page=await open(desktop,'?q=mobile&realm=works&checkpoint=jettison');
  await page.locator('#enter-status').click();
  await page.evaluate(()=>window.__keatland.advance(.08));
  await page.waitForFunction(decoded,files,{timeout:60_000,polling:120});
  const result=await page.evaluate(key=>{
    const game=window.__keatland;
    const {works,player,camera}=game;
    const {factory,jettisonDirector:director}=works;
    const {keaten,dale,moss}=works.cast;
    const cues=[];
    const dialogue=works.wAudio.dialogue.bind(works.wAudio);
    const ctx=works.wAudio.E.ctx;
    const createFilter=ctx.createBiquadFilter.bind(ctx);
    works.wAudio.dialogue=(cue,position,options)=>{
      const filters=[];
      ctx.createBiquadFilter=()=>{
        const filter=createFilter();
        filters.push(filter);
        return filter;
      };
      try {
        const sound=dialogue(cue,position,options);
        cues.push({
          speaker:cue.speaker,text:cue.text,duration:sound?.duration,expected:cue.seconds,
          pa:options.pa,filters:filters.map(filter=>filter.type),source:position().toArray(),
        });
        return sound;
      } finally { delete ctx.createBiquadFilter; }
    };
    const caption=document.querySelector('.reception-caption');
    const placeholder=caption.querySelector('.placeholder');
    const captions=new Set();
    let sawPlaceholder=false;
    const marks=new Set(), lids=new Set(), bolts=new Set();
    const clock=[],displays=[];
    const setClock=factory.setClock,showPersonnel=factory.showPersonnel;
    factory.setClock=time=>{clock.push(time);setClock(time);};
    factory.showPersonnel=state=>{displays.push(state);showPersonnel(state);};
    const evidence={};
    const view=[player.yaw,player.pitch];
    let checked=false, landed=false, movingAt, turnedAway=false, tick;
    const soundEvents=[];
    for (const method of ['ceilingFracture','ceilingStrain','ceilingBreak','ceilingDebris','furnitureImpact','duckMachinery']) {
      const original=works.wAudio[method].bind(works.wAudio);
      works.wAudio[method]=(...args)=>{
        soundEvents.push({method,tick,y:args[0]?.y,value:args[0]});
        return original(...args);
      };
    }
    for(let i=0;i<3400&&!director.complete;i++) {
      tick=i*.1;
      works.update(.1,game.state.t+tick,player,camera);
      marks.add(director.checkpoint);
      if (!caption.hidden) {
        sawPlaceholder ||= !placeholder.hidden;
        if (cues.at(-1)?.text.startsWith('I have been robbed')) captions.add(caption.firstChild.textContent);
      }
      factory.cjpValves.forEach((v,index)=>{if(v.rotation.z<-.8)lids.add(index);});
      factory.bolts.forEach((b,index)=>{if(b.open>.8)bolts.add(index);});
      evidence.recess ||= factory.button.position.z<.13;
      const office=works.root.getObjectByName('works:chair-keat-office');
      const hold=works.root.getObjectByName('works:hold');
      if (hold?.visible && !office.visible) evidence.holdBeforeImpact=true;
      if (office?.visible) {
        if(office.position.y>2) evidence.airborne ||= Math.abs(keaten.p.y-office.position.y)<.14 && keaten.fig.pose==='lounge';
        if(!factory.roofHatch.visible && office.position.y===0) landed=true;
        if(director.checkpoint==='chair-keat' && moss.face?.x===-6.7) {
          checked=true;
          evidence.checkedAfterImpact ||= landed;
        }
      }
      if(factory.pit.open&&!movingAt) {
        movingAt=player.position.clone();
        player.keys.add('KeyW'); game.advance(.20); player.keys.delete('KeyW');
        evidence.walked=movingAt.distanceTo(player.position)>.12;
        evidence.sameLook=view[0]===player.yaw&&view[1]===player.pitch;
        player.position.set(-501,-302.5,-598.6);
        works.update(.016,game.state.t+tick,player,camera);
        evidence.recovered=player.position.y===-300 && player.yaw===view[0] && player.pitch===view[1];
      }
      if (!turnedAway && director.checkpoint==='jettison-hold') {
        game.look(Math.PI,0);
        turnedAway=true;
      }
      const crack=works.root.getObjectByName('works:ceiling-fracture');
      if (crack?.visible) {
        evidence.warning ||= factory.roofHatch.visible && !office.visible &&
          moss.fig.head.rotation.x<-.73 && dale.fig.head.rotation.x<-.73;
      }
      evidence.activationAlarm ||= director.checkpoint==='activation' && factory.alarm>.5;
      if (player.impactShake>.016) {
        const aim=camera.quaternion.clone(), pos=camera.position.clone();
        player.applyCamera(0);
        evidence.shook ||= player.yaw===Math.PI && player.pitch===0 &&
          camera.quaternion.angleTo(aim)<.00001 && camera.position.distanceTo(pos)>.002;
        player.impactShake=0;
      }
      evidence.pinkSlip ||= !!office?.getObjectByName('works:desk-slip').visible &&
        director.checkpoint==='employment';
      evidence.ran ||= director.checkpoint==='employment'&&dale.p.x>3;
    }
    return {
      cues,marks:[...marks],lids:[...lids],bolts:[...bolts],evidence,checked,clock,displays,
      captions:[...captions],sawPlaceholder,soundEvents,
      state:[factory.power,factory.conveyorPower,factory.pressure,factory.pit.open],
      locked:works.hint({position:factory.freedomHandle.clone().add(works.root.position).setY(-300)}) !== 'back to the corridor',
      complete:director.complete,saved:localStorage.getItem(key),
      errorScreen:factory.screens[1].canvas.getContext('2d').getImageData(0,0,512,384).data.some((v,i,a)=>i%4===0&&v>220&&a[i+1]<120),
    };
  },key);
  assert.deepEqual(result.marks,['control-panel','activation','jettison-hold','chair-keat','employment','complete']);
  assert.deepEqual(result.lids,[0,1,2]); assert.deepEqual(result.bolts,[0,1,2]);
  for(const label of ['recess','holdBeforeImpact','airborne','checkedAfterImpact','walked','sameLook','recovered','pinkSlip','ran','warning','activationAlarm','shook'])
    assert.equal(result.evidence[label],true,label);
  const event=method=>result.soundEvents.find(item=>item.method===method);
  const warning=event('ceilingFracture'), collapse=event('ceilingBreak'), impact=event('furnitureImpact');
  assert.ok(collapse.tick-warning.tick>=2.55 && collapse.tick-warning.tick<=2.75);
  assert.ok(event('ceilingStrain').tick>warning.tick && event('ceilingStrain').tick<collapse.tick);
  assert.ok(impact.tick>collapse.tick+1 && warning.y>impact.y+10);
  assert.ok(result.soundEvents.some(item=>item.method==='duckMachinery' && item.value>2 && item.tick===collapse.tick));
  assert.ok(result.soundEvents.some(item=>item.method==='ceilingDebris' && item.tick>impact.tick));
  assert.equal(result.cues.length,91);
  assert.deepEqual(result.clock,['3:16 AM','3:17 AM']);
  assert.deepEqual(result.displays,['normal','onboard','error']);
  assert.equal(Object.keys(pickups).length,91);
  assert.equal(result.sawPlaceholder,false);
  assert.equal(result.captions.length,4);
  for (const cue of result.cues) {
    assert.ok(Math.abs(cue.duration-cue.expected)<.01,cue.text);
    assert.equal(cue.pa,['Intercom','Yesterkeat'].includes(cue.speaker),cue.text);
    assert.deepEqual(cue.filters,cue.speaker==='Intercom' ? ['bandpass'] : [],cue.text);
    if (cue.speaker==='Distant voice') assert.ok(cue.source[1]<-310,cue.text);
  }
  assert.equal(result.cues.filter(cue=>cue.speaker==='Intercom').length,3);
  assert.deepEqual(result.cues.slice(-2).map(cue=>cue.text),['…I fucked it up, didn’t I.','First day jitters.']);
  assert.deepEqual(result.state,[0,0,0,true]);
  assert.ok(result.complete&&result.checked&&result.errorScreen&&result.locked);
  assert.equal(result.saved,null);
  await desktop.close();
  console.log('PASS desktop CJP playback, directional warning, bounded away-facing delay, impact, and 91 dialogue cues');

  const mobile=await browser.newContext({...phone,deviceScaleFactor:1,reducedMotion:'reduce'});
  await mobile.addInitScript(()=>{
    if(localStorage.length) return;
    for(const id of ['motors-works-opening-v1','motors-works-accumulation-v1'])
      localStorage.setItem('keatland:scene:'+id,JSON.stringify({checkpoint:'complete',completed:true}));
    localStorage.setItem('keatland:scene:motors-works-part-five-a-v1',
      JSON.stringify({checkpoint:'human-resources',completed:false}));
    localStorage.setItem('keatland.player-session.v1',JSON.stringify({
      realm:'works',pos:[-486.9,-300,-604.4],yaw:-2,pitch:.14,encounter:'partFive',visited:['works'],
    }));
  });
  let returning=await open(mobile,'?q=mobile');
  await returning.locator('[data-arrival=continue]').tap();
  const handoff=await returning.evaluate(key=>{
    const game=window.__keatland;
    const {works,player,camera}=game;
    const label=works.sceneHint(player);
    const started=works.startScene(player,label,camera);
    let aimed=false, elapsed=0, fracture, collapse, impact, shake;
    for (const [method,record] of [
      ['ceilingFracture',()=>{fracture=elapsed;}],
      ['ceilingBreak',()=>{collapse=elapsed;}],
      ['furnitureImpact',()=>{impact=elapsed;}],
    ]) {
      const original=works.wAudio[method].bind(works.wAudio);
      works.wAudio[method]=(...args)=>{record();return original(...args);};
    }
    for(let i=0;i<3500&&works.jettisonDirector.checkpoint!=='employment';i++) {
      if (!aimed && works.jettisonDirector.checkpoint==='jettison-hold') {
        works.factory.roofHatch.geometry.computeBoundingSphere();
        const target=works.factory.roofHatch.geometry.boundingSphere.center.clone();
        works.factory.roofHatch.localToWorld(target);
        camera.lookAt(target);
        aimed=true;
      }
      elapsed=i*.1;
      works.update(.1,game.state.t+elapsed,player,camera);
      if (impact!==undefined && shake===undefined) shake=player.impactShake;
    }
    dispatchEvent(new PageTransitionEvent('pagehide'));
    const progress=JSON.parse(localStorage.getItem(key));
    const session=JSON.parse(localStorage.getItem('keatland.player-session.v1'));
    return {progress:[label,started,works.partFiveDirector.complete,progress.checkpoint,session.encounter],fracture,collapse,impact,shake};
  },key);
  assert.deepEqual(handoff.progress,['resume Part Five A',true,true,'employment','jettison']);
  assert.ok(handoff.collapse-handoff.fracture>=1.9 && handoff.collapse-handoff.fracture<=2.1,JSON.stringify(handoff));
  assert.ok(handoff.impact>handoff.collapse+1 && handoff.shake>=0 && handoff.shake<.025);
  await returning.close();
  returning=await open(mobile,'?q=mobile');
  await returning.locator('[data-arrival=continue]').tap();
  const stage=await returning.evaluate(()=>{
    const game=window.__keatland;
    const {works}=game;
    const office=works.root.getObjectByName('works:chair-keat-office');
    return [game.realm,works.sceneHint(game.player),works.jettisonDirector.checkpoint,works.factory.pit.open,office.visible];
  });
  assert.deepEqual(stage,['works','resume Cathartic Jettison Protocol','employment',true,true]);
  await returning.evaluate(()=>{
    const game=window.__keatland;
    game.worksOut();game.advance(1);
    game.worksIn();game.advance(1);
    const {works,player,camera}=game;
    const mark=works.checkpointArrival('jettison');
    player.teleport(mark.pos,mark.yaw,0,{grounded:true});
    works.startScene(player,works.sceneHint(player),camera);
    game.advance(.1);
  });
  await returning.waitForFunction(decoded,files,{timeout:60_000,polling:150});
  await returning.evaluate(()=>{
    const game=window.__keatland;
    const {works,player,camera}=game;
    for(let i=0;i<1300&&!works.jettisonDirector.complete;i++) works.update(.1,game.state.t+i*.1,player,camera);
    dispatchEvent(new PageTransitionEvent('pagehide'));
  });
  assert.equal(await returning.evaluate(key=>JSON.parse(localStorage.getItem(key)).checkpoint,key),'complete');
  await returning.close();
  returning=await open(mobile,'?q=mobile');
  await returning.locator('[data-arrival=revisit]').tap();
  await returning.locator('[data-experience=scene-jettison]').tap();
  const replay=await returning.evaluate(()=>{
    const game=window.__keatland;
    const {works,player,camera}=game;
    const label=works.sceneHint(player);
    const started=works.startScene(player,label,camera);
    for(let i=0;i<35;i++) works.update(.1,game.state.t+i*.1,player,camera);
    return [label,started,works.runningScene,works.jettisonDirector.checkpoint,
      works.jettisonDirector.hasCompleted,works.factory.pit.open,works.factory.roofHatch.visible];
  });
  assert.deepEqual(replay,['replay Cathartic Jettison Protocol',true,'jettison','control-panel',true,false,true]);
  assert.deepEqual(errors,[]);
  console.log('PASS mobile Part Five A handoff, checkpoint restoration, portal round-trip, page closure and replay from Revisit Experiences');
} finally {
  await browser.close();
}
