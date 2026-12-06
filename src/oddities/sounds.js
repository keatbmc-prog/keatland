// Little procedural one-shots for the oddities (WebAudio, no samples), placed in the room through the
// engine's panner and reverb bus. Every call is a no-op until the audio has been started.
export function oddSounds(getAudio) {
  const A = () => { const a = getAudio(); return a?.ctx && a.bus ? a : null; };
  const out = (a, at, ref = 3) => { const p = a.panner(at.x, at.y, at.z, ref); p.connect(a.bus); return p; };
  const noise = (a, t, dur, type, freq, q, gain, dest, attack = 0.004) => {
    const s = a.ctx.createBufferSource(); s.buffer = a.noiseBuf;
    const f = a.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = a.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0004, t + dur);
    s.connect(f).connect(g).connect(dest); s.start(t, Math.random() * 3); s.stop(t + dur + 0.05); return f;
  };
  const tone = (a, t, dur, type, f0, f1, gain, dest, attack = 0.004) => {
    const o = a.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = a.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0004, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05);
  };
  const play = (fn) => (at, ...args) => { const a = A(); if (a) fn(a, a.ctx.currentTime, at, ...args); };
  return {
    /** something takes the finger: a short wet suck */
    suck: play((a, t, at) => { const d = out(a, at); const f = noise(a, t, 0.22, 'bandpass', 900, 3, 0.25, d, 0.03); f.frequency.exponentialRampToValueAtTime(260, t + 0.2); tone(a, t, 0.18, 'sine', 300, 120, 0.12, d, 0.02); }),
    /** ...and lets go: a pop */
    pop: play((a, t, at) => { const d = out(a, at); tone(a, t, 0.07, 'sine', 900, 260, 0.22, d, 0.002); noise(a, t, 0.05, 'highpass', 1800, 0.7, 0.08, d, 0.002); }),
    /** a slow warm breath out of a hole */
    breath: play((a, t, at) => { const d = out(a, at); noise(a, t, 1.4, 'lowpass', 520, 0.8, 0.16, d, 0.45); }),
    /** wet movement of something soft in stone (the eye coming or going) */
    squelch: play((a, t, at, up = true) => { const d = out(a, at, 2.5); const f = noise(a, t, 0.32, 'bandpass', up ? 500 : 1100, 5, 0.12, d, 0.05); f.frequency.exponentialRampToValueAtTime(up ? 1200 : 420, t + 0.3); }),
    /** a knock from the other side of the rock (deep, muffled) */
    knock: play((a, t, at, gain = 1) => { const d = out(a, at, 4); tone(a, t, 0.22, 'sine', 120, 55, 0.5 * gain, d, 0.003); noise(a, t, 0.08, 'lowpass', 420, 1, 0.3 * gain, d, 0.002); }),
    /** a tiny tick back */
    tick: play((a, t, at) => { const d = out(a, at, 2); tone(a, t, 0.04, 'triangle', 1700, 1100, 0.1, d, 0.001); }),
    /** a stone button going in, the mechanism grinding somewhere behind */
    clunk: play((a, t, at) => { const d = out(a, at); tone(a, t, 0.12, 'square', 140, 70, 0.08, d, 0.002); const f = noise(a, t + 0.08, 0.7, 'bandpass', 180, 2, 0.18, d, 0.15); f.frequency.linearRampToValueAtTime(90, t + 0.7); }),
    /** wood dropping out of the wall and clattering */
    clatter: play((a, t, at, gain = 1) => { const d = out(a, at); for (let i = 0; i < 3; i++) { const tt = t + i * (0.07 + Math.random() * 0.05); tone(a, tt, 0.09, 'triangle', 520 + Math.random() * 300, 260, (0.16 - i * 0.04) * gain, d, 0.001); noise(a, tt, 0.05, 'bandpass', 1400, 2, 0.08 * gain, d, 0.001); } }),
    /** the mechanism, empty */
    rattle: play((a, t, at) => { const d = out(a, at); for (let i = 0; i < 5; i++) noise(a, t + i * 0.045, 0.03, 'bandpass', 2400, 4, 0.05, d, 0.001); }),
  };
}
