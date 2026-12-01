// The arrival's sound: the cemetery (soft wind in the grass and the firs, muffled birds far off in the
// fog), the fall (a scuff, the whoosh, a soft thud on the soil), and the cave (water dripping into
// pools somewhere, a low hollow resonance under the hub's drone). Built lazily on the shared engine.
export class CaveAudio {
  constructor(engine) { this.E = engine; this.ready = false; this.nextBird = 0; this.nextDrip = 0; this.mode = null; }

  _init() {
    const E = this.E, ctx = E.ctx;
    this.out = ctx.createGain(); this.out.gain.value = 1; this.out.connect(E.bus);
    // cemetery bed: wind through grass (soft, wide) and a higher hiss in the fir needles
    this.cemG = ctx.createGain(); this.cemG.gain.value = 0; this.cemG.connect(this.out);
    { const s = E.noiseSrc(); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; const g = ctx.createGain(); g.gain.value = 0.11;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.06; const lg = ctx.createGain(); lg.gain.value = 0.06; lfo.connect(lg).connect(g.gain); lfo.start();
      s.connect(lp).connect(g).connect(this.cemG); }
    { const s = E.noiseSrc(); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 0.6; const g = ctx.createGain(); g.gain.value = 0.018;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11; const lg = ctx.createGain(); lg.gain.value = 0.014; lfo.connect(lg).connect(g.gain); lfo.start();
      s.connect(bp).connect(g).connect(this.cemG); }
    this.birdBus = ctx.createBiquadFilter(); this.birdBus.type = 'lowpass'; this.birdBus.frequency.value = 2600; this.birdBus.connect(this.cemG); // muffled by the fog
    // cave bed: a low hollow resonance (filtered noise in a narrow band, slowly breathing)
    this.caveG = ctx.createGain(); this.caveG.gain.value = 0; this.caveG.connect(this.out);
    { const s = E.noiseSrc(); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 95; bp.Q.value = 6; const g = ctx.createGain(); g.gain.value = 0.5;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.045; const lg = ctx.createGain(); lg.gain.value = 0.25; lfo.connect(lg).connect(g.gain); lfo.start();
      s.connect(bp).connect(g).connect(this.caveG); }
    this.ready = true;
  }

  /** mode: 'cemetery' | 'cave' | null (somewhere else) */
  update(camera, mode) {
    const E = this.E; if (!E.ctx || !E.started) return;
    if (!this.ready) this._init();
    const ctx = E.ctx, t = ctx.currentTime;
    if (mode !== this.mode) { this.mode = mode;
      this.cemG.gain.setTargetAtTime(mode === 'cemetery' ? 1 : 0, t, mode === 'cemetery' ? 1.2 : 0.4);
      this.caveG.gain.setTargetAtTime(mode === 'cave' ? 0.35 : 0, t, 1.5); }
    if (mode === 'cemetery' && t > this.nextBird) { this.bird(); this.nextBird = t + 2.5 + Math.random() * 6; }
    if (mode === 'cave' && t > this.nextDrip) {
      const p = camera.position, a = Math.random() * 6.28, r = 3 + Math.random() * 12;
      this.drip(p.x + Math.cos(a) * r, p.y + 2 + Math.random() * 3, p.z + Math.sin(a) * r);
      this.nextDrip = t + 0.6 + Math.random() * 2.6;
    }
  }

  /** a far, soft birdcall: two or three falling notes */
  bird() {
    const ctx = this.E.ctx, t0 = ctx.currentTime, base = 2300 + Math.random() * 1400, n = 2 + (Math.random() * 3 | 0), vol = 0.012 + Math.random() * 0.016;
    const kind = Math.random();
    for (let i = 0; i < n; i++) {
      const t = t0 + i * (kind < 0.5 ? 0.16 : 0.24), f = base * (kind < 0.5 ? 1 - i * 0.06 : 1 + (i % 2) * 0.12);
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f * 1.12, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.09);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      o.connect(g).connect(this.birdBus); o.start(t); o.stop(t + 0.2);
    }
  }

  drip(x, y, z) {
    const ctx = this.E.ctx, t = ctx.currentTime, f = 900 + Math.random() * 1300;
    const pan = this.E.panner(x, y, z, 3); pan.connect(this.caveG);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.1, t + 0.06);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35 + Math.random() * 0.3, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g).connect(pan); o.start(t); o.stop(t + 0.15);
  }

  /** a foot catching: a short scrape in the grass */
  scuff() {
    if (!this.ready) return; const ctx = this.E.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.E.noiseBuf; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.8;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    s.connect(bp).connect(g).connect(this.out); s.start(t, Math.random() * 2); s.stop(t + 0.3);
  }

  /** a soft, low thud: landing on soil (or on the cave floor in the dark) */
  thud(vol = 1) {
    if (!this.ready) return; const ctx = this.E.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.22);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.42 * vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    const s = ctx.createBufferSource(); s.buffer = this.E.noiseBuf; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(0.3 * vol, t + 0.01); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g).connect(this.out); s.connect(lp).connect(ng).connect(this.out);
    o.start(t); o.stop(t + 0.5); s.start(t, Math.random() * 2); s.stop(t + 0.3);
  }
}
