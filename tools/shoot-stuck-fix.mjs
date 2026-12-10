// Media for the fix-stuck branch (phone, iPhone 13 profile): the Motors crevice walk-in/walk-out, a prop landing on the car roof, the stool podium
// before / after a poke, the throw button's new spot (portrait + landscape), the wide cemetery and the sign.
//   node tools/shoot-stuck-fix.mjs [url] [outDir]
import { createRequire } from 'module';
import fs from 'fs';
import { execSync } from 'child_process';
const require = createRequire('/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://127.0.0.1:4494/', OUT = process.argv[3] || '/workspace/keatland-missions/stuck-fix', FR = '/tmp/sf-frames', FPS = 12;
fs.rmSync(FR, { recursive: true, force: true }); fs.mkdirSync(FR, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
const jpg = (src, dst) => execSync(`ffmpeg -y -loglevel error -i ${src} -frames:v 1 -update 1 -q:v 4 ${OUT}/${dst}`);
const notes = {};

async function open(opts, query) {
  const ctx = await browser.newContext(opts); const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('ERR', e.message));
  await page.goto(URL + query); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 500000 });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { const K = window.__keatland; K.enter(); K.pause(true); document.querySelector('#enter')?.style.setProperty('display', 'none'); K.touchUI.enabled = true; });
  return { ctx, page, ev };
}
// ------------------------------------------------------------------ hub: clip + stills
{
  const { ctx, page, ev } = await open(iphone, '?intro=0&q=mobile');
  await ev(() => { const d = document.createElement('div'); d.id = 'fingers'; d.style.cssText = 'position:fixed;inset:0;z-index:9;pointer-events:none'; document.body.appendChild(d);
    window.__fing = {}; window.__dots = () => { d.innerHTML = Object.values(window.__fing).map((p) => `<div style="position:absolute;left:${p.x - 17}px;top:${p.y - 17}px;width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.28);border:2px solid rgba(255,255,255,.7)"></div>`).join(''); }; });
  const send = (type, touches, changed) => ev(({ type, touches, changed }) => {
    const el = document.getElementById('touch-ui'), mk = (t) => new Touch({ identifier: t.id, clientX: t.x, clientY: t.y, screenX: t.x, screenY: t.y, pageX: t.x, pageY: t.y, target: el, radiusX: 11, radiusY: 11 });
    const all = touches.map(mk), ch = (changed ?? touches).map(mk); el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: all, targetTouches: all, changedTouches: ch }));
  }, { type, touches, changed });
  const F = {}; const all = () => Object.entries(F).map(([id, p]) => ({ id: +id, ...p }));
  const fDown = async (id, p) => { F[id] = { ...p }; await ev(([id, p]) => { window.__fing[id] = p; window.__dots(); }, [id, p]); await send('touchstart', all(), [{ id, ...p }]); };
  const fMove = async (id, p) => { F[id] = { ...p }; await ev(([id, p]) => { window.__fing[id] = p; window.__dots(); }, [id, p]); await send('touchmove', all(), [{ id, ...p }]); };
  const fUp = async (id) => { const p = F[id]; delete F[id]; await ev((id) => { delete window.__fing[id]; window.__dots(); }, id); await send('touchend', all(), [{ id, ...p }]); };
  let fi = 0; const frames = {};
  const frame = async (name) => { await ev(() => window.__keatland.renderOnce()); await page.screenshot({ path: `${FR}/f${String(fi).padStart(4, '0')}.png`, scale: 'css', timeout: 120000 }); if (name) frames[name] = fi; fi++; };
  const play = async (sec, each, name) => { const n = Math.max(1, Math.round(sec * FPS)); for (let i = 0; i < n; i++) { if (each) await each((i + 1) / FPS, i, n);
    await ev(([dt]) => { const K = window.__keatland; K.advance(dt / 2, dt / 2); K.advance(dt / 2, dt / 2); }, [1 / FPS]); await frame(i === Math.floor(n / 2) ? name : undefined); } };
  const still = async (name) => { await ev(() => window.__keatland.renderOnce()); await page.waitForTimeout(300); await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css', timeout: 120000 }); jpg(`${OUT}/${name}.png`, `${name}.jpg`); fs.rmSync(`${OUT}/${name}.png`); };
  const btn = (k) => ev((k) => { const r = window.__keatland.touchUI.btn[k].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; }, k);
  const B = { act: await btn('act'), jump: await btn('jump'), crouch: await btn('crouch') };
  const STICK = { x: 70, y: 560 };
  await ev(() => { document.getElementById('toad-nav')?.style.setProperty('visibility', 'visible'); });

  // --- 1. the Motors alcove: the stick takes you into the low nook at the foot of the wall, and the same stick brings you out
  const aimAt = (tx, tz) => ev(([tx, tz]) => { const K = window.__keatland, P = K.player; K.look(Math.atan2(-(tx - P.position.x), -(tz - P.position.z)), -0.12); }, [tx, tz]);
  const where = () => ev(() => { const K = window.__keatland, P = K.player; return { x: +P.position.x.toFixed(2), z: +P.position.z.toFixed(2), room: +K.collision.clearanceAbove(P.position.x, P.position.y, P.position.z, 3).toFixed(2), st: P.ctl.state, assist: P.ctl.assist }; });
  await ev(() => { const K = window.__keatland; K.teleport(9.6, 3, 13.2, 0, 0); K.advance(0.5, 1 / 30); });
  await aimAt(7.3, 15.5); await play(0.8, null, 'alcove');
  await fDown(8, STICK); await fMove(8, { x: STICK.x, y: STICK.y - 42 });
  const inLog = []; for (let i = 0; i < 18; i++) { await aimAt(7.3, 15.5); await play(0.25, null, i === 9 ? 'nookIn' : undefined); inLog.push(await where()); }
  notes.nookIn = inLog[inLog.length - 1];
  await fUp(8); await play(0.5, null, 'nookStill');
  await ev(() => { const K = window.__keatland, P = K.player; K.look(Math.atan2(-(9.6 - P.position.x), -(13.2 - P.position.z)), -0.1); });
  await fDown(8, STICK); await fMove(8, { x: STICK.x, y: STICK.y - 42 });
  const outLog = []; for (let i = 0; i < 24; i++) { await ev(() => { const K = window.__keatland, P = K.player; if (!P.ctl.assist) K.look(Math.atan2(-(9.6 - P.position.x), -(13.2 - P.position.z)), -0.1); }); await play(0.25, null, i === 8 ? 'nookOut' : undefined); outLog.push(await where()); }
  notes.nookOut = outLog[outLog.length - 1]; notes.outRooms = outLog.map((o) => o.room);
  await fUp(8); await play(0.4, null, 'outside');

  // --- 2. a prop dropped over the car roof lands on it (it used to fall through)
  await ev(() => { const K = window.__keatland, C = K.collision, car = C.obstacles.filter((o) => o.kind === 'car').reduce((a, b) => (b.top > a.top ? b : a)); window.__car = car;
    K.teleport(car.x - 3.2, 0, car.z - 1.4, Math.atan2(-(car.x - (car.x - 3.2)), -(car.z - (car.z - 1.4))), -0.1); K.advance(0.3, 1 / 30);
    const disp = K.fun.discover.oddities.byKind('dispenser'); K.teleport(disp.podium.x, disp.podium.y + 1, disp.podium.z + 0.01, 0, 0); K.advance(0.2, 1 / 30); disp.target('poke').onPoke(); for (let i = 0; i < 60; i++) K.advance(0.05, 1 / 30);
    const b = K.fun.discover.oddities.grabbables.bodies[0]; b.center.set(car.x + 0.05, car.top + 1.7, car.z - 0.1); b.vel.set(0, 0, 0); b.state = 'awake'; b.still = 0; b.syncToObject?.(); window.__stool = b;
    K.teleport(car.x - 3.6, 0, car.z - 1.9, Math.atan2(3.6, 1.9), 0.12); K.advance(0.05, 1 / 30); });
  await frame('propHeld'); const zlog = []; for (let i = 0; i < 24; i++) { await play(0.1, null, i === 20 ? 'propOnRoof' : undefined); zlog.push(await ev(() => +window.__stool.center.y.toFixed(2))); } notes.stoolY = zlog; notes.dbg = await ev(() => { const K = window.__keatland, W = K.fun.physics.world, b = window.__stool, c = window.__car; return { solids: W.solids().length, g: W._groundAt(b.center.x, b.center.z, c.top + 1, 0.5), bx: b.center.x, bz: b.center.z, cx: c.x, cz: c.z, state: b.state, enabled: W.enabled, bodyIn: W.bodies.includes(b), nb: W.bodies.length, held: !!W.holding }; });
  notes.prop = await ev(() => ({ bottom: +window.__stool.bottom.toFixed(2), roofTop: +window.__car.top.toFixed(2), sleeping: window.__stool.sleeping }));

  // --- 3. the stool podium, before and after a poke (the hand reaching)
  await ev(() => { const K = window.__keatland, o = K.fun.discover.oddities.byKind('dispenser'); K.fun.discover.oddities.grabbables.bodies.forEach((b) => b.center.set(0, -200, 0)); K.fun.physics.world.resetAll?.();
    const at = o.at, n = new (at.constructor)(0, 0, 1).applyQuaternion(o.group.getWorldQuaternion(new (o.group.quaternion.constructor)())); n.y = 0; n.normalize(); window.__pod = { at, n, yaw: Math.atan2(n.x, n.z) };
    const x = at.x + n.x * 1.7, z = at.z + n.z * 1.7, y = K.collision.groundAt(x, z, at.y, 5) ?? 0; K.teleport(x, y, z, window.__pod.yaw, 0); const eye = K.player.position.y + K.player.eye; K.look(window.__pod.yaw, Math.atan2(at.y - eye, 1.7) - 0.04); K.advance(0.3, 1 / 30); });
  await still('podium-1-before-poke');
  await fDown(1, B.act); await play(0.16); await still('podium-2-hand-at-button'); await fUp(1);
  await play(0.9);
  await ev(() => { const K = window.__keatland, p = window.__pod; K.look(p.yaw, -0.32); });
  await play(1.3); await still('podium-3-after-poke-stool-beside');
  notes.podium = await ev(() => { const o = window.__keatland.fun.discover.oddities.byKind('dispenser'), b = window.__keatland.fun.discover.oddities.grabbables.bodies[0]; return { podium: o.podium, stool: b && [+b.center.x.toFixed(2), +b.center.z.toFixed(2)], dispensed: o.state.dispensed }; });
  // how to walk there from spawn: the stairs from the landing -> the grotto
  notes.spawn = await ev(() => { const K = window.__keatland, o = K.fun.discover.oddities.byKind('dispenser'); return { spawn: K.LSPAWN.toArray().map((v) => +v.toFixed(1)), podium: [+o.podium.x.toFixed(1), +o.podium.z.toFixed(1)] }; });

  // --- 4. the throw button: holding a crate, portrait + landscape
  await ev(() => { const K = window.__keatland; K.fun.physics.world.resetAll(); K.fp.setHold(null); K.touchUI.reset(); K.player.ctl.reset(); const b = K.fun.physics.world.bodies.find((x) => x.id === 'crate-a'), c = b.center, y0 = 0.9;
    K.teleport(c.x + Math.sin(y0) * 1.3, 1, c.z + Math.cos(y0) * 1.3, y0, 0); const eye = K.player.position.y + K.player.eye; K.look(y0, Math.atan2(c.y - eye, 1.3)); K.advance(0.05, 1 / 30); });
  await fDown(1, B.act); await play(0.5); await still('throw-button-portrait-holding');
  notes.throwBtn = await ev(() => { const r = window.__keatland.touchUI.btn.throw.getBoundingClientRect(), n = document.getElementById('toad-nav').getBoundingClientRect(); return { cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2), d: Math.round(r.width), navBottom: Math.round(n.bottom), vp: [innerWidth, innerHeight] }; });
  await fUp(1);
  await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(600);
  await ev(() => { const K = window.__keatland; K.touchUI.reset(); K.fun.physics.world.resetAll(); const b = K.fun.physics.world.bodies.find((x) => x.id === 'crate-a'), c = b.center, y0 = 0.9; K.teleport(c.x + Math.sin(y0) * 1.3, 1, c.z + Math.cos(y0) * 1.3, y0, 0); const eye = K.player.position.y + K.player.eye; K.look(y0, Math.atan2(c.y - eye, 1.3)); K.advance(0.05, 1 / 30); });
  const BL = await btn('act'); await fDown(1, BL); await play(0.5); await still('throw-button-landscape-holding');
  notes.throwBtnLandscape = await ev(() => { const g = (k) => { const r = window.__keatland.touchUI.btn[k].getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; }; return { throw: g('throw'), act: g('act'), jump: g('jump'), crouch: g('crouch'), vp: [innerWidth, innerHeight] }; });
  await fUp(1);
  console.log('hub frames', fi, frames); notes.frames = fi;
  await ctx.close();
  execSync(`ffmpeg -y -loglevel error -framerate ${FPS} -i ${FR}/f%04d.png -vf "fps=24" -c:v libx264 -preset slow -crf 25 -pix_fmt yuv420p -movflags +faststart -an ${OUT}/stuck-fix-demo.mp4`, { stdio: 'inherit' });
  const pick = (n) => `${FR}/f${String(frames[n]).padStart(4, '0')}.png`;
  for (const [n, d] of [['nookIn', 'motors-nook-in.jpg'], ['nookOut', 'motors-nook-out.jpg'], ['propOnRoof', 'prop-on-car-roof.jpg']]) jpg(pick(n), d);
}
// ------------------------------------------------------------------ cemetery stills
{
  const ARRIVE_YAW = 0.121, CLOSE = [-0.147, 6.285, 0.021]; // facing the warning headstone at (-0.4, 4.2), 2.1 m back
  const { ctx, page, ev } = await open(iphone, '?q=mobile');
  await page.waitForTimeout(2500);
  const still = async (name) => { await ev(() => window.__keatland.renderOnce()); await page.waitForTimeout(300); await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css', timeout: 120000 }); jpg(`${OUT}/${name}.png`, `${name}.jpg`); fs.rmSync(`${OUT}/${name}.png`); };
  const at = (lx, lz, yaw, pitch = 0.02) => ev(([lx, lz, yaw, pitch]) => { const K = window.__keatland; K.teleport(-700 + lx, 0, lz, yaw, pitch); K.advance(0.2, 1 / 30); }, [lx, lz, yaw, pitch]);
  await at(0, 7.5, ARRIVE_YAW, -0.05); await ev(() => window.__keatland.look(ARRIVE_YAW, -0.05)); await still('cemetery-1-sign-at-arrival');
  await at(CLOSE[0], CLOSE[1], CLOSE[2], -0.22); await ev(() => window.__keatland.look(CLOSE[2], -0.22)); await still('cemetery-1b-sign-close');
  await at(-26, -30, 0.3); await still('cemetery-2-far-west-plot');
  await at(24, -34, -0.5); await still('cemetery-3-far-north-east');
  await at(10, 36, 2.8); await still('cemetery-4-far-south-looking-back');
  notes.cem = await ev(() => { const K = window.__keatland; K.renderOnce(); return { calls: K.renderer.info.render.calls, tris: K.renderer.info.render.triangles }; });
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${OUT}/shoot-notes.json`, JSON.stringify(notes, null, 1)); console.log(JSON.stringify(notes));
