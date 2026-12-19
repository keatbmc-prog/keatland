import { playerStorage } from '../../core/playerStorage.js';
// Each checkpoint owns timed steps. All actions in a step run together.
export class SceneDirector {
  constructor({ id, beats, actions, restore, eligible = () => true }) {
    this.key = `keatland:scene:${id}`;
    Object.assign(this, { beats, actions, restore, eligible });
    this.index = 0;
    this.running = false;
    this.hasCompleted = false;
    this.active = [];
    try {
      const saved = JSON.parse(playerStorage.getItem(this.key));
      const checkpoint = saved?.checkpoint;
      this.hasCompleted = saved?.completed === true || checkpoint === 'complete';
      this.index = checkpoint === 'complete' ? beats.length : Math.max(0, beats.findIndex(beat => beat.id === checkpoint));
    } catch { /* storage is optional */ }
    this.restore(this.checkpoint);
  }

  get complete() { return this.index === this.beats.length; }
  get checkpoint() { return this.beats[this.index]?.id ?? 'complete'; }

  start(context, { replay = false } = {}) {
    if (this.running || (!replay && this.complete) || !this.eligible(context)) return false;
    if (replay) {
      this.index = 0;
      this.save();
    }
    this.restore(this.checkpoint);
    this.running = true;
    this.step = -1;
    this.next(context);
    return true;
  }

  seek(checkpoint) {
    const index = checkpoint === 'complete' ? this.beats.length : this.beats.findIndex(beat => beat.id === checkpoint);
    if (index < 0) return false;
    this.suspend();
    this.index = index;
    this.hasCompleted = this.complete;
    this.restore(this.checkpoint);
    return true;
  }

  save() {
    try { playerStorage.setItem(this.key, JSON.stringify({ checkpoint: this.checkpoint, completed: this.hasCompleted })); }
    catch { /* storage is optional */ }
  }

  finishStep(interrupted = false) {
    for (const action of this.active) action.finish?.(interrupted);
    this.active = [];
  }

  suspend() {
    if (!this.running) return;
    this.finishStep(true);
    this.running = false;
    this.restore(this.checkpoint);
  }

  next(context) {
    this.finishStep();
    let beat = this.beats[this.index];
    if (++this.step === beat.steps.length) {
      this.index++;
      this.hasCompleted ||= this.complete;
      this.save();
      beat = this.beats[this.index];
      if (!beat || (beat.attended && !this.eligible(context))) {
        this.running = false;
        return;
      }
      this.step = 0;
    }
    const step = beat.steps[this.step];
    this.elapsed = 0;
    this.active = (step.actions ?? []).map(({ type, ...data }) => this.actions[type](data, context) ?? {});
    this.duration = Math.max(step.seconds ?? 0, ...this.active.map(action => action.duration ?? 0));
  }

  update(dt, context) {
    while (this.running) {
      // Catch up captions to the audio clock after a dropped frame.
      const elapsed = Math.max(this.elapsed + dt, ...this.active.map(action => action.clock?.() ?? 0));
      const delta = Math.min(elapsed, this.duration) - this.elapsed;
      this.elapsed += delta;
      for (const action of this.active) action.update?.(delta, this.elapsed, context);
      if (this.elapsed < this.duration) return;
      dt -= delta;
      this.next(context);
      if (dt <= 0) return;
    }
  }
}
