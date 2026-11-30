// The woods at dusk, procedurally (no samples): a bed of crickets, a frog chorus from the pond that
// swells as you near it, the occasional bird, and the rattlesnake's dry buzz (spatialised, only up
// close). Everything routes through the shared engine's bus so the reverb and master apply.
export class EncountersAudio {
  constructor(audio) { this.a = audio; this.on = false; this.built = false; this.k = 0; this.next = 0; }
  build() {
    const a = this.a, ctx = a.ctx; if (!ctx || this.built) return; this.built = true;
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(a.bus);
    // crickets: a few pulsed sine carriers (4-5 kHz) gated by fast square LFOs
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator(); o.frequency.value = 4200 + i * 380; const g = ctx.createGain(); g.gain.value = 0;
      const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 17 + i * 5.3; const lg = ctx.createGain(); lg.gain.value = 0.012;
      const slow = ctx.createOscillator(); slow.frequency.value = 0.4 + i * 0.17; const sg = ctx.createGain(); sg.gain.value = 0.008;
      lfo.connect(lg).connect(g.gain); slow.connect(sg).connect(g.gain); o.connect(g).connect(this.out); o.start(); lfo.start(); slow.start();
    }
    // the frog chorus: band-passed noise bursts with a creaky pulse, panned at the pond
    this.pond = a.panner(0, 0, 0, 7); this.pondG = ctx.createGain(); this.pondG.gain.value = 0;
    { const s = a.noiseSrc(); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 5;
      const am = ctx.createGain(); am.gain.value = 0; const lfo = ctx.createOscillator(); lfo.type = 'sawtooth'; lfo.frequency.value = 9; const lg = ctx.createGain(); lg.gain.value = 0.5; lfo.connect(lg).connect(am.gain); lfo.start();
      const slow = ctx.createOscillator(); slow.frequency.value = 0.23; const sg = ctx.createGain(); sg.gain.value = 0.4; slow.connect(sg).connect(am.gain); slow.start();
      s.connect(bp).connect(am).connect(this.pondG).connect(this.pond).connect(this.out); }
    // the rattle: noise through a high band, gated hard and fast; silent until you're close
    this.rat = a.panner(0, 0, 0, 1.5); this.ratG = ctx.createGain(); this.ratG.gain.value = 0;
    { const s = a.noiseSrc(); const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 6500; hp.Q.value = 0.8;
      const am = ctx.createGain(); am.gain.value = 0; const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 48; const lg = ctx.createGain(); lg.gain.value = 0.5; lfo.connect(lg).connect(am.gain); lfo.start();
      s.connect(hp).connect(am).connect(this.ratG).connect(this.rat).connect(this.out); }
  }
  chirp(p) { // a bird call: a quick falling then rising whistle somewhere in the trees
    const a = this.a, ctx = a.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), pan = a.panner(p.x, p.y, p.z, 10);
    const f = 2200 + Math.random() * 1600; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.12); o.frequency.exponentialRampToValueAtTime(f * 1.1, t + 0.26);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.3);
    o.connect(g).connect(pan).connect(this.out); o.start(t); o.stop(t + 0.35);
  }
  /** per frame: on = in the woods; pond / rattle are world positions; rattle = 0..1 (how alarmed) */
  update(dt, { on, pond, rattle, rattleAt, birdsAt }) {
    const a = this.a; if (!a.ctx) return; if (on && !this.built) this.build(); if (!this.built) return;
    const ctx = a.ctx, t = ctx.currentTime;
    this.out.gain.setTargetAtTime(on ? 0.9 : 0, t, on ? 1.2 : 0.3);
    if (!on) return;
    if (pond) { this.pond.positionX.setTargetAtTime(pond.x, t, 0.1); this.pond.positionY.setTargetAtTime(pond.y, t, 0.1); this.pond.positionZ.setTargetAtTime(pond.z, t, 0.1); this.pondG.gain.setTargetAtTime(0.18, t, 0.5); }
    if (rattleAt) { this.rat.positionX.setTargetAtTime(rattleAt.x, t, 0.05); this.rat.positionY.setTargetAtTime(rattleAt.y, t, 0.05); this.rat.positionZ.setTargetAtTime(rattleAt.z, t, 0.05); }
    this.ratG.gain.setTargetAtTime((rattle || 0) * 0.3, t, rattle ? 0.04 : 0.25);
    if (t > this.next && birdsAt?.length) { this.next = t + 4 + Math.random() * 9; this.chirp(birdsAt[(Math.random() * birdsAt.length) | 0]); }
  }
}
