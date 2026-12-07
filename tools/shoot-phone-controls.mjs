// Records the phone-controls demo: hop, crouch, prone, grab + look while holding, drop, throw. Frame by frame (simulated time),
// real TouchEvents on #touch-ui, with white dots where the fingers are.  node tools/shoot-phone-controls.mjs [url] [outDir]
import { createRequire } from 'module';
import fs from 'fs';
import { execSync } from 'child_process';
const require = createRequire('/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://127.0.0.1:4480/', OUT = process.argv[3] || '/workspace/keatland-missions/phone-controls', FR = '/tmp/pc-frames', FPS = 12;
fs.rmSync(FR, { recursive: true, force: true }); fs.mkdirSync(FR, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
const page = await (await browser.newContext(iphone)).newPage();
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.goto(URL + (URL.includes('?') ? '&' : '?') + 'intro=0&q=mobile'); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
const ev = (f, a) => page.evaluate(f, a);
await ev(() => { const K = window.__keatland; K.enter(); K.pause(true); document.querySelector('#enter')?.style.setProperty('display', 'none'); K.touchUI.enabled = true;
  const d = document.createElement('div'); d.id = 'fingers'; d.style.cssText = 'position:fixed;inset:0;z-index:9;pointer-events:none'; document.body.appendChild(d);
  window.__fing = {}; window.__dots = () => { d.innerHTML = Object.values(window.__fing).map((p) => `<div style="position:absolute;left:${p.x - 17}px;top:${p.y - 17}px;width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.28);border:2px solid rgba(255,255,255,.75)"></div>`).join(''); }; });
const send = (type, touches, changed) => ev(({ type, touches, changed }) => {
  const el = document.getElementById('touch-ui'), mk = (t) => new Touch({ identifier: t.id, clientX: t.x, clientY: t.y, screenX: t.x, screenY: t.y, pageX: t.x, pageY: t.y, target: el, radiusX: 11, radiusY: 11 });
  const all = touches.map(mk), ch = (changed ?? touches).map(mk); el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: all, targetTouches: all, changedTouches: ch }));
}, { type, touches, changed });
const F = {}; // fingers down: id -> {x,y}
const all = () => Object.entries(F).map(([id, p]) => ({ id: +id, ...p }));
const fDown = async (id, p) => { F[id] = { ...p }; await ev(([id, p]) => { window.__fing[id] = p; window.__dots(); }, [id, p]); await send('touchstart', all(), [{ id, ...p }]); };
const fMove = async (id, p) => { F[id] = { ...p }; await ev(([id, p]) => { window.__fing[id] = p; window.__dots(); }, [id, p]); await send('touchmove', all(), [{ id, ...p }]); };
const fUp = async (id) => { const p = F[id]; delete F[id]; await ev((id) => { delete window.__fing[id]; window.__dots(); }, id); await send('touchend', all(), [{ id, ...p }]); };
let fi = 0, simT = 0; const frames = {};
const frame = async (name) => { await ev(() => window.__keatland.renderOnce()); await page.screenshot({ path: `${FR}/f${String(fi).padStart(4, '0')}.png`, scale: 'css', timeout: 120000 }); if (name) frames[name] = fi; fi++; };
// advance `sec` of simulated time, one captured frame per 1/FPS; hooks run each frame with the elapsed time
const play = async (sec, each, name) => { const n = Math.max(1, Math.round(sec * FPS)); for (let i = 0; i < n; i++) { const t = (i + 1) / FPS; if (each) await each(t, i, n);
  await ev(([dt]) => { const K = window.__keatland; K.advance(dt / 2, dt / 2); K.advance(dt / 2, dt / 2); }, [1 / FPS]); simT += 1 / FPS; await frame(i === Math.floor(n / 2) ? name : undefined); } };
const btn = (k) => ev((k) => { const r = window.__keatland.touchUI.btn[k].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, k);
const B = { act: await btn('act'), jump: await btn('jump'), crouch: await btn('crouch'), throw: await btn('throw') };
const pose = (turn, pitch) => ev(([turn, pitch]) => { const K = window.__keatland; K.fun.physics.world.resetAll(); K.fp.setHold(null); K.touchUI.reset(); K.player.ctl.reset();
  const b = K.fun.physics.world.bodies.find((x) => x.id === 'crate-a'), c = b.center, y0 = 0.9; K.teleport(c.x + Math.sin(y0) * 1.3, 1, c.z + Math.cos(y0) * 1.3, y0 + (turn ? Math.PI : 0), 0);
  if (turn) K.look(y0 + Math.PI, pitch); else { const eye = K.player.position.y + K.player.eye; K.look(y0, Math.atan2(c.y - eye, 1.3)); } K.advance(0.05, 1 / 30); }, [turn, pitch]);

// 1. open cave, level: a hop, a crouch tap, hold for prone (the ring fills), crawl, jump up, crouch up
await pose(true, 0.0); await play(0.8, null, 'idleOpen');
await fDown(4, B.jump); await play(0.25); await fUp(4); await play(0.9, null, 'hop');
await fDown(5, B.crouch); await play(0.1); await fUp(5); await play(0.9, null, 'crouched');
await fDown(5, B.crouch); await play(2.1, async (t) => { await ev((s) => { for (const e of window.__keatland.touchUI.taps.values()) e.t0 = performance.now() - s * 1000; }, t); }, 'proneRing'); await play(0.5, null, 'prone');
await fDown(8, { x: 70, y: 560 }); await fMove(8, { x: 70, y: 520 }); await play(1.1, null, 'crawl'); await fUp(8); await fUp(5);
await fDown(4, B.jump); await play(0.1); await fUp(4); await play(0.7, null, 'crouchAgain');
await fDown(5, B.crouch); await play(0.1); await fUp(5); await play(0.7, null, 'stand');
// 2. the crate: X grabs at once, the same thumb swipes to look around, lifting drops it, X again, then the throw button
await pose(false); await play(0.7, null, 'idle');
await fDown(1, B.act); await play(0.5, null, 'grabbed');
for (let i = 1; i <= 8; i++) { await fMove(1, { x: B.act.x - i * 12, y: B.act.y - i * 3 }); await play(0.12, null, i === 4 ? 'holding' : undefined); } await play(0.5, null, 'holding2');
await fUp(1); await play(1.0, null, 'dropped');
await ev(() => { const K = window.__keatland; K.look(K.player.yaw, 0); }); await pose(false); await ev(() => { const K = window.__keatland; K.look(K.player.yaw + Math.PI, 0); });
await fDown(1, B.act); await play(0.4); await ev(() => { const K = window.__keatland; K.look(K.player.yaw, 0.12); });
await fDown(3, B.throw); await play(0.25, null, 'throwTap'); await fUp(3); await play(1.1, null, 'thrown'); await fUp(1); await play(0.5, null, 'end');
console.log('frames', fi, 'sim s', simT.toFixed(1), frames);
await browser.close();
const mp4 = `${OUT}/phone-controls-demo.mp4`;
execSync(`ffmpeg -y -loglevel error -framerate ${FPS} -i ${FR}/f%04d.png -vf "fps=24" -c:v libx264 -preset slow -crf 24 -pix_fmt yuv420p -movflags +faststart -an ${JSON.stringify(mp4)}`, { stdio: 'inherit' });
const pick = (n) => `${FR}/f${String(frames[n]).padStart(4, '0')}.png`;
const jpg = (src, dst) => execSync(`ffmpeg -y -loglevel error -i ${src} -frames:v 1 -update 1 -q:v 4 ${OUT}/${dst}`);
jpg(pick('idle'), 'phone-controls-idle.jpg'); jpg(pick('holding'), 'phone-controls-holding-throw-visible.jpg'); jpg(pick('proneRing'), 'phone-controls-crouch-hold-ring.jpg'); jpg(pick('idleOpen'), 'phone-controls-idle-open-cave.jpg');
console.log(fs.statSync(mp4).size, fs.readdirSync(OUT));
