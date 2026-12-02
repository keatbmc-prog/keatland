// Toad directory: open / travel / quotes / touch two-tap / no steal of look or interact / no travel while busy.
import { createRequire } from 'module';
const require = createRequire('/tmp/pw/');
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://localhost:4182/';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
const context = await browser.newContext(iphone);
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto(URL.includes('?') ? URL : URL + (URL.endsWith('/') ? '?q=mobile' : '?q=mobile'));
await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
const ev = (f, a) => page.evaluate(f, a);
const cdp = await context.newCDPSession(page);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
await page.tap('#enter');
await ev(() => {
  const K = window.__keatland;
  K.pause(true);
  // Directory is hidden in the cemetery; tests run once you are underground.
  if (K.realm === 'cemetery') K.skipCemetery();
  K.toadNav.show();
  K.toadNav.setRealm('hub');
});
const out = { errors: [] };
out.boot = await ev(() => {
  const nav = document.getElementById('toad-nav');
  const btns = [...nav.querySelectorAll('button.toad')].map((b) => ({ id: b.dataset.id, nameEl: !!b.querySelector('.name'), destEl: !!b.querySelector('.dest'), destText: b.querySelector('.dest')?.textContent || '', label: b.getAttribute('aria-label'), expanded: b.getAttribute('aria-expanded'), text: (b.innerText || '').trim() }));
  return { on: nav.classList.contains('on'), hidden: nav.hasAttribute('hidden'), count: btns.length, btns, q: window.__keatland.quality.name };
});
// first activate opens, does not travel
await ev(() => { const K = window.__keatland; K.toadNav.activate('gallery'); K.toadNav.update(0.6); K.renderOnce(); });
out.firstTap = await ev(() => {
  const K = window.__keatland;
  const b = document.querySelector('button.toad[data-id="gallery"]');
  return { open: b.classList.contains('open'), expanded: b.getAttribute('aria-expanded'), realm: K.realm, transition: K.state.transition };
});
// second activate travels
await ev(() => { const K = window.__keatland; K.toadNav.activate('gallery'); });
out.secondTap = await ev(() => ({ realm: window.__keatland.realm, transition: window.__keatland.state.transition }));
await ev(() => window.__keatland.advance(1.4));
out.afterGallery = await ev(() => ({ realm: window.__keatland.realm, transition: window.__keatland.state.transition, pos: window.__keatland.state.pos }));
// quotes: open then again, no travel, quote changes
await ev(() => { const K = window.__keatland; K.toadNav.closeAll(); K.toadNav.activate('quotes'); K.toadNav.update(0.5); });
out.quote1 = await ev(() => ({ realm: window.__keatland.realm, quote: window.__keatland.toadNav.quote, on: document.querySelector('#toad-nav .quote').classList.contains('on') }));
await ev(() => window.__keatland.toadNav.activate('quotes'));
out.quote2 = await ev(() => ({ realm: window.__keatland.realm, quote: window.__keatland.toadNav.quote, transition: window.__keatland.state.transition }));
// no travel while busy: start a fade, try another destination
await ev(() => { const K = window.__keatland; K.toadNav.closeAll(); K.toadNav.open('hub'); K.toadNav.activate('hub'); });
out.busyStart = await ev(() => window.__keatland.state.transition);
await ev(() => { const K = window.__keatland; K.toadNav.open('jungle'); K.toadNav.activate('jungle'); });
out.busyIgnored = await ev(() => ({ transition: window.__keatland.state.transition, realm: window.__keatland.realm }));
await ev(() => window.__keatland.advance(1.5));
out.afterHub = await ev(() => ({ realm: window.__keatland.realm, transition: window.__keatland.state.transition }));
// travel to jungle and story quickly
await ev(() => { const K = window.__keatland; K.toadGo('jungle'); K.advance(1.4); });
out.jungle = await ev(() => window.__keatland.realm);
await ev(() => { const K = window.__keatland; K.toadGo('story'); K.advance(1.4); });
out.story = await ev(() => window.__keatland.realm);
await ev(() => { const K = window.__keatland; K.toadGo('hub'); K.advance(1.4); });
out.backHub = await ev(() => window.__keatland.realm);
await ev(() => { const K = window.__keatland; K.toadGo('encounters'); K.advance(1.8); });
out.encounters = await ev(() => window.__keatland.realm);
out.encHere = await ev(() => { const b = document.querySelector('button.toad[data-id="encounters"]'); return { realm: window.__keatland.realm, here: b.classList.contains('here'), id: b.dataset.id }; });
await ev(() => { const K = window.__keatland; K.toadGo('hub'); K.advance(1.4); });
out.encBack = await ev(() => window.__keatland.realm);
// touch: a tap on a toad must not look or move, first opens, second travels
await ev(() => { const K = window.__keatland; K.setRealm('hub'); K.teleport(0, 0, 25, 0, 0.1); K.toadNav.closeAll(); K.toadNav.update(0.4); K.renderOnce(); });
const before = await ev(() => ({ pos: window.__keatland.state.pos, yaw: window.__keatland.state.yaw, pitch: window.__keatland.state.pitch }));
const box = await ev(() => { const b = document.querySelector('button.toad[data-id="story"]'); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; });
await touch('touchStart', [[box.x, box.y, 11]]);
await page.waitForTimeout(40);
await touch('touchEnd', []);
await ev(() => { window.__keatland.toadNav.update(0.5); window.__keatland.advance(0.15); });
out.touchFirst = await ev((before) => {
  const K = window.__keatland;
  const b = document.querySelector('button.toad[data-id="story"]');
  return {
    open: b.classList.contains('open'),
    realm: K.realm,
    dyaw: +(K.state.yaw - before.yaw).toFixed(4),
    dpitch: +(K.state.pitch - before.pitch).toFixed(4),
    dpos: Math.hypot(K.state.pos[0] - before.pos[0], K.state.pos[2] - before.pos[2]),
  };
}, before);
await touch('touchStart', [[box.x, box.y, 12]]);
await page.waitForTimeout(40);
await touch('touchEnd', []);
out.touchSecond = await ev(() => ({ transition: window.__keatland.state.transition, realm: window.__keatland.realm }));
await ev(() => window.__keatland.advance(1.4));
out.touchArrived = await ev(() => window.__keatland.realm);
// tap elsewhere closes
await ev(() => { const K = window.__keatland; K.toadNav.open('gallery'); K.toadNav.update(0.4); });
const mid = await ev(() => ({ x: innerWidth / 2, y: innerHeight * 0.55 }));
await touch('touchStart', [[mid.x, mid.y, 13]]);
await touch('touchEnd', []);
await ev(() => window.__keatland.toadNav.update(0.2));
out.tapOutside = await ev(() => document.querySelector('button.toad[data-id="gallery"]').classList.contains('open'));
// overlay draw cost (separate renderer)
out.overlay = await ev(() => { const K = window.__keatland; K.renderOnce(); const world = { calls: K.renderer.info.render.calls, tris: K.renderer.info.render.triangles }; return { world, overlay: K.toadNav.info() }; });
out.errors = errors;
const fail = [];
if (out.boot.count !== 6) fail.push('expected 6 frames, got ' + out.boot.count);
if (out.boot.btns.some((b) => b.nameEl)) fail.push('character names still rendered under frames');
if (out.boot.btns.some((b) => b.destEl || b.destText || b.text)) fail.push('visible dest/caption still on a frame: ' + JSON.stringify(out.boot.btns.map((b) => ({ id: b.id, destEl: b.destEl, text: b.text }))));
const labels = out.boot.btns.map((b) => b.label);
if (!labels[0]?.startsWith('Hub') || !labels[5]?.includes('Letters')) fail.push('aria-label lost dest: ' + labels.join(' | '));
const names = /Gloria|Mortimer|\bDot\b|Big Rhonda|Myrtle|Wendell/i;
if (out.boot.btns.some((b) => names.test(b.label || '') || names.test(b.text || ''))) fail.push('character name leaked into visible text or aria-label');

if (!out.boot.on) fail.push('nav not shown after enter');
if (!out.firstTap.open || out.firstTap.realm !== 'gallery' && out.firstTap.transition) {
  // first tap should open and not have started a fade (realm may still be whatever it was before firstTap — we were in hub after quote tests? wait, firstTap happens first)
}
if (!out.firstTap.open) fail.push('first activate did not open');
if (out.firstTap.transition) fail.push('first activate started a transition');
if (out.secondTap.transition !== 'fade-to') fail.push('second activate did not fade, got ' + out.secondTap.transition);
if (out.afterGallery.realm !== 'gallery') fail.push('did not arrive in gallery, got ' + out.afterGallery.realm);
if (out.quote1.realm !== 'gallery') fail.push('quotes travel? realm was ' + out.quote1.realm);
if (!out.quote1.on) fail.push('quote text not shown');
if (out.quote2.realm !== 'gallery') fail.push('second quote activate travelled');
if (out.quote2.quote === out.quote1.quote) fail.push('quote did not change on second activate');
if (out.busyIgnored.transition !== 'fade-to' && out.busyStart !== 'fade-to') fail.push('busy fade missing');
// after starting hub fade, jungle activate should be ignored so we still end in hub (or mid fade-to hub)
if (out.afterHub.realm !== 'hub') fail.push('busy travel was not ignored, ended in ' + out.afterHub.realm);
if (out.jungle !== 'jungle') fail.push('jungle go failed: ' + out.jungle);
if (out.story !== 'story') fail.push('story go failed: ' + out.story);
if (out.backHub !== 'hub') fail.push('hub go failed: ' + out.backHub);
if (out.encounters !== 'encounters') fail.push('encounters go failed: ' + out.encounters);
if (!out.encHere?.here) fail.push('encounters was not here: ' + JSON.stringify(out.encHere));
if (out.encBack !== 'hub') fail.push('return from encounters failed: ' + out.encBack);
if (!out.touchFirst.open) fail.push('touch first tap did not open');
if (Math.abs(out.touchFirst.dyaw) > 0.01 || Math.abs(out.touchFirst.dpitch) > 0.01 || out.touchFirst.dpos > 0.05) fail.push('toad touch stole look/move: ' + JSON.stringify(out.touchFirst));
if (out.touchSecond.transition !== 'fade-to' && out.touchArrived !== 'story') fail.push('touch second tap did not travel');
if (out.touchArrived !== 'story') fail.push('touch travel arrived in ' + out.touchArrived);
if (out.tapOutside) fail.push('tap outside did not close the frame');
if (errors.length) fail.push('page errors: ' + errors.join(' | '));
console.log(JSON.stringify({ ok: fail.length === 0, fail, out }, null, 2));
if (fail.length) process.exitCode = 1;
await browser.close();
