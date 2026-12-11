// dev probe: a few frames of the smithy and its gate (node tools/probe-smithy.mjs [url] [outdir] [desktop|mobile])
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(process.env.PW_DIR || '/workspace/keatland/tests/');
const { chromium, devices } = require('playwright');
const URL = process.argv[2] || 'http://127.0.0.1:4511/?intro=0', OUT = process.argv[3] || '/tmp/smithy-probe', MODE = process.argv[4] || 'desktop';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
const context = await browser.newContext(MODE === 'mobile' ? iphone : { viewport: { width: 1280, height: 720 } });
const page = await context.newPage(); const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 4).join(' | ')));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text().slice(0, 300)); });
await page.goto(URL); await page.waitForFunction(() => window.__keatland?.ready, null, { timeout: 400000 });
const ev = (f, a) => page.evaluate(f, a);
const shot = async (name) => { await ev(() => window.__keatland.renderOnce()); await page.screenshot({ path: OUT + '/' + name + '.png', timeout: 120000 }); const i = await ev(() => window.__keatland.info()); console.log(name, 'calls', i.calls, 'tris', i.triangles); };
await ev(() => { const K = window.__keatland; K.enter(); K.pause(true); K.hubNow(); });
const steps = JSON.parse(process.env.STEPS || '["gate","pull","in","overview"]');
for (const s of steps) {
  const r = await ev((s) => {
    const K = window.__keatland, g = K.gate, b = K.swordBase();
    const lookAt = (x, y, z) => { const c = K.camera.position, yaw = Math.atan2(-(x - c.x), -(z - c.z)), pitch = Math.atan2(y - c.y, Math.hypot(x - c.x, z - c.z)); K.look(yaw, pitch); };
    if (s === 'gate' || s === 'pull') {
      const lp = g.lever.position, d = [lp.x - b[0], lp.z - b[2]], n = Math.hypot(...d); const st = [lp.x + d[0] / n * 2.2 + 0.8, lp.z + d[1] / n * 2.2 - 0.3];
      const y = K.collision.groundAt(st[0], st[1], 50, 100); K.teleport(st[0], y, st[1]); K.advance(0.1);
      lookAt((lp.x + g.pos.x) / 2, lp.y + 0.2, (lp.z + g.pos.z) / 2);
      if (s === 'pull') { const ph = K.leverPull(); for (let i = 0; i < 90; i++) K.advance(1 / 30); K.look(K.player.yaw, K.player.pitch); return { ph, now: g.state.phase, open: g.state.open, smithy: !!K.smithy }; }
      K.advance(0.2); return { action: K.action };
    }
    if (s === 'front') { const f = g.pos.clone().addScaledVector(g.normal, 3.4); const lp = g.lever.position; const side = lp.clone().sub(g.pos).setY(0).normalize(); f.addScaledVector(side, 0.9); K.teleport(f.x, K.collision.groundAt(f.x, f.z, 50, 100), f.z); K.advance(0.1); g.forceOpen(); K.advance(0.5); lookAt((g.pos.x * 0.7 + lp.x * 0.3), g.pos.y + 1.1, (g.pos.z * 0.7 + lp.z * 0.3)); return { open: g.state.open }; }
    if (s === 'leverclose') { const lp = g.lever.position, d = [lp.x - b[0], lp.z - b[2]], n = Math.hypot(...d); const st = [lp.x + d[0] / n * 1.3 - d[1] / n * 0.5, lp.z + d[1] / n * 1.3 + d[0] / n * 0.5]; K.teleport(st[0], K.collision.groundAt(st[0], st[1], 50, 100), st[1]); K.advance(0.1); lookAt(lp.x, lp.y + 0.1, lp.z); K.advance(0.1); return {}; }
    if (s === 'tex') { K.ensureSmithy(); const t = K.smithy.shop.textures.rust; return t.image.toDataURL ? t.image.toDataURL().slice(0, 30) : typeof t.image; }
    if (s === 'in') { K.smithyIn(); for (let i = 0; i < 150; i++) K.advance(1 / 30); return { realm: K.realm, pos: K.state.pos, tr: K.state.transition }; }
    if (s === 'overview') { K.smithyGo(3.5, 4.2, 0.5, -0.12); K.advance(0.5); return { realm: K.realm }; }
    if (s === 'forge') { K.smithyGo(-2.6, -1.6, 0.85, -0.42); K.advance(0.3); return {}; }
    if (s === 'anvil') { K.smithyGo(-1.55, -0.2, 0, -0.75); K.advance(0.3); return {}; }
    if (s === 'gallery') { K.smithyGo(-3.4, 1.8, 1.57, 0.05); K.advance(0.3); return {}; }
    if (s === 'grinder') { K.smithyGo(2.6, -2.2, 0.15, -0.3); K.advance(0.3); return {}; }
    if (s === 'bench') { K.smithyGo(3.8, -0.9, -1.57, -0.3); K.advance(0.3); return {}; }
    if (s === 'stone') { K.smithyGo(2.6, 3.2, 2.4, 0.0); K.advance(0.3); return {}; }
    if (s === 'back') { K.smithyGo(0, 3.5, Math.PI, -0.05); K.advance(0.3); return {}; }
    if (s === 'dbg') {
      K.ensureSmithy(); K.smithyGo(0, 0); const S = K.smithy, w = S.work, P = K.fun.physics, Wd = P.world, SM = S.site.position, bar = w.pieces[0];
      const b = bar.body; const o = []; b.object.position.set(SM.x - 3.9, SM.y + 0.95, SM.z - 3.55); b.syncFromObject(); Wd.wake(b);
      o.push(['put', b.center.toArray().map((v) => +(v - 0).toFixed(2)), b.state, Wd.bodies.includes(b)]);
      K.advance(0.5); o.push(['after', b.center.toArray().map((v) => +v.toFixed(2)), b.state, b.bottom.toFixed(3), 'meshpos', bar.mesh.position.toArray().map((v) => +v.toFixed(2))]);
      const p = bar.ringWorld(5, b.center.clone()); o.push(['ring5', p.toArray().map((v) => +v.toFixed(2)), JSON.stringify(S.stations.env(5, p))]);
      o.push(['realm', K.realm, 'active', S.state.active, 'bodies', Wd.bodies.length]);
      K.advance(2); o.push(['T', Math.round(bar.maxTemp)]);
      return o;
    }
    if (s === 'forgeplay') {
      K.ensureSmithy(); K.smithyGo(0, 0); const S = K.smithy, w = S.work, P = K.fun.physics, Wd = P.world, SM = S.site.position, bar = w.pieces[0];
      const put = (b, x, y, z, yaw = 0) => { b.object.position.set(SM.x + x, SM.y + y, SM.z + z); b.object.rotation.set(0, yaw, 0); b.syncFromObject(); Wd.wake(b); };
      put(bar.body, -3.9, 0.95, -3.55, 0.3); K.smithyGo(-3.9, -2.4, 0, -0.5);
      const temps = []; for (let i = 0; i < 16; i++) { if (i % 2 === 0) S.stations.crankIt(); K.advance(1); temps.push(Math.round(bar.maxTemp)); }
      put(bar.body, -1.55, 0.86, -1.15, 0); K.advance(0.3);
      K.smithyGo(-1.55, -0.35, 0, -0.6); K.advance(0.1);
      Wd.grab(w.hammer); K.fp.setHold({ grip: 1, spread: 0.3 }); K.advance(0.3);
      const before = { w: Array.from(bar.w), t: Array.from(bar.t), len: bar.length };
      const aimAt = (i) => { bar.mesh.updateMatrixWorld(); const p = bar.ringWorld(i, new bar.mesh.position.constructor()); const c = K.camera.position; const yaw = Math.atan2(-(p.x - c.x), -(p.z - c.z)), pitch = Math.atan2(p.y - c.y, Math.hypot(p.x - c.x, p.z - c.z)); K.look(yaw, pitch); };
      const hits = []; for (const i of [bar.n - 1, bar.n - 1, bar.n >> 1, bar.n >> 1]) { aimAt(i); K.advance(0.02); const u = P.useHeld(); K.advance(0.5); hits.push({ i, u, last: w.strikes.last, T: Math.round(bar.temp[i]) }); }
      const after = { w: Array.from(bar.w), t: Array.from(bar.t), len: bar.length };
      return { temps, hits, held: !!Wd.holding, lenB: before.len.toFixed(3), lenA: after.len.toFixed(3), tipT: [before.t[bar.n - 1].toFixed(4), after.t[bar.n - 1].toFixed(4)], midW: [before.w[bar.n >> 1].toFixed(4), after.w[bar.n >> 1].toFixed(4)] };
    }
    return null;
  }, s);
  console.log(s, JSON.stringify(r));
  await shot(s);
}
console.log('errors', errors.length, errors.slice(0, 12).join('\n'));
await browser.close();
