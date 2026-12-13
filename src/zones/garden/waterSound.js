// A short, seamless noise bed for the fall. Audio starts with the visitor's entry gesture.
export function waterSound(audio = null) {
  let ctx, level, filter, pan;
  function start() {
    if (ctx) {
      if (!audio) void ctx.resume().catch(() => {});
      return;
    }
    const Context = window.AudioContext || window.webkitAudioContext;
    ctx = audio ? audio.ctx : Context && new Context();
    if (!ctx) return;
    const output = audio?.master ?? ctx.destination;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate),
      samples = buf.getChannelData(0);
    let smoothed = 0;
    for (let i = 0; i < samples.length; i++) {
      smoothed = smoothed * 0.74 + (Math.random() * 2 - 1) * 0.26;
      samples[i] = smoothed;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    level = ctx.createGain();
    level.gain.value = 0;
    pan = ctx.createStereoPanner?.();
    noise.connect(filter).connect(level);
    if (pan) level.connect(pan).connect(output);
    else level.connect(output);
    noise.start();
    if (!audio) void ctx.resume().catch(() => {});
  }
  function update(position, yaw) {
    if (ctx?.state !== 'running') return;
    const dx = 3.48 - position.x,
      dz = 2.65 - position.z,
      d = Math.hypot(dx, dz);
    const cave = position.z < 1.75 && position.z > -4.3 && Math.abs(position.x) < 3.8;
    level.gain.setTargetAtTime(0.17 / (1 + d * 0.24), ctx.currentTime, 0.22);
    filter.frequency.setTargetAtTime(cave ? 1150 : 3300, ctx.currentTime, 0.22);
    if (pan)
      pan.pan.setTargetAtTime(
        (Math.cos(yaw) * dx - Math.sin(yaw) * dz) / Math.max(1.0, d),
        ctx.currentTime,
        0.2,
      );
  }
  function splash() {
    if (ctx?.state !== 'running') return;
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      now = ctx.currentTime;
    osc.frequency.setValueAtTime(390, now);
    osc.frequency.exponentialRampToValueAtTime(94, now + 0.14);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain).connect(audio?.master ?? ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }
  function suspend() {
    if (audio && ctx) level.gain.setTargetAtTime(0, ctx.currentTime, 0.09);
    else void ctx?.suspend().catch(() => {});
  }
  return { start, update, splash, suspend };
}
