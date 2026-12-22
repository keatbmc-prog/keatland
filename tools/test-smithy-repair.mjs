// Run against a production candidate and, optionally, its pre-update build.
// PW_DIR=/path/to/node_modules_parent PLAYWRIGHT=playwright-core CHROMIUM=/usr/bin/chromium node tools/test-smithy-repair.mjs candidate baseline
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(process.env.PW_DIR ? process.env.PW_DIR + '/package.json' : import.meta.url);
const { chromium, devices } = require(process.env.PLAYWRIGHT ?? 'playwright');
const { defaultBrowserType, ...phone } = devices['iPhone 13'];
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const [candidate = 'http://127.0.0.1:4176/', baseline] = process.argv.slice(2);
const key = 'keatland:smithy';
const entry = base => new URL('?intro=0&q=mobile', base).href;

async function quietFrames(context) {
  await context.addInitScript(() => {
    const request = window.requestAnimationFrame;
    window.requestAnimationFrame = fn => fn.name === 'frame' ? 0 : request.call(window, fn);
  });
}

async function ready(page) {
  await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 300_000 });
  await page.evaluate(() => {
    const K = window.__keatland;
    K.pause(); K.enter();
    const S = K.ensureSmithy(), W = K.fun.physics.world;
    const origin = S.site.position;
    window.lab = {
      K, S, W, origin,
      tick(s = 0.4) { K.advance(s, 1 / 30); },
      stand(x, z) {
        K.player.position.set(origin.x + x, origin.y, origin.z + z);
        this.tick(0.08);
      },
      look(x, y, z) {
        x += origin.x; y += origin.y; z += origin.z;
        const p = K.camera.position;
        K.look(Math.atan2(p.x - x, p.z - z), Math.atan2(y - p.y, Math.hypot(p.x - x, p.z - z)));
        this.tick(0.05);
      },
      aim(worldPoint) { this.look(...worldPoint.clone().sub(origin).toArray()); },
      station(id) {
        const row = S.stations.aims.find(a => a.id === id);
        this.look(...row.at.toArray());
        return K.action;
      },
      put(body, x, y, z) {
        body.object.position.copy(origin).add(body.center.clone().set(x, y, z));
        body.object.quaternion.identity(); body.syncFromObject();
        W.settle(body);
      },
      placeMid(x, y, z) {
        const target = origin.clone().add(origin.clone().set(x, y, z));
        const wp = this.stock;
        for (let it = 0; it < 10; it++) {
          this.tick(0.24);
          const delta = target.clone().sub(wp.ringWorld(wp.n >> 1));
          K.player.position.x += delta.x; K.player.position.z += delta.z;
          K.look(K.player.yaw, K.player.pitch + delta.y * 0.8);
        }
        this.tick(0.2);
        return wp.ringWorld(wp.n >> 1).distanceTo(target);
      },
    };
  });
}

async function tap(page, selector, simulatedTime = 0.45) {
  const box = await page.locator(selector).boundingBox();
  assert.ok(box, selector);
  // Send a browser touch at the target, slightly off center.
  await page.touchscreen.tap(box.x + box.width * 0.65, box.y + box.height * 0.52);
  await page.evaluate(s => window.lab.tick(s), simulatedTime);
  await page.waitForFunction(() => performance.now() - window.__keatland.touchUI.lastFire >= 250);
}

async function cycle(page, repaired) {
  await ready(page);
  await page.evaluate(() => {
    const L = window.lab;
    L.K.smithyGo(-1.0, -0.8, 0, -0.5);
    L.tick(0.2);
    L.put(L.S.work.pieces.find(wp => wp.kind === 'spike').body, 1.2, 0.8, -4.25);
    const stock = L.stock = L.S.work.pieces.find(wp => wp.kind === 'bar');
    L.put(stock.body, -0.8, 0.8, -1.85);
    L.aim(L.S.work.tongs.center);
  });
  await tap(page, '.t-act');
  assert.equal(await page.evaluate(() => window.lab.W.holding?.id), 'smithy:tongs');
  if (repaired) {
    assert.equal(await page.locator('.t-throw .t-use').textContent(), 'Grip');
    assert.equal(await page.locator('.t-act .t-set').textContent(), 'Set R');
    // Releasing the tool must never close the jaws on the aimed stock.
    await tap(page, '.t-act');
    assert.deepEqual(await page.evaluate(() => [!!window.lab.W.holding, !!window.lab.S.work.clamp]), [false, false]);
    await page.evaluate(() => window.lab.aim(window.lab.S.work.tongs.center));
    await tap(page, '.t-act');
  }
  await page.evaluate(() => window.lab.aim(window.lab.stock.body.center));
  await tap(page, '.t-throw');
  assert.deepEqual(await page.evaluate(() => {
    const { W, S, stock } = window.lab;
    return [W.holding, W.offhand?.id, S.work.clamp?.wp === stock];
  }), [null, 'smithy:tongs', true]);

  const heat = async () => {
    assert.equal(await page.evaluate(() => {
      const L = window.lab;
      L.stand(-4.5, -2.3); L.look(-3.9, 0.8, -3.55); L.tick(0.6);
      return L.station('crank');
    }), 'crank');
    for (let i = 0; i < 5; i++) await tap(page, '.t-act', 1.15);
    return page.evaluate(() => {
      const { S, stock } = window.lab;
      if (S.work.onSurface !== 'forge') throw Error('The workpiece left the coals');
      return stock.maxTemp;
    });
  };
  const hot = await heat();
  assert.ok(hot > 950, 'First heat ' + hot);
  await page.evaluate(() => {
    const L = window.lab;
    L.stand(-1.0, -0.8);
    L.aim(L.S.work.hammer.center);
  });
  await tap(page, '.t-act');
  assert.equal(await page.evaluate(() => window.lab.W.holding?.id), 'smithy:hammer');
  const strike = await page.evaluate(() => {
    const L = window.lab;
    L.look(-1.55, 0.8, -1.15); L.tick(0.6);
    const { stock, S } = L;
    L.beforeStrike = [...stock.t];
    const p = stock.ringWorld(stock.n >> 1);
    p.y += stock.t[stock.n >> 1] / 2;
    L.aim(p);
    return [S.work.onSurface, S.work.aimStrike().kind];
  });
  assert.deepEqual(strike, ['anvil', 'bar']);
  await tap(page, '.t-turn');
  await page.evaluate(() => {
    const L = window.lab, wp = L.stock, p = wp.ringWorld(wp.n >> 1);
    p.y += wp.w[wp.n >> 1] / 2;
    L.aim(p);
  });
  await tap(page, '.t-throw');
  assert.equal(await page.evaluate(() => window.lab.S.work.strikes.last?.moved), true);
  assert.equal(await page.evaluate(() => window.lab.stock.t.some((v, i) => Math.abs(v - window.lab.beforeStrike[i]) > 0.0001)), true);
  await tap(page, '.t-act');
  assert.equal(await page.evaluate(() => window.lab.W.holding), null);
  assert.ok(await heat() > 950, 'Second heat');

  const quenchAim = await page.evaluate(() => {
    const L = window.lab;
    L.stand(-2.8, -0.03); L.K.look(0, -0.4); L.tick(0.3);
    return L.placeMid(-3.0, 1.04, -1.05);
  });
  assert.ok(quenchAim < 0.17, 'Position over the quench drum ' + quenchAim);
  if (repaired) await page.getByRole('button', { name: 'Open L', exact: true }).tap();
  else await tap(page, '.t-act');
  await page.evaluate(() => window.lab.tick(3.6));
  assert.deepEqual(await page.evaluate(() => [window.lab.stock.hardened, window.lab.stock.maxTemp < 120, window.lab.S.work.hissPeak > 0.2]), [true, true, true]);
  await page.evaluate(() => {
    const L = window.lab;
    L.stand(-3.0, -0.26); L.aim(L.stock.body.center);
  });
  if (repaired) await page.getByRole('button', { name: 'Grip L', exact: true }).tap();
  else await tap(page, '.t-throw');
  assert.equal(await page.evaluate(() => window.lab.S.work.clamp?.wp === window.lab.stock), true);

  // Walk the clamped piece to the belt, turn it on with the free hand,
  // then bring the piece into contact with the platen.
  assert.equal(await page.evaluate(() => {
    const L = window.lab;
    L.stand(3.4, -3.0);
    return L.station('switch');
  }), 'switch');
  await tap(page, '.t-act');
  assert.equal(await page.evaluate(() => window.lab.S.stations.grinderOn), true);
  const ground = await page.evaluate(() => {
    const L = window.lab;
    L.stand(2.95, -2.4); L.K.look(0, -0.1); L.tick(0.4);
    const at = L.placeMid(2.95, 1.17, -3.635);
    L.tick(2.2);
    return [at, L.S.work.grindT, L.stock.ground];
  });
  assert.ok(ground[0] < 0.12 && ground[1] > 0.5 && ground[2] > 0, JSON.stringify(ground));

  if (repaired) {
    const open = page.getByRole('button', { name: 'Open L', exact: true });
    await open.tap();
    assert.deepEqual(await page.evaluate(() => [window.lab.W.offhand?.id, window.lab.S.work.clamp]), ['smithy:tongs', null]);
    await page.getByRole('button', { name: 'Hands', exact: true }).tap();
    await page.getByRole('button', { name: 'Set L', exact: true }).tap();
    assert.equal(await page.evaluate(() => window.lab.W.offhand), null);
  } else await tap(page, '.t-act');

  return page.evaluate((key) => {
    const L = window.lab;
    L.K.notes.acquire('backpack');
    L.K.notes.acquire('observation-journal');
    L.K.notes.record('porch-fern');
    L.K.notes.record('cinderpeed', { id: 'test-grown-form', appearance: 'Dark', size: 'Large', habitat: 'Forge', behavior: 'Moves', note: 'Baseline sighting' });
    L.S.saveNow();
    return { data: Object.fromEntries(Object.entries(localStorage)), id: L.stock.id, score: JSON.parse(localStorage.getItem(key)).resident.score };
  }, key);
}

async function layout(page) {
  await page.evaluate(() => {
    const L = window.lab, { W, K } = L;
    W.release(0); W.releaseOff(0);
    K.hubNow(); K.teleport(0, 0, 22);
    W.grab(W.bodies.find(b => b.id === 'construction:board-0'), 'left');
    W.grab(W.bodies.find(b => b.id === 'construction:board-1'), 'right');
    L.tick(0.1);
  });
  for (const [width, height] of [[320, 548], [390, 664], [430, 750], [568, 286], [667, 320], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(140);
    await page.evaluate(() => window.lab.tick(0.1));
    for (const mode of ['brief', 'actions', 'alignment']) {
      if (mode === 'actions') await page.getByRole('button', { name: 'Hands', exact: true }).tap();
      if (mode === 'alignment') await page.getByRole('button', { name: 'Align L', exact: true }).tap();
      const result = await page.evaluate(() => {
        const { K } = window.lab;
        const controls = [...document.querySelectorAll('#hand-controls button, #touch-ui .t-btn, .field-pack, #diag-btn, .t-stick')]
          .filter(e => e.getClientRects().length && getComputedStyle(e).visibility === 'visible');
        const rects = controls.map(e => ({ e, r: e.getBoundingClientRect(), label: e.textContent.trim() || e.className }));
        const overlaps = [];
        for (const [i, a] of rects.entries()) {
          for (const b of rects.slice(i + 1)) {
            if (a.r.left < b.r.right && b.r.left < a.r.right && a.r.top < b.r.bottom && b.r.top < a.r.bottom) {
              overlaps.push([a.label, b.label]);
            }
          }
        }
        const stolen = rects.filter(({ e, r }) => e.matches('#hand-controls button') && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) !== e)
          .map(o => o.label);
        const small = rects.filter(({ e, r }) => e.matches('#hand-controls button, #touch-ui .t-btn') &&
          (r.width < 44 || r.height < 44 || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight)).map(o => o.label);
        const hit = rects.filter(({ e, r }) => e.matches('#touch-ui .t-btn') &&
          K.touchUI.btn[K.touchUI.hitBtn({ clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })] !== e).map(o => o.label);
        return { overlaps, stolen, small, hit };
      });
      assert.deepEqual(result, { overlaps: [], stolen: [], small: [], hit: [] }, JSON.stringify({ width, height, mode, result }));
    }
    await page.getByRole('button', { name: 'Done', exact: true }).tap();
  }
  console.log('Touch targets passed at six compact portrait and landscape viewports in all three control states.');
}

async function persistence(page, fixture) {
  const orig = JSON.parse(fixture.data[key]);
  // Supply a populated late encounter in the original v2 shape. The baseline
  // game itself produced the workpiece shapes and the unrelated save keys.
  orig.resident = { score: 275, seen: 1, event: 9.25, visit: 15, crumbs: [[-1.4, 0.02, -1.2]] };
  fixture.data[key] = JSON.stringify(orig);
  await page.goto(entry(candidate));
  await page.evaluate(data => { for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v); }, fixture.data);
  await page.reload();
  await ready(page);
  const restored = await page.evaluate(({ key, id }) => {
    const L = window.lab;
    L.K.smithyGo(-1, -0.8); L.tick(0.05);
    const wp = L.S.work.pieces.find(p => p.id === id);
    const saved = L.S.saveNow();
    return {
      saved, resident: JSON.parse(localStorage.getItem(key)).resident, hardened: wp?.hardened, ground: wp?.ground,
      inventory: L.K.notes.has('backpack'), observation: L.K.notes.hasObservation('porch-fern'),
      species: L.K.notes.hasObservation('cinderpeed', 'test-grown-form'),
    };
  }, { key, id: fixture.id });
  assert.equal(restored.saved, true);
  assert.equal(restored.resident.score, 275);
  assert.equal(restored.resident.seen, 1);
  assert.ok(restored.resident.event >= 9.25);
  assert.deepEqual(restored.resident.crumbs, orig.resident.crumbs);
  assert.equal(restored.hardened, true);
  assert.ok(restored.ground > 0);
  assert.ok(restored.inventory && restored.observation && restored.species);
  const permanent = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  await page.goto(new URL('?realm=smithy&q=mobile', candidate).href);
  await ready(page);
  const isolated = await page.evaluate(key => {
    const before = localStorage.getItem(key), success = window.lab.S.saveNow();
    return { success, unchanged: localStorage.getItem(key) === before, resident: JSON.parse(before).resident };
  }, key);
  assert.deepEqual(isolated, { success: true, unchanged: true, resident: permanent.resident });
  await page.goto(entry(candidate));
  await ready(page);
  await page.evaluate(key => { const record = JSON.parse(localStorage.getItem(key)); record.resident.score += 10; localStorage.setItem(key, JSON.stringify(record)); }, key);
  assert.deepEqual(await page.evaluate(key => [window.lab.S.saveNow(), JSON.parse(localStorage.getItem(key)).resident.score], key), [false, 285]);
  console.log('Populated prior save, workpiece, inventory, journal, ongoing encounter, temporary playtest and stale-tab protection passed.');
}

try {
  let fixture;
  if (baseline) {
    const old = await browser.newContext(phone);
    await quietFrames(old);
    const page = await old.newPage();
    await page.goto(entry(baseline));
    fixture = await cycle(page, false);
    assert.ok(fixture.score > 0);
    console.log('Baseline completed one real-input forge cycle.');
    await old.close();
  }
  const current = await browser.newContext(phone);
  await quietFrames(current);
  const page = await current.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(entry(candidate));
  const own = await cycle(page, true);
  assert.ok(own.score > 0);
  console.log('Repair completed pickup, distinct release, tong grip/roll, first heat, shape change, reheat, quench and grind on the same stock.');
  await layout(page);
  await persistence(page, fixture ?? own);
  assert.deepEqual(errors, []);
  await current.close();
} finally {
  await browser.close();
}
