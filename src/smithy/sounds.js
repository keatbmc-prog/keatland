// The Smithy's sound: procedural WebAudio (no samples), placed in the room with HRTF panners and sent
// through a short tin-shed room (not the cave's long reverb). Everything is a no-op until audio starts.
//   one-shots: strike (hot / cold / bare anvil / wood), swish, clang (metal dropped), sizzle (a hot bar in
//   a bare hand), bellows, bell, lever, stone, portal, whetstone, bubble
//   loops (start on entering, stop on leaving): forge roar (intensity), quench hiss, grinder (on / load),
//   dusk (crickets, wind in the tin), the portal's breath in the hub
export function smithySounds(getAudio) {
  const A = () => { const a = getAudio(); return a?.ctx && a.master && a.noiseBuf ? a : null; };
  let room = null;
  const shed = (a) => {
    if (room?.a === a) return room.input;
    const ctx = a.ctx, input = ctx.createGain(), comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    const conv = ctx.createConvolver(), n = Math.floor(ctx.sampleRate * 1.1), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2) * (i < 400 ? i / 400 : 1); }
    conv.buffer = b; const wet = ctx.createGain(); wet.gain.value = 0.32;
    input.connect(comp); input.connect(conv); conv.connect(wet); wet.connect(comp); comp.connect(a.master);
    room = { a, input }; return input;
  };
  const out = (a, at, ref = 2.5) => { const p = a.panner(at.x, at.y, at.z, ref); p.connect(shed(a)); return p; };
  const env = (a, t, g, attack, dur, peak) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0003, t + dur); };
  const noise = (a, t, dur, type, freq, q, gain, dest, attack = 0.003) => {
    const s = a.ctx.createBufferSource(); s.buffer = a.noiseBuf; const f = a.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = a.ctx.createGain(); env(a, t, g, attack, dur, gain); s.connect(f).connect(g).connect(dest); s.start(t, Math.random() * 3); s.stop(t + dur + 0.05); return f;
  };
  const tone = (a, t, dur, type, f0, f1, gain, dest, attack = 0.002) => {
    const o = a.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = a.ctx.createGain(); env(a, t, g, attack, dur, gain); o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05); return o;
  };
  // a struck bar of steel: inharmonic partials (a free bar's modes), the higher ones dying first
  const ring = (a, t, f0, gain, dur, dest) => { [[1, 1], [2.76, 0.55], [5.4, 0.32], [8.93, 0.18], [13.3, 0.08]].forEach(([m, g], i) => tone(a, t, dur / (1 + i * 0.7), 'sine', f0 * m, f0 * m * 0.998, gain * g, dest, 0.001)); };
  const play = (fn) => (at, ...args) => { const a = A(); if (a) fn(a, a.ctx.currentTime, at, ...args); };
  const loops = {};
  const loop = (name, make) => { const a = A(); if (!a) return null; if (loops[name]?.a !== a) loops[name] = { a, ...make(a) }; return loops[name]; };
  const setG = (L, k, v, tc = 0.08) => { if (L) L[k].gain.setTargetAtTime(v, L.a.ctx.currentTime, tc); };
  const move = (L, p) => { if (!L?.pan) return; const t = L.a.ctx.currentTime; L.pan.positionX.setTargetAtTime(p.x, t, 0.05); L.pan.positionY.setTargetAtTime(p.y, t, 0.05); L.pan.positionZ.setTargetAtTime(p.z, t, 0.05); };
  return {
    /** a hammer blow. kind: 'hot' (a dull, wet tunk and a hiss of scale), 'cold' (the bar rings), 'anvil' (the bare face sings), 'soft' (wood / dirt) */
    strike: play((a, t, at, kind = 'hot', power = 1) => {
      const d = out(a, at, 3), p = power;
      if (kind === 'soft') { tone(a, t, 0.14, 'sine', 120, 60, 0.4 * p, d); noise(a, t, 0.08, 'lowpass', 600, 0.8, 0.25 * p, d); return; }
      noise(a, t, 0.025, 'highpass', 3000, 0.7, 0.35 * p, d, 0.0008); // the contact click
      if (kind === 'hot') { tone(a, t, 0.16, 'sine', 210, 110, 0.55 * p, d); ring(a, t, 690 + Math.random() * 40, 0.05 * p, 0.35, d); noise(a, t + 0.01, 0.32, 'bandpass', 5200, 1.2, 0.07 * p, d, 0.01); return; }
      if (kind === 'cold') { ring(a, t, 820 + Math.random() * 60, 0.22 * p, 1.4, d); tone(a, t, 0.08, 'sine', 300, 160, 0.3 * p, d); return; }
      ring(a, t, 1040 + Math.random() * 30, 0.3 * p, 2.6, d); ring(a, t, 1680, 0.08 * p, 1.8, d); // the anvil itself
    }),
    swish: play((a, t, at) => { const d = out(a, at, 2); const f = noise(a, t, 0.22, 'bandpass', 500, 1.5, 0.12, d, 0.06); f.frequency.exponentialRampToValueAtTime(2200, t + 0.18); }),
    /** steel dropped on something: a short, bright clatter */
    clang: play((a, t, at, gain = 1) => { const d = out(a, at, 2.5); ring(a, t, 600 + Math.random() * 500, 0.09 * gain, 0.5, d); tone(a, t + 0.06, 0.05, 'triangle', 1900, 1500, 0.05 * gain, d); noise(a, t, 0.04, 'bandpass', 2600, 2, 0.1 * gain, d, 0.001); }),
    /** a hot bar in a bare hand */
    sizzle: play((a, t, at) => { const d = out(a, at, 2); noise(a, t, 0.5, 'highpass', 3800, 0.8, 0.22, d, 0.005); tone(a, t, 0.12, 'sine', 240, 140, 0.18, d); }),
    bellows: play((a, t, at, k = 1) => { const d = out(a, at, 2.5); const f = noise(a, t, 0.7, 'lowpass', 300, 0.7, 0.3 * k, d, 0.15); f.frequency.linearRampToValueAtTime(900, t + 0.5); tone(a, t + 0.05, 0.25, 'sine', 70, 52, 0.12 * k, d, 0.05); }),
    bell: play((a, t, at) => { const d = out(a, at, 4); [[1, 0.25], [2.4, 0.14], [2.98, 0.1], [4.1, 0.06], [5.4, 0.04]].forEach(([m, g]) => tone(a, t, 2.8 / Math.sqrt(m), 'sine', 610 * m, 610 * m, g, d, 0.001)); }),
    /** the lever in the hub: a ratchet and stone dragging against stone */
    lever: play((a, t, at) => { const d = out(a, at, 3); for (let i = 0; i < 7; i++) { const tt = t + i * 0.085; tone(a, tt, 0.04, 'square', 900 - i * 40, 600, 0.05, d, 0.001); noise(a, tt, 0.03, 'bandpass', 2400, 4, 0.06, d, 0.001); } const f = noise(a, t + 0.2, 1.4, 'bandpass', 130, 1.6, 0.45, d, 0.3); f.frequency.linearRampToValueAtTime(75, t + 1.6); }),
    /** the stone opening: a deep crack, a rush of heat */
    open: play((a, t, at) => { const d = out(a, at, 6); tone(a, t, 1.6, 'sine', 62, 34, 0.9, d, 0.01); noise(a, t, 0.5, 'lowpass', 900, 0.8, 0.5, d, 0.002); const f = noise(a, t + 0.15, 2.6, 'bandpass', 220, 0.8, 0.4, d, 0.6); f.frequency.exponentialRampToValueAtTime(1400, t + 2.2); }),
    whet: play((a, t, at, k = 1) => { const d = out(a, at, 2); const f = noise(a, t, 0.28, 'bandpass', 3400, 2.5, 0.09 * k, d, 0.08); f.frequency.linearRampToValueAtTime(2200, t + 0.25); }),
    bubble: play((a, t, at) => { const d = out(a, at, 2); for (let i = 0; i < 4; i++) { const f0 = 500 + Math.random() * 700; tone(a, t + i * 0.05 + Math.random() * 0.04, 0.05, 'sine', f0, f0 * 1.7, 0.05, d, 0.004); } }),
    // the work lights: the pull chain's click (a heavier snap than the grinder switch) and the starter's tick as a tube catches
    chainClick: play((a, t, at) => { const d = out(a, at, 2); noise(a, t, 0.05, 'bandpass', 2400, 3, 0.05, d, 0.001); tone(a, t + 0.004, 0.025, 'square', 900, 600, 0.05, d, 0.001); tone(a, t + 0.09, 0.02, 'triangle', 3200, 3000, 0.012, d, 0.001); }),
    tubeTick: play((a, t, at) => { const d = out(a, at, 2); tone(a, t, 0.018, 'square', 2600 + Math.random() * 400, 2100, 0.018, d, 0.001); noise(a, t, 0.03, 'highpass', 6000, 1, 0.02, d, 0.001); }),
    switchClick: play((a, t, at) => { const d = out(a, at, 2); tone(a, t, 0.03, 'square', 1400, 900, 0.06, d, 0.001); noise(a, t, 0.02, 'highpass', 4000, 1, 0.08, d, 0.001); }),
    tick: play((a, t, at) => { const d = out(a, at, 6); tone(a, t, 0.05, 'triangle', 2400 + Math.random() * 1200, 1800, 0.03, d, 0.001); }), // the tin cooling, somewhere
    ghost: play((a, t, at) => { const d = out(a, at, 3); const f = noise(a, t, 1.2, 'bandpass', 260, 3, 0.2, d, 0.4); f.frequency.linearRampToValueAtTime(140, t + 1.1); tone(a, t, 1.2, 'sine', 55, 48, 0.18, d, 0.4); }),

    // ---- loops: the caller sets them every frame (cheap: setTargetAtTime only)
    forge(at, k) {
      const L = loop('forge', (a) => {
        const ctx = a.ctx, pan = out(a, at, 2.2), s = a.noiseSrc(); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 0.9;
        const g = ctx.createGain(); g.gain.value = 0; s.connect(lp).connect(g).connect(pan);
        const hi = ctx.createBiquadFilter(); hi.type = 'bandpass'; hi.frequency.value = 1800; hi.Q.value = 0.6; const hg = ctx.createGain(); hg.gain.value = 0; s.connect(hi).connect(hg).connect(pan);
        return { pan, g, hg, lp, src: s, next: 0 };
      });
      if (!L) return; const t = L.a.ctx.currentTime;
      setG(L, 'g', 0.22 + 0.5 * k, 0.15); setG(L, 'hg', 0.012 + 0.06 * k, 0.15); L.lp.frequency.setTargetAtTime(320 + 700 * k, t, 0.2);
      if (k > 0 && t > L.next) { L.next = t + 0.05 + Math.random() * (0.5 - 0.35 * k); const d = L.pan; tone(L.a, t, 0.02, 'triangle', 1800 + Math.random() * 2000, 900, 0.03 + 0.03 * Math.random(), d, 0.001); } // coal pops
    },
    hiss(at, k) {
      const L = loop('hiss', (a) => { const ctx = a.ctx, pan = out(a, at, 2), s = a.noiseSrc(); const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2600; const g = ctx.createGain(); g.gain.value = 0; s.connect(hp).connect(g).connect(pan); return { pan, g, src: s }; });
      if (!L) return; move(L, at); setG(L, 'g', Math.min(0.6, k * 0.5), k > 0.01 ? 0.03 : 0.25);
    },
    grinder(at, on, load) {
      const L = loop('grinder', (a) => {
        const ctx = a.ctx, pan = out(a, at, 2.4), g = ctx.createGain(); g.gain.value = 0; g.connect(pan);
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 118; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; o.connect(lp).connect(g); o.start();
        const s = a.noiseSrc(); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.8; const bg = ctx.createGain(); bg.gain.value = 0.35; s.connect(bp).connect(bg).connect(g);
        const gs = ctx.createBiquadFilter(); gs.type = 'bandpass'; gs.frequency.value = 3600; gs.Q.value = 1.2; const lg = ctx.createGain(); lg.gain.value = 0; s.connect(gs).connect(lg).connect(pan);
        return { pan, g, lg, o };
      });
      if (!L) return; const t = L.a.ctx.currentTime;
      setG(L, 'g', on ? 0.16 : 0, on ? 0.35 : 0.6); setG(L, 'lg', on ? load * 0.4 : 0, 0.05); L.o.frequency.setTargetAtTime(on ? 118 - load * 14 : 30, t, on ? 0.4 : 0.9);
    },
    rumble(at, k) {
      if (!k && !loops.cinderpeed) return;
      const L = loop('cinderpeed', (a) => {
        const ctx = a.ctx, pan = out(a, at, 12), g = ctx.createGain();
        g.gain.value = 0; g.connect(pan);
        const src = a.noiseSrc(), low = ctx.createBiquadFilter(), clatter = ctx.createBiquadFilter();
        low.type = 'lowpass'; low.frequency.value = 95;
        clatter.type = 'bandpass'; clatter.frequency.value = 620; clatter.Q.value = 0.8;
        const rattle = ctx.createGain(); rattle.gain.value = 0;
        src.connect(low).connect(g); src.connect(clatter).connect(rattle).connect(g);
        const wheel = ctx.createOscillator(), wheelGain = ctx.createGain();
        wheel.type = 'triangle'; wheel.frequency.value = 39; wheelGain.gain.value = 0.5;
        wheel.connect(wheelGain).connect(g); wheel.start();
        return { pan, g, rattle, wheel };
      });
      if (!L) return;
      move(L, at);
      setG(L, 'g', k * 1.45, 0.17); setG(L, 'rattle', k * k * 0.8, 0.1);
      L.wheel.frequency.setTargetAtTime(34 + k * 26, L.a.ctx.currentTime, 0.09);
    },
    dusk(on) {
      const L = loop('dusk', (a) => {
        const ctx = a.ctx, g = ctx.createGain(); g.gain.value = 0; g.connect(a.master);
        const s = a.noiseSrc(); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 340; bp.Q.value = 0.5; const wg = ctx.createGain(); wg.gain.value = 0.08; s.connect(bp).connect(wg).connect(g);
        const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09; const lg = ctx.createGain(); lg.gain.value = 0.05; lfo.connect(lg).connect(wg.gain); lfo.start();
        // crickets: a few chirping voices (a high tone gated by a fast square)
        for (let i = 0; i < 3; i++) {
          const o = ctx.createOscillator(); o.frequency.value = 4300 + i * 370; const cg = ctx.createGain(); cg.gain.value = 0.5;
          const gate = ctx.createOscillator(); gate.type = 'square'; gate.frequency.value = 28 + i * 5; const gg = ctx.createGain(); gg.gain.value = 0.006;
          const slow = ctx.createOscillator(); slow.type = 'square'; slow.frequency.value = 0.7 + i * 0.23; const sg = ctx.createGain(); sg.gain.value = 0.5;
          const mul = ctx.createGain(); mul.gain.value = 0.006; gate.connect(gg).connect(mul.gain); slow.connect(sg).connect(cg.gain);
          o.connect(mul).connect(cg); cg.connect(g); o.start(); gate.start(); slow.start();
        }
        return { g };
      });
      setG(L, 'g', on ? 0.5 : 0, 0.8);
    },
    portal(at, k) {
      const L = loop('portal', (a) => { const ctx = a.ctx, pan = a.panner(at.x, at.y, at.z, 3), s = a.noiseSrc(); pan.connect(a.bus); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; const g = ctx.createGain(); g.gain.value = 0; s.connect(lp).connect(g).connect(pan); const o = ctx.createOscillator(); o.frequency.value = 46; const og = ctx.createGain(); og.gain.value = 0.5; o.connect(og).connect(g); o.start(); return { pan, g }; });
      if (L) setG(L, 'g', k * 0.35, 0.3);
    },
  };
}
