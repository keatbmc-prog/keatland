// The hard forward slap and its cosmetic reactions: node tools/test-slap.mjs [url]   (against a preview, e.g. port 4187)
//  - the slap lands on a fast impact beat (about 170 ms after the press) and is over inside 0.4 s; the camera gets a tiny kick
//  - a slap at Moss's face: a grunt, a hard blink / grimace / head snap, then back to normal; no action, no state change
//  - a slap at a hooded congregant is one slow, tender rest on the hood instead; the ceremony cycle is untouched
//  - aimed elsewhere, nothing reacts
import { createRequire } from 'module';
const require = createRequire('/workspace/keatland/tests/');
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:4187/';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(URL); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
const ev = (f, a) => page.evaluate(f, a);
await ev(() => { const K = window.__keatland; K.enter(); K.pause(true); const e = document.querySelector('#enter'); if (e) e.style.display = 'none'; });
const res = {}; const ok = (n, c, d) => { res[n] = { ok: !!c, ...(d !== undefined ? { d } : {}) }; };

// ---- timing: press -> impact, total length, camera kick
await ev(() => { const K = window.__keatland; const c = K.cubeStand; K.teleport(c.x, c.y, c.z, 0, 0); K.advance(1, 1 / 30); window.__imp = []; K.fp.onImpact = (s, c2) => window.__imp.push([s, c2, window.__tt]); });
const tm = await ev(() => { const K = window.__keatland, dt = 1 / 240; window.__tt = 0; K.fp.reach('', 'slap', { contact: 'wall' }); let nudge = 0, end = 0;
  for (let i = 0; i < 240; i++) { window.__tt += dt; K.advance(dt, dt); nudge = Math.max(nudge, K.fp.nudge); if (K.fp.reachT < 0) { end = window.__tt; break; } }
  return { imp: window.__imp, end, nudge }; });
ok('impactOnce', tm.imp.length === 1 && tm.imp[0][0] === 'slap', tm.imp);
ok('impactAt170ms', tm.imp[0] && tm.imp[0][2] > 0.15 && tm.imp[0][2] < 0.19, tm.imp[0]?.[2]);
ok('overInside0.4s', tm.end > 0.3 && tm.end < 0.4, tm.end);
ok('cameraKick', tm.nudge > 0.9, tm.nudge);
const poke = await ev(() => { const K = window.__keatland, dt = 1 / 240; K.advance(0.5, 1 / 30); window.__tt = 0; window.__imp = []; K.fp.reach('', 'poke', { contact: 'wall' }); for (let i = 0; i < 240 && K.fp.reachT >= 0; i++) { window.__tt += dt; K.advance(dt, dt); } return { imp: window.__imp[0], end: window.__tt }; });
ok('pokeUnchanged', poke.imp?.[0] === 'poke' && Math.abs(poke.imp[2] - 0.42 * 0.32) < 0.02 && Math.abs(poke.end - 0.32) < 0.02, poke);

// ---- the hooded congregation: a slap is one gentle pat
const aimGnome = () => ev(() => { const K = window.__keatland, c = K.flock.creatures[1], V = K.camera.position.constructor; c.target = null;
  const head = c.headPos(new V()), base = new V(c.pos.x + Math.sin(c.root.rotation.y) * 1.2, c.pos.y, c.pos.z + Math.cos(c.root.rotation.y) * 1.2);
  const dx = head.x - base.x, dz = head.z - base.z, yaw = Math.atan2(-dx, -dz);
  K.teleport(base.x, base.y, base.z, yaw, 0);
  const eye = K.player.position.y + K.player.eye; K.look(yaw, Math.atan2(head.y - eye, Math.hypot(dx, dz))); });
await ev(() => { const K = window.__keatland; K.setRealm('hub'); K.advance(0.5, 1 / 30); });
await aimGnome(); await ev(() => window.__keatland.advance(0.15, 1 / 30)); await aimGnome();
const gn = await ev(() => { const K = window.__keatland, c = K.flock.creatures[1];
  const before = { phase: K.flock.phase, mode: c.mode, fired: K.actionsFired, action: K.action };
  window.__imp = []; K.fp.onImpact = (s) => window.__imp.push(s);
  const kind = K.reactionAt(); const V = K.camera.position.constructor; K.fp.reach('', 'slap', { contact: 'obstacle', target: { pat: true, onSlap: () => c.pat(), at: (out) => { const o = out || new V(); c.headPos(o); o.y += 0.16 * c.spec.h; return o; } } }); // what onInteract does with a reaction target
  let peak = 0, minSy = 9, hitT = -1, endT = 0, reachEnd = 0; const dt = 1 / 60;
  for (let i = 0; i < 200; i++) { K.advance(dt, dt); endT += dt; peak = Math.max(peak, c.patT >= 0 ? 1 : 0); minSy = Math.min(minSy, c.body.scale.y); if (hitT < 0 && window.__imp.length) hitT = endT; if (!reachEnd && K.fp.reachT < 0) reachEnd = endT; }
  return { kind, before, after: { phase: K.flock.phase, mode: c.mode, fired: K.actionsFired }, imp: window.__imp, peak, minSy, patT: c.patT, sy: c.body.scale.y, g: K.fp.lastGesture, hitT, endT, reachEnd }; });
ok('gnomeAimed', gn.kind === 'gnome', gn.kind);
ok('gnomePatNotSlap', gn.imp.length === 1 && gn.imp[0] === 'pat' && gn.g.style === 'slap' && gn.g.pat === true, [gn.imp, gn.g]);
ok('gnomePatTiming', gn.hitT > 0.45 && gn.hitT < 0.58, gn.hitT); // ~0.50 s: when the palm settles on the hood
ok('gnomePatLength', gn.reachEnd > 1.9 && gn.reachEnd < 2.15, gn.reachEnd); // approach 0.50 + rest 1.05 + recover 0.45
ok('gnomeSquashes', gn.peak === 1 && gn.minSy < 0.997 && gn.minSy > 0.975 && gn.patT === -1 && Math.abs(gn.sy - 1) < 0.025, [gn.minSy, gn.patT, gn.sy]); // a barely-there settle (~0.99), then it recovers
ok('ceremonyUntouched', gn.before.phase === gn.after.phase && gn.before.fired === gn.after.fired, [gn.before, gn.after]); // phase is the ceremony cycle; a creature may idle/tend on its own during the longer pat
// through the real press path
await aimGnome();
const gn2 = await ev(() => { const K = window.__keatland, c = K.flock.creatures[1]; window.__imp = []; const f0 = K.actionsFired; const kind = K.reactionAt(); K.interact(); const g = K.fp.lastGesture; K.advance(0.7, 1 / 60);
  return { g, fired: K.actionsFired - f0, imp: window.__imp, kind, patT: c.patT }; });
ok('gnomeViaInteract', gn2.fired === 0 && gn2.kind === 'gnome' && gn2.g.pat === true && gn2.imp[0] === 'pat', gn2);

// ---- Moss outside the curb: a slap at his face
const ms = await ev(() => { const K = window.__keatland; K.storyGo(0, 0, 0, 0); K.advance(1.5, 1 / 30); const m = K.story.exterior.moss; const V = K.camera.position.constructor;
  const aim = () => { const head = m.head.getWorldPosition(new V()); const fwd = m.group.getWorldDirection(new V()); fwd.y = 0; fwd.normalize(); const base = head.clone().addScaledVector(fwd, 1.2); base.y = m.group.getWorldPosition(new V()).y;
    const dx = head.x - base.x, dz = head.z - base.z; K.teleport(base.x, base.y, base.z, Math.atan2(-dx, -dz), 0); const eye = K.player.position.y + K.player.eye; K.look(Math.atan2(-dx, -dz), Math.atan2(head.y - eye, Math.hypot(dx, dz))); };
  aim(); K.advance(0.5, 1 / 30); aim();
  const kind = K.reactionAt(); let grunts = 0; const ctxA = K.audio ?? null; m.onFlinch = (g0 => () => { grunts++; g0?.(); })(m.onFlinch);
  const browY0 = m.brows[0].position.y, f0 = K.actionsFired; window.__imp = []; K.fp.onImpact = (s) => window.__imp.push(s);
  K.fp.reach('', 'slap', { contact: 'obstacle', target: { onSlap: () => m.flinch(1) } });
  let maxSnap = 0, minBrow = 9, blink = 0, seenT = false; for (let i = 0; i < 150; i++) { aim(); K.advance(1 / 60, 1 / 60); if (m.flinchT >= 0) seenT = true; minBrow = Math.min(minBrow, m.brows[0].position.y); blink = Math.max(blink, m.eyes[0].blink); maxSnap = Math.max(maxSnap, Math.abs(m.head.rotation.y)); }
  K.advance(0.8, 1 / 30); aim(); K.advance(0.3, 1 / 30);
  return { kind, grunts, browY0, minBrow, blink, seenT, flinchT: m.flinchT, browEnd: m.brows[0].position.y, fired: K.actionsFired - f0, imp: window.__imp, g: K.fp.lastGesture, mouthX: m.mouthInner.scale.x }; });
ok('mossAimed', ms.kind === 'moss', ms.kind);
ok('mossGruntOnce', ms.grunts === 1, ms.grunts);
ok('mossGrimaceBlink', ms.seenT && ms.minBrow < ms.browY0 - 0.01 && ms.blink > 0.1, [ms.browY0, ms.minBrow, ms.blink]);
ok('mossRecovers', ms.flinchT === -1 && Math.abs(ms.browEnd - ms.browY0) < 0.003 && ms.mouthX < 1.3, [ms.flinchT, ms.browEnd, ms.mouthX]);
ok('mossNoAction', ms.fired === 0 && ms.g.style === 'slap' && ms.imp[0] === 'slap', ms.g);
// aimed away: nothing reacts
const away = await ev(() => { const K = window.__keatland; K.look(K.state.yaw + 2.4, 0); return K.reactionAt(); });
ok('awayNoReaction', away === null, away);

ok('noPageErrors', errors.length === 0, errors);
console.log(JSON.stringify(res, null, 1));
await browser.close();
const bad = Object.entries(res).filter(([, v]) => !v.ok); if (bad.length) { console.log('FAILED:', bad.map(([k]) => k).join(', ')); process.exit(1); } else console.log('all ok');
