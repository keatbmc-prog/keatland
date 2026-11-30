// Encounters zone: crawl through the hub log into the woods, touch critters (their photos rise in a
// dewdrop), boop Little Bit, touch the placeholder rattlesnake, open the field journal, crawl back.
// Desktop (E key / J key) and iPhone 13 (the touch ring / a double-tap). No console errors allowed.
//   node tools/test-encounters.mjs [url] [desktop|mobile|both] [--shots]
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(process.env.PW_DIR || '/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const url = process.argv.slice(2).find((a) => /^https?:/.test(a)) || 'http://localhost:4180/';
const mode = ['desktop', 'mobile', 'both'].find((m) => process.argv.includes(m)) || 'both';
const shots = process.argv.includes('--shots');
fs.mkdirSync('screenshots', { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const out = {};

async function run(kind) {
  const T0 = Date.now();
  const mobile = kind === 'mobile';
  const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
  const context = await browser.newContext(mobile ? iphone : { viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 600000 });
  const ev = (f, a) => page.evaluate(f, a);
  const cdp = mobile ? await context.newCDPSession(page) : null;
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const shot = async (name) => { if (!shots) return; await ev(() => window.__keatland.renderOnce()); await page.screenshot({ path: `screenshots/${name}${mobile ? '-mobile' : ''}.png`, timeout: 180000 }); console.error(kind, 'shot', name, ((Date.now() - T0) / 1000).toFixed(0) + 's'); };
  if (mobile) await page.tap('#enter'); else await ev(() => window.__keatland.enter());
  await page.waitForTimeout(200);
  await ev(() => { const K = window.__keatland; K.pause(true); K.enc.resetFound(); const e = document.querySelector('#enter'); if (e) e.style.display = 'none'; });
  const res = { steps: [] }; const step = (name, ok, info) => { res.steps.push({ name, ok: !!ok, ...(info !== undefined ? { info } : {}) }); console.error(kind, ok ? 'ok  ' : 'FAIL', name, JSON.stringify(info ?? '')); };
  // touch whatever the action is: E on desktop, the touch ring on the phone
  let ringMisses = 0;
  const interact = async (done = null) => {
    for (let tries = 0; tries < 3; tries++) { await interact1(); if (!done || await ev(done)) return; ringMisses++; console.error(kind, 'retry tap', await ev(() => window.__keatland.action)); await ev(() => window.__keatland.advance(0.5)); }
  };
  const interact1 = async () => {
    if (!mobile) { await page.keyboard.press('KeyE'); }
    else {
      await page.waitForTimeout(300); // the ring fires once per 250 ms (one action per tap)
      await ev(() => window.__keatland.advance(0.1));
      const r = await ev(() => { const a = document.querySelector('#touch-ui .t-act'); const b = a.getBoundingClientRect(); return { on: a.classList.contains('on'), x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
      await touch('touchStart', [[r.x + 10, r.y + 8, 7]]); await page.waitForTimeout(60); await touch('touchEnd', []);
    }
    await ev(() => window.__keatland.advance(0.1));
  };
  // stand d metres from a world point, looking at it; walk round it until the hand can reach it
  const faceAt = (p, d = 1.4, from = null, want = null) => ev(([p, d, from, want]) => {
    const K = window.__keatland; const f = from || [K.state.pos[0], K.state.pos[2]];
    const a0 = Math.atan2(f[1] - p[2], f[0] - p[0]); let label = '';
    for (const dd of [d, d * 0.75, d * 1.3]) for (let k = 0; k < 8; k++) {
      const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 4;
      const x = p[0] + Math.cos(a) * dd, z = p[2] + Math.sin(a) * dd, dx = p[0] - x, dz = p[2] - z;
      const yaw = Math.atan2(-dx, -dz); K.teleport(x, p[1] + 1.5, z, yaw, 0); K.advance(0.05);
      const s = K.state, eye = s.pos[1] + 1.6, hd = Math.hypot(p[0] - s.pos[0], p[2] - s.pos[2]);
      K.look(Math.atan2(-(p[0] - s.pos[0]), -(p[2] - s.pos[2])), Math.atan2(p[1] - eye, hd) * 0.9); K.advance(0.6);
      label = K.action; if (label && label !== 'crawl back' && label !== 'journal' && (!want || label === want)) return label;
    }
    return label;
  }, [p, d, from, want]);
  const perf = async (label) => ev((label) => {
    const K = window.__keatland; K.renderOnce(); const i = K.info();
    const t0 = performance.now(); for (let k = 0; k < 5; k++) K.renderOnce(); const ms = (performance.now() - t0) / 5;
    return { label, calls: i.calls, tris: i.triangles, renderMs: +ms.toFixed(1) };
  }, label);
  res.perf = [];

  // 1. the log in the hub
  // a three-quarter view of the log first, then step up to its mouth
  await ev(() => { const K = window.__keatland; K.setRealm('hub'); const c = K.hubLog.center, f = K.hubLog.front; const side = { x: -f.z, z: f.x }; const x = c.x + f.x * 4.2 + side.x * 4.2, z = c.z + f.z * 4.2 + side.z * 4.2; const m = { x: c.x - f.x * 2.6, z: c.z - f.z * 2.6 }; K.teleport(x, c.y + 1, z, Math.atan2(-(m.x - x), -(m.z - z)), -0.12); K.advance(0.4); });
  await shot('enc-portal');
  const a0 = await ev(() => { const K = window.__keatland; const s = K.hubLogStand, c = K.hubLog.center; const yaw = Math.atan2(-(c.x - s.x), -(c.z - s.z)); K.teleport(s.x, s.y, s.z, yaw, -0.05); K.advance(0.6); return K.action; });
  step('hub log offers "crawl in"', a0 === 'crawl in', a0);
  res.perf.push(await perf('hub'));
  await ev(() => { const K = window.__keatland; const s = K.hubLogStand; const c = K.hubLog.center; K.teleport(s.x, s.y, s.z, Math.atan2(-(c.x - s.x), -(c.z - s.z)), 0); K.advance(0.2); });
  await interact();
  const rideName = await ev(() => window.__keatland.state.transition);
  for (let i = 0; i < 12; i++) await ev(() => window.__keatland.advance(0.75));
  const after = await ev(() => ({ realm: window.__keatland.realm, tr: window.__keatland.state.transition, pos: window.__keatland.state.pos }));
  step('crawl carries you into the woods', rideName === 'encIn' && after.realm === 'encounters' && !after.tr, { rideName, ...after });
  await ev(() => { const K = window.__keatland; K.look(K.state.yaw, 0.02); K.advance(0.3); });
  await shot('enc-arrival');
  res.perf.push(await perf('arrival vista'));

  // 2. critter reveals (a lizard on the ledges, the toad king, a frog, a spider in a web, the rattlesnake placeholder)
  const ids = ['enc-0591', 'enc-3566', 'enc-6209', 'enc-9908', 'rattlesnake'];
  for (const id of ids) {
    const p = await ev((id) => { const c = window.__keatland.enc.critter(id); return c.mesh.position.toArray(); }, id);
    const d = { 'enc-3566': 2.4, 'enc-9908': 1.5, rattlesnake: 1.9 }[id] ?? 1.3;
    const label = await faceAt(p, d);
    await interact(new Function(`return window.__keatland.enc.reveal.entry?.id === ${JSON.stringify(id)}`));
    await ev(() => window.__keatland.advance(0.2));
    await page.waitForFunction((id) => { const r = window.__keatland.enc.reveal; return r.entry?.id === id && (r.photos.length > 0 || r.entry.placeholder); }, id, { timeout: 30000 }).catch(() => {});
    await ev(() => window.__keatland.advance(1.4));
    const r = await ev((id) => { const E = window.__keatland.enc; return { entry: E.reveal.entry?.id, photos: E.reveal.photos.length, placeholder: !!E.reveal.entry?.placeholder, found: E.found.has(id), visible: E.reveal.g.visible }; }, id);
    step(`reveal ${id}`, r.entry === id && r.found && r.visible && (r.photos > 0 || (id === 'rattlesnake' && r.placeholder && r.photos === 0)), { label, ...r });
    if (id === 'enc-0591') await shot('enc-reveal');
    if (id === 'enc-3566') { await shot('enc-toad-reveal'); }
    if (id === 'rattlesnake') { const alarm = await ev(() => window.__keatland.enc.critter('rattlesnake').alarm); step('rattle buzzes up close', alarm > 0.3, +alarm.toFixed(2)); await shot('enc-rattlesnake'); }
    await ev(() => { const K = window.__keatland; K.enc.reveal.hide(); K.advance(1); });
  }
  // the toad spot, as a vista (grotto + king)
  await ev(() => { const K = window.__keatland; K.encGo(0.2, -15.5, Math.atan2(-(5.6 - 0.2), -(-10.8 + 15.5)), -0.2); K.advance(0.5); });
  await shot('enc-toads');
  res.perf.push(await perf('toad grotto / pond'));

  // 3. Little Bit: trots off when you come close...
  const flee = await ev(() => { const K = window.__keatland, L = K.enc.littleBit; L.mode = 'trot'; L.sitT = 99; const p = L.mesh.position; K.teleport(p.x + 1.5, p.y + 1, p.z, Math.atan2(1.5, 0), 0); const d0 = Math.hypot(K.state.pos[0] - p.x, K.state.pos[2] - p.z); K.advance(1.0); const q = L.mesh.position; return { d0, d1: Math.hypot(K.state.pos[0] - q.x, K.state.pos[2] - q.z), action: K.action }; });
  step('Little Bit trots off out of reach', flee.d1 > flee.d0 + 1 && flee.action !== 'boop', flee);
  // ...but sometimes sits, and then you can boop him
  await ev(() => { const K = window.__keatland; K.enc.littleBitSit(); K.advance(0.5); });
  const lbp = await ev(() => window.__keatland.enc.littleBit.mesh.position.toArray());
  const lbLabel = await faceAt(lbp, 1.2, null, 'boop');
  await shot('enc-littlebit');
  await interact(() => window.__keatland.enc.reveal.entry?.id === 'enc-6868');
  await page.waitForFunction(() => { const r = window.__keatland.enc.reveal; return r.entry?.id === 'enc-6868' && r.photos.length > 0; }, null, { timeout: 30000 }).catch(() => {});
  await ev(() => window.__keatland.advance(1.4));
  const lbr = await ev(() => { const E = window.__keatland.enc; return { entry: E.reveal.entry?.id, found: E.found.has('enc-6868'), photos: E.reveal.photos.length }; });
  step('boop Little Bit reveals his photo', lbLabel === 'boop' && lbr.entry === 'enc-6868' && lbr.found && lbr.photos > 0, { lbLabel, ...lbr });
  await shot('enc-littlebit-reveal');
  await ev(() => { const K = window.__keatland; K.enc.reveal.hide(); K.advance(1); });

  // 4. Keaten among the junipers
  const kRes = await ev(() => { const K = window.__keatland; K.encGo(0, 20, 0, 0); K.advance(0.2); K.enc.keatenPeek(); for (let i = 0; i < 20 && !(K.enc.keaten.mesh.visible && K.enc.keaten.out > 0.8); i++) K.advance(0.25); const kn = K.enc.keaten; return { visible: kn.mesh.visible, out: kn.out, p: kn.mesh.position.toArray() }; });
  if (kRes.visible) { await faceAt([kRes.p[0], kRes.p[1] + 1.2, kRes.p[2]], 1.8); await interact(() => window.__keatland.enc.found.has('enc-1274')); await ev(() => window.__keatland.advance(1.2)); }
  const kFound = await ev(() => window.__keatland.enc.found.has('enc-1274'));
  step('Keaten peeks out and can be found', kRes.visible && kFound, kRes);
  await ev(() => { const K = window.__keatland; K.enc.reveal.hide(); K.advance(1); });

  // 5. the field journal: on the stump, and by key / double-tap
  const st = await ev(() => { const K = window.__keatland; const s = K.enc.biome.stumpTop; return [s.x + 900, s.y - 300, s.z]; });
  const jl = await faceAt(st, 1.3);
  step('stump offers the journal', jl === 'journal', jl);
  if (!mobile) await page.keyboard.press('KeyJ');
  else { const c = [195, 300]; for (let i = 0; i < 2; i++) { await touch('touchStart', [[c[0], c[1], 3]]); await page.waitForTimeout(40); await touch('touchEnd', []); await page.waitForTimeout(90); } }
  await ev(() => window.__keatland.advance(0.8));
  const jo = await ev(() => { const E = window.__keatland.enc; return { open: E.journal.open, found: E.found.size, total: E.journal.entries.length }; });
  step(mobile ? 'double-tap opens the journal' : 'J opens the journal', jo.open && jo.found >= 6, jo);
  await shot('enc-journal');
  await interact();
  await ev(() => window.__keatland.advance(0.6));
  step('touch closes the journal', !(await ev(() => window.__keatland.enc.journal.open)));

  // 6. crawl back out through the log
  await ev(() => { const K = window.__keatland; const a = K.enc.arrival; K.teleport(a.x, a.y, a.z - 0.6, Math.PI, 0); K.advance(0.3); });
  const back = await ev(() => window.__keatland.action);
  await interact(() => !!window.__keatland.state.transition);
  for (let i = 0; i < 12; i++) await ev(() => window.__keatland.advance(0.75));
  const home = await ev(() => ({ realm: window.__keatland.realm, tr: window.__keatland.state.transition }));
  step('crawl back returns to the hub', back === 'crawl back' && home.realm === 'hub' && !home.tr, { back, ...home });
  res.ringMisses = ringMisses; res.errors = errors; res.ok = res.steps.every((s) => s.ok) && !errors.length;
  await context.close();
  return res;
}
for (const k of mode === 'both' ? ['desktop', 'mobile'] : [mode]) out[k] = await run(k);
console.log(JSON.stringify(out, null, 1));
await browser.close();
process.exit(Object.values(out).every((r) => r.ok) ? 0 : 1);
