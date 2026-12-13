// Phone controls (COD-Mobile style): X / jump / crouch / throw buttons, swipe-to-look, no flicks.
// iPhone 13 profile, real TouchEvents on #touch-ui.   node tools/test-phone-controls.mjs [url]
import { createRequire } from 'module';
const require = createRequire('/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://127.0.0.1:4480/';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
const page = await (await browser.newContext(iphone)).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(URL + (URL.includes('?') ? '&' : '?') + 'intro=0&q=mobile');
await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
const ev = (f, a) => page.evaluate(f, a);
await ev(() => { const K = window.__keatland; K.enter(); K.pause(true); document.querySelector('#enter')?.style.setProperty('display', 'none'); K.touchUI.enabled = true; });
const send = (type, touches, changed) => ev(({ type, touches, changed }) => {
  const el = document.getElementById('touch-ui'), mk = (t) => new Touch({ identifier: t.id, clientX: t.x, clientY: t.y, screenX: t.x, screenY: t.y, pageX: t.x, pageY: t.y, target: el, radiusX: 11, radiusY: 11 });
  const all = touches.map(mk), ch = (changed ?? touches).map(mk);
  el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: all, targetTouches: all, changedTouches: ch }));
}, { type, touches, changed });
const down = (id, p, others = []) => send('touchstart', [...others, { id, ...p }], [{ id, ...p }]);
const moveTo = (id, p, others = []) => send('touchmove', [...others, { id, ...p }], [{ id, ...p }]);
const up = (id, p, others = []) => send('touchend', others, [{ id, ...p }]);
const run = (s, dt = 1 / 30) => ev(([s, dt]) => { const K = window.__keatland; for (let i = 0; i < s / dt; i++) K.advance(dt, dt); }, [s, dt]);
const btn = (k) => ev((k) => { const r = window.__keatland.touchUI.btn[k].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, vis: getComputedStyle(window.__keatland.touchUI.btn[k]).visibility }; }, k);
const S = () => ev(() => { const K = window.__keatland, P = K.player, b = K.fun.physics.world.bodies.find((x) => x.id === 'crate-a'); return { held: K.fun.physics.world.holding?.id ?? null, stance: P.ctl.stance, state: P.state, h: +P.height.toFixed(2), y: +P.position.y.toFixed(3), yaw: P.yaw, pitch: P.pitch, crate: b.center.toArray(), cv: b.vel.length(), grip: K.fp.grip, throwShown: getComputedStyle(K.touchUI.btn.throw).visibility, fired: K.actionsFired, gest: K.fp.lastGesture?.n ?? 0 }; });
const aim = () => ev(() => {
  const K = window.__keatland; K.fun.physics.world.resetAll(); K.fp.setHold(null); K.touchUI.reset(); K.player.ctl.reset();
  const b = K.fun.physics.world.bodies.find((x) => x.id === 'crate-a'), V = K.camera.position.constructor, c = b.center, yaw0 = 0.9;
  K.teleport(c.x + Math.sin(yaw0) * 1.3, 1, c.z + Math.cos(yaw0) * 1.3, yaw0, 0);
  const eye = K.player.position.y + K.player.eye; K.look(yaw0, Math.atan2(c.y - eye, 1.3)); K.advance(1 / 30, 1 / 30); K.advance(1 / 30, 1 / 30);
});
const res = {}; const ok = (n, c, d) => { res[n] = { ok: !!c, d }; console.log((c ? 'ok   ' : 'FAIL ') + n, JSON.stringify(d)); };

await aim();
const vp = await ev(() => ({ w: innerWidth, h: innerHeight }));
const B = { act: await btn('act'), jump: await btn('jump'), crouch: await btn('crouch'), throw: await btn('throw') };
// ---- layout
{ const inView = (b) => b.x - b.w / 2 >= 0 && b.x + b.w / 2 <= vp.w && b.y - b.h / 2 >= 0 && b.y + b.h / 2 <= vp.h;
  ok('layout_allInsideScreen', [B.act, B.jump, B.crouch].every(inView), { vp, B });
  ok('layout_X_rightOfCentreLowerRight', B.act.x > vp.w * 0.6 && B.act.x < vp.w * 0.8 && B.act.y > vp.h * 0.55 && B.act.y < vp.h * 0.78, { x: B.act.x / vp.w, y: B.act.y / vp.h });
  ok('layout_jump_belowRightOfX', B.jump.x > B.act.x && B.jump.y > B.act.y && B.jump.y < B.crouch.y, { jump: [B.jump.x, B.jump.y] });
  ok('layout_crouch_bottomRightCorner', B.crouch.x > B.act.x && B.crouch.y > B.jump.y && B.crouch.y > vp.h * 0.8 && B.crouch.x > vp.w * 0.8, { crouch: [B.crouch.x, B.crouch.y] });
  ok('layout_throw_upperRight_hiddenUntilHolding', B.throw.y < vp.h * 0.5 && B.throw.x > vp.w * 0.6 && B.throw.vis === 'hidden', { throw: [B.throw.x, B.throw.y], vis: B.throw.vis });
  ok('layout_buttonsAreThumbSized', [B.act, B.jump, B.crouch].every((b) => b.w >= 55), [B.act.w, B.jump.w, B.crouch.w]);
  const t = await ev(() => { const U = window.__keatland.touchUI.el, cr = U.querySelector('.t-cross').getBoundingClientRect(), st = U.querySelector('.t-stick').getBoundingClientRect(); return { cross: [cr.left + cr.width / 2, cr.top + cr.height / 2], stick: [st.left + st.width / 2, st.top + st.height / 2], text: [...U.querySelectorAll('.t-btn span')].filter((e) => getComputedStyle(e).opacity !== '0' || e.getBoundingClientRect().width > 2).map((e) => e.textContent).join('') }; });
  ok('layout_crosshairCentred_stickBottomLeft_noText', Math.abs(t.cross[0] - vp.w / 2) < 2 && Math.abs(t.cross[1] - vp.h / 2) < 2 && t.stick[0] < vp.w * 0.3 && t.stick[1] > vp.h * 0.75 && t.text === '', t); }

// ---- X on a prop grabs at once; the same thumb slides to look; lifting keeps it (a toggle: the next tap on X puts it down)
{ await aim(); const a = await S();
  await down(1, B.act); await run(0.1); const g = await S();
  await moveTo(1, { x: B.act.x - 70, y: B.act.y - 25 }); await run(0.4); const l = await S();
  await up(1, { x: B.act.x - 70, y: B.act.y - 25 }); await run(0.15); const d = await S();
  ok('X_grabsOnPress_noWait', g.held === 'crate-a' && g.grip === 1, g);
  ok('X_slideSameThumbLooks_stillHolding', l.held === 'crate-a' && Math.abs(l.yaw - g.yaw) > 0.1, { dyaw: l.yaw - g.yaw, held: l.held });
  ok('X_liftKeeps_toggle', d.held === 'crate-a' && d.grip === 1, { held: d.held, speed: d.cv, from: l.crate, to: d.crate });
  await page.waitForTimeout(300); await down(1, B.act); await up(1, B.act); await run(0.15); const p = await S();
  ok('X_nextTapPutsItDownInPlace_notThrown', !p.held && p.grip === 0 && p.cv < 3, { held: p.held, speed: p.cv }); }

// ---- X with nothing to grab still pokes; a drag starting on X is a look
{ await page.waitForTimeout(300); /* (X takes one action per 250 ms of real time) */ await aim(); await ev(() => { const K = window.__keatland; K.look(K.player.yaw + 2.2, 0); K.advance(1 / 30, 1 / 30); }); const a = await S();
  await down(2, B.act); await up(2, B.act); await run(0.3); const b = await S();
  ok('X_emptyHanded_tapStillGestures', b.gest > a.gest && !b.held, { before: a.gest, after: b.gest });
  await down(2, B.act); await moveTo(2, { x: B.act.x - 60, y: B.act.y }); await run(0.2); await up(2, { x: B.act.x - 60, y: B.act.y }); const c = await S();
  ok('X_emptyHanded_dragIsLook', c.gest === b.gest && Math.abs(c.yaw - b.yaw) > 0.05, { dyaw: c.yaw - b.yaw }); }

// ---- throw only while holding; a tap throws toward the screen centre
{ await aim(); const a = await S();
  await down(3, B.throw); await up(3, B.throw); await run(0.3); const idle = await S();
  ok('throw_noopWhenNotHolding', !idle.held && idle.cv < 0.5 && idle.throwShown === 'hidden', idle);
  await down(1, B.act); await run(0.5); const g = await S();
  ok('throw_buttonShownWhileHolding', g.held === 'crate-a' && g.throwShown === 'visible', g);
  await ev(() => { const K = window.__keatland; K.look(K.player.yaw + Math.PI, 0.0); }); await run(0.4); /* turn to open cave: the crate sits in a nook facing a wall */
  const camDir = await ev(() => { const K = window.__keatland; return K.camera.getWorldDirection(new (K.camera.position.constructor)()).toArray(); });
  const c0 = (await S()).crate; await down(3, B.throw, [{ id: 1, ...B.act }]); await up(3, B.throw, [{ id: 1, ...B.act }]); /* (throw goes on the lift: dragging the same thumb adjusts the aim) */ await run(0.5); const th = await S();
  const fwd = [th.crate[0] - c0[0], th.crate[1] - c0[1], th.crate[2] - c0[2]]; const along = fwd[0] * camDir[0] + fwd[2] * camDir[2], len = Math.hypot(fwd[0], fwd[2]);
  ok('throw_tapTossesTowardCentre', !th.held && th.throwShown === 'hidden' && along > 0.35 && along < 2.5 && along / len > 0.8, { held: th.held, along, dir: along / len, moved: fwd });
  await up(1, B.act); await run(0.1); }

// ---- jump: a hop of about half a person; real touches
{ await aim(); await run(0.4); const y0 = (await S()).y; let top = 0;
  await down(4, B.jump); for (let i = 0; i < 40; i++) { await run(1 / 30); top = Math.max(top, (await S()).y - y0); } await up(4, B.jump);
  ok('jump_hopIsHalfAPerson', top > 0.75 && top < 1.05, top.toFixed(2)); }

// ---- crouch: tap toggles and stays; hold ~2 s is prone; jump / crouch tap climb back up a level
{ await aim(); await run(0.3);
  await down(5, B.crouch); await run(0.05); await up(5, B.crouch); await run(0.8); const c1 = await S();
  ok('crouch_tapCrouchesAndStays', c1.stance === 1 && c1.state === 'crouch' && c1.h < 1.3, c1); await run(1.5); ok('crouch_staysAfterTime', (await S()).state === 'crouch');
  await down(5, B.crouch); const t0 = Date.now(); while (Date.now() - t0 < 1500) await run(1 / 30); const mid = await S();
  ok('crouch_notProneBefore2s', mid.stance === 1, mid.stance);
  while (Date.now() - t0 < 2300) await run(1 / 30); await run(0.8); const pr = await S();
  ok('crouch_hold2sIsProne', pr.stance === 2 && pr.state === 'crawl' && pr.h < 0.8, pr); await up(5, B.crouch); await run(0.3); ok('crouch_releaseAfterProneKeepsProne', (await S()).stance === 2);
  await down(4, B.jump); await up(4, B.jump); await run(0.8); const j1 = await S(); ok('jump_fromProneGoesToCrouch', j1.stance === 1 && j1.state === 'crouch' && Math.abs(j1.y - c1.y) < 0.01, j1);
  await down(5, B.crouch); await up(5, B.crouch); await run(0.8); ok('crouch_tapAgainStands', (await S()).stance === 0);
  await down(5, B.crouch); const u0 = Date.now(); while (Date.now() - u0 < 2300) await run(1 / 30); await up(5, B.crouch); await run(0.5);
  await down(5, B.crouch); await up(5, B.crouch); await run(0.8); ok('crouch_tapFromProneGoesToCrouch', (await S()).stance === 1);
  await down(5, B.crouch); await up(5, B.crouch); await run(0.8); }

// ---- swipe-to-look: right half, no flicks
{ await aim(); await run(0.3); const a = await S();
  await down(6, { x: 300, y: 330 }); await moveTo(6, { x: 300, y: 250 }); await moveTo(6, { x: 300, y: 190 }); await up(6, { x: 300, y: 190 }); await run(0.3); const f = await S();
  ok('look_fastVerticalSwipeIsOnlyLook_noJumpNoCrouch', f.stance === 0 && Math.abs(f.y - a.y) < 0.02 && Math.abs(f.pitch - a.pitch) > 0.15, { dpitch: f.pitch - a.pitch, y: f.y - a.y, stance: f.stance });
  await down(6, { x: 250, y: 300 }); await moveTo(6, { x: 150, y: 300 }); await up(6, { x: 150, y: 300 }); await run(0.3); const h = await S();
  ok('look_swipeAnywhereOnRightHalf', Math.abs(h.yaw - f.yaw) > 0.15, h.yaw - f.yaw); }

// ---- multi-touch: stick held, X grab, slide, lift (keeps: a toggle); touchcancel keeps; resize does not drop
{ await aim(); const joy = { x: 70, y: 520 };
  await down(8, joy); await moveTo(8, { x: 70, y: 490 }, []);
  await down(1, B.act, [{ id: 8, x: 70, y: 490 }]); await run(0.1); const g = await S();
  await send('touchmove', [{ id: 8, x: 75, y: 480 }, { id: 1, x: B.act.x - 30, y: B.act.y - 20 }], [{ id: 1, x: B.act.x - 30, y: B.act.y - 20 }]); await run(0.1);
  await ev(() => window.dispatchEvent(new Event('resize'))); const mid = await S();
  await send('touchend', [{ id: 8, x: 75, y: 480 }], [{ id: 1, x: B.act.x - 30, y: B.act.y - 20 }]); await run(0.2); const d = await S();
  ok('multitouch_stickPlusXGrabSlideLiftKeeps_toggle', g.held === 'crate-a' && mid.held === 'crate-a' && d.held === 'crate-a', { g: g.held, mid: mid.held, after: d.held });
  await send('touchend', [], [{ id: 8, x: 75, y: 480 }]);
  await aim(); await down(1, B.act); await run(0.1);
  await send('touchcancel', [], [{ id: 1, ...B.act }]); await run(0.2); ok('touchcancel_keepsHeld_toggle', (await S()).held === 'crate-a');
  await page.waitForTimeout(300); await down(1, B.act); await up(1, B.act); await run(0.15); ok('tapXAfterCancelPutsItDown', !(await S()).held); }

ok('noPageErrors', errors.length === 0, errors);
await browser.close();
const bad = Object.entries(res).filter(([, v]) => !v.ok).map(([k]) => k);
console.log(bad.length ? 'FAIL: ' + bad.join(', ') : 'ALL OK'); process.exit(bad.length ? 1 : 0);
