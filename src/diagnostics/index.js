// Performance diagnostics: the tiny always-loaded part. Holds the registries (environments, systems,
// characters, toggles, counters) and the F3 key / phone corner button; the overlay itself (./panel.js and
// friends) is a separate chunk fetched with a dynamic import the first time the tool is opened.
// While closed the only per-frame cost is three `if (diag.on)` checks in main.js's frame().
//
// Registration API (anything can call these, at any time, before or after the tool is opened):
//   diag.registerEnvironment({ id, label?, roots: () => Object3D[], loaded?: () => bool, active?: () => bool })
//   diag.registerSystem({ id, env?, category: 'character'|'environment'|'particles'|'core'|'audio'|'ui',
//                         target: () => obj|null, method?: 'update', root?: () => Object3D|null })
//       -> while the tool is open, obj[method] is wrapped to time it and see whether it ticks while its
//          root is hidden or off-screen. The 'character' / 'environment' categories are what the
//          "character animations" / "environmental animations" toggles pause.
//   diag.registerCharacters(env, () => [{ name, obj }])       counts loaded vs active characters
//   diag.registerParticles(() => Object3D[])                   extra particle objects (Points are found on their own)
//   diag.registerAtmosphere(() => Object3D[])                  sky domes / haze objects hidden by the atmosphere toggle
//   diag.registerToggle({ id, label, group?, available: () => bool, snapshot: () => any, apply: () => void,
//                         restore: (snap) => void, note? })      a custom diagnostic toggle
//   diag.registerCounter(id, () => value)                      any extra live number for the overlay
//   diag.setContext({ renderer, scene, camera, post, quality, resolution, collision, realm: () => id, ... })
//   diag.noteTransition(from, to)                              environment changes (leak snapshots)
const reg = { envs: [], systems: [], characters: [], particles: [], atmosphere: [], toggles: [], counters: [], timeUniforms: [] };
const transitions = []; // [{ t, from, to, before: {geometries, textures}, after?: {...} }] (capped)

export const diag = {
  on: false,          // true while the overlay is open: gates every per-frame hook in main.js
  impl: null,         // the loaded panel (frameStart / preRender / postRender / open / close)
  ctx: null,
  reg, transitions,
  registerEnvironment(d) { reg.envs.push(d); return d; },
  registerSystem(d) { reg.systems.push({ method: 'update', ...d }); this.impl?.systemsChanged?.(); return d; },
  registerCharacters(env, fn) { reg.characters.push({ env, fn }); },
  registerParticles(fn) { reg.particles.push(fn); },
  registerAtmosphere(fn) { reg.atmosphere.push(fn); },
  registerTimeUniform(u) { reg.timeUniforms.push(u); },
  registerToggle(d) { reg.toggles.push(d); this.impl?.togglesChanged?.(); return d; },
  registerCounter(id, fn) { reg.counters.push({ id, fn }); },
  setContext(ctx) { this.ctx = { ...(this.ctx || {}), ...ctx }; },
  /** an environment change: remember the GPU resource counts now and again once it has settled */
  noteTransition(from, to) {
    const r = this.ctx?.renderer; if (!r || from === to) return;
    const m = r.info.memory, e = { t: performance.now(), from, to, before: { geometries: m.geometries, textures: m.textures } };
    transitions.push(e); if (transitions.length > 60) transitions.shift();
    setTimeout(() => { e.after = { geometries: m.geometries, textures: m.textures }; }, 2000);
  },
  async open() {
    if (this._opening) return; // a second tap while the chunk is still arriving
    this._opening = true;
    try {
    if (!this.impl) {
      const mod = await import('./panel.js');
      this.impl = mod.createPanel(this);
    }
    if (document.pointerLockElement) document.exitPointerLock?.(); // desktop: a locked mouse cannot use the panel (click the world to lock again)
    this.impl.open(); this.on = true;
    } finally { this._opening = false; }
  },
  close() { if (!this.impl) return; this.on = false; this.impl.close(); },
  toggle() { return this.on ? this.close() : this.open(); },
  /** F3 on desktop; a small faint button on touch screens, top-left just under the nav row (the bottom edge can sit under Safari's floating toolbar); ?diag=1 opens it at load */
  install({ touch = false } = {}) {
    addEventListener('keydown', (e) => {
      if (e.code !== 'F3' && e.key !== 'F3') return;
      e.preventDefault(); this.toggle();
    });
    if (touch) {
      const st = document.createElement('style');
      st.textContent = '#diag-btn{position:fixed;left:max(8px,env(safe-area-inset-left));top:calc(env(safe-area-inset-top,0px) + 118px);z-index:30;width:24px;height:24px;padding:0;border-radius:6px;'
        + 'border:1px solid rgba(220,215,200,.25);background:rgba(10,10,12,.25);color:rgba(220,215,200,.45);font:12px/22px monospace;opacity:.35;touch-action:manipulation;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}'
        + '#diag-btn::after{content:"";position:absolute;inset:-10px}@media (min-width:501px){#diag-btn{top:calc(env(safe-area-inset-top,0px) + 138px)}}'; // a 44 px touch target around the 24 px glyph
      document.head.appendChild(st);
      const b = document.createElement('button'); b.id = 'diag-btn'; b.type = 'button'; b.setAttribute('aria-label', 'performance diagnostics');
      b.textContent = 'ƒ';
      // one toggle per tap: touchend handles it (and cancels the synthetic click); a click that still arrives right after is ignored
      let lastTouch = -1e9;
      const stop = (e) => e.stopPropagation(); // never reaches the joystick / look overlay
      b.addEventListener('touchstart', stop, { passive: true });
      b.addEventListener('touchend', (e) => { e.stopPropagation(); if (e.cancelable) e.preventDefault(); lastTouch = performance.now(); this.toggle(); }, { passive: false });
      b.addEventListener('click', (e) => { e.stopPropagation(); if (performance.now() - lastTouch < 600) return; this.toggle(); });
      for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) b.addEventListener(ev, (e) => { if (e.cancelable) e.preventDefault(); });
      document.body.appendChild(b);
    }
    if (new URLSearchParams(location.search).get('diag') === '1') this.open();
  },
};
