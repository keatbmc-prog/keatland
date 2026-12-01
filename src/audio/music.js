// The soundtrack: one looping song heard everywhere, the same in every zone and across portals.
// Streamed through an <audio> element (no up-front decode, so phones don't stall) and fed into the
// engine's master gain, so it follows the master level like everything else. It is not spatial and
// skips the shared reverb and compressor. It ducks under spoken lines and dips a little during transitions.
export class Music {
  /** @param engine AudioEngine (ctx, master); `level` = the music gain at rest */
  constructor(engine, { src = './audio/soundtrack.mp3', level = 0.6, fadeIn = 2.5 } = {}) {
    this.E = engine; this.src = src; this.level = level; this.fadeIn = fadeIn;
    this.el = null; this.gain = null; this.started = false; this.duckUntil = 0; this.busy = false;
  }

  /** call inside the user gesture (after engine.start()); later calls just make sure it is playing */
  start() {
    const E = this.E; if (!E.ctx) return;
    if (this.started) { this._play(); return; }
    this.started = true;
    const el = this.el = new Audio();
    el.src = this.src; el.loop = true; el.preload = 'auto'; el.crossOrigin = 'anonymous';
    el.setAttribute('playsinline', ''); el.setAttribute('webkit-playsinline', '');
    const ctx = E.ctx;
    this.gain = ctx.createGain(); this.gain.gain.value = 0;
    try { this.node = ctx.createMediaElementSource(el); this.node.connect(this.gain); this.gain.connect(E.master); }
    catch { this.node = null; el.volume = this.level; } // no WebAudio routing: play it plain
    this._play();
    const t = ctx.currentTime; this.gain.gain.setValueAtTime(0, t); this.gain.gain.linearRampToValueAtTime(this.level, t + this.fadeIn);
    this._fadeEnd = t + this.fadeIn;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) el.pause(); else this._play();
    });
  }
  _play() { const el = this.el; if (!el || document.hidden || !el.paused) return; const p = el.play(); p?.catch?.(() => { /* retried on the next gesture */ }); }

  /** a spoken line is playing for `sec` seconds from now: sit under it */
  duck(sec) { if (!this.E.ctx) return; this.duckUntil = Math.max(this.duckUntil, this.E.ctx.currentTime + sec); this.update({ busy: this.busy, soft: this.soft }); }

  /** per frame. `busy` = a portal / zone transition is playing */
  update({ busy = false, soft = false } = {}) {
    this.busy = busy; this.soft = soft;
    if (!this.gain || !this.E.ctx) return;
    const t = this.E.ctx.currentTime;
    if (t < this._fadeEnd) return; // let the fade-in finish
    const target = this.level * (t < this.duckUntil ? 0.5 : 1) * (busy ? 0.75 : 1) * (soft ? 0.7 : 1); // -6 dB under voices, -2.5 dB in transitions, -3 dB up in the cemetery
    if (target !== this._target) { this._target = target; this.gain.gain.setTargetAtTime(target, t, target < this.gain.gain.value ? 0.25 : 0.8); }
  }
}
