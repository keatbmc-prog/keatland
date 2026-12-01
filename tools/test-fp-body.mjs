import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const MODE = process.argv[2] || 'desktop', OUT = process.argv[3] || '/tmp/fp', URL = process.argv[4] || 'http://localhost:4180/';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
const land = { ...iphone, viewport: { width: iphone.viewport.height, height: iphone.viewport.width }, screen: { width: iphone.screen.height, height: iphone.screen.width } };
const context = await browser.newContext(MODE === 'mobile' ? iphone : MODE === 'land' ? land : { viewport: { width: 1280, height: 720 } });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(URL);
await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
const ev = (f, a) => page.evaluate(f, a);
if (MODE !== 'desktop') { await page.tap('#enter'); await page.waitForTimeout(200); }
await ev(() => { const K = window.__keatland; K.enter(); K.pause(true); }); await ev(() => { const e = document.querySelector('#enter'); if (e) e.style.display = 'none'; });
const shot = async (n) => { await ev(() => window.__keatland.renderOnce()); await page.screenshot({ path: `${OUT}/${n}.png` }); };
const info = async () => ev(() => { const K = window.__keatland; K.renderOnce(); const i = K.renderer.info.render; return { calls: i.calls, tris: i.triangles }; });
const res = {};
const sel = (process.argv[5] || 'hub,story,down,swing,ring').split(',');
// hub, neutral
await ev(() => { const K = window.__keatland; K.teleport(K.cubeStand.x, K.cubeStand.y, K.cubeStand.z, 0, 0); const c = K.cubeCenter(); const p = K.camera.position; K.look(Math.atan2(-(c[0] - p.x), -(c[2] - p.z)) + 0.35, 0.02); K.advance(1.5); });
res.hubWith = await info();
await ev(() => { const K = window.__keatland; K.fp.handRoot.visible = false; K.fp.bodyRoot.visible = false; });
res.hubWithout = await info();
await ev(() => window.__keatland.advance(0.1));
if (sel.includes('hub')) await shot(MODE === 'mobile' ? 'fp05-mobile-hand' : MODE === 'land' ? 'fp06-mobile-landscape' : 'fp01-hub-hand');
if (MODE !== 'desktop') { res.ring = await ev(() => { const a = document.querySelector('#touch-ui .t-act'); return { on: a.classList.contains('on'), label: a.textContent }; }); }
// story
if (sel.includes('story')) { await ev(() => { const K = window.__keatland; K.storyGo(2.2, -6.2, -0.22, 0.02); K.advance(1.5); }); await shot(MODE === 'mobile' ? 'm-fp02-story-hand' : 'fp02-story-hand'); }
// look down while walking
if (sel.includes('down')) {
  await ev(() => { const K = window.__keatland; K.storyGo(-6, 6, 2.6, -1.25); K.advance(0.8); });
  await shot(MODE === 'mobile' ? 'm-fp03-look-down' : 'fp03-look-down');
  await page.keyboard.down('KeyW'); await ev(() => window.__keatland.advance(0.55)); await page.keyboard.up('KeyW');
  await ev(() => { const K = window.__keatland; K.look(K.state.yaw, -1.35); K.fp.update(0); });
  await shot(MODE === 'mobile' ? 'm-fp03c-look-down-walking' : 'fp03c-look-down-walking');
  await ev(() => { const K = window.__keatland; K.look(K.state.yaw, -1.45); K.advance(0.05); });
  await shot(MODE === 'mobile' ? 'm-fp03b-straight-down' : 'fp03b-straight-down');
}
// the reach at the sword
if (sel.includes('swing')) {
  await ev(() => { const K = window.__keatland; K.setRealm('hub'); const b = K.swordBase(); K.teleport(b[0] + 1.5, b[1], b[2] + 1.5, Math.atan2(1.5, 1.5), -0.25); K.advance(1); });
  res.swordAction = await ev(() => window.__keatland.action);
  await page.keyboard.press('KeyE'); await ev(() => window.__keatland.advance(0.26));
  res.reachT = await ev(() => window.__keatland.fp.reachT);
  await shot(MODE === 'mobile' ? 'm-fp04-interact-swing' : 'fp04-interact-swing');
}
// the interact gestures: a poke at the sword, a slap at the photo cube (E on desktop, the ring on touch),
// mid-gesture shots, and no double fire from a second press
if (sel.includes('gesture')) {
  const P = MODE === 'desktop' ? 'fp' : MODE === 'land' ? 'l-fp' : 'm-fp';
  const press = async () => {
    if (MODE === 'desktop') { await page.keyboard.press('KeyE'); return; }
    const r = await ev(() => { const b = document.querySelector('#touch-ui .t-act').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
    const cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x, y: r.y, id: 9 }] }); await page.waitForTimeout(50);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  // poke: the sword
  await ev(() => { const K = window.__keatland; K.setRealm('hub'); const b = K.swordBase(); K.teleport(b[0] + 1.5, b[1], b[2] + 1.5, Math.atan2(1.5, 1.5), -0.25); K.advance(1); });
  res.pokeAction = await ev(() => window.__keatland.action);
  await press(); await ev(() => window.__keatland.advance(0.02));
  res.pokeStyle = await ev(() => window.__keatland.fp.style);
  await ev(() => window.__keatland.advance(0.03)); const t1 = await ev(() => window.__keatland.fp.reachT);
  await press(); const t2 = await ev(() => window.__keatland.fp.reachT); // a second press on the way in is ignored
  res.noDoubleFire = t2 >= t1;
  await ev(() => window.__keatland.advance(0.085)); // ~0.42 of 0.32 s: the jab lands
  await shot(`${P}07-mid-poke`);
  await ev(() => window.__keatland.advance(0.6));
  // slap: the photo cube (checked through the real action), then shot without the portal ride
  await ev(() => { const K = window.__keatland; const c = K.cubeStand; K.teleport(c.x, c.y, c.z, 0, 0); const cc = K.cubeCenter(); const p = K.camera.position; K.look(Math.atan2(-(cc[0] - p.x), -(cc[2] - p.z)), 0.05); K.advance(0.6); });
  res.slapAction = await ev(() => window.__keatland.action);
  await press(); await ev(() => window.__keatland.advance(0.02));
  res.slapStyle = await ev(() => window.__keatland.fp.style);
  // back out of the portal: a fresh page state is simpler than unwinding the ride
  await page.reload(); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
  if (MODE !== 'desktop') { await page.tap('#enter'); await page.waitForTimeout(200); }
  await ev(() => { const K = window.__keatland; K.enter(); K.pause(true); const e = document.querySelector('#enter'); if (e) e.style.display = 'none'; });
  await ev(() => { const K = window.__keatland; const c = K.cubeStand; K.teleport(c.x, c.y, c.z, 0, 0); const cc = K.cubeCenter(); const p = K.camera.position; K.look(Math.atan2(-(cc[0] - p.x), -(cc[2] - p.z)), 0.05); K.advance(1); K.fp.reach('test', 'slap'); K.advance(0.11); });
  await shot(`${P}08-slap-windup`);
  await ev(() => window.__keatland.advance(0.075)); // ~0.48 of 0.38 s: the palm lands
  await shot(`${P}09-mid-slap`);
  await ev(() => window.__keatland.advance(0.06));
  await shot(`${P}10-slap-follow`);
  await ev(() => { const K = window.__keatland; K.advance(0.6); K.fp.reach('test', 'poke'); K.advance(0.04); });
  await shot(`${P}11-poke-shape`);
}

// you can slap anything: a press with nothing usable still plays a gesture (thin air, a wall, the floor)
// and fires no action; the 8 interactables still fire exactly once (a second press is ignored)
if (sel.includes('anywhere')) {
  const P = MODE === 'desktop' ? 'fp' : MODE === 'land' ? 'l-fp' : 'm-fp';
  const cdp = MODE === 'desktop' ? null : await context.newCDPSession(page);
  const press = async () => {
    if (MODE === 'desktop') { await page.keyboard.press('KeyE'); return; }
    await page.waitForTimeout(300); // the ring fires at most once per 250 ms
    const r = await ev(() => { const b = document.querySelector('#touch-ui .t-act').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x + 6, y: r.y + 5, id: 11 }] }); await page.waitForTimeout(50);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const state = () => ev(() => { const K = window.__keatland; return { action: K.action, fired: K.actionsFired, g: K.fp.lastGesture, reachT: +K.fp.reachT.toFixed(2), tr: K.state.transition, realm: K.realm }; });
  res.anywhere = {};
  // 1. thin air: the middle of the hub's south side, looking a little up
  await ev(() => { const K = window.__keatland; K.setRealm('hub'); K.teleport(-6, 0, 22, 0.6, 0.35); K.advance(1); });
  let s0 = await state(); await press(); await ev(() => window.__keatland.advance(0.03)); let s1 = await state();
  res.anywhere.air = { action: s0.action, gesture: s1.g, played: s1.g?.n === (s0.g?.n ?? 0) + 1 && s1.reachT >= 0, noAction: s1.fired === s0.fired && !s1.tr, ok: false };
  res.anywhere.air.ok = !s0.action && res.anywhere.air.played && res.anywhere.air.noAction && s1.g.contact === null;
  await ev(() => window.__keatland.advance(0.8));
  // thin-air shots: mid-slap and mid-poke
  await ev(() => { const K = window.__keatland; K.fp.reach('', 'slap', { contact: null }); K.advance(0.18); }); await shot(`${P}12-air-mid-slap`);
  await ev(() => { const K = window.__keatland; K.advance(0.8); K.fp.reach('', 'poke', { contact: null }); K.advance(0.135); }); await shot(`${P}13-air-mid-poke`);
  await ev(() => window.__keatland.advance(0.8));
  // 2. the floor: same spot, looking down
  await ev(() => { const K = window.__keatland; K.look(0.6, -1.05); K.advance(0.3); });
  s0 = await state(); await press(); await ev(() => window.__keatland.advance(0.03)); s1 = await state();
  res.anywhere.floor = { gesture: s1.g, ok: !s0.action && s1.g?.n === s0.g.n + 1 && s1.g.contact === 'floor' && s1.g.style === 'slap' && s1.fired === s0.fired };
  await ev(() => window.__keatland.advance(0.8));
  // 3. a wall (the story realm's rooms): stand 0.75 m off a wall, facing it, with nothing usable in reach
  let wall = null;
  for (let i = 0; i < 40 && !wall; i++) {
    const w = await ev((i) => {
      const K = window.__keatland; if (K.realm !== 'story') K.storyGo(0, -10, 0, 0);
      // a corridor wall in the Backrooms, well away from its doors
      const B = K.story.back, doors = [B.freedomDoor, B.exitDoor, B.worksDoor].map((d) => ({ x: d.x + 400, z: d.z - 400 }));
      const far = (x, z) => doors.every((d) => Math.hypot(x - d.x, z - d.z) > 3.5);
      const W = K.collision.walls.filter((w) => !w.off && Math.hypot(w.x2 - w.x1, w.z2 - w.z1) > 6) // long corridor walls, not the short cross partitions
        .map((w) => ({ w, d: Math.hypot((w.x1 + w.x2) / 2 - doors[0].x, (w.z1 + w.z2) / 2 - doors[0].z) }))
        .sort((a, b) => a.d - b.d).map((o) => o.w);
      const w = W[i]; if (!w) return null;
      const mx = (w.x1 + w.x2) / 2, mz = (w.z1 + w.z2) / 2, L = Math.hypot(w.x2 - w.x1, w.z2 - w.z1), nx = -(w.z2 - w.z1) / L, nz = (w.x2 - w.x1) / L;
      for (const sgn of [1, -1]) {
        const x = mx + nx * sgn * (w.r + 0.75), z = mz + nz * sgn * (w.r + 0.75);
        const g = K.collision.groundAt(x, z); if (g === null || !far(x, z)) continue;
        K.teleport(x, g, z, Math.atan2(nx * sgn, nz * sgn), 0); K.advance(0.7); // past the 0.45 s action grace
        const p = K.state.pos; if (Math.hypot(p[0] - x, p[2] - z) > 0.3 || K.action) continue;
        return { i, x, z };
      }
      return null;
    }, i);
    if (w) wall = w;
  }
  if (wall) {
    s0 = await state(); await press(); await ev(() => window.__keatland.advance(0.03)); s1 = await state();
    res.anywhere.wall = { gesture: s1.g, ok: !s0.action && s1.g?.n === s0.g.n + 1 && s1.g.contact === 'wall' && s1.g.style === 'slap' && s1.fired === s0.fired && !s1.tr };
    await ev(() => window.__keatland.advance(0.8));
    await ev(() => { const K = window.__keatland; K.fp.reach('', 'slap', { contact: 'wall' }); K.advance(0.18); }); await shot(`${P}14-wall-mid-slap`);
    await ev(() => { const K = window.__keatland; K.advance(0.8); K.fp.reach('', 'poke', { contact: 'wall' }); K.advance(0.135); }); await shot(`${P}15-wall-mid-poke`);
    await ev(() => window.__keatland.advance(0.8));
  } else res.anywhere.wall = { ok: false, error: 'no wall spot found' };
  // 4. the 8 interactables: each fires exactly once, even with a second press straight after
  const setups = {
    sword: () => { const K = window.__keatland; K.setRealm('hub'); const b = K.swordBase(); K.teleport(b[0] + 1.6, b[1], b[2] + 1.6, Math.atan2(1.6, 1.6), -0.3); },
    'photo cube': () => { const K = window.__keatland; K.setRealm('hub'); K.teleport(K.cubeStand.x, K.cubeStand.y, K.cubeStand.z, 0, 0); },
    'stolen car': () => { const K = window.__keatland; K.setRealm('hub'); const d = K.entrance.doorPos, o = K.entrance.returnPos.clone().sub(d).setY(0).normalize(); K.teleport(d.x + o.x * 1.2, d.y, d.z + o.z * 1.2, Math.atan2(o.x, o.z), 0); },
    'valet lectern': () => { window.__keatland.storyGo(3.4, -9.4, 0, 0); },
    'FREEDOMLAND door': () => { const K = window.__keatland; const p = K.story.back.freedomDoor; K.storyGo(p.x, p.z, 0, 0); },
    'EXIT door': () => { const K = window.__keatland; const p = K.story.back.exitDoor; K.storyGo(p.x, p.z, 0, 0); },
    'Works door': () => { const K = window.__keatland; const p = K.story.back.worksDoor; K.storyGo(p.x, p.z, 0, 0); },
    'Works stair (way out)': () => { window.__keatland.worksGo(21.6, -30.8, 0, 0); },
  };
  res.anywhere.interactables = [];
  for (const [name, fn] of Object.entries(setups)) {
    await ev(() => { const K = window.__keatland; for (let i = 0; i < 40 && K.state.transition; i++) K.advance(1); });
    await ev(`(${fn.toString()})()`); await ev(() => window.__keatland.advance(0.6));
    s0 = await state();
    await press(); await ev(() => window.__keatland.advance(0.03)); await press(); await ev(() => window.__keatland.advance(0.03));
    s1 = await state();
    res.anywhere.interactables.push({ name, action: s0.action, fired: s1.fired - s0.fired, style: s1.g?.style, ok: !!s0.action && s1.fired - s0.fired === 1 });
    await ev(() => window.__keatland.advance(2));
  }
  res.anywhere.ok = ['air', 'floor', 'wall'].every((k) => res.anywhere[k].ok) && res.anywhere.interactables.length === 8 && res.anywhere.interactables.every((r) => r.ok);
}
res.errors = errors;
console.log(JSON.stringify(res, null, 1));
await browser.close();
