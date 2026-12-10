// Encounters zone: crawl through the hub log into the woods, touch critters (their photos rise in a
// dewdrop), boop Little Bit, touch the placeholder rattlesnake, open the field journal, crawl back.
// Desktop keyboard and iPhone 13 touch controls. No console errors allowed.
//   node tools/test-encounters.mjs [url] [desktop|mobile|both] [--shots]
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(process.env.PW_DIR || '/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const url = process.argv.slice(2).find((a) => /^https?:/.test(a)) || 'http://127.0.0.1:4180/?intro=0';
const mode = ['desktop', 'mobile', 'both'].find((m) => process.argv.includes(m)) || 'both';
const shots = process.argv.includes('--shots');
const measure = shots || process.argv.includes('--perf');
fs.mkdirSync('screenshots', { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM, args: ['--use-gl=angle', '--use-angle=' + (process.env.PW_ANGLE || 'swiftshader'), '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const out = {};

async function run(kind) {
  const T0 = Date.now();
  const mobile = kind === 'mobile';
  const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
  const context = await browser.newContext(mobile ? { ...iphone, deviceScaleFactor: 1 } : { viewport: { width: 960, height: 640 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) errors.push(m.text()); });
  // Seed the pre-inventory format before the first visit.
  await page.addInitScript(() => {
    Object.defineProperty(window, '__keatland', {
      configurable: true,
      set(game) {
        game.pause(true);
        Object.defineProperty(window, '__keatland', { value: game, configurable: true });
      },
    });
    if (!localStorage.getItem('test.field.legacy')) {
      localStorage.setItem('keatland.encounters.found.v1', JSON.stringify(['enc-0309']));
      localStorage.setItem('test.field.legacy', '1');
    }
  });
  await page.goto(url);
  await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 600000, polling: 250 });
  const ev = (f, a) => page.evaluate(f, a);
  const cdp = mobile ? await context.newCDPSession(page) : null;
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const shot = async (name) => { if (!shots) return; await ev(() => window.__keatland.renderOnce()); await page.screenshot({ path: `screenshots/${name}${mobile ? '-mobile' : ''}.png`, timeout: 180000 }); console.error(kind, 'shot', name, ((Date.now() - T0) / 1000).toFixed(0) + 's'); };
  if (mobile) await page.tap('#enter'); else await ev(() => window.__keatland.enter());
  await page.waitForTimeout(200);
  await ev(() => { const K = window.__keatland; K.pause(true); const e = document.querySelector('#enter'); if (e) e.style.display = 'none'; });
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
  if (measure) res.perf.push(await perf('hub'));
  await ev(() => { const K = window.__keatland; const s = K.hubLogStand; const c = K.hubLog.center; K.teleport(s.x, s.y, s.z, Math.atan2(-(c.x - s.x), -(c.z - s.z)), 0); K.advance(0.2); });
  await interact();
  const rideName = await ev(() => window.__keatland.state.transition);
  for (let i = 0; i < 12; i++) await ev(() => window.__keatland.advance(0.75));
  const after = await ev(() => ({ realm: window.__keatland.realm, tr: window.__keatland.state.transition, pos: window.__keatland.state.pos }));
  step('crawl carries you into the woods', rideName === 'encIn' && after.realm === 'encounters' && !after.tr, { rideName, ...after });
  await ev(() => { const K = window.__keatland; K.look(K.state.yaw, 0.02); K.advance(0.3); });
  await shot('enc-arrival');
  if (measure) res.perf.push(await perf('arrival vista'));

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
  if (measure) res.perf.push(await perf('toad grotto / pond'));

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

  // 5. Pick up both items and read the original discovery on the portable journal.
  step('trail fungi start hidden', await ev(() => window.__keatland.specimensHere().every((s) => !s.mesh.visible)));
  const dialog = page.getByRole('dialog');
  const press = async (locator) => { if (mobile) await locator.tap(); else await locator.click(); };
  const close = async () => { await press(dialog.getByRole('button', { name: 'Close' })); await dialog.waitFor({ state: 'hidden' }); };
  const openJournal = async () => {
    if (!mobile) await page.keyboard.press('KeyJ');
    else {
      await press(page.locator('.field-pack'));
      await press(dialog.getByRole('button', { name: 'Observation journal' }));
    }
    await dialog.waitFor({ state: 'visible' });
  };
  for (const [mesh, want, id] of [['backpack', 'take backpack', 'backpack'], ['stumpBook', 'take journal', 'observation-journal']]) {
    const pos = await ev((name) => window.__keatland.enc[name].position.toArray(), mesh);
    const label = await faceAt(pos, 1.32, [pos[0], pos[2] + 2], want);
    await interact(new Function(`return window.__keatland.notes.has(${JSON.stringify(id)})`));
    step(want, label === want && await ev((id) => window.__keatland.notes.has(id), id), label);
    await ev(() => window.__keatland.advance(0.6));
  }
  await openJournal();
  step('portable journal includes the legacy animal record', await dialog.getByRole('heading', { name: 'Texas ratsnake' }).count() === 1);
  await shot('enc-journal');
  await close();
  step('journal reveals the four fungi', await ev(() => {
    const all = window.__keatland.specimensHere().filter((s) => s.entry.id.startsWith('trail-'));
    return all.length === 4 && all.every((s) => s.mesh.visible);
  }));

  // Lower the camera with the normal controls for the blewit and the fan.
  const stance = async (on, prone = false) => {
    if (mobile) {
      const b = await page.locator('.t-crouch').boundingBox();
      await touch('touchStart', [[b.x + b.width / 2, b.y + b.height / 2, 9]]);
      if (prone) {
        await page.waitForTimeout(2060);
        await ev(() => window.__keatland.advance(0.1));
      }
      await touch('touchEnd', []);
    } else if (on) await page.keyboard.down('KeyC');
    else await page.keyboard.up('KeyC');
    await ev(() => window.__keatland.advance(0.65));
  };
  for (let i = 0; i < 4; i++) {
    const id = await ev((i) => {
      const K = window.__keatland, { target, entry } = K.specimensHere()[i];
      const side = i === 3 ? 1.05 : i === 2 ? 1.3 : 0.65;
      K.teleport(target.x, target.y + 0.6, target.z + side, 0);
      K.advance(0.25);
      return entry.id;
    }, i);
    const lower = i !== 2;
    if (lower) await stance(true, mobile && i === 3);
    const view = await ev((i) => {
      const K = window.__keatland, { target } = K.specimensHere()[i];
      const d = target.clone().sub(K.player.camera.position);
      K.look(Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z)));
      K.advance(0.1);
      return { action: K.action, stance: K.player.state };
    }, i);
    step(`look at ${id} in reach`, view.action === 'observe' && (!lower || view.stance === (mobile && i === 3 ? 'crawl' : 'crouch')), view);
    await interact(() => window.__keatland.inventory.open);
    const img = dialog.locator('img');
    const validPhoto = (await img.count()) === 1 && await page.waitForFunction(() => {
      const photo = document.querySelector('.field-dialog img');
      return photo?.complete && photo?.naturalWidth > 0 && photo.src.includes('/photos/fungi/');
    }, null, { timeout: 8000 }).then(() => true).catch(() => false);
    step(`inspect original photograph for ${id}`, validPhoto);
    await press(dialog.getByRole('button', { name: 'Record in journal' }));
    step(`record ${id}`, await ev((id) => window.__keatland.notes.found.has(id), id));
    await close();
    if (lower) {
      await stance(false);
      if (mobile && i === 3) await stance(false);
    }
    await ev(() => window.__keatland.advance(0.55));
  }

  // Walk the extension from the meadow and cross the arch.
  const departure = await ev(() => {
    const K = window.__keatland, P = K.enc.departure.portal;
    const route = [[15, 17], [20, 14], [22, 9], [23.5, 3], [27.5, -1.4], [34, -2], [41, -5], [49, -5]];
    K.encGo(...route[0]);
    for (const [x, z] of route.slice(1)) {
      for (let i = 0; i < 210 && K.realm === 'encounters'; i++) {
        const p = K.player.position, dx = 900 + x - p.x, dz = z - p.z;
        if (Math.hypot(dx, dz) < 0.4 || K.state.transition) break;
        K.look(Math.atan2(-dx, -dz), 0);
        K.player.keys.add('KeyW');
        K.advance(1 / 30);
      }
      K.player.keys.delete('KeyW');
    }
    K.advance(2);
    return { realm: K.realm, pos: K.state.pos, end: P.center.toArray() };
  });
  step('the departure path is walkable and its portal returns to the hub', departure.realm === 'hub', departure);
  await openJournal();
  await press(dialog.getByRole('button', { name: 'Fungi', exact: true }));
  step('four fungi stay in the journal in the hub', await dialog.locator('article').count() === 4);
  await close();
  step('hub specimens become visible', await ev(() => window.__keatland.specimensHere().some((s) => s.mesh.visible)));
  await ev(() => { const K = window.__keatland; K.toadGo('jungle'); K.advance(2); });
  step('jungle specimens become visible', await ev(() => {
    const K = window.__keatland;
    return K.realm === 'jungle' && K.specimensHere().filter((s) => s.entry.id.startsWith('trail-')).length === 2 && K.specimensHere().every((s) => s.mesh.visible);
  }));
  await ev(() => { const K = window.__keatland; K.toadGo('encounters'); K.advance(2); });

  // 6. crawl back out through the log
  await ev(() => { const K = window.__keatland; const a = K.enc.arrival; K.teleport(a.x, a.y, a.z - 0.6, Math.PI, 0); K.advance(0.3); });
  const back = await ev(() => window.__keatland.action);
  await interact(() => !!window.__keatland.state.transition);
  for (let i = 0; i < 12; i++) await ev(() => window.__keatland.advance(0.75));
  const home = await ev(() => ({ realm: window.__keatland.realm, tr: window.__keatland.state.transition }));
  step('crawl back returns to the hub', back === 'crawl back' && home.realm === 'hub' && !home.tr, { back, ...home });
  await page.reload();
  await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 600000, polling: 250 });
  if (mobile) await page.tap('#enter'); else await ev(() => window.__keatland.enter());
  await ev(() => window.__keatland.advance(0.1));
  await openJournal();
  step('animal data survives reload', await dialog.getByRole('heading', { name: 'Texas ratsnake' }).count() === 1);
  await press(dialog.getByRole('button', { name: 'Fungi', exact: true }));
  step('backpack, journal and four records survive reload', await dialog.locator('article').count() === 4);
  await close();
  // The new field guide covers both habitats, and recording a plant opens Plants.
  let fieldCount = 0;
  for (const realm of ['encounters', 'jungle']) {
    const entries = await ev((realm) => {
      const K = window.__keatland;
      K.toadGo(realm);
      K.advance(2);
      return K.specimensHere().filter((s) => s.entry.id.startsWith('field2-'))
        .map(({ entry }) => ({ id: entry.id, label: entry.label, category: entry.category }));
    }, realm);
    fieldCount += entries.length;
    for (const entry of entries) {
      const reachable = await ev((id) => {
        const K = window.__keatland, { target } = K.specimensHere().find((s) => s.entry.id === id);
        for (const stance of [0, 1, 2]) for (const distance of [1.10, 0.78, 0.52, 1.35]) for (let i = 0; i < 12; i++) {
          const a = i * Math.PI / 6;
          const x = target.x + Math.sin(a) * distance, z = target.z + Math.cos(a) * distance;
          const floor = K.collision.groundAt(x, z, target.y + 0.8, 0);
          if (floor === null || Math.abs(floor - target.y) > 1.9) continue;
          const pos = K.collision.resolve(x, z, stance === 2 ? 0.38 : 0.45, floor, 1);
          if (Math.hypot(x - pos.x, z - pos.z) > 0.12) continue;
          K.teleport(x, floor, z, a, 0);
          K.player.ctl.stance = stance;
          K.advance(0.48);
          const d = target.clone().sub(K.camera.position);
          K.look(Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z)));
          K.advance(0.05);
          if (K.action === 'observe') return true;
        }
        return false;
      }, entry.id);
      if (!reachable) { step(`field guide reach ${entry.id}`, false); continue; }
      await interact(() => window.__keatland.inventory.open);
      const rightEntry = await dialog.getByRole('heading', { name: entry.label, exact: true }).count() === 1;
      if (!rightEntry) {
        step(`field guide entry ${entry.id}`, false, await dialog.locator('h3').allTextContents());
        if (await dialog.isVisible()) await close();
        continue;
      }
      const photo = await page.waitForFunction(() => {
        const img = document.querySelector('.field-dialog article img');
        return img?.complete && img.naturalWidth > 0 && img.src.includes('/field-guide-2/');
      }, null, { timeout: 8000 }).then(() => true).catch(() => false);
      await press(dialog.getByRole('button', { name: 'Record in journal' }));
      const tab = entry.category === 'plant' ? 'Plants' : 'Fungi';
      const section = await dialog.getByRole('button', { name: tab, exact: true }).getAttribute('aria-pressed');
      const recorded = await ev((id) => window.__keatland.notes.found.has(id), entry.id);
      step(`field guide photo and ${tab} record ${entry.id}`, photo && section === 'true' && recorded);
      await close();
      await ev(() => window.__keatland.advance(0.45));
    }
  }
  step('19 new discoveries across both habitats', fieldCount === 19, fieldCount);
  res.ringMisses = ringMisses; res.errors = errors; res.ok = res.steps.every((s) => s.ok) && !errors.length;
  await context.close();
  return res;
}
for (const k of mode === 'both' ? ['desktop', 'mobile'] : [mode]) out[k] = await run(k);
console.log(JSON.stringify(out, null, 1));
await browser.close();
process.exit(Object.values(out).every((r) => r.ok) ? 0 : 1);
