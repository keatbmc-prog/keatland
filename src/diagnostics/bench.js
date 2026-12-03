// Benchmark: records every frame for N seconds while you walk around, then builds a JSON report and a
// readable summary. Every number carries a `kind`: measured (read from the browser / renderer this run),
// estimated (computed from sizes, e.g. memory), suspected (a heuristic finding), or unavailable.
import { capabilities, jsHeapMB } from './caps.js';

const M = (value, unit) => ({ value, kind: 'measured', ...(unit ? { unit } : {}) });
const E = (value, unit) => ({ value, kind: 'estimated', ...(unit ? { unit } : {}) });
const NA = (note) => ({ value: null, kind: 'unavailable', note });
const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100;
const MB = 1048576;

export function createRecorder(seconds) {
  const cap = Math.ceil(seconds * 260) + 64;
  return {
    seconds, n: 0, t0: performance.now(), startedAt: new Date().toISOString(),
    dt: new Float32Array(cap), sim: new Float32Array(cap), rnd: new Float32Array(cap), gpu: new Float32Array(cap).fill(NaN),
    calls: new Float32Array(cap), tris: new Float32Array(cap), at: new Float32Array(cap), env: new Uint8Array(cap), envNames: [],
    samples: [], lastSample: 0, transitions: [],
    push(f) {
      if (this.n >= cap) return;
      const i = this.n++;
      this.dt[i] = f.dt; this.sim[i] = f.sim; this.rnd[i] = f.rnd; this.calls[i] = f.calls; this.tris[i] = f.tris; this.at[i] = (f.now - this.t0) / 1000;
      let e = this.envNames.indexOf(f.env); if (e < 0) { e = this.envNames.length; this.envNames.push(f.env); } this.env[i] = e;
    },
    gpuAt(frameIndex, ms) { if (frameIndex >= 0 && frameIndex < this.n) this.gpu[frameIndex] = ms; },
    done() { return (performance.now() - this.t0) / 1000 >= this.seconds; },
  };
}

const stats = (arr, n) => {
  const a = Array.from(arr.subarray(0, n)).filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
  if (!a.length) return null;
  const q = (p) => a[Math.min(a.length - 1, Math.floor(p * a.length))];
  const mean = a.reduce((s, x) => s + x, 0) / a.length;
  const worst1 = a.slice(Math.floor(a.length * 0.99)); const w1 = worst1.reduce((s, x) => s + x, 0) / worst1.length;
  return { n: a.length, mean, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: a[a.length - 1], min: a[0], worst1pctMean: w1 };
};

export function buildReport(rec, { diag, scanStart, scanEnd, systems, toggles, gpuSupported }) {
  const { renderer, quality } = diag.ctx;
  const n = rec.n;
  const ft = stats(rec.dt, n);
  const sim = stats(rec.sim, n), rnd = stats(rec.rnd, n), gpu = stats(rec.gpu, n);
  const avgFps = ft ? 1000 / ft.mean : 0, low1 = ft ? 1000 / ft.worst1pctMean : 0;
  const spikeMs = ft ? Math.max(33.4, ft.p50 * 2) : 33.4;
  const spikes = [];
  for (let i = 0; i < n; i++) if (rec.dt[i] > spikeMs) spikes.push({ atS: r2(rec.at[i]), ms: r1(rec.dt[i]), env: rec.envNames[rec.env[i]], simMs: r2(rec.sim[i]), renderCpuMs: r2(rec.rnd[i]) });
  const worst = [...spikes].sort((a, b) => b.ms - a.ms).slice(0, 10);
  // per environment
  const envs = {};
  rec.envNames.forEach((name, e) => {
    const idx = []; for (let i = 0; i < n; i++) if (rec.env[i] === e) idx.push(i);
    const pick = (arr) => { const out = new Float32Array(idx.length); idx.forEach((i, k) => { out[k] = arr[i]; }); return out; };
    const d = stats(pick(rec.dt), idx.length), c = stats(pick(rec.calls), idx.length), t = stats(pick(rec.tris), idx.length), s = stats(pick(rec.sim), idx.length), g = stats(pick(rec.gpu), idx.length);
    envs[name] = {
      frames: M(idx.length), seconds: M(r1(idx.reduce((a, i) => a + rec.dt[i], 0) / 1000), 's'),
      avgFps: M(r1(1000 / d.mean), 'fps'), onePercentLowFps: M(r1(1000 / d.worst1pctMean), 'fps'), p95FrameMs: M(r1(d.p95), 'ms'),
      avgDrawCalls: M(Math.round(c.mean)), maxDrawCalls: M(c.max), avgTriangles: M(Math.round(t.mean)), maxTriangles: M(t.max),
      cpuUpdateMs: M(r2(s.mean), 'ms'), gpuMs: g ? M(r2(g.mean), 'ms') : NA(gpuSupported ? 'no timer-query results in this environment' : 'GPU timer query unsupported'),
      spikes: M(spikes.filter((x) => x.env === name).length),
    };
  });
  const lastScan = scanEnd ?? scanStart;
  const bottlenecks = findBottlenecks({ ft, sim, rnd, gpu, avgFps, spikes, envs, systems, scan: lastScan, rec, quality, renderer, scanStart, scanEnd, diag });
  const report = {
    schema: 'keatland-perf-report/1',
    legend: { measured: 'read from the browser or renderer during this run', estimated: 'computed from sizes or formulas (e.g. memory); not reported by the GPU', suspected: 'a heuristic finding worth checking, not proven', unavailable: 'this browser/device does not expose it; nothing was made up' },
    startedAt: rec.startedAt, durationS: M(r1(n ? rec.at[n - 1] : 0), 's'), frames: M(n),
    activeTestToggles: toggles.length ? { value: toggles, kind: 'measured', note: 'diagnostic toggles were on during this run: numbers are not the normal experience' } : M([]),
    performance: {
      avgFps: M(r1(avgFps), 'fps'), onePercentLowFps: { ...M(r1(low1), 'fps'), note: 'average FPS of the slowest 1% of frames' },
      frameMs: ft ? { mean: M(r2(ft.mean), 'ms'), p50: M(r2(ft.p50), 'ms'), p95: M(r2(ft.p95), 'ms'), p99: M(r2(ft.p99), 'ms'), worst: M(r1(ft.max), 'ms') } : null,
      cpuUpdateMs: sim ? { mean: M(r2(sim.mean), 'ms'), p95: M(r2(sim.p95), 'ms'), note: 'performance.now() around the simulation (all update() calls)' } : null,
      cpuRenderSubmitMs: rnd ? { mean: M(r2(rnd.mean), 'ms'), p95: M(r2(rnd.p95), 'ms'), note: 'performance.now() around render calls: JS + WebGL command submission, not GPU execution' } : null,
      gpuMs: gpu ? { mean: M(r2(gpu.mean), 'ms'), p95: M(r2(gpu.p95), 'ms'), samples: M(gpu.n), note: 'EXT_disjoint_timer_query_webgl2, main canvas only' } : NA(gpuSupported ? 'the timer query extension exists but returned no undisturbed results during the run (disjoint or not ready), so GPU time is not reported' : 'EXT_disjoint_timer_query_webgl2 is not supported here, so GPU time was not measured'),
    },
    spikes: { thresholdMs: { ...E(r1(spikeMs), 'ms'), note: 'max(33.4 ms, 2x median frame)' }, count: M(spikes.length), worst: { value: worst, kind: 'measured' } },
    environments: envs,
    resources: {
      samples: { value: rec.samples, kind: 'measured', note: 'renderer.info.memory counts each second; jsHeapMB is Chromium-only performance.memory (null elsewhere)' },
      atStart: scanStart ? scanSummary(scanStart) : null, atEnd: scanEnd ? scanSummary(scanEnd) : null,
    },
    systems: { value: systems, kind: 'measured', note: 'update() calls timed with performance.now() while the overlay was open' },
    transitions: { value: rec.transitions, kind: 'measured' },
    bottlenecks,
    recommendations: recommend(bottlenecks),
    device: capabilities(renderer, quality),
  };
  return report;
}

function scanSummary(s) {
  return {
    geometryMB: E(r2(s.totals.geoBytes / MB), 'MB'), textureMB: E(r2(s.totals.texBytes / MB), 'MB'), textureUploadedMB: { ...E(r2(s.totals.texUpBytes / MB), 'MB'), note: 'textures already uploaded to the GPU (the rest exist as canvases/images, uploaded on first draw)' }, renderTargetMB: E(r2(s.totals.rtBytes / MB), 'MB'),
    drawables: M(s.totals.drawables), totalTriangles: M(s.totals.tris),
    perEnvironment: Object.fromEntries(s.envs.map((e) => [e.id, { loaded: M(e.loaded), active: M(e.active), drawables: M(e.drawables), triangles: M(e.tris), geometryMB: E(r2(e.geoBytes / MB), 'MB'), textureMB: E(r2(e.texBytes / MB), 'MB'), textureUploadedMB: E(r2(e.texUpBytes / MB), 'MB') }])),
    flags: s.flags.map((f) => ({ text: f.text, area: f.area, kind: f.kind })),
  };
}

function findBottlenecks({ ft, sim, rnd, gpu, avgFps, spikes, envs, systems, scan, rec, renderer, scanStart, scanEnd }) {
  const out = []; if (!ft) return out;
  const frame = ft.mean, cpu = (sim?.mean ?? 0) + (rnd?.mean ?? 0);
  if (gpu && gpu.mean > frame * 0.75) out.push({ id: 'gpu-bound', kind: 'measured', wasted: false, title: `GPU-bound: GPU time ${r1(gpu.mean)} ms of a ${r1(frame)} ms frame`, evidence: 'timer query' });
  else if (cpu > frame * 0.6) out.push({ id: 'cpu-bound', kind: 'measured', wasted: false, title: `CPU-bound: update ${r1(sim.mean)} ms + render submit ${r1(rnd.mean)} ms of a ${r1(frame)} ms frame`, evidence: 'performance.now()' });
  else if (!gpu && avgFps < 55) out.push({ id: 'gpu-bound?', kind: 'suspected', wasted: false, title: `Probably GPU / fill-rate bound: the CPU is busy only ${r1(cpu)} ms of a ${r1(frame)} ms frame (GPU time not measurable here)`, evidence: 'CPU time much lower than frame time' });
  const top = [...systems].sort((a, b) => b.msPerFrame - a.msPerFrame).slice(0, 3).filter((s) => s.msPerFrame > 0.25);
  for (const s of top) out.push({ id: 'system:' + s.id, kind: 'measured', wasted: false, title: `${s.id} update costs ${r2(s.msPerFrame)} ms per frame`, evidence: 'instrumented update()' });
  const hidden = systems.filter((s) => s.hiddenCallsPerFrame > 0.5 && s.category !== 'core' && s.category !== 'audio' && s.category !== 'ui');
  if (hidden.length) {
    const ms = hidden.reduce((n, s) => n + s.msPerFrame * (s.hiddenCallsPerFrame / Math.max(1e-6, s.callsPerFrame)), 0);
    out.push({ id: 'hidden-updates', kind: 'measured', wasted: true, title: `${hidden.length} systems kept updating while hidden (~${r2(ms)} ms/frame): ${hidden.map((s) => s.id).join(', ')}`, evidence: 'update() ran while its root (or its environment) was not visible' });
  }
  const off = systems.filter((s) => s.offscreenCallsPerFrame > 0.5 && s.category !== 'core');
  if (off.length) out.push({ id: 'offscreen-updates', kind: 'suspected', wasted: true, title: `${off.length} systems updated while off-screen: ${off.map((s) => s.id).join(', ')}`, evidence: 'root bounds outside the view frustum (sampled at 2 Hz)' });
  for (const [name, e] of Object.entries(envs)) if (e.maxDrawCalls.value > (diagMobile(renderer) ? 180 : 400)) out.push({ id: 'drawcalls:' + name, kind: 'measured', wasted: false, title: `${name}: up to ${e.maxDrawCalls.value} draw calls per frame (avg ${e.avgDrawCalls.value})`, evidence: 'renderer.info.render.calls' });
  if (spikes.length) {
    const near = spikes.filter((sp) => rec.transitions.some((t) => Math.abs(t.atS - sp.atS) < 1.5)).length;
    out.push({ id: 'spikes', kind: 'measured', wasted: false, title: `${spikes.length} frame spikes (worst ${r1(Math.max(...spikes.map((s) => s.ms)))} ms)${near ? `, ${near} within 1.5 s of an environment change (shader compiles / zone builds suspected)` : ''}`, evidence: 'frame times' });
  }
  const s = scanEnd ?? scan;
  if (s) {
    for (const f of s.flags) {
      if (f.area === 'environments') out.push({ id: 'hidden-env', kind: 'measured', wasted: true, title: f.text, evidence: 'inspector' });
      if (f.area === 'lights' && /intensity 0/.test(f.text)) out.push({ id: 'dark-shadow', kind: 'measured', wasted: true, title: f.text, evidence: 'inspector' });
      if (f.area === 'duplicates' || f.area === 'draw calls') out.push({ id: 'dupe', kind: 'suspected', wasted: true, title: f.text, evidence: 'inspector (sampled hashes)' });
      if (f.area === 'leaks') out.push({ id: 'leak', kind: 'suspected', wasted: true, title: f.text, evidence: 'renderer.info.memory across transitions' });
      if (f.area === 'shaders') out.push({ id: 'programs', kind: 'measured', wasted: true, title: f.text, evidence: 'renderer.info.programs' });
      if (f.area === 'post' || (f.area === 'lights' && !/intensity 0/.test(f.text))) out.push({ id: 'fx', kind: 'estimated', wasted: false, title: f.text, evidence: 'inspector' });
    }
  }
  if (scanStart && scanEnd) {
    const dg = scanEnd.totals.geoBytes - scanStart.totals.geoBytes, dtx = scanEnd.totals.texBytes - scanStart.totals.texBytes;
    if (dg + dtx > 8 * MB) out.push({ id: 'growth', kind: 'estimated', wasted: false, title: `Resident geometry+textures grew ~${r1((dg + dtx) / MB)} MB during the run (zones built on the way, or not released)`, evidence: 'inspector scans before/after' });
  }
  return out;
}
const diagMobile = (renderer) => renderer.getPixelRatio() < 1.3 && Math.min(innerWidth, innerHeight) < 600;

function recommend(bn) {
  const recs = [];
  const add = (priority, title, why, kind, visualCost) => recs.push({ priority, title, why, kind, visualCost });
  for (const b of bn) {
    if (b.id === 'hidden-updates') add(1, 'Skip update() for systems whose environment is not the current one', b.title, b.kind, 'none');
    if (b.id === 'dark-shadow') add(1, 'Turn castShadow off on lights while their intensity is 0', b.title, b.kind, 'none');
    if (b.id === 'offscreen-updates') add(2, 'Throttle or skip animation updates for off-screen objects (keep the state, drop the per-frame work)', b.title, b.kind, 'none');
    if (b.id === 'dupe' && /InstancedMesh/.test(b.title)) add(2, 'Merge repeated meshes into an InstancedMesh', b.title, b.kind, 'none');
    else if (b.id === 'dupe') add(3, 'Share identical geometries / textures / materials', b.title, b.kind, 'none');
    if (b.id === 'leak') add(2, 'Dispose geometries / textures when leaving an environment that rebuilds them', b.title, b.kind, 'none');
    if (b.id === 'hidden-env') add(4, 'Consider unloading (disposing) far-away environments on memory-tight devices, rebuilding on approach as phones already do', b.title, b.kind, 'none (a build hitch on return)');
    if (b.id === 'programs') add(3, 'Share shader variants: materials that differ only in uniforms can use one program (fewer compile hitches)', b.title, b.kind, 'none');
    if (b.id === 'spikes') add(3, 'Precompile shaders / prebuild zones away from transitions so the first frames after a change do not hitch', b.title, b.kind, 'none');
    if (b.id.startsWith('system:')) add(3, `Profile ${b.id.slice(7)}: cache per-frame allocations and work that does not change every frame`, b.title, b.kind, 'none');
    if (b.id.startsWith('drawcalls:')) add(3, 'Reduce draw calls by merging static meshes that share a material (no visual change)', b.title, b.kind, 'none');
    if (b.id === 'fx') add(5, 'Only if still short of budget after the above: tune shadow map size or bloom resolution', b.title, b.kind, 'some');
    if (b.id === 'gpu-bound' || b.id === 'gpu-bound?') add(6, 'Last resort on weak GPUs: a lower render scale (the resolution slider shows the gain)', b.title, b.kind, 'some');
  }
  const seen = new Set();
  return recs.filter((r) => (seen.has(r.title) ? false : seen.add(r.title))).sort((a, b) => a.priority - b.priority).map((r, i) => ({ rank: i + 1, ...r }));
}

export function sampleResources(rec, renderer, info, env) {
  const m = renderer.info.memory;
  rec.samples.push({ atS: r1((performance.now() - rec.t0) / 1000), env, geometries: m.geometries, textures: m.textures, programs: renderer.info.programs?.length ?? null, calls: info.calls, triangles: info.triangles, jsHeapMB: jsHeapMB() });
}

const v = (x) => (x == null ? 'n/a' : typeof x === 'object' && 'value' in x ? (x.value == null ? `unavailable (${x.note ?? ''})` : `${typeof x.value === 'object' ? JSON.stringify(x.value) : x.value}${x.unit ? ' ' + x.unit : ''} [${x.kind}]`) : String(x));

export function summaryMarkdown(R) {
  const L = [];
  L.push('# Keatland performance report', '', `Recorded ${R.startedAt}, ${v(R.durationS)}, ${v(R.frames)} frames.`, '');
  L.push('Tags: [measured] read from the browser/renderer; [estimated] computed from sizes; [suspected] heuristic, worth checking; unavailable = not exposed here (nothing was made up).', '');
  if (R.activeTestToggles.value.length) L.push(`**Test toggles were on during this run:** ${R.activeTestToggles.value.join(', ')}.`, '');
  const P = R.performance;
  L.push('## Frame rate', `- Average FPS: ${v(P.avgFps)}`, `- 1% low FPS: ${v(P.onePercentLowFps)}`);
  if (P.frameMs) L.push(`- Frame time: mean ${v(P.frameMs.mean)}, p95 ${v(P.frameMs.p95)}, p99 ${v(P.frameMs.p99)}, worst ${v(P.frameMs.worst)}`);
  if (P.cpuUpdateMs) L.push(`- CPU update: mean ${v(P.cpuUpdateMs.mean)}, p95 ${v(P.cpuUpdateMs.p95)}`);
  if (P.cpuRenderSubmitMs) L.push(`- CPU render submit: mean ${v(P.cpuRenderSubmitMs.mean)} (JS + WebGL calls, not GPU execution)`);
  L.push(`- GPU time: ${P.gpuMs.value === null ? 'unavailable: ' + P.gpuMs.note : `mean ${v(P.gpuMs.mean)}, p95 ${v(P.gpuMs.p95)}`}`, '');
  L.push('## Frame-time spikes', `- Threshold ${v(R.spikes.thresholdMs)}; ${v(R.spikes.count)}`);
  for (const s of R.spikes.worst.value.slice(0, 6)) L.push(`  - ${s.ms} ms at ${s.atS} s in ${s.env} (update ${s.simMs} ms, render submit ${s.renderCpuMs} ms)`);
  L.push('', '## Per environment');
  for (const [k, e] of Object.entries(R.environments)) L.push(`- **${k}**: ${e.seconds.value} s, avg ${e.avgFps.value} fps, 1% low ${e.onePercentLowFps.value} fps, draw calls avg ${e.avgDrawCalls.value} / max ${e.maxDrawCalls.value}, triangles avg ${e.avgTriangles.value.toLocaleString()}, update ${e.cpuUpdateMs.value} ms, GPU ${e.gpuMs.value ?? 'unavailable'} [measured]`);
  const res = R.resources.atEnd ?? R.resources.atStart;
  if (res) {
    L.push('', '## Resources', `- Geometry ~${res.geometryMB.value} MB, textures ~${res.textureMB.value} MB defined of which ~${res.textureUploadedMB.value} MB uploaded to the GPU, render targets ~${res.renderTargetMB.value} MB [estimated]`, `- ${res.drawables.value} drawables, ${res.totalTriangles.value.toLocaleString()} triangles loaded across all environments [measured]`);
    for (const [k, e] of Object.entries(res.perEnvironment)) L.push(`  - ${k}: ${e.loaded.value ? (e.active.value ? 'active' : 'loaded, hidden') : 'not loaded'}, ${e.drawables.value} drawables, ~${e.geometryMB.value} MB geo + ~${e.textureMB.value} MB tex (~${e.textureUploadedMB.value} MB uploaded) [estimated]`);
    const last = R.resources.samples.value.at(-1); if (last) L.push(`- renderer.info.memory at end: ${last.geometries} geometries, ${last.textures} textures, ${last.programs} shader programs [measured]${last.jsHeapMB != null ? `; JS heap ${last.jsHeapMB} MB (Chromium performance.memory) [measured]` : ''}`);
  }
  L.push('', '## Busiest systems (update time per frame) [measured]');
  for (const s of [...R.systems.value].sort((a, b) => b.msPerFrame - a.msPerFrame).slice(0, 8)) L.push(`- ${s.id} (${s.category}${s.env ? ', ' + s.env : ''}): ${s.msPerFrame} ms${s.hiddenCallsPerFrame > 0 ? `, ran while hidden ${s.hiddenPct}% of frames` : ''}${s.offscreenCallsPerFrame > 0 ? `, off-screen ${s.offscreenPct}%` : ''}`);
  L.push('', '## Identified bottlenecks');
  if (!R.bottlenecks.length) L.push('- none found');
  for (const b of R.bottlenecks) L.push(`- [${b.kind}]${b.wasted ? ' (wasted work)' : ''} ${b.title}`);
  L.push('', '## Recommendations (removing wasted work first, visual trade-offs last)');
  for (const r of R.recommendations) L.push(`${r.rank}. ${r.title} (visual cost: ${r.visualCost}) [${r.kind}]  \n   ${r.why}`);
  L.push('', '## Device, browser, renderer');
  for (const [k, x] of Object.entries(R.device)) L.push(`- ${k}: ${v(x)}`);
  return L.join('\n');
}
