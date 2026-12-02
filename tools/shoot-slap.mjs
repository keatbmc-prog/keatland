// Frame sequence of the slap: node tools/shoot-slap.mjs <desktop|mobile> <outdir> <prefix> [url] [fps] [scene: cube|moss|gnome]
// cube = a plain slap against the sky at the photo-cube stand; moss = a slap at Moss's face (the lot, story);
// gnome = a slap at a hooded congregant (becomes one pat on the head). Deterministic: K.advance(1/fps) per frame.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const MODE = process.argv[2] || 'desktop', OUT = process.argv[3] || '/tmp/slapseq', PRE = process.argv[4] || '', URL = process.argv[5] || 'http://localhost:4187/', FPS = +(process.argv[6] || 60), SCENE = process.argv[7] || 'cube';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext(MODE === 'mobile' ? devices['iPhone 13'] : { viewport: { width: 1280, height: 720 } });
const page = await context.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(URL);
await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
const ev = (f, a) => page.evaluate(f, a);
if (MODE !== 'desktop') { await page.tap('#enter'); await page.waitForTimeout(200); }
await ev(() => { const K = window.__keatland; K.enter(); K.pause(true); const e = document.querySelector('#enter'); if (e) e.style.display = 'none'; });

const setup = await ev((scene) => {
  const K = window.__keatland; const V = K.camera.position.constructor;
  const aimMoss = () => {
    const m = K.story.exterior.moss; m.lookAt = null; m.pose = 'hold';
    const head = m.head.getWorldPosition(new V());
    const fwd = new V(); m.group.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    const base = head.clone().addScaledVector(fwd, 1.35); base.y = m.group.getWorldPosition(new V()).y;
    const dx = head.x - base.x, dz = head.z - base.z, yaw = Math.atan2(-dx, -dz);
    K.teleport(base.x, base.y, base.z, yaw, 0);
    const eye = K.player.position.y + K.player.eye; K.look(yaw, Math.atan2(head.y - eye, Math.hypot(dx, dz)));
  };
  const aimGnome = () => {
    const c = K.flock.creatures[1]; c.target = null;
    const head = c.headPos(new V());
    const fy = c.root.rotation.y;
    // farther back and a little to the side (less steep) — fall back to a closer stance if the pick misses
    let hit = null;
    for (const [dist, side] of [[1.65, 0.28], [1.5, 0.22], [1.45, 0.1], [1.3, 0.15], [1.25, 0]]) {
      const base = new V(c.pos.x + Math.sin(fy) * dist + Math.cos(fy) * side, c.pos.y, c.pos.z + Math.cos(fy) * dist - Math.sin(fy) * side);
      const dx = head.x - base.x, dz = head.z - base.z, yaw = Math.atan2(-dx, -dz);
      K.teleport(base.x, base.y, base.z, yaw, 0);
      const eye = K.player.position.y + K.player.eye; K.look(yaw, Math.atan2(head.y - eye, Math.hypot(dx, dz)));
      if (K.reactionAt() === 'gnome') { hit = { dist, side }; break; }
    }
    return hit;
  };
  if (scene === 'cube') {
    const c = K.cubeStand; K.teleport(c.x, c.y, c.z, 0, 0); const cc = K.cubeCenter(); const p = K.camera.position;
    K.look(Math.atan2(-(cc[0] - p.x), -(cc[2] - p.z)), 0.05); K.advance(1.0, 1 / 30);
    return { scene, action: K.action };
  }
  if (scene === 'moss') {
    K.storyGo(0, 0, 0, 0); K.advance(1.2, 1 / 30); aimMoss(); K.advance(0.4, 1 / 30); aimMoss();
    return { scene, kind: K.reactionAt(), action: K.action };
  }
  K.setRealm('hub'); K.setPhase('chant'); K.flock.creatures.forEach((c) => { c.target = null; c.mode = 'chant'; });
  K.advance(0.4, 1 / 30); aimGnome(); K.advance(0.2, 1 / 30); const aim = aimGnome();
  // hold still: no new walk targets during the take
  K.flock.creatures.forEach((c) => { c.target = null; c.walkTo = () => {}; });
  return { scene, kind: K.reactionAt(), action: K.action, name: K.flock.creatures[1].name, aim };
}, SCENE);
console.log('setup', JSON.stringify(setup));

let n = 0; const log = [];
const plan = SCENE === 'gnome' ? [['idle', 0.2], ['slap', 2.2], ['idle', 0.3]] : [['idle', 0.2], ['slap', 0.75], ['slap', 0.75], ['idle', 0.15]];
for (const [what, dur] of plan) {
  if (what === 'slap') {
    const fired = await ev((scene) => {
      const K = window.__keatland;
      if (scene === 'cube') { K.fp.reach('', 'slap', { contact: 'wall' }); return { via: 'reach' }; }
      if (scene === 'gnome') { // re-aim: the player can settle after the idle hold, and the hood pick is tight
        const c = K.flock.creatures[1], V = K.camera.position.constructor, head = c.headPos(new V()), fy = c.root.rotation.y;
        for (const [dist, side] of [[1.65, 0.28], [1.5, 0.22], [1.45, 0.1], [1.3, 0.15], [1.25, 0]]) {
          const base = new V(c.pos.x + Math.sin(fy) * dist + Math.cos(fy) * side, c.pos.y, c.pos.z + Math.cos(fy) * dist - Math.sin(fy) * side);
          const dx = head.x - base.x, dz = head.z - base.z, yaw = Math.atan2(-dx, -dz);
          K.teleport(base.x, base.y, base.z, yaw, 0);
          const eye = K.player.position.y + K.player.eye; K.look(yaw, Math.atan2(head.y - eye, Math.hypot(dx, dz)));
          if (K.reactionAt() === 'gnome') break;
        }
      }
      const n0 = K.actionsFired, kind = K.reactionAt();
      K.interact();
      return { via: 'interact', kind, fired: K.actionsFired - n0, g: K.fp.lastGesture };
    }, SCENE);
    console.log('slap', JSON.stringify(fired));
    log.push({ n, event: 'slap', fired });
  }
  const frames = Math.round(dur * FPS);
  for (let i = 0; i < frames; i++) {
    await ev((dt) => { const K = window.__keatland; K.advance(dt, dt); K.renderOnce(); }, 1 / FPS);
    const st = await ev(() => { const K = window.__keatland; return { rt: +K.fp.reachT.toFixed(3), pat: !!K.fp.pat, style: K.fp.style, flinch: K.story?.exterior?.moss?.flinchT ?? -1, patT: K.flock?.creatures?.[1]?.patT ?? -1 }; });
    await page.screenshot({ path: `${OUT}/${PRE}${String(n).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 88 });
    log.push({ n, what, i, ...st }); n++;
  }
}
fs.writeFileSync(`${OUT}/${PRE}log.json`, JSON.stringify(log));
console.log('frames', n);
await browser.close();
