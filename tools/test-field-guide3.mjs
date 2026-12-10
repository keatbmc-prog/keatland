// Run against a Vite preview with PW_DIR pointing to a directory with Playwright installed.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { STARTUP_QUOTES } from '../src/data/startupQuotes.js';

const require = createRequire(process.env.PW_DIR || '/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const url = process.argv.find((arg) => arg.startsWith('http')) || 'http://127.0.0.1:4180/?q=mobile';
const mobile = process.argv.includes('mobile');
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM,
  args: ['--use-gl=angle', '--use-angle=' + (process.env.PW_ANGLE || 'swiftshader'), '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

try {
  const context = await browser.newContext(mobile ? { ...iphone, deviceScaleFactor: 1 } : { viewport: { width: 960, height: 640 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.location().url.endsWith('/favicon.ico')) errors.push(message.text());
  });
  await page.addInitScript(() => {
    Object.defineProperty(window, '__keatland', {
      configurable: true,
      set(game) {
        game.pause(true);
        Object.defineProperty(window, '__keatland', { value: game, configurable: true });
      },
    });
    const start = window.setInterval, stop = window.clearInterval;
    window.setInterval = (fn, delay, ...args) => {
      if (delay !== 7300) return start(fn, delay, ...args);
      const handle = start(() => {}, 2 ** 30);
      window.quoteTimer = { handle, tick: fn };
      return handle;
    };
    window.clearInterval = (id) => {
      if (id === window.quoteTimer?.handle) window.quoteTimer.stopped = true;
      stop(id);
    };
    localStorage.setItem('keatland.encounters.found.v1', JSON.stringify(['trail-bolete', 'trail-pleurotus', 'enc-0309']));
  });

  // A pending real startup dependency supplies time to test the rotation without slowing the app.
  let releaseManifest;
  const pending = new Promise((resolve) => { releaseManifest = resolve; });
  await page.route('**/gallery/manifest.json', async (route) => {
    await pending;
    await route.continue();
  });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  const quote = page.locator('#startup-quote');
  await quote.waitFor({ state: 'visible' });
  const rotation = await page.evaluate((length) => {
    const node = document.querySelector('#startup-quote');
    const excerpts = [node.textContent];
    for (let i = 0; i < length; i++) {
      window.quoteTimer.tick();
      excerpts.push(node.textContent);
    }
    return excerpts;
  }, STARTUP_QUOTES.length);
  assert.deepEqual(new Set(rotation.slice(0, -1)), new Set(STARTUP_QUOTES));
  assert.notEqual(rotation.at(-2), rotation.at(-1));
  releaseManifest();
  await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 300000, polling: 250 });
  assert(await page.evaluate(() => window.quoteTimer.stopped));
  assert.equal(await quote.textContent(), '');
  const intro = await page.evaluate(() => {
    const K = window.__keatland;
    return { realm: K.realm, count: K.specimensHere().length };
  });
  assert.deepEqual(intro, { realm: 'cemetery', count: 0 });
  console.log('authored quote rotation stops at readiness; cemetery is still the arrival');

  await page.evaluate(() => { const K = window.__keatland; K.enter(); K.skipCemetery(); K.advance(0.25); });
  const getBatch = (realm) => page.evaluate((realm) => {
    const K = window.__keatland;
    if (realm === 'works') K.worksGo(23, -28.6);
    else if (realm === 'gallery') { K.portal(); K.advance(12); }
    else if (realm !== K.realm) { K.toadGo(realm); K.advance(2); }
    K.advance(0.3);
    return {
      realm: K.realm,
      specs: K.specimensHere().map(({ mesh, entry, target }) => ({ id: entry.id, label: entry.label,
        category: entry.category, position: target.toArray(), visible: mesh.visible })),
      quote: document.querySelector('#startup-quote').textContent,
    };
  }, realm);
  const hub = await getBatch('hub');
  assert(hub.specs.length > 0 && hub.specs.every((specimen) => !specimen.visible));
  await page.evaluate(() => {
    const K = window.__keatland;
    K.notes.acquire('backpack'); K.notes.acquire('observation-journal'); K.advance(0.2);
  });
  const dialog = page.getByRole('dialog');
  const press = (control) => mobile ? control.tap() : control.click();
  const cdp = mobile ? await context.newCDPSession(page) : null;
  async function touchStart(selector) {
    const button = await page.locator(selector).boundingBox();
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart', touchPoints: [{ x: button.x + button.width / 2, y: button.y + button.height / 2, id: 7 }],
    });
  }
  const touchEnd = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  async function interact() {
    if (!mobile) return page.keyboard.press('KeyE');
    await page.waitForTimeout(270);
    await touchStart('.t-act');
    await touchEnd();
  }

  let newRecords = 0, oldSightings = 0;
  for (const realm of ['hub', 'gallery', 'story', 'works']) {
    const current = await getBatch(realm);
    assert.equal(current.realm, realm);
    assert.equal(current.quote, '');
    const batch = current.specs.filter((specimen, i) => realm !== 'hub' || i !== 0);
    assert(batch.length > 0 && batch.every((specimen) => specimen.visible));
    for (const specimen of batch) {
      const pose = await page.evaluate(({ position }) => {
        const K = window.__keatland;
        const target = K.camera.position.clone().fromArray(position);
        for (const stance of [0, 1, 2]) for (const range of [1.12, 0.83, 0.58, 1.33]) for (let i = 0; i < 16; i++) {
          const a = i * Math.PI / 8;
          const x = target.x + Math.sin(a) * range, z = target.z + Math.cos(a) * range;
          const floor = K.collision.groundAt(x, z, target.y + 0.8, 0);
          if (floor === null || Math.abs(floor - target.y) > 1.9) continue;
          const pos = K.collision.resolve(x, z, stance === 2 ? 0.38 : 0.45, floor, 1);
          if (Math.hypot(x - pos.x, z - pos.z) > 0.12) continue;
          K.teleport(x, floor, z, a, 0);
          K.player.ctl.stance = stance;
          K.advance(0.43);
          const d = target.clone().sub(K.camera.position);
          K.look(Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z)));
          K.advance(0.05);
          if (K.action === 'observe') return K.player.state;
        }
        return null;
      }, specimen);
      assert(pose, `No reachable angle for ${specimen.id} in ${realm}`);
      if (specimen.id === 'field3-small-pink-gill' || specimen.id === 'field3-candlesnuff') {
        assert(pose === 'crouch' || pose === 'crawl', `Expected a low angle for ${specimen.id}`);
      }
      const lowControl = specimen.id === 'field3-candlesnuff';
      if (lowControl) {
        await page.evaluate(() => {
          const K = window.__keatland;
          K.player.ctl.stance = 0;
          K.advance(0.45);
        });
        if (mobile) {
          await touchStart('.t-crouch');
          await page.waitForTimeout(2100);
          await page.evaluate(() => window.__keatland.advance(0.55));
          await touchEnd();
        } else {
          await page.keyboard.down('KeyC');
        }
        const lowView = await page.evaluate(({ position }) => {
          const K = window.__keatland;
          K.advance(0.5);
          const d = K.camera.position.clone().fromArray(position).sub(K.camera.position);
          K.look(Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z)));
          K.advance(0.05);
          return { stance: K.player.state, action: K.action };
        }, specimen);
        assert.deepEqual(lowView, { stance: mobile ? 'crawl' : 'crouch', action: 'observe' });
      }
      await interact();
      if (lowControl && !mobile) await page.keyboard.up('KeyC');
      await dialog.getByRole('heading', { name: specimen.label, exact: true }).waitFor({ timeout: 7000 });
      const original = !specimen.id.startsWith('field3-');
      const image = dialog.locator('article img');
      assert(await image.evaluate((img) => img.decode().then(() => img.naturalWidth > 0)));
      if (original) {
        await dialog.getByRole('button', { name: 'Open journal', exact: true }).waitFor();
        oldSightings++;
      } else {
        await press(dialog.getByRole('button', { name: 'Record in journal' }));
        const tab = specimen.category === 'plant' ? 'Plants' : 'Fungi';
        assert.equal(await dialog.getByRole('button', { name: tab, exact: true }).getAttribute('aria-pressed'), 'true');
        assert(await page.evaluate((id) => window.__keatland.notes.found.has(id), specimen.id));
        newRecords++;
      }
      await press(dialog.getByRole('button', { name: 'Close', exact: true }));
      await page.evaluate(() => window.__keatland.advance(0.5));
      console.log(realm, specimen.id, pose);
    }
  }
  assert.equal(newRecords, 18);
  assert.equal(oldSightings, 2);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('keatland.encounters.found.v1')));
  assert.equal(saved.filter((id) => id.startsWith('field3-')).length, 18);
  assert(saved.includes('enc-0309'));
  assert.deepEqual(errors, []);
  console.log('all 20 sightings, 18 new records, two reused observations, and preserved legacy data');
} finally {
  await browser.close();
}
