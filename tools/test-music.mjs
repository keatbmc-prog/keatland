// Soundtrack check: the <audio> element waits for the first gesture, then streams, fades in, plays
// keaten-01 then soundtrack.mp3 (advancing on ended, not looping one file), ducks under a spoken line,
// dips in transitions, pauses with the tab, and is never restarted by a portal. Rough levels: RMS of
// the music bus vs. everything else at the master (AnalyserNodes).
//   node tools/test-music.mjs [desktop|mobile] [url]      (PW_DIR = a folder with playwright installed)
import { createRequire } from 'module';
const require = createRequire(process.env.PW_DIR || '/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const MODE = process.argv[2] || 'desktop', URL = process.argv[3] || 'http://localhost:4180/';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=user-gesture-required'] });
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
const context = await browser.newContext(MODE === 'mobile' ? iphone : { viewport: { width: 1280, height: 720 } });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(URL);
await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
const ev = (f, a) => page.evaluate(f, a);
const wait = (ms) => page.waitForTimeout(ms);
const R = { mode: MODE };
R.beforeGesture = await ev(() => ({ el: !!window.__keatland.music.el, ctx: window.__keatland.music.E.ctx?.state ?? null }));
if (MODE === 'mobile') await page.tap('#enter'); else await page.click('#enter');
await wait(400);
R.afterGesture = await ev(() => { const M = window.__keatland.music, el = M.el; el.__id = 'kl-soundtrack'; return { src: el.currentSrc.replace(location.origin, ''), loop: el.loop, paused: el.paused, readyState: el.readyState, routed: !!M.node, ctx: M.E.ctx.state, gain: +M.gain.gain.value.toFixed(3) }; });
// Headless Chromium can take several seconds to start decoding the 2.8 MB mp3; the early
// afterGesture snapshot is allowed to still be HAVE_NOTHING. Wait until it is actually playing
// before checking currentTime / duration.
await page.waitForFunction(() => {
  const el = window.__keatland?.music?.el;
  return !!el && !el.paused && el.readyState >= 2 && el.currentTime > 0;
}, null, { timeout: 30000 });
// analysers: the music bus alone, and the whole master (music + ambient + voices + SFX)
await ev(() => {
  const K = window.__keatland, M = K.music, ctx = M.E.ctx;
  const mk = (node) => { const a = ctx.createAnalyser(); a.fftSize = 2048; node.connect(a); return a; };
  const aM = mk(M.gain), aT = mk(M.E.master), bM = new Float32Array(2048), bT = new Float32Array(2048);
  window.__lvl = { sM: 0, sT: 0, n: 0 };
  window.__lvlReset = () => { window.__lvl = { sM: 0, sT: 0, n: 0 }; };
  setInterval(() => { aM.getFloatTimeDomainData(bM); aT.getFloatTimeDomainData(bT); let m = 0, t = 0; for (let i = 0; i < 2048; i++) { m += bM[i] * bM[i]; t += bT[i] * bT[i]; } const L = window.__lvl; L.sM += m / 2048; L.sT += t / 2048; L.n++; }, 50);
});
const db = (p) => (p > 0 ? +(10 * Math.log10(p)).toFixed(1) : -Infinity);
const measure = async (label, ms = 4000) => {
  await ev(() => window.__lvlReset()); await wait(ms);
  const L = await ev(() => window.__lvl), M = await ev(() => +window.__keatland.music.gain.gain.value.toFixed(3));
  // music arrives at the master scaled by the master gain; ambient = total - music (uncorrelated sources)
  const mg = await ev(() => window.__keatland.music.E.master.gain.value);
  const pMus = (L.sM / L.n) * mg * mg, pTot = L.sT / L.n, pAmb = Math.max(1e-12, pTot - pMus);
  return { label, realm: await ev(() => window.__keatland.realm), musicGain: M, musicDb: db(pMus), ambientDb: db(pAmb), totalDb: db(pTot), musicOverAmbientDb: +(db(pMus) - db(pAmb)).toFixed(1) };
};
// the ambient alone: the music bus held at 0 for a window (test only), then restored
const measureAmbient = async (label, ms = 4000) => {
  await ev(() => { const M = window.__keatland.music; M.__level = M.level; M.level = 0; M._target = undefined; M.update({ busy: M.busy }); });
  await wait(1500); await ev(() => window.__lvlReset()); await wait(ms);
  const L = await ev(() => window.__lvl);
  await ev(() => { const M = window.__keatland.music; M.level = M.__level; M._target = undefined; M.update({ busy: M.busy }); });
  await wait(2500);
  return { label, realm: await ev(() => window.__keatland.realm), ambientOnlyDb: db(L.sT / L.n) };
};
await wait(3000); // the 2.5 s fade-in
R.playing = await ev(() => { const el = window.__keatland.music.el; return { paused: el.paused, t: +el.currentTime.toFixed(2), duration: +el.duration.toFixed(2), readyState: el.readyState, gain: +window.__keatland.music.gain.gain.value.toFixed(3) }; });
R.levels = [await measure('hub')];
R.ambient = [await measureAmbient('hub')];
// ducking under a spoken line
R.voiceLine = await ev(() => window.__keatland.voiceSay('growth'));
await wait(600);
R.duck = await ev(() => { const M = window.__keatland.music; return { gain: +M.gain.gain.value.toFixed(3), level: M.level, target: M._target, duckFor: +(M.duckUntil - M.E.ctx.currentTime).toFixed(2) }; });
R.levels.push(await measure('hub, during a voice line (ambient column = voice + ambient)', 2500));
await wait(6000);
// playlist: this preview server does not honor Range, so a seek to the end resets to 0.
// Fire the same 'ended' the element emits at a natural finish, and watch it advance to soundtrack.mp3.
await ev(() => { window.__keatland.music.el.dispatchEvent(new Event('ended')); });
await page.waitForFunction(() => /soundtrack\.mp3$/.test(window.__keatland?.music?.el?.currentSrc || ''), null, { timeout: 15000 });
await page.waitForFunction(() => {
  const el = window.__keatland?.music?.el;
  return !!el && !el.paused && el.readyState >= 2 && el.currentTime > 0 && /soundtrack\.mp3$/.test(el.currentSrc);
}, null, { timeout: 30000 });
R.loop = await ev(() => { const el = window.__keatland.music.el; return { t: +el.currentTime.toFixed(2), paused: el.paused, src: el.currentSrc.replace(location.origin, ''), wrapped: el.currentTime < 8, advanced: /soundtrack\.mp3$/.test(el.currentSrc) }; });
// portal into the gallery: same element, keeps playing, no restart, dips during the ride
const t0 = await ev(() => window.__keatland.music.el.currentTime);
await ev(() => { const K = window.__keatland; const c = K.cubeStand; K.teleport(c.x, c.y, c.z); K.portal(); });
// headless frames are slow (software GL), so step the simulation through the ride; the audio keeps real time
await ev(() => window.__keatland.advance(1));
await wait(800);
R.transition = await ev(() => ({ busy: window.__keatland.state.transition, target: window.__keatland.music._target, gain: +window.__keatland.music.gain.gain.value.toFixed(3) }));
for (let i = 0; i < 40 && !(await ev(() => window.__keatland.realm === 'gallery' && !window.__keatland.state.transition)); i++) await ev(() => window.__keatland.advance(0.5));
await wait(2500);
R.afterPortal = await ev(([t0]) => { const el = window.__keatland.music.el; return { realm: window.__keatland.realm, sameElement: el.__id === 'kl-soundtrack', paused: el.paused, t0: +t0.toFixed(2), t: +el.currentTime.toFixed(2), noRestart: el.currentTime > t0, gain: +window.__keatland.music.gain.gain.value.toFixed(3) }; }, [t0]);
R.levels.push(await measure('gallery'));
R.ambient.push(await measureAmbient('gallery'));
await ev(() => window.__keatland.storyGo(0, 6));
await wait(2500);
R.levels.push(await measure('story'));
R.ambient.push(await measureAmbient('story'));
R.inStory = await ev(() => ({ sameElement: window.__keatland.music.el.__id === 'kl-soundtrack', paused: window.__keatland.music.el.paused }));
// the tab goes to the background and back
await ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
await wait(300);
R.hidden = await ev(() => ({ paused: window.__keatland.music.el.paused }));
await ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
await wait(600);
R.visibleAgain = await ev(() => ({ paused: window.__keatland.music.el.paused }));
R.errors = errors;
const first = /keaten-01\.mp3$/.test(R.afterGesture.src);
const ok = !R.beforeGesture.el && R.afterGesture.routed && !R.afterGesture.loop && first && !R.playing.paused && R.playing.t > 1 && R.loop.wrapped && R.loop.advanced && !R.loop.paused
  && R.afterPortal.sameElement && !R.afterPortal.paused && R.afterPortal.noRestart && R.hidden.paused && !R.visibleAgain.paused && R.duck.gain < R.duck.level * 0.8 && !errors.length;
R.ok = ok;
console.log(JSON.stringify(R, null, 1));
await browser.close();
process.exit(ok ? 0 : 1);
