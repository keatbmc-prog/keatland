// The cave's loose props in the real page: node tools/test-props.mjs [url] [shotDir]
// grab / carry / drop through the real press path (E, the touch ring), stand on a crate, slap the standing stone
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
  const aimAt = (id) => ev((id) => { const K = window.__keatland, b = K.props.bodies.find((x) => x.id === id), V = K.camera.position.constructor;
    const c = b.center, yaw0 = 0.9; const base = new V(c.x + Math.sin(yaw0) * 1.3, 0, c.z + Math.cos(yaw0) * 1.3); K.teleport(base.x, 1, base.z, yaw0, 0);
    const eye = K.player.position.y + K.player.eye; K.look(yaw0, Math.atan2(c.y - eye, 1.3)); K.advance(1 / 30, 1 / 30); return K.action; }, id);
  const a0 = await aimAt('crate-a'); ok(P('hintGrab'), a0 === 'grab', a0);
  if (mode === 'phone') { const ring = await ev(() => document.querySelector('#touch-ui .t-act span')?.textContent ?? ''); ok(P('ringSaysGrab'), ring === 'grab', ring); }
  const g = await ev((phone) => { const K = window.__keatland; const f0 = K.actionsFired; if (phone && K.touchUI) K.touchUI.fire(); else K.interact(); K.advance(0.6, 1 / 30); return { held: K.props.holding?.id, fired: K.actionsFired - f0, action: K.action, grip: K.fp._grip, gesture: K.fp.lastGesture, ring: document.querySelector('#touch-ui .t-act span')?.textContent }; }, mode === 'phone');
  ok(P('grabViaPress'), g.held === 'crate-a' && g.fired === 1 && g.action === 'drop' && g.grip > 0.8 && (mode !== 'phone' || g.ring === 'drop'), g);
  if (SHOTS && mode === 'desktop') { await ev(() => { const K = window.__keatland; K.look(K.player.yaw, -0.25); K.advance(0.3, 1 / 30); K.renderOnce(); }); await shot(page, `${SHOTS}/desktop-carry.jpg`); }
  // carry it over to crate-b/c's stack and put it on top: walk (teleport) beside the stack, look at the top, drop
  const st = await ev(() => { const K = window.__keatland, b = K.props.bodies.find((x) => x.id === 'crate-c');
    K.teleport(b.center.x + 1.25, 1, b.center.z, Math.PI / 2, 0); K.look(Math.PI / 2, -0.35); K.advance(0.8, 1 / 30);
    const before = K.props.holding.center.toArray(); K.interact(); K.advance(3, 1 / 30); const a = K.props.bodies.find((x) => x.id === 'crate-a');
    return { before, bottom: a.bottom, ctop: b.top, state: a.state, held: !!K.props.holding, action: K.action }; });
  ok(P('dropStacksOrLands'), !st.held && st.state === 'sleep' && (Math.abs(st.bottom - st.ctop) < 0.02 || st.bottom < st.ctop), st);
  // stand on the slab / a crate: walk onto crate-a's spot from the side; feet end at its top
  const on = await ev(() => { const K = window.__keatland, s = K.props.bodies.find((x) => x.id === 'slab'); const P = K.player;
    K.teleport(s.center.x + 1.6, 1, s.center.z, Math.PI / 2, 0); K.look(Math.PI / 2, 0);
    P.keys.add('KeyW'); for (let i = 0; i < 60 && Math.abs(P.position.x - s.center.x) > 0.1; i++) K.advance(1 / 30, 1 / 30); P.keys.delete('KeyW'); K.advance(0.5, 1 / 30);
    return { feet: P.position.y, top: s.top, dx: P.position.x - s.center.x }; });
  ok(P('standOnSlab'), Math.abs(on.feet - on.top) < 0.03, on);
  // the standing stone: no 'grab'; a press slaps it over
  const a1 = await aimAt('menhir'); ok(P('menhirNoGrab'), a1 !== 'grab', a1);
  const mh = await ev(() => { const K = window.__keatland, m = K.props.bodies.find((x) => x.id === 'menhir'); const h0 = m.ext.y; const kind = K.reactionAt(); K.interact(); K.advance(2.5, 1 / 30); return { kind, h0, h1: m.ext.y, g: K.fp.lastGesture, state: m.state }; });
  ok(P('slapToppleMenhir'), mh.kind === 'prop' && mh.g.style === 'slap' && mh.h1 < mh.h0 * 0.5 && mh.state === 'sleep', mh);
  if (SHOTS) { await ev(() => { const K = window.__keatland, m = K.props.bodies.find((x) => x.id === 'menhir'); const px = 0.62 * 2.8, pz = -0.78 * 2.8, yw = Math.atan2(px, pz); K.teleport(m.center.x + px, 1, m.center.z + pz, yw, 0); K.look(yw, -0.38); K.advance(0.4, 1 / 30); K.renderOnce(); window.__shotInfo = { menhir: m.center.toArray(), aimed: K.action }; }); console.log(JSON.stringify(await ev(() => window.__shotInfo))); await shot(page, `${SHOTS}/${mode}-toppled.jpg`); }
  // hand gestures elsewhere unchanged: a wall slap / poke still go out (no prop in the way)
  const hs = await ev(() => { const K = window.__keatland; K.teleport(0, 1, 25.2, 0, 0); K.advance(0.3, 1 / 30); const r = []; for (const s of ['poke', 'slap']) { K.fp.reach('', s, { contact: 'wall' }); K.advance(0.6, 1 / 30); r.push(K.fp.lastGesture.style); } return { r, held: !!K.props.holding }; });
  ok(P('pokeSlapStill'), hs.r.join() === 'poke,slap' && !hs.held, hs);
  // persistence: what moved stays (session copy), everything is asleep (no idle simulation)
  const ps = await ev(() => { const K = window.__keatland; K.props.save(); const s = JSON.parse(sessionStorage.getItem('keatland.props') || '{}'); return { ids: Object.keys(s), active: K.props.active, n: K.props.bodies.length }; });
  ok(P('sessionSaved'), ps.ids.includes('crate-a') && ps.ids.includes('menhir') && ps.active === 0, ps);
  await page.reload(); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
  const rl = await ev(() => { const K = window.__keatland, m = K.props.bodies.find((x) => x.id === 'menhir'); return { h: m.ext.y }; });
  ok(P('persistsReload'), rl.h < 0.4, rl);
  ok(P('noErrors'), errors.length === 0, errors);
  if (SHOTS && mode === 'phone') { await ev(() => { const K = window.__keatland; K.enter(); K.pause(true); document.querySelector('#enter')?.style.setProperty('display', 'none'); if (K.realm === 'cemetery') K.skipCemetery(); const b = K.props.bodies.find((x) => x.id === 'crate-b'); K.teleport(b.center.x + 1.1, 1, b.center.z + 0.6, Math.atan2(1.1, 0.6), 0); K.look(Math.atan2(1.1, 0.6), -0.3); K.advance(0.4, 1 / 30); K.interact(); K.advance(0.6, 1 / 30); K.renderOnce(); }); await shot(page, `${SHOTS}/phone-carry.jpg`); }
  await ctx.close();
}
await browser.close();
const fails = Object.entries(res).filter(([, r]) => !r.ok);
console.log(JSON.stringify(res, null, 1));
console.log(fails.length ? `FAIL ${fails.length}/${Object.keys(res).length}: ${fails.map(([n]) => n).join(', ')}` : `PASS ${Object.keys(res).length}/${Object.keys(res).length}`);
process.exit(fails.length ? 1 : 0);
