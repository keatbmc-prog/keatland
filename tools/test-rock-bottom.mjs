import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {chromium,devices}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const base=process.argv[2]||'http://127.0.0.1:4176/';
const {defaultBrowserType,...phone}=devices['iPhone 13'];
const sceneKey='keatland:scene:motors-works-rock-bottom-v1';
const errors=[];
const newTakes=Object.values(JSON.parse(await readFile(new URL('../src/zones/works/rockBottomRecordings.json',import.meta.url))));
const legacyFiles=[
  'sales-rep-101-7587b3023bdb',
  'works-accumulation-ef4fc6be53fd',
  'works-accumulation-keaten-d34fefb76cb2',
  'works-jettison-dale-5b9bc7c987c1',
  'works-jettison-keaten-f3ed64da7af1',
  'works-jettison-moss-e05a647403a1',
  'works-jettison-projects-6760ddb24a80',
  'works-opening-cast-5bb90e459908',
  'works-opening-cf2a21586fa8',
].map(name=>'story/audio/'+name+'.mp3');
const files=[...new Set([...newTakes.map(cue=>cue.media.file),...legacyFiles])];
async function open(context,path) {
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.stack));
  await page.goto(new URL(path,base).href);
  await page.waitForFunction(()=>window.__keatland?.ready||/went wrong/.test(document.querySelector('#enter-status').textContent),
    null,{timeout:120_000});
  assert.equal(await page.evaluate(()=>!!window.__keatland?.ready),true,errors.join('\n'));
  await page.evaluate(()=>window.__keatland.pause());
  return page;
}
try {
  const desktop=await browser.newContext({viewport:{width:940,height:620}});
  const page=await open(desktop,'?q=mobile&realm=works&checkpoint=rock-bottom');
  await page.locator('#enter-status').click();
  await page.evaluate(()=>window.__keatland.advance(.08));
  // The synthetic full run advances faster than the browser can fetch and decode.
  // Preload every beat for this coverage check. The mobile run uses normal caching.
  await page.evaluate(files=>{
    const {wAudio}=window.__keatland.works;
    wAudio.prepareDialogue(files.map(file=>({media:{file}})));
    wAudio.dialogueBuffers.delete=()=>false;
  },files);
  await page.waitForFunction(names=>{
    const {wAudio}=window.__keatland.works;
    return wAudio.E.ctx?.state==='running' && names.every(file=>wAudio.dialogueBuffers?.get(file));
  },files,{timeout:60000,polling:120});
  const result=await page.evaluate(key=>{
    const game=window.__keatland;
    const {works,player,camera,collision}=game;
    const director=works.rockBottomDirector;
    const checkpoints=new Set(), lines=[];
    let voiced=0, duets=0, routed=false, projectorNarration=false, distantSmokes=false;
    const ctx=works.wAudio.E.ctx;
    const makeFilter=ctx.createBiquadFilter.bind(ctx);
    const play=works.wAudio.dialogue.bind(works.wAudio);
    works.wAudio.dialogue=(cue,position,options)=>{
      const filters=[];
      ctx.createBiquadFilter=()=>{const node=makeFilter();filters.push(node);return node;};
      try {
        const sound=play(cue,position,options);
        if (!cue.text) { if(sound)duets++; return sound; }
        lines.push(cue.text);
        if(sound) voiced++;
        if(cue.speaker==='Yesterkeat') {
          if (!cue.media.intercomProcessed || filters.length) throw new Error('Yesterkeat intercom preset stacked');
        } else if(cue.speaker==='Intercom') {
          routed=options.pa&&filters.length===1&&filters[0].type==='bandpass';
        }
        if(cue.projected && sound) {
          const source=position().sub(works.root.position);
          projectorNarration ||= source.y>2.4&&source.y<3.2&&Math.abs(source.z-.3)<.1;
        }
        if(cue.text==='…smokes?') distantSmokes=!!sound&&position().x<player.position.x;
        return sound;
      } finally { delete ctx.createBiquadFilter; }
    };
    const [yaw,pitch]=[player.yaw,player.pitch];
    let film=false,quarryWhileProjecting=false,doorCrossed=false,walking=false,support=false;
    let stocked=false,road=false;
    let t=game.state.t;
    for(let i=0;i<5400&&!director.complete;i++){
      t+=.2;
      works.update(.2,t,player,camera);
      checkpoints.add(director.checkpoint);
      const projector=works.root.getObjectByName('works:rock-bottom-film');
      const quarry=works.root.getObjectByName('works:quarry');
      const outside=works.root.getObjectByName('works:freedom-road');
      film ||= !!projector?.visible;
      quarryWhileProjecting ||= projector?.visible&&quarry?.visible;
      if(quarry?.visible&&!walking) {
        const before=player.position.clone();
        player.keys.add('KeyD');game.advance(.25);player.keys.delete('KeyD');
        walking=player.position.distanceTo(before)>.12;
        support=collision.canStandAt(player.position.x,player.position.y,player.position.z);
      }
      road ||= !!outside?.visible;
      if(director.checkpoint==='road'&&!doorCrossed){
        const p=player.position.clone().set(-481.84,-300,-603.8);
        player.teleport(p,-Math.PI/2,0,{grounded:true});
        player.keys.add('KeyW');game.advance(.8);player.keys.delete('KeyW');
        doorCrossed=player.position.x>-480.2;
        player.yaw=yaw;player.pitch=pitch;
      }
      stocked ||= director.checkpoint==='promotion'&&quarry?.visible;
    }
    return {
      finished:director.complete,voiced,duets,routed,projectorNarration,distantSmokes,checkpoints:[...checkpoints],lines,film,quarryWhileProjecting,walking,support,doorCrossed,road,stocked,
      aim:[player.yaw,player.pitch,yaw,pitch],saved:localStorage.getItem(key),
    };
  },sceneKey);
  assert.ok(result.finished,JSON.stringify(result.checkpoints));
  assert.deepEqual(result.checkpoints,['projection','quarry','landfill','investment','promotion','escape','road','complete']);
  for(const evidence of ['film','quarryWhileProjecting','walking','support','doorCrossed','road','stocked'])
    assert.equal(result[evidence],true,evidence);
  assert.equal(result.lines.length,307);
  assert.equal(newTakes.length,278);
  assert.equal(result.voiced,307);
  assert.equal(result.duets,2);
  assert.ok(result.routed&&result.projectorNarration&&result.distantSmokes);
  assert.ok(result.lines.includes('FUN-CTION.'));
  assert.equal(result.lines.at(-1),'…that motherfucker got my cigarette.');
  assert.deepEqual(result.aim.slice(0,2),result.aim.slice(2));
  assert.equal(result.saved,null);
  await desktop.close();
  console.log('PASS desktop all 307 recorded cues, both duets, PA and projector routing, and Freedomland passage');

  const mobile=await browser.newContext({...phone,deviceScaleFactor:1});
  await mobile.addInitScript(({sceneKey})=>{
    if(localStorage.length)return;
    for(const id of ['opening','accumulation','part-five-a','jettison']) {
      localStorage.setItem('keatland:scene:motors-works-'+id+'-v1',JSON.stringify({checkpoint:'complete',completed:true}));
    }
    localStorage.setItem(sceneKey,JSON.stringify({checkpoint:'investment',completed:false}));
    localStorage.setItem('keatland.player-session.v1',JSON.stringify({
      realm:'works',pos:[-412,-300,-603],yaw:.39,pitch:-.22,encounter:'rockBottom',visited:['works'],
    }));
  },{sceneKey});
  const returning=await open(mobile,'?q=mobile');
  await returning.locator('[data-arrival=continue]').tap();
  const resumed=await returning.evaluate(()=>{
    const game=window.__keatland,{works,player,camera}=game;
    const label=works.sceneHint(player);
    const restored=[works.rockBottomDirector.checkpoint,player.position.toArray(),player.yaw,player.pitch];
    const started=works.startScene(player,label,camera);
    game.advance(.2);
    const director=works.rockBottomDirector;
    for(let i=0;i<3500&&!director.complete;i++)works.update(.2,i*.2,player,camera);
    dispatchEvent(new PageTransitionEvent('pagehide'));
    return {restored,label,started,finished:director.complete};
  });
  assert.deepEqual(resumed.restored,['investment',[-412,-300,-603],.39,-.22]);
  assert.equal(resumed.label,'resume Rock Bottom');
  assert.ok(resumed.started&&resumed.finished);
  await returning.close();
  const revisit=await open(mobile,'?q=mobile');
  await revisit.locator('[data-arrival=revisit]').tap();
  await revisit.locator('[data-experience=scene-rockBottom]').tap();
  const replay=await revisit.evaluate(()=>{
    const game=window.__keatland,{works,player,camera}=game;
    const label=works.sceneHint(player);
    const started=works.startScene(player,label,camera);
    for(let i=0;i<25;i++)works.update(.2,i*.2,player,camera);
    return [label,started,works.rockBottomDirector.checkpoint,works.rockBottomDirector.hasCompleted];
  });
  assert.deepEqual(replay,['replay Rock Bottom',true,'projection',true]);
  assert.deepEqual(errors,[]);
  console.log('PASS mobile quarry restore after interruption, completion and replay from Revisit Experiences');
}finally {
  await browser.close();
}
