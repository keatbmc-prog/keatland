import {readFile} from 'node:fs/promises';
// Run against a served build with Playwright + Chromium installed.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const recordings = JSON.parse(await readFile(new URL('../src/zones/works/partFiveRecordings.json',import.meta.url)));
assert.equal(Object.keys(recordings).length,65);
const files = [...new Set(Object.values(recordings).map(cue=>cue.media.file)),
  ...['works-opening-cf2a21586fa8','works-accumulation-ef4fc6be53fd','sales-rep-101-7587b3023bdb']
    .map(name=>`story/audio/${name}.mp3`)];
const { defaultBrowserType, ...phone } = devices['iPhone 13'];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const base = process.argv[2] || 'http://127.0.0.1:4176/';
const url = query => new URL('?q=mobile&' + query, base).href;
const errors = [];
async function open(context, query) {
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url(query));
  await page.waitForFunction(() => window.__keatland?.ready ||
    /went wrong/.test(document.querySelector('#enter-status').textContent), null, {timeout:120_000});
  assert.equal(await page.evaluate(() => !!window.__keatland?.ready), true, errors.join('\n'));
  await page.evaluate(() => window.__keatland.pause());
  return page;
}
try {
  const isolated = await browser.newContext({...phone,deviceScaleFactor:1,reducedMotion:'reduce'});
  const page = await open(isolated,'realm=works&checkpoint=part-five-a');
  await page.locator('#enter-status').tap();
  await page.evaluate(() => window.__keatland.advance(.08));
  await page.waitForFunction(files => {
    const { wAudio } = window.__keatland.works;
    return wAudio.E.ctx?.state === 'running' && files.every(file => wAudio.dialogueBuffers?.get(file));
  }, files, {timeout:60000,polling:100});
  const result = await page.evaluate(() => {
    const game = window.__keatland;
    const {works, player, camera} = game;
    const director = works.partFiveDirector;
    const {wAudio, factory} = works;
    const original = wAudio.dialogue.bind(wAudio);
    const lines = [];
    const ctx=wAudio.E.ctx;
    const makeFilter=ctx.createBiquadFilter.bind(ctx);
    wAudio.dialogue = (cue,p,options) => {
      const filters=[];
      ctx.createBiquadFilter=()=>{
        const filter=makeFilter();
        filters.push(filter);
        return filter;
      };
      try {
        const audio=original(cue,p,options);
        lines.push({speaker:cue.speaker,text:cue.text,duration:audio?.duration,expected:cue.seconds,pa:options.pa,
          filters:filters.map(filter=>filter.type)});
        return audio;
      } finally { delete ctx.createBiquadFilter; }
    };
    const marks = new Set();
    let board = false, chain = false, coordinated = false, hauled = false, open = false, vortex = 0, scrap = false, clear = false, walked = false;
    let dryWalked = false;
    const {yaw,pitch} = player;
    for (let t=game.state.t; t<400 && !director.complete; t+=.1) {
      works.update(.1,t,player,camera);
      marks.add(director.checkpoint);
      board ||= works.flood.props.whiteboard.obj.visible;
      chain ||= factory.chain.visible;
      const cast = [works.cast.keaten, works.cast.moss, works.cast.dale];
      coordinated ||= factory.chain.visible && cast.every(actor =>
        Math.hypot(actor.p.x-6,actor.p.z-1.9)<1.72 && Math.abs(actor.p.y-2.28)<.12);
      hauled ||= factory.plug.position.x > 4;
      open ||= !factory.grate.visible;
      vortex = Math.max(vortex, works.flood.FLOOD.uVortex.value);
      scrap ||= works.flood.props.butWhatIf.obj.visible;
      clear ||= factory.barricade.position.z > -1.15;
      if (vortex>.5 && !walked) {
        const from=player.position.clone();
        player.keys.add('KeyD'); game.advance(.3); player.keys.clear();
        walked = from.distanceTo(player.position) > .15;
      }
      if (director.checkpoint === 'human-resources' && !dryWalked) {
        const from=player.position.clone();
        player.keys.add('KeyD'); game.advance(.3); player.keys.clear();
        dryWalked = from.distanceTo(player.position) > .15;
      }
    }
    return {lines,marks:[...marks],board,chain,coordinated,hauled,open,vortex,scrap,clear,walked,dryWalked,
      complete:director.complete, dry:!works.flood.S.running, pit:factory.pit.open,
      view:[yaw,pitch,player.yaw,player.pitch],
      saved:localStorage.getItem('keatland:scene:motors-works-part-five-a-v1') };
  });
  assert.equal(result.complete,true);
  assert.deepEqual(result.marks,['future-keat','freedomland','chain','drain','human-resources','complete']);
  for (const key of ['board','chain','coordinated','hauled','open','scrap','clear','walked','dryWalked','dry']) assert.equal(result[key],true,key);
  assert.ok(result.vortex>.85);
  assert.equal(result.pit,false);
  assert.deepEqual(result.view.slice(0,2), result.view.slice(2));
  assert.equal(result.saved,null);
  assert.equal(result.lines.length,69);
  for (const cue of result.lines) {
    assert.ok(Math.abs(cue.duration-cue.expected)<.01,cue.text);
    if (cue.speaker==='Yesterkeat') {
      assert.equal(cue.pa,true);
      assert.deepEqual(cue.filters,[]);
    }
  }
  assert.equal(result.lines[0].speaker,'Yesterkeat');
  assert.ok(result.lines[0].pa);
  assert.equal(result.lines.at(-1).text,'…man, fuck this job.');
  const replay = await page.evaluate(() => {
    const game = window.__keatland;
    const {works, player, camera} = game;
    const mark = works.checkpointArrival('partFive');
    player.teleport(mark.pos,mark.yaw,0,{grounded:true});
    const label = works.sceneHint(player);
    const started = works.startScene(player,label,camera);
    game.advance(.12);
    const director = works.partFiveDirector;
    return {label,started,beat:director.checkpoint, wet:works.flood.S.running, completed:director.hasCompleted};
  });
  assert.deepEqual(replay,{label:'replay Part Five A',started:true,beat:'future-keat',wet:true,completed:true});
  await isolated.close();
  console.log('PASS direct Part Five A, all cues, coordinated vat haul, open drain, free movement, and replay');

  const resume = await browser.newContext({...phone,deviceScaleFactor:1,reducedMotion:'reduce'});
  await resume.addInitScript(() => {
    if (localStorage.length) return;
    for (const id of ['motors-works-opening-v1','motors-works-accumulation-v1']) {
      localStorage.setItem('keatland:scene:'+id,JSON.stringify({checkpoint:'complete',completed:true}));
    }
    localStorage.setItem('keatland:scene:motors-works-part-five-a-v1',JSON.stringify({checkpoint:'drain',completed:false}));
    localStorage.setItem('keatland.player-session.v1',JSON.stringify({realm:'works',pos:[-497,-298,-603],yaw:-2.3,pitch:.14,encounter:'partFive'}));
  });
  const continued = await open(resume,'');
  await continued.locator('[data-arrival=continue]').tap();
  const restored = await continued.evaluate(()=>{
    const game=window.__keatland;
    const {works}=game;
    return { realm:game.realm, hint:works.sceneHint(game.player), checkpoint:works.partFiveDirector.checkpoint,
      wet:works.flood.S.running, lifted:works.factory.plug.position.x>4 };
  });
  assert.deepEqual(restored,{realm:'works',hint:'resume Part Five A',checkpoint:'drain',wet:true,lifted:true});
  await continued.evaluate(() => {
    const game=window.__keatland;
    game.worksOut();
    game.advance(1);
    game.worksIn();
    game.advance(1);
  });
  assert.equal(await continued.evaluate(()=>window.__keatland.works.partFiveDirector.checkpoint),'drain');
  assert.deepEqual(errors,[]);
  console.log('PASS interrupted drain checkpoint restored after refresh and portal travel');
} finally {
  await browser.close();
}
