// The soundtrack: a small playlist heard everywhere, the same in every zone and across portals.
// Streamed through one <audio> element (no up-front decode, so phones don't stall) and fed into the
// engine's master gain, so it follows the master level like everything else. It is not spatial and
// skips the shared reverb and compressor. It ducks under spoken lines and dips a little during transitions.
const TRACKS = ['./audio/keaten-01.mp3', './audio/soundtrack.mp3', './audio/keaten-02.mp3'];

export class Music {
  /** @param engine AudioEngine (ctx, master); `level` = the music gain at rest */
  constructor(engine, { tracks = TRACKS, level = 0.6, fadeIn = 2.5 } = {}) {
    this.E = engine; this.tracks = tracks; this.index = 0; this.src = tracks[0]; this.level = level; this.fadeIn = fadeIn;
    this.el = null; this.gain = null; this.started = false; this.duckUntil = 0; this.busy = false;
  }

  /** call inside the user gesture (after engine.start()); later calls just make sure it is playing */
  start() {
    const E = this.E; if (!E.ctx) return;
    if (this.started) { this._play(); return; }
    this.started = true;
    const el = this.el = new Audio();
    el.src = this.src; el.loop = false; el.preload = 'auto'; el.crossOrigin = 'anonymous';
    el.setAttribute('playsinline', ''); el.setAttribute('webkit-playsinline', '');
    el.addEventListener('ended', () => this._advance());
    el.addEventListener('error', () => {
      // skip a failed load; ignore abort/stale events that fire when we change src
      const code = el.error?.code;
      if (code && code !== MediaError.MEDIA_ERR_ABORTED) this._advance(true);
    });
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

  /** move to the next track (or skip a failed load); wraps around the playlist */
  _advance(fromError = false) {
    const n = this.tracks.length, el = this.el; if (!el || n < 1 || this._advancing) return;
    if (fromError) { this._fails = (this._fails || 0) + 1; if (this._fails >= n) return; }
    else this._fails = 0;
    this._advancing = true;
    this.index = (this.index + 1) % n;
    this.src = this.tracks[this.index];
    el.src = this.src;
    this._play();
    this._advancing = false;
  }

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
