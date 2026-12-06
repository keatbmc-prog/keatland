// The diagnostics overlay (lazy chunk). Created on the first open; while closed nothing here runs.
// Live numbers are sampled every frame while open, but the DOM is only touched at ~4 Hz and the scene
// walk (visible / in-frustum counts, lights, characters, update visibility) runs at ~2 Hz.
import * as THREE from 'three';
import { scan } from './inspect.js';
import { createToggles } from './toggles.js';
import { createRecorder, buildReport, summaryMarkdown, sampleResources } from './bench.js';
import { capabilities, jsHeapMB } from './caps.js';

const MB = 1048576;
const fmtMB = (b) => (b / MB).toFixed(1) + ' MB';
const fmtN = (n) => (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : String(Math.round(n)));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const CSS = `
#kdiag { box-sizing: border-box; position: fixed; top: 140px; right: 8px; width: 380px; max-height: calc(100vh - 150px); max-height: calc(100dvh - 150px); overflow: auto; z-index: 40;
  background: rgba(8,9,12,.82); color: #d8d4c8; font: 11px/1.38 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; border: 1px solid rgba(255,255,255,.12);
  border-radius: 6px; padding: 6px 8px 8px; box-shadow: 0 6px 24px rgba(0,0,0,.4); cursor: auto; user-select: text; -webkit-user-select: text; touch-action: pan-y; overscroll-behavior: contain; -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
#kdiag button, #kdiag summary, #kdiag select, #kdiag input { touch-action: manipulation; }
#kdiag .kd-seg { display: inline-flex; gap: 2px; } #kdiag .kd-seg button.on { background: rgba(255,150,60,.35); }
#kdiag.collapsed { width: auto; max-height: none; }
#kdiag.collapsed > :not(.kd-head) { display: none; }
#kdiag .kd-head { display: flex; align-items: center; gap: 6px; position: sticky; top: -6px; background: rgba(8,9,12,.95); margin: -6px -8px 4px; padding: 5px 8px; border-bottom: 1px solid rgba(255,255,255,.08); }
#kdiag .kd-head b { font-weight: 600; color: #f0e6c8; flex: 1; white-space: nowrap; }
#kdiag button, #kdiag select { font: inherit; color: #e8e2d0; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.16); border-radius: 3px; padding: 1px 6px; cursor: pointer; }
#kdiag button:hover { background: rgba(255,255,255,.16); }
#kdiag button.on { background: rgba(255,150,60,.35); border-color: rgba(255,170,80,.6); }
#kdiag button:disabled { opacity: .4; cursor: default; }
#kdiag .kd-grid { display: grid; grid-template-columns: 92px 1fr; column-gap: 6px; }
#kdiag .kd-grid > span:nth-child(odd) { color: #8f8a7e; }
#kdiag .kd-tag { color: #c9a96b; font-size: 10px; }
#kdiag .kd-sus { color: #e88a6a; } #kdiag .kd-est { color: #c9a96b; } #kdiag .kd-mea { color: #8fc9a0; }
#kdiag canvas { display: block; width: 100%; height: 64px; margin: 4px 0 2px; background: rgba(0,0,0,.35); border-radius: 3px; }
#kdiag details { margin-top: 5px; border-top: 1px solid rgba(255,255,255,.07); padding-top: 3px; }
#kdiag details details { margin-left: 10px; border-top: none; padding-top: 0; margin-top: 1px; }
#kdiag summary { cursor: pointer; color: #efe3c0; }
#kdiag details details summary { color: #cfc6b4; }
#kdiag .kd-row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin: 3px 0; }
#kdiag .kd-list { margin: 2px 0 2px 12px; white-space: pre-wrap; word-break: break-word; color: #bdb7a8; }
#kdiag pre { white-space: pre-wrap; word-break: break-word; margin: 4px 0; max-height: 46vh; overflow: auto; background: rgba(0,0,0,.3); padding: 6px; border-radius: 3px; }
#kdiag input[type=range] { flex: 1; }
#kdiag .kd-tog { display: grid; grid-template-columns: 1fr auto; gap: 2px 6px; align-items: center; }
#kdiag .kd-note { color: #7e796e; font-size: 10px; grid-column: 1 / -1; margin-bottom: 2px; }
/* phones: below the nav row (112 px, 130 px from 501 px wide) and the corner button (which sits just under it), inside the safe areas, never taller than what is
   visible: --kd-vvh is visualViewport.height (set from JS; dvh is the fallback), and the bottom keeps clear of Safari's floating toolbar
   (~115 px in portrait). The panel scrolls inside. Every field is 16 px: iOS Safari zooms the whole page when a field under 16 px takes focus */
body.touch #kdiag { --kd-top: calc(env(safe-area-inset-top, 0px) + 118px + 40px); --kd-bot: max(124px, calc(env(safe-area-inset-bottom, 0px) + 90px));
  top: var(--kd-top); left: max(4px, env(safe-area-inset-left, 0px)); right: max(4px, env(safe-area-inset-right, 0px)); width: auto;
  max-height: max(140px, calc(100vh - var(--kd-top) - var(--kd-bot))); max-height: max(140px, calc(var(--kd-vvh, 100dvh) - var(--kd-top) - var(--kd-bot))); font-size: 10.5px; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; }
@media (min-width: 501px) { body.touch #kdiag { --kd-top: calc(env(safe-area-inset-top, 0px) + 138px + 40px); } }
@media (orientation: landscape) { body.touch #kdiag { --kd-bot: max(16px, env(safe-area-inset-bottom, 0px)); } }
body.touch #kdiag input, body.touch #kdiag select, body.touch #kdiag textarea { font-size: 16px; }
`;

export function createPanel(diag) {
  const ctx = diag.ctx, reg = diag.reg;
  const { renderer, scene, camera } = ctx;
  const gl = renderer.getContext();
  const toggles = createToggles(diag);

  // ---------------------------------------------------------------- DOM
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const el = document.createElement('div'); el.id = 'kdiag'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'performance diagnostics');
  el.innerHTML = `
    <div class="kd-head"><b>Keatland perf</b><span class="kd-fpsmini"></span><button data-a="reset" title="reset min/max/avg">reset</button><button data-a="collapse" title="collapse">–</button><button data-a="close" title="close (F3)">×</button></div>
    <div class="kd-grid" data-k="grid"></div>
    <canvas width="360" height="64" data-k="graph"></canvas>
    <div class="kd-tag">frame time, last ${240} frames · lines at 16.7 / 33.3 ms · <span class="kd-mea">measured</span> <span class="kd-est">estimated</span> <span class="kd-sus">suspected</span></div>
    <details data-k="insp"><summary>Resource inspector</summary><div class="kd-row"><button data-a="scan">rescan</button><span class="kd-tag" data-k="scaninfo"></span></div><div data-k="tree"></div></details>
    <details data-k="flagsd"><summary>Flags <span data-k="flagcount"></span></summary><div data-k="flags" class="kd-list"></div></details>
    <details data-k="sysd"><summary>Update loops (who ticks every frame)</summary><div data-k="sys" class="kd-list"></div></details>
    <details data-k="togd" open><summary>Test toggles (diagnostic only)</summary><div class="kd-tog" data-k="tog"></div>
      <div class="kd-row">res <input type="range" data-k="res" min="0.25" max="2" step="0.05"><span data-k="resv"></span></div>
      <div class="kd-row"><button data-a="restore">restore all</button><span class="kd-tag" data-k="togstate"></span></div></details>
    <details data-k="benchd"><summary>Benchmark</summary>
      <div class="kd-row"><span class="kd-seg" data-k="dur"><button data-a="d30" class="on">30 s</button><button data-a="d60">60 s</button></span><button data-a="bench">start</button><span data-k="benchst" class="kd-tag">walk around while it records</span></div>
      <div class="kd-row" data-k="exports" hidden><button data-a="summary">summary</button><button data-a="json">JSON</button><button data-a="md">.md</button><button data-a="txt">.txt</button><button data-a="copy">copy</button></div>
      <pre data-k="sumview" hidden></pre></details>`;
  document.body.appendChild(el);
  const $ = (k) => el.querySelector(`[data-k="${k}"]`);
  // keep the world's input handlers out of the panel (except F3, which closes it)
  for (const ev of ['mousedown', 'click', 'touchstart', 'touchend', 'touchmove', 'wheel', 'pointerdown']) el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  el.addEventListener('keydown', (e) => { if (e.code !== 'F3') e.stopPropagation(); });
  // iOS Safari: no pinch / double-tap page zoom from the panel, and if the page is zoomed anyway (a focus zoom, a stray
  // pinch) the panel is pinned to the visible area at normal size, so it can always be read and closed
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) el.addEventListener(ev, (e) => { if (e.cancelable) e.preventDefault(); });
  const vv = window.visualViewport;
  const pin = () => {
    if (!vv) return;
    const s = vv.scale;
    el.style.setProperty('--kd-vvh', Math.round(vv.height * s) + 'px');
    if (Math.abs(s - 1) < 0.02) { if (el._pinned) { el.style.transform = ''; el.style.transformOrigin = ''; el._pinned = false; } return; }
    // scaled about its own top-left, so move that corner to where (css offset / scale) lands inside the visible area
    el._pinned = true; el.style.transformOrigin = '0 0';
    const L = el.offsetLeft, T = el.offsetTop;
    el.style.transform = `translate(${vv.offsetLeft - L * (1 - 1 / s)}px, ${vv.offsetTop - T * (1 - 1 / s)}px) scale(${1 / s})`;
  };

  const rows = {};
  const ROWS = [['fps', 'FPS'], ['ms', 'frame'], ['cpu', 'CPU'], ['gpu', 'GPU'], ['calls', 'draw calls'], ['tris', 'triangles'], ['objs', 'objects'], ['chars', 'characters'], ['anim', 'animation'], ['lights', 'lights'], ['mem', 'GPU objects'], ['est', 'memory'], ['res', 'resolution'], ['env', 'environment'], ['coll', 'collision'], ['heap', 'JS heap']];
  for (const [k, label] of ROWS) { const a = document.createElement('span'); a.textContent = label; const b = document.createElement('span'); $('grid').append(a, b); rows[k] = b; }
  const set = (k, html) => { if (rows[k]._h !== html) { rows[k].innerHTML = html; rows[k]._h = html; } };
  const graph = $('graph'), g2 = graph.getContext('2d');

  // ---------------------------------------------------------------- sampling state
  const RING = 240; const ring = new Float32Array(RING); let ringI = 0, ringN = 0;
  const W = { frames: 0, sum: 0, cpuSim: 0, cpuRnd: 0 }; // 250 ms window
  const S = { frames: 0, sum: 0, min: Infinity, max: 0, t0: 0, win: { f: 0, s: 0 } }; // since open/reset
  let t0 = 0, t1 = 0, lastInfo = { calls: 0, triangles: 0, points: 0, lines: 0 }, lastUI = 0, lastScene = 0, frameNo = 0;
  let sceneStats = {}, lastScan = null, lastRealm = null;
  // GPU timer
  const tq = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const pending = []; let activeQ = null, gpuMs = NaN, gpuW = { s: 0, n: 0 };
  const pollGpu = () => {
    while (pending.length) {
      const p = pending[0];
      if (!gl.getQueryParameter(p.q, gl.QUERY_RESULT_AVAILABLE)) break;
      const disjoint = gl.getParameter(tq.GPU_DISJOINT_EXT);
      if (!disjoint) { const ms = gl.getQueryParameter(p.q, gl.QUERY_RESULT) / 1e6; gpuMs = ms; gpuW.s += ms; gpuW.n++; if (bench && p.rec === bench) bench.gpuAt(p.idx, ms); }
      gl.deleteQuery(p.q); pending.shift();
    }
  };

  // ---------------------------------------------------------------- instrumented update loops
  const wraps = new Map(); // def -> { obj, orig, own, st }
  const sysStats = new Map(); // id -> { def, calls, ms, hidden, off, frames(window) } + totals for bench
  const sysVis = new Map(); // id -> { hidden, off, sphere, sphereT }
  const envActive = (id) => { const e = reg.envs.find((x) => x.id === id); return e ? !!e.active?.() : true; };
  const wrapAll = () => {
    for (const def of reg.systems) {
      let obj; try { obj = def.target(); } catch { obj = null; }
      const w = wraps.get(def);
      if (w && w.obj === obj) continue;
      if (w) unwrapOne(def);
      if (!obj || typeof obj[def.method] !== 'function') continue;
      const own = Object.prototype.hasOwnProperty.call(obj, def.method), orig = obj[def.method];
      const s = sysStats.get(def.id) ?? { def, calls: 0, ms: 0, hidden: 0, off: 0, skipped: 0, T: { calls: 0, ms: 0, hidden: 0, off: 0 } }; sysStats.set(def.id, s);
      const cat = def.category;
      const wrapped = function (...args) {
        if (toggles.skip[cat]) { s.skipped++; return cat === 'character' && def.id === 'stalker' ? null : undefined; }
        const a = performance.now(); const r = orig.apply(this, args); const d = performance.now() - a;
        s.calls++; s.ms += d; const v = sysVis.get(def.id); if (v?.hidden) s.hidden++; else if (v?.off) s.off++;
        return r;
      };
      obj[def.method] = wrapped;
      wraps.set(def, { obj, orig, own });
    }
  };
  const unwrapOne = (def) => { const w = wraps.get(def); if (!w) return; if (w.own) w.obj[def.method] = w.orig; else delete w.obj[def.method]; wraps.delete(def); };
  const unwrapAll = () => { for (const def of [...wraps.keys()]) unwrapOne(def); };
  const _box = new THREE.Box3(), _sph = new THREE.Sphere(), frustum = new THREE.Frustum(), _pm = new THREE.Matrix4();
  const visChain = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const refreshSysVis = (now) => {
    for (const def of reg.systems) {
      if (!def.root) continue;
      let root = null; try { root = def.root(); } catch { /* */ }
      const v = sysVis.get(def.id) ?? { hidden: false, off: false, sphere: null, sphereT: -1e9 }; sysVis.set(def.id, v);
      if (!root || !root.isObject3D) { v.hidden = def.env ? !envActive(def.env) : false; v.off = false; continue; }
      v.hidden = !visChain(root) || (def.env ? !envActive(def.env) : false);
      if (v.hidden) { v.off = false; continue; }
      if (!v.sphere || now - v.sphereT > 3000) { _box.setFromObject(root); v.sphere = _box.isEmpty() ? null : _box.getBoundingSphere(new THREE.Sphere()); v.sphereT = now; }
      v.off = v.sphere ? !frustum.intersectsSphere(v.sphere) : false;
    }
  };

  // ---------------------------------------------------------------- scene walk (2 Hz)
  const walkScene = () => {
    let total = 0, vis = 0, inFr = 0, lightsA = 0, shadowL = 0, darkShadow = 0, castersVis = 0;
    scene.traverse(() => { total++; });
    scene.traverseVisible((o) => {
      vis++;
      if (o.isLight) { if (o.intensity > 0) lightsA++; if (o.castShadow && renderer.shadowMap.enabled) { shadowL++; if (!(o.intensity > 0)) darkShadow++; } }
      if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && camera.layers.test(o.layers)) {
        if (o.castShadow && renderer.shadowMap.enabled) castersVis++;
        if (!o.frustumCulled || (o.isSprite ? frustum.intersectsSprite(o) : frustum.intersectsObject(o))) inFr++;
      }
    });
    let charsL = 0, charsA = 0;
    for (const c of reg.characters) {
      const e = reg.envs.find((x) => x.id === c.env); if (e && e.loaded && !e.loaded()) continue;
      let list = []; try { list = c.fn() || []; } catch { /* */ }
      charsL += list.length; if (!e || e.active?.()) for (const x of list) if (visChain(x.obj)) charsA++;
    }
    const envs = reg.envs.filter((e) => (e.loaded ? e.loaded() : true)).map((e) => e.id);
    let counters = {}; for (const c of reg.counters) { try { counters[c.id] = c.fn(); } catch { counters[c.id] = null; } }
    sceneStats = { total, vis, inFr, lightsA, shadowL, darkShadow, castersVis, charsL, charsA, envs, counters };
  };

  // ---------------------------------------------------------------- per-frame hooks
  let bench = null, benchScanStart = null, benchDone = null, lastReport = null, benchSecs = 30;
  const impl = {
    frameStart(raw) {
      t0 = performance.now(); frameNo++;
      const ms = raw * 1000;
      if (ms > 0 && ms < 2000) {
        ring[ringI] = ms; ringI = (ringI + 1) % RING; ringN = Math.min(RING, ringN + 1);
        W.frames++; W.sum += ms; S.frames++; S.sum += ms; S.win.f++; S.win.s += ms;
        if (S.win.s >= 500) { const f = (S.win.f * 1000) / S.win.s; if (S.frames > S.win.f) { S.min = Math.min(S.min, f); S.max = Math.max(S.max, f); } S.win.f = 0; S.win.s = 0; }
      }
      impl._raw = ms;
      if (tq) pollGpu();
      if (frameNo % 30 === 0) wrapAll(); // pick up zones built since (lazy on phones)
    },
    preRender() {
      t1 = performance.now(); W.cpuSim += t1 - t0;
      toggles.preRender();
      if (tq && !activeQ && pending.length < 8) { const q = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, q); activeQ = { q, rec: bench, idx: bench ? bench.n : -1 }; }
    },
    postRender() {
      if (activeQ) { gl.endQuery(tq.TIME_ELAPSED_EXT); pending.push(activeQ); activeQ = null; }
      toggles.postRender();
      const t2 = performance.now(); W.cpuRnd += t2 - t1;
      const ri = renderer.info.render; lastInfo = { calls: ri.calls, triangles: ri.triangles, points: ri.points, lines: ri.lines };
      const realm = ctx.realm?.() ?? '?';
      if (bench) {
        if (realm !== lastRealm && lastRealm !== null) bench.transitions.push({ atS: +((t2 - bench.t0) / 1000).toFixed(2), from: lastRealm, to: realm });
        bench.push({ dt: impl._raw, sim: t1 - t0, rnd: t2 - t1, calls: ri.calls, tris: ri.triangles, now: t2, env: realm });
        if (t2 - bench.lastSample > 1000) { bench.lastSample = t2; sampleResources(bench, renderer, lastInfo, realm); }
        if (bench.done()) finishBench();
      }
      lastRealm = realm;
      if (t2 - lastScene > 500) { lastScene = t2; frustum.setFromProjectionMatrix(_pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); walkScene(); refreshSysVis(t2); }
      if (t2 - lastUI > 250) { lastUI = t2; updateUI(); }
    },
    open() {
      el.hidden = false; resetStats(); wrapAll(); renderToggles();
      vv?.addEventListener('resize', pin); vv?.addEventListener('scroll', pin); pin();
      if (!lastScan) { lastScan = scan(diag); renderTree(); }
    },
    close() {
      el.hidden = true; vv?.removeEventListener('resize', pin); vv?.removeEventListener('scroll', pin); if (el._pinned) { el.style.transform = ''; el._pinned = false; }
      if (bench) { bench = null; $('benchst').textContent = 'stopped (overlay closed)'; }
      toggles.restoreAll(); unwrapAll();
      if (activeQ) { gl.endQuery(tq.TIME_ELAPSED_EXT); gl.deleteQuery(activeQ.q); activeQ = null; }
      for (const p of pending) gl.deleteQuery(p.q); pending.length = 0;
      renderToggles();
    },
    systemsChanged() { if (diag.on) wrapAll(); },
    togglesChanged() { renderToggles(); },
    // --- for tests / automation
    toggles, scan: () => (lastScan = scan(diag)), get lastScan() { return lastScan; }, get lastReport() { return lastReport; },
    snapshot: () => ({ ...readout(), scene: sceneStats, gpuSupported: !!tq }),
    startBenchmark: (seconds) => startBench(seconds),
    summary: () => (lastReport ? summaryMarkdown(lastReport) : null),
    el,
  };

  function resetStats() { S.frames = 0; S.sum = 0; S.min = Infinity; S.max = 0; S.win.f = 0; S.win.s = 0; ringN = 0; ringI = 0; for (const s of sysStats.values()) s.T = { calls: 0, ms: 0, hidden: 0, off: 0, frames: 0 }; }

  // ---------------------------------------------------------------- UI (4 Hz)
  let sysView = [];
  let lastW = { cur: 0, frameMs: null, cpuSimMs: null, cpuRenderMs: null, gpuMs: null };
  function readout() {
    if (W.frames) lastW = { cur: (W.frames * 1000) / W.sum, frameMs: W.sum / W.frames, cpuSimMs: W.cpuSim / W.frames, cpuRenderMs: W.cpuRnd / W.frames, gpuMs: gpuW.n ? gpuW.s / gpuW.n : lastW.gpuMs };
    const avg = S.frames ? (S.frames * 1000) / S.sum : 0;
    return { fps: { cur: lastW.cur, avg, min: S.min === Infinity ? null : S.min, max: S.max || null }, frameMs: lastW.frameMs, cpuSimMs: lastW.cpuSimMs, cpuRenderMs: lastW.cpuRenderMs,
      gpuMs: tq ? lastW.gpuMs : 'unsupported', info: lastInfo, memory: { ...renderer.info.memory, programs: renderer.info.programs?.length ?? null }, systems: sysView };
  }
  const tag = (k) => `<span class="kd-${k === 'e' ? 'est' : k === 's' ? 'sus' : 'mea'}">${k === 'e' ? 'est' : k === 's' ? 'susp' : ''}</span>`;
  function updateUI() {
    const R = readout();
    // update-loop table: per-frame figures over the last window
    const frames = Math.max(1, W.frames);
    sysView = [...sysStats.values()].map((s) => {
      s.T.calls += s.calls; s.T.ms += s.ms; s.T.hidden += s.hidden; s.T.off += s.off; s.T.frames = (s.T.frames ?? 0) + frames;
      const row = { id: s.def.id, category: s.def.category, env: s.def.env, ms: s.ms / frames, calls: s.calls / frames, hidden: s.hidden / frames, off: s.off / frames, skipped: s.skipped > 0 };
      s.calls = 0; s.ms = 0; s.hidden = 0; s.off = 0; s.skipped = 0; return row;
    });
    const f = R.fps;
    $('grid'); el.querySelector('.kd-fpsmini').textContent = f.cur ? f.cur.toFixed(0) + ' fps' : '';
    set('fps', `${f.cur.toFixed(1)} now · ${f.avg.toFixed(1)} avg · ${f.min ? f.min.toFixed(1) : '–'} min · ${f.max ? f.max.toFixed(1) : '–'} max`);
    let p95 = 0; if (ringN) { const a = Array.from(ring.subarray(0, ringN)).sort((x, y) => x - y); p95 = a[Math.floor(a.length * 0.95)]; }
    set('ms', `${(R.frameMs ?? 0).toFixed(2)} ms avg · p95 ${p95.toFixed(1)} ms (last ${ringN})`);
    set('cpu', `update ${(R.cpuSimMs ?? 0).toFixed(2)} ms · render submit ${(R.cpuRenderMs ?? 0).toFixed(2)} ms`);
    set('gpu', tq ? (R.gpuMs == null ? 'waiting for timer queries…' : `${R.gpuMs.toFixed(2)} ms (timer query, main canvas)`) : 'unsupported (no EXT_disjoint_timer_query_webgl2)');
    const nav = ctx.navRenderer?.info?.render;
    set('calls', `${R.info.calls}${nav ? ` <span class="kd-tag">+ nav row ${nav.calls} (own context)</span>` : ''}`);
    set('tris', `${fmtN(R.info.triangles)}${R.info.points ? ` · pts ${fmtN(R.info.points)}` : ''}${R.info.lines ? ` · lines ${fmtN(R.info.lines)}` : ''}`);
    const ss = sceneStats;
    set('objs', `${fmtN(ss.total ?? 0)} total · ${fmtN(ss.vis ?? 0)} visible · ${fmtN(ss.inFr ?? 0)} in view <span class="kd-tag">(frustum, 2 Hz)</span>`);
    set('chars', `${ss.charsA ?? 0} active / ${ss.charsL ?? 0} loaded`);
    const animRan = sysView.filter((s) => (s.category === 'character' || s.category === 'environment') && s.calls > 0).length;
    set('anim', `mixers 0 <span class="kd-tag">(none: procedural rigs)</span> · ${animRan} animated systems ticking`);
    set('lights', `${ss.lightsA ?? 0} lit · ${ss.shadowL ?? 0} shadow-casting${ss.darkShadow ? ` <span class="kd-sus">(${ss.darkShadow} at intensity 0)</span>` : ''} · ${renderer.shadowMap.enabled ? `${ss.castersVis ?? 0} caster meshes` : 'shadow maps off'}`);
    set('mem', `${R.memory.geometries} geometries · ${R.memory.textures} textures · ${R.memory.programs ?? '?'} programs`);
    set('est', lastScan ? `<span class="kd-est">ESTIMATE</span> geo ${fmtMB(lastScan.totals.geoBytes)} · tex ${fmtMB(lastScan.totals.texUpBytes)} on GPU (${fmtMB(lastScan.totals.texBytes)} defined) · RT ${fmtMB(lastScan.totals.rtBytes)}` : '–');
    const sz = renderer.getDrawingBufferSize(new THREE.Vector2()); const res = toggles.resolution();
    set('res', `${sz.x}×${sz.y} · pr ${renderer.getPixelRatio().toFixed(2)} · DPR ${devicePixelRatio}${res?.adaptive ? (res.overridden ? ' · adaptive held' : ' · adaptive') : ''}`);
    set('env', `<b>${esc(ctx.realm?.() ?? '?')}</b> · loaded: ${(ss.envs ?? []).join(', ')}`);
    const c = ss.counters?.collision; set('coll', c ? `${c.obstacles} obstacles · ${c.walls} walls · ${c.grounds} grounds · ${c.dynamicBodies} moving bodies (${c.dynamicProviders} providers) · no physics engine` : 'n/a');
    const h = jsHeapMB(); set('heap', h == null ? 'unavailable (performance.memory is Chromium-only)' : `${h} MB used <span class="kd-tag">(Chromium performance.memory, coarse)</span>`);
    if (W.frames) { W.frames = 0; W.sum = 0; W.cpuSim = 0; W.cpuRnd = 0; gpuW = { s: 0, n: 0 }; }
    drawGraph();
    if ($('sysd').open) renderSystems();
    const r = toggles.resolution(); if (r) { const s = $('res'); s.max = String(Math.max(2, r.max)); if (document.activeElement !== s) s.value = String(r.pr); $('resv').textContent = `${r.pr.toFixed(2)}${r.overridden ? ` (was ${r.base.toFixed(2)})` : ''}`; }
    $('togstate').textContent = toggles.anyOn() ? 'active: ' + toggles.active().join(', ') : 'all original';
    if (bench) $('benchst').textContent = `recording… ${Math.min(bench.seconds, (performance.now() - bench.t0) / 1000).toFixed(0)} / ${bench.seconds} s`;
  }
  function drawGraph() {
    const w = graph.width, h = graph.height; g2.clearRect(0, 0, w, h);
    const y = (ms) => h - Math.min(h, (ms / 50) * h);
    g2.strokeStyle = 'rgba(255,255,255,.18)'; g2.beginPath(); g2.moveTo(0, y(16.7)); g2.lineTo(w, y(16.7)); g2.moveTo(0, y(33.3)); g2.lineTo(w, y(33.3)); g2.stroke();
    const bw = w / RING;
    for (let k = 0; k < ringN; k++) {
      const i = (ringI - ringN + k + RING) % RING, ms = ring[i];
      g2.fillStyle = ms > 33.4 ? '#e8705a' : ms > 20 ? '#e0b050' : '#7fc9a0';
      g2.fillRect((RING - ringN + k) * bw, y(ms), Math.max(1, bw - 0.3), h - y(ms));
    }
  }
  function renderSystems() {
    const L = [...sysView].sort((a, b) => b.ms - a.ms).map((s) => `${s.id.padEnd(18)} ${s.ms.toFixed(3).padStart(6)} ms ${s.calls ? '' : s.skipped ? '(paused)' : '(idle)'}${s.hidden > 0 ? ' ⚑ ticks while hidden' : ''}${s.off > 0 ? ' ⚑ ticks off-screen' : ''}`);
    $('sys').textContent = L.join('\n') + '\n\nper frame, measured with performance.now(); ⚑ hidden = its root or environment is not visible (measured); off-screen = bounds outside the view (sampled 2 Hz, suspected waste)';
  }

  // ---------------------------------------------------------------- inspector
  function renderTree() {
    const s = lastScan; if (!s) return;
    $('scaninfo').textContent = `scan took ${s.scanMs.toFixed(0)} ms · sizes are estimates`;
    const asset = (a) => `${esc(a.name)} · ${fmtN(a.tris)} tris${a.instanced ? ` ×${a.instanced} inst` : ''} · geo ${fmtMB(a.geoBytes)} · tex ${fmtMB(a.texBytes)}${a.castShadow ? ' · casts' : ''}`;
    const envs = s.envs.map((e) => `<details><summary>${esc(e.label)} ${e.active ? '<span class="kd-mea">● active</span>' : e.loaded ? '<span class="kd-sus">○ loaded, hidden</span>' : '(not loaded)'} · ${e.drawables} draws · ${fmtN(e.tris)} tris · <span class="kd-est">~${fmtMB(e.geoBytes)} geo · ~${fmtMB(e.texUpBytes)}/${fmtMB(e.texBytes)} tex (on GPU/defined)</span></summary>
      ${e.cats.map((c) => `<details><summary>${esc(c.name)} · ${c.drawables} · ${fmtN(c.tris)} tris · ~${fmtMB(c.geoBytes + c.texBytes)}</summary><div class="kd-list">${c.assets.slice(0, 30).map(asset).join('\n')}${c.assets.length > 30 ? `\n… +${c.assets.length - 30} more` : ''}</div></details>`).join('')}</details>`).join('');
    const rts = `<details><summary>render targets & shadow maps · <span class="kd-est">~${fmtMB(s.totals.rtBytes)}</span></summary><div class="kd-list">${s.renderTargets.map((r) => `${esc(r.label)} ${r.w}×${r.h} ~${fmtMB(r.bytes)}`).join('\n')}</div></details>`;
    const lights = `<details><summary>lights · ${s.lights.length} (${s.lights.filter((l) => l.castShadow).length} with shadows) · ${s.totals.shadowCasters} visible shadow casters</summary><div class="kd-list">${s.lights.map((l) => `${esc(l.name)} [${l.env}] i=${l.intensity}${l.visible ? '' : ' hidden'}${l.castShadow ? ` · shadow ${l.mapSize}² ×${l.passes}` : ''}`).join('\n')}</div></details>`;
    const post = `<details><summary>post-processing · ${s.passes.filter((p) => p.enabled).length} passes on</summary><div class="kd-list">${s.passes.map((p) => `${p.name}${p.enabled ? '' : ' (off)'}`).join('\n')}</div></details>`;
    const d = s.duplicates;
    const dups = `<details><summary>duplicates <span class="kd-sus">(suspected)</span> · geo ${d.geometries.length} · tex ${d.textures.length} · mat ${d.materials.length} · instancing ${d.instancing.length}</summary><div class="kd-list">${[
      ...d.geometries.slice(0, 12).map((x) => `geometry ×${x.count} ${esc(x.name)} [${x.env}] ~${fmtMB(x.wastedBytes)} extra`),
      ...d.textures.slice(0, 12).map((x) => `texture ×${x.count} ${esc(x.name)} ~${fmtMB(x.wastedBytes)} extra`),
      ...d.materials.slice(0, 12).map((x) => `material ×${x.count} ${esc(x.name)}`),
      ...d.instancing.slice(0, 12).map((x) => `same geo+mat ×${x.n} ${esc(x.name)} [${x.env}]`)].join('\n') || 'none found'}</div></details>`;
    $('tree').innerHTML = envs + rts + lights + post + dups;
    renderFlags();
  }
  function renderFlags() {
    const s = lastScan; if (!s) return;
    const sys = sysView.filter((x) => x.hidden > 0 && !['core', 'audio', 'ui'].includes(x.category)).map((x) => ({ kind: 'measured', text: `${x.id} keeps updating while ${x.env ?? 'its root'} is hidden (${x.ms.toFixed(3)} ms/frame)` }));
    const off = sysView.filter((x) => x.off > 0 && x.category !== 'core').map((x) => ({ kind: 'suspected', text: `${x.id} updates while off-screen` }));
    const calls = lastInfo.calls > (document.body.classList.contains('touch') ? 180 : 400) ? [{ kind: 'measured', text: `${lastInfo.calls} draw calls this frame (high)` }] : [];
    const nav = ctx.navRenderer?.info?.render; if (nav && nav.calls > 40) calls.push({ kind: 'measured', text: `the nav row renders ${nav.calls} draw calls in its own WebGL context (redrawn only when it changes)` });
    const all = [...sys, ...off, ...calls, ...s.flags];
    $('flagcount').textContent = `(${all.length})`;
    $('flags').innerHTML = all.map((f) => `<span class="kd-${f.kind === 'estimated' ? 'est' : f.kind === 'suspected' ? 'sus' : 'mea'}">[${f.kind}]</span> ${esc(f.text)}`).join('\n') || 'none';
  }

  // ---------------------------------------------------------------- toggles
  function renderToggles() {
    const box = $('tog'); box.innerHTML = '';
    for (const t of toggles.list()) {
      const avail = toggles.available(t.id), on = toggles.isOn(t.id);
      const lab = document.createElement('span'); lab.textContent = t.label;
      const b = document.createElement('button'); b.dataset.t = t.id; b.disabled = !avail && !on; b.className = on ? 'on' : '';
      b.textContent = !avail && !on ? 'unavailable' : on ? 'OFF (test)' : 'on';
      b.title = on ? 'click to restore' : 'click to disable for testing';
      b.addEventListener('click', () => { toggles.set(t.id, !toggles.isOn(t.id)); renderToggles(); });
      const note = document.createElement('span'); note.className = 'kd-note'; note.textContent = !avail && !on ? t.unavailableWhy ?? 'no such system in this build' : t.note ?? '';
      box.append(lab, b, note);
    }
  }
  $('res').addEventListener('input', (e) => { toggles.setResolution(+e.target.value); });

  // ---------------------------------------------------------------- benchmark
  function startBench(seconds) {
    benchScanStart = scan(diag); lastScan = benchScanStart; renderTree(); // (scan before recording starts: its cost never lands in the run)
    for (const s of sysStats.values()) s.T = { calls: 0, ms: 0, hidden: 0, off: 0, frames: 0 };
    bench = createRecorder(seconds); lastRealm = ctx.realm?.() ?? null;
    $('exports').hidden = true; $('sumview').hidden = true;
    return new Promise((res) => { benchDone = res; });
  }
  function finishBench() {
    const rec = bench; bench = null;
    updateUI(); // fold the last window into the totals
    const scanEnd = scan(diag); lastScan = scanEnd; renderTree();
    const systems = [...sysStats.values()].map((s) => { const fr = Math.max(1, s.T.frames); return { id: s.def.id, category: s.def.category, env: s.def.env ?? null, msPerFrame: +(s.T.ms / fr).toFixed(4), callsPerFrame: +(s.T.calls / fr).toFixed(3), hiddenCallsPerFrame: +(s.T.hidden / fr).toFixed(3), offscreenCallsPerFrame: +(s.T.off / fr).toFixed(3), hiddenPct: Math.round((100 * s.T.hidden) / fr), offscreenPct: Math.round((100 * s.T.off) / fr) }; });
    lastReport = buildReport(rec, { diag, scanStart: benchScanStart, scanEnd, systems, toggles: toggles.active(), gpuSupported: !!tq });
    $('benchst').textContent = `done: ${lastReport.performance.avgFps.value} fps avg, ${lastReport.performance.onePercentLowFps.value} 1% low`;
    $('exports').hidden = false; $('sumview').textContent = summaryMarkdown(lastReport); $('sumview').hidden = false; $('benchd').open = true;
    benchDone?.(lastReport); benchDone = null;
  }
  const download = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
  const stamp = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

  el.addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.a; if (!a) return;
    if (a === 'close') diag.close();
    else if (a === 'collapse') { el.classList.toggle('collapsed'); e.target.textContent = el.classList.contains('collapsed') ? '+' : '–'; }
    else if (a === 'reset') resetStats();
    else if (a === 'scan') { lastScan = scan(diag); renderTree(); }
    else if (a === 'restore') { toggles.restoreAll(); renderToggles(); }
    else if (a === 'd30' || a === 'd60') { benchSecs = a === 'd60' ? 60 : 30; for (const b of $('dur').children) b.classList.toggle('on', b.dataset.a === a); }
    else if (a === 'bench') { if (!bench) startBench(benchSecs); }
    else if (a === 'summary') { const v = $('sumview'); v.hidden = !v.hidden; }
    else if (a === 'json' && lastReport) download(`keatland-perf-${stamp()}.json`, JSON.stringify(lastReport, null, 2), 'application/json');
    else if (a === 'md' && lastReport) download(`keatland-perf-${stamp()}.md`, summaryMarkdown(lastReport), 'text/markdown');
    else if (a === 'txt' && lastReport) download(`keatland-perf-${stamp()}.txt`, summaryMarkdown(lastReport).replace(/\*\*/g, ''), 'text/plain');
    else if (a === 'copy' && lastReport) navigator.clipboard?.writeText(summaryMarkdown(lastReport)).then(() => { e.target.textContent = 'copied'; setTimeout(() => { e.target.textContent = 'copy'; }, 1200); }, () => { e.target.textContent = 'copy failed'; });
  });
  $('insp').addEventListener('toggle', () => { if ($('insp').open && !lastScan) { lastScan = scan(diag); renderTree(); } });
  $('flagsd').addEventListener('toggle', renderFlags);
  void capabilities;
  return impl;
}
