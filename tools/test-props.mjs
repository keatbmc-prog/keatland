// The cave's loose props in the real page: node tools/test-props.mjs [url] [shotDir]
// one-press toggle grab (desktop E / click, phone X), tap = normal slap/poke, carry / drop, stand on a crate, slap the standing stone
// over, poke and slap still work, the ring shows 'grab' / 'drop'; desktop and phone (iPhone 13) both.
import { createRequire } from 'module';
const require = createRequire('/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const URL0 = process.argv[2] || 'http://localhost:4191/', SHOTS = process.argv[3] || null;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const res = {}; const ok = (n, c, d) => { res[n] = { ok: !!c, ...(d !== undefined ? { d } : {}) }; console.log((c ? 'ok   ' : 'FAIL ') + n, c ? '' : JSON.stringify(d)); };
const shot = (page, path) => page.screenshot({ path, type: 'jpeg', quality: 85, timeout: 180000 });
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
for (const mode of ['desktop', 'phone']) {
  const ctx = await browser.newContext(mode === 'phone' ? iphone : { viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL0 + (mode === 'phone' ? '?q=mobile' : '')); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
  const ev = (f, a) => page.evaluate(f, a); const P = (n) => mode + ':' + n;
  await ev(() => { const K = window.__keatland; K.enter(); K.pause(true); document.querySelector('#enter')?.style.setProperty('display', 'none'); if (K.realm === 'cemetery') K.skipCemetery(); K.advance(0.5, 1 / 30); });
  // aim at a body from 1.3 m away (eye level), returns its id
  const aimAt = (id) => ev((id) => { const K = window.__keatland, b = K.fun.physics.world.bodies.find((x) => x.id === id), V = K.camera.position.constructor;
    const c = b.center, yaw0 = 0.9; const base = new V(c.x + Math.sin(yaw0) * 1.3, 0, c.z + Math.cos(yaw0) * 1.3); K.teleport(base.x, 1, base.z, yaw0, 0);
    const eye = K.player.position.y + K.player.eye; K.look(yaw0, Math.atan2(c.y - eye, 1.3)); K.advance(1 / 30, 1 / 30); return document.querySelector('#hint.on #hint-text, #touch-ui .t-act span')?.textContent || K.action; }, id);
  const a0 = await aimAt('crate-a'); ok(P('hintHold'), a0 === 'hold', a0);
  if (mode === 'phone') { const ring = await ev(() => document.querySelector('#touch-ui .t-act span')?.textContent ?? ''); ok(P('ringSaysHold'), ring === 'hold', ring); }
  // a tap on a liftable prop is still the normal reach (late by the wait), and grabs nothing
  const tp = await ev((phone) => { const K = window.__keatland, W = K.fun.physics.world; const n0 = K.fp.lastGesture?.n ?? 0, x0 = W.bodies.find((b) => b.id === 'crate-a').center.x;
    if (phone) K.touchUI.fire(); else { document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', bubbles: true })); K.advance(0.1, 1 / 60); document.body.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', bubbles: true })); }
    K.advance(0.8, 1 / 60); return { n: (K.fp.lastGesture?.n ?? 0) - n0, held: !!W.holding, style: K.fp.lastGesture?.style }; }, mode === 'phone');
  // desktop: one press is the grab (a toggle, like the phone); phone: fire() alone is still the normal reach
  if (mode === 'phone') ok(P('tapIsReach'), tp.n === 1 && !tp.held, tp);
  else {
    ok(P('pressGrabsAtOnce'), tp.held && tp.n === 0, tp);
    const rel = await ev(() => { const K = window.__keatland, W = K.fun.physics.world; K.advance(0.3, 1 / 60); const still = W.holding?.id;
      document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', bubbles: true })); K.advance(0.05, 1 / 60); document.body.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', bubbles: true })); K.advance(0.3, 1 / 60);
      return { still, after: W.holding?.id ?? null }; });
    ok(P('staysThenNextPressPutsDown'), rel.still === 'crate-a' && rel.after === null, rel);
  }
  await aimAt('crate-a'); await ev(() => window.__keatland.advance(1.5, 1 / 60));
  // hold: E down 300 ms (phone: finger on the ring 300 ms) = grab; release = drop
  const g = await ev((phone) => { const K = window.__keatland, W = K.fun.physics.world; const f0 = K.fp.lastGesture?.n ?? 0;
    if (phone) { K.touchUI.press = { id: 7, x0: 0, y0: 0, t0: performance.now() - 300 }; K.advance(0.3, 1 / 60); } else { document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', bubbles: true })); K.advance(0.3, 1 / 60); }
    return { held: W.holding?.id, grip: K.fp._grip, action: document.querySelector('#hint.on #hint-text')?.textContent, reach: (K.fp.lastGesture?.n ?? 0) - f0 }; }, mode === 'phone');
  ok(P('holdGrabs'), g.held === 'crate-a' && g.grip > 0.5 && g.reach === 0 && g.action === 'release', g);
  if (SHOTS && mode === 'desktop') { await ev(() => { const K = window.__keatland; K.look(K.player.yaw, -0.25); K.advance(0.3, 1 / 30); K.renderOnce(); }); await shot(page, `${SHOTS}/desktop-carry.jpg`); }
  // carry it over to crate-b/c's stack and put it on top: walk (teleport) beside the stack, look at the top, drop (the next press: a toggle)
  const st = await ev(() => { const K = window.__keatland, b = K.fun.physics.world.bodies.find((x) => x.id === 'crate-c');
    K.player.position.set(b.center.x + 1.25, 0, b.center.z); K.look(Math.PI / 2, -0.35); /* (a teleport would drop it, by design) */ K.advance(0.8, 1 / 30);
    const before = K.fun.physics.world.holding.center.toArray(); /* grab is a toggle (smithy-hands): put it down with the next press of X / E */ if (K.touchUI) { const r = K.touchUI.act.getBoundingClientRect(); K.touchUI.fire(); } else { document.body.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', bubbles: true })); /* (let go of the grab key first: the next press puts it down) */ document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', bubbles: true })); K.advance(0.05, 1 / 60); document.body.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', bubbles: true })); } K.advance(3, 1 / 30); const a = K.fun.physics.world.bodies.find((x) => x.id === 'crate-a');
    return { before, bottom: a.bottom, ctop: b.top, state: a.state, held: !!K.fun.physics.world.holding, action: K.action }; });
  ok(P('dropStacksOrLands'), !st.held && st.state === 'sleep' && (Math.abs(st.bottom - st.ctop) < 0.02 || st.bottom < st.ctop), st);
  // stand on the slab / a crate: walk onto crate-a's spot from the side; feet end at its top
  const on = await ev(() => { const K = window.__keatland, s = K.fun.physics.world.bodies.find((x) => x.id === 'slab'); const P = K.player;
    K.teleport(s.center.x + 1.6, 1, s.center.z, Math.PI / 2, 0); K.look(Math.PI / 2, 0);
    P.keys.add('KeyW'); for (let i = 0; i < 60 && Math.abs(P.position.x - s.center.x) > 0.1; i++) K.advance(1 / 30, 1 / 30); P.keys.delete('KeyW'); K.advance(0.5, 1 / 30);
    return { feet: P.position.y, top: s.top, dx: P.position.x - s.center.x }; });
  ok(P('standOnSlab'), Math.abs(on.feet - on.top) < 0.03, on);
  // the standing stone: no 'grab'; a press slaps it over
  const a1 = await aimAt('menhir'); ok(P('menhirNoHold'), a1 !== 'hold', a1);
  const mh = await ev(() => { const K = window.__keatland, m = K.fun.physics.world.bodies.find((x) => x.id === 'menhir'); const h0 = m.ext.y; const kind = K.reactionAt(); K.interact(); K.advance(2.5, 1 / 30); return { kind, h0, h1: m.ext.y, g: K.fp.lastGesture, state: m.state }; });
  ok(P('slapToppleMenhir'), mh.kind === 'body' && mh.g.style === 'slap' && mh.h1 < mh.h0 * 0.5 && mh.state === 'sleep', mh);
  if (SHOTS) { await ev(() => { const K = window.__keatland, m = K.fun.physics.world.bodies.find((x) => x.id === 'menhir'); const px = 0.62 * 2.8, pz = -0.78 * 2.8, yw = Math.atan2(px, pz); K.teleport(m.center.x + px, 1, m.center.z + pz, yw, 0); K.look(yw, -0.38); K.advance(0.4, 1 / 30); K.renderOnce(); window.__shotInfo = { menhir: m.center.toArray(), aimed: K.action }; }); console.log(JSON.stringify(await ev(() => window.__shotInfo))); await shot(page, `${SHOTS}/${mode}-toppled.jpg`); }
  // hand gestures elsewhere unchanged: a wall slap / poke still go out (no prop in the way)
  const hs = await ev(() => { const K = window.__keatland; K.teleport(0, 1, 25.2, 0, 0); K.advance(0.3, 1 / 30); const r = []; for (const s of ['poke', 'slap']) { K.fp.reach('', s, { contact: 'wall' }); K.advance(0.6, 1 / 30); r.push(K.fp.lastGesture.style); } return { r, held: !!K.fun.physics.world.holding }; });
  ok(P('pokeSlapStill'), hs.r.join() === 'poke,slap' && !hs.held, hs);
  // no persistence: nothing is written to sessionStorage, everything is asleep (no idle simulation), and a reload puts props back
  const ps = await ev(() => { const K = window.__keatland; return { stored: sessionStorage.getItem('keatland.props'), active: K.fun.physics.world.active, n: K.fun.physics.world.bodies.length }; });
  ok(P('noSessionStorage'), ps.stored === null && ps.active === 0, ps);
  await page.reload(); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
  const rl = await ev(() => { const K = window.__keatland, m = K.fun.physics.world.bodies.find((x) => x.id === 'menhir'); return { h: m.ext.y }; });
  ok(P('resetsOnReload'), rl.h > 0.7, rl);
  ok(P('noErrors'), errors.length === 0, errors);
  if (SHOTS && mode === 'phone') { await ev(() => { const K = window.__keatland; K.enter(); K.pause(true); document.querySelector('#enter')?.style.setProperty('display', 'none'); if (K.realm === 'cemetery') K.skipCemetery(); const b = K.fun.physics.world.bodies.find((x) => x.id === 'crate-b'); K.teleport(b.center.x + 1.1, 1, b.center.z + 0.6, Math.atan2(1.1, 0.6), 0); K.look(Math.atan2(1.1, 0.6), -0.3); K.advance(0.4, 1 / 30); if (K.touchUI) { K.touchUI.press = { id: 8, x0: 0, y0: 0, t0: performance.now() - 300 }; K.advance(0.6, 1 / 30); } K.renderOnce(); }); await shot(page, `${SHOTS}/phone-carry.jpg`); }
  await ctx.close();
}
await browser.close();
const fails = Object.entries(res).filter(([, r]) => !r.ok);
console.log(JSON.stringify(res, null, 1));
console.log(fails.length ? `FAIL ${fails.length}/${Object.keys(res).length}: ${fails.map(([n]) => n).join(', ')}` : `PASS ${Object.keys(res).length}/${Object.keys(res).length}`);
process.exit(fails.length ? 1 : 0);
