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
    works.wAudio.dialogue=(cue,position,options)=>{
      const sound=dialogue(cue,position,options);
      cues.push([cue.speaker,cue.text,!!sound,options.pa]);
      return sound;
    };
    const marks=new Set(), lids=new Set(), bolts=new Set();
    const clock=[],displays=[];
    const setClock=factory.setClock,showPersonnel=factory.showPersonnel;
    factory.setClock=time=>{clock.push(time);setClock(time);};
    factory.showPersonnel=state=>{displays.push(state);showPersonnel(state);};
    const evidence={};
    const view=[player.yaw,player.pitch];
    let checked=false, landed=false, movingAt;
    for(let i=0;i<3400&&!director.complete;i++) {
      const t=game.state.t+i*.1;
      works.update(.1,t,player,camera);
      marks.add(director.checkpoint);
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
        works.update(.016,t,player,camera);
        evidence.recovered=player.position.y===-300 && player.yaw===view[0] && player.pitch===view[1];
      }
      evidence.pinkSlip ||= !!office?.getObjectByName('works:desk-slip').visible &&
        director.checkpoint==='employment';
      evidence.ran ||= director.checkpoint==='employment'&&dale.p.x>3;
    }
    return {
      cues,marks:[...marks],lids:[...lids],bolts:[...bolts],evidence,checked,clock,displays,
      state:[factory.power,factory.conveyorPower,factory.pressure,factory.pit.open],
      locked:works.hint({position:factory.freedomHandle.clone().add(works.root.position).setY(-300)}) !== 'back to the corridor',
      complete:director.complete,saved:localStorage.getItem(key),
      errorScreen:factory.screens[1].canvas.getContext('2d').getImageData(0,0,512,384).data.some((v,i,a)=>i%4===0&&v>220&&a[i+1]<120),
    };
  },key);
  assert.deepEqual(result.marks,['control-panel','activation','jettison-hold','chair-keat','employment','complete']);
  assert.deepEqual(result.lids,[0,1,2]); assert.deepEqual(result.bolts,[0,1,2]);
  for(const label of ['recess','holdBeforeImpact','airborne','checkedAfterImpact','walked','sameLook','recovered','pinkSlip','ran'])
    assert.equal(result.evidence[label],true,label);
  assert.equal(result.cues.length,91);
  assert.deepEqual(result.clock,['3:16 AM','3:17 AM']);
  assert.deepEqual(result.displays,['normal','onboard','error']);
  assert.equal(result.cues.filter(c=>c[2]).length,4);
  assert.ok(result.cues.filter(c=>c[0]==='Intercom').every(c=>c[3]&&!c[2]));
  assert.deepEqual(result.cues.slice(-2).map(c=>c[1]),['…I fucked it up, didn’t I.','First day jitters.']);
  assert.deepEqual(result.state,[0,0,0,true]);
  assert.ok(result.complete&&result.checked&&result.errorScreen&&result.locked);
  assert.equal(result.saved,null);
  await desktop.close();
  console.log('PASS direct CJP and all stage beats, PA identity, four pickups, free controls, safe rim, and isolated storage');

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
    for(let i=0;i<3500&&works.jettisonDirector.checkpoint!=='employment';i++) {
      works.update(.1,game.state.t+i*.1,player,camera);
    }
    dispatchEvent(new PageTransitionEvent('pagehide'));
    const progress=JSON.parse(localStorage.getItem(key));
    const session=JSON.parse(localStorage.getItem('keatland.player-session.v1'));
    return [label,started,works.partFiveDirector.complete,progress.checkpoint,session.encounter];
  },key);
  assert.deepEqual(handoff,['resume Part Five A',true,true,'employment','jettison']);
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
