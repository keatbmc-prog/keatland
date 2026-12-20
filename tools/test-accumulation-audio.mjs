// Run against a served production build with Playwright and Chromium installed.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { accumulationBeats } from '../src/zones/works/accumulationScene.js';

const require = createRequire(import.meta.url);
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const manifest = JSON.parse(await readFile(new URL('../src/zones/works/accumulationDialogue.json', import.meta.url)));
const expected = accumulationBeats.flatMap(beat => beat.steps.flatMap(step =>
  step.actions.filter(action => action.type === 'dialogue').map(action => manifest[action.id])));
assert.equal(expected.length, 44);
assert.equal(Object.keys(manifest).length, expected.length);
assert.equal(expected.filter(cue => /works-accumulation-(keaten|dale|yesterkeat)-/.test(cue.media?.file)).length, 24);
for (const cue of expected) {
  assert.equal(cue.status, 'machine-aligned');
  assert.ok(cue.media.end > cue.media.start && cue.media.start >= 0);
  assert.ok(Math.abs(cue.media.end - cue.media.start - cue.seconds) < .005);
  assert.ok(cue.subtitles?.every(part => part.at < cue.seconds) ?? true);
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const { defaultBrowserType, ...phone } = devices['iPhone 13'];
  const page = await browser.newPage({ ...phone, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const base = process.argv[2] || 'http://127.0.0.1:4176/';
  const target = new URL('?q=mobile&realm=works&checkpoint=accumulation', base);
  await page.goto(target.href);
  await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 120_000 });
  await page.evaluate(() => window.__keatland.pause());
  await page.locator('#enter-status').tap();
  await page.evaluate(() => window.__keatland.advance(.05));
  await page.waitForFunction(files => {
    const sound = window.__keatland.works.wAudio;
    return sound.E.ctx?.state === 'running' && files.every(file => sound.dialogueBuffers?.get(file));
  }, [...new Set(expected.map(cue => cue.media.file))], { timeout: 60_000, polling: 100 });

  const observed = await page.evaluate(() => {
    const game = window.__keatland;
    const { works, player, camera } = game;
    const sound = works.wAudio;
    const original = sound.dialogue.bind(sound);
    const ctx = sound.E.ctx;
    const createFilter = ctx.createBiquadFilter.bind(ctx);
    const played = [];
    sound.dialogue = (cue, position, options) => {
      const filters = [];
      ctx.createBiquadFilter = () => {
        const filter = createFilter();
        filters.push(filter);
        return filter;
      };
      try {
        const audio = original(cue, position, options);
        played.push({
          text: cue.text, speaker: cue.speaker, duration: audio?.duration,
          pa: options.pa, filters: filters.map(filter => filter.type),
        });
        return audio;
      } finally {
        delete ctx.createBiquadFilter;
      }
    };
    for (let t = game.state.t; t < 210 && !works.accumulationDirector.complete; t += .04) {
      works.update(.04, t, player, camera);
      if (works.accumulationDirector.running && works.wAudio.ready &&
          document.querySelector('.reception-caption .placeholder').getClientRects().length) {
        throw new Error('Subtitle-only placeholder was visible');
      }
    }
    return { played, complete: works.accumulationDirector.complete,
      continues: works.runningScene === 'partFive' && works.flood.S.running };
  });
  assert.equal(observed.complete, true);
  assert.equal(observed.continues, true, 'NERD hands off to Part Five A with the tide still up');
  assert.equal(observed.played.length, 44);
  for (const [i, actual] of observed.played.entries()) {
    const cue = expected[i];
    assert.equal(actual.text, cue.text);
    assert.equal(actual.speaker, cue.speaker);
    assert.ok(Math.abs(actual.duration - cue.seconds) < .01, cue.text);
  }
  const training = observed.played.find(cue => cue.speaker === 'Yesterkeat');
  assert.ok(training.pa);
  assert.deepEqual(training.filters, []);
  assert.deepEqual(errors, []);
  console.log('PASS all 44 recorded cues played through the live sequence. Yesterkeat kept PA routing with no second filter.');
} finally {
  await browser.close();
}
