// Diagnostic-only test toggles. Each one snapshots exactly what it changes and restores that snapshot
// when it is switched back off, when "restore all" is pressed, or when the overlay is closed.
// Two kinds:
//  - state toggles change a setting while on (shadow maps, post passes, collision providers)
//  - render-time toggles touch nothing persistent: they hide objects / freeze shader time only for the
//    duration of the frame's render call and put everything back right after it (so game code that
//    toggles .visible itself is never fought), or skip registered update() calls while on.
export function createToggles(diag) {
  const ctx = () => diag.ctx, reg = diag.reg;
  const state = new Map(); // id -> { on, snap }
  const skip = { character: false, environment: false };
  const rt = { particles: false, atmosphere: false, envTime: false };
  let hideList = null, hideT = 0; const saved = [];
  let fogSaved, timeSaved = [], timeFrozen = null;

  const pointsIn = (root) => { const a = []; root.traverse((o) => { if (o.isPoints) a.push(o); }); return a; };
  const particleObjs = () => { const a = pointsIn(ctx().scene); for (const f of reg.particles) { try { (f() || []).forEach((o) => o && !a.includes(o) && a.push(o)); } catch { /* */ } } return a; };
  const atmosObjs = () => { const a = []; for (const f of reg.atmosphere) { try { (f() || []).forEach((o) => o && o.isObject3D && !a.includes(o) && a.push(o)); } catch { /* */ } } return a; };
  const charSystems = () => reg.systems.filter((s) => s.category === 'character' && s.target());

  const builtins = [
    { id: 'shadows', label: 'shadows', available: () => { const r = ctx().renderer; let any = false; ctx().scene.traverse((o) => { if (o.isLight && o.castShadow) any = true; }); return r.shadowMap.enabled && any; },
      unavailableWhy: 'shadow maps are already off on this quality preset', note: 'shadow maps off (shader variants recompile once on the first flip)',
      snapshot: () => ({ enabled: ctx().renderer.shadowMap.enabled }), apply: () => { ctx().renderer.shadowMap.enabled = false; }, restore: (s) => { const sm = ctx().renderer.shadowMap; sm.enabled = s.enabled; sm.needsUpdate = true; } },
    { id: 'particles', label: 'particles', available: () => particleObjs().length > 0, note: 'spores, motes, sparks, leaf swarm: hidden for the render only',
      snapshot: () => null, apply: () => { rt.particles = true; hideList = null; }, restore: () => { rt.particles = false; hideList = null; } },
    { id: 'atmosphere', label: 'atmosphere (fog + sky)', available: () => !!ctx().scene.fog || atmosObjs().length > 0, note: 'height/bank fog and sky domes removed for the render only (fog shader variants compile once)',
      snapshot: () => null, apply: () => { rt.atmosphere = true; hideList = null; }, restore: () => { rt.atmosphere = false; hideList = null; } },
    { id: 'characters', label: 'character animations', available: () => charSystems().length > 0, note: 'procedural rigs (congregation, Moss, Keaten, Dale, stalker) stop updating; there are no AnimationMixers',
      snapshot: () => null, apply: () => { skip.character = true; }, restore: () => { skip.character = false; } },
    { id: 'post', label: 'post-processing', available: () => (ctx().post?.composer?.passes.length ?? 0) > 1, note: 'bloom, scrub, grade/grain/vignette passes off (the scene renders straight out)',
      snapshot: () => ctx().post.composer.passes.map((p) => [p, p.enabled]), apply: () => { for (const p of ctx().post.composer.passes) if (!p.isRenderPass && p.constructor.name !== 'RenderPass') p.enabled = false; }, restore: (s) => { for (const [p, e] of s) p.enabled = e; } },
    { id: 'environment', label: 'environmental animations', available: () => reg.systems.some((s) => s.category === 'environment' && s.target()), note: 'scenery updates paused and shader time frozen (gameplay timers in those systems pause too)',
      snapshot: () => null, apply: () => { skip.environment = true; rt.envTime = true; timeFrozen = reg.timeUniforms.map((u) => u.value); }, restore: () => { skip.environment = false; rt.envTime = false; timeFrozen = null; } },
  ];
  const all = () => {
    const custom = reg.toggles.filter((t) => !builtins.some((b) => b.id === t.id));
    const order = ['shadows', 'particles', 'atmosphere', 'characters', 'physics', 'post', 'environment'];
    return [...builtins, ...custom].sort((a, b) => (order.indexOf(a.id) + 99) % 99 - (order.indexOf(b.id) + 99) % 99);
  };

  // resolution
  let res = null; // { pr } snapshot while overridden
  const api = {
    skip, list: all,
    isOn: (id) => !!state.get(id)?.on,
    available(id) { const t = all().find((x) => x.id === id); try { return !!t && !!t.available(); } catch { return false; } },
    set(id, on) {
      const t = all().find((x) => x.id === id); if (!t) return false;
      const s = state.get(id);
      if (on && !s?.on) { if (!api.available(id)) return false; state.set(id, { on: true, snap: t.snapshot() }); t.apply(); }
      else if (!on && s?.on) { t.restore(s.snap); state.delete(id); }
      return true;
    },
    anyOn: () => [...state.values()].some((s) => s.on) || !!res,
    active: () => [...state.keys()].concat(res ? ['resolution'] : []),
    // render resolution (pixel ratio); the phone tier's adaptive scaler is held while overridden
    resolution: () => { const r = ctx().resolution; return r ? { pr: r.get(), base: res?.pr ?? r.get(), max: Math.max(r.max(), devicePixelRatio, res?.pr ?? 0), overridden: !!res, adaptive: r.adaptive } : null; },
    setResolution(pr) { const r = ctx().resolution; if (!r) return; if (!res) { res = { pr: r.get() }; r.lock(true); } r.set(pr); },
    restoreResolution() { const r = ctx().resolution; if (!r || !res) return; r.set(res.pr); r.lock(false); res = null; },
    restoreAll() { for (const id of [...state.keys()]) api.set(id, false); api.restoreResolution(); },
    // --- render-time hooks (only called while the overlay is open)
    preRender() {
      if (!rt.particles && !rt.atmosphere && !rt.envTime) return;
      const sc = ctx().scene;
      if ((rt.particles || rt.atmosphere) && (!hideList || performance.now() - hideT > 1000)) { hideList = [...(rt.particles ? particleObjs() : []), ...(rt.atmosphere ? atmosObjs() : [])]; hideT = performance.now(); }
      if (hideList) for (const o of hideList) { saved.push(o, o.visible); o.visible = false; }
      if (rt.atmosphere) { fogSaved = sc.fog; sc.fog = null; }
      if (rt.envTime && timeFrozen) { timeSaved = reg.timeUniforms.map((u) => u.value); reg.timeUniforms.forEach((u, i) => { u.value = timeFrozen[i]; }); }
    },
    postRender() {
      for (let i = 0; i < saved.length; i += 2) saved[i].visible = saved[i + 1];
      saved.length = 0;
      if (fogSaved !== undefined) { ctx().scene.fog = fogSaved; fogSaved = undefined; }
      if (timeSaved.length) { reg.timeUniforms.forEach((u, i) => { u.value = timeSaved[i]; }); timeSaved = []; }
    },
  };
  return api;
}
