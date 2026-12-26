export type VisualSpeedV48 = 1 | 2 | 5;
export type CadenceMode = 'Idle' | 'Engaging' | 'Discrete' | 'Flurry' | 'Recovering';

export function flurryMode(periodMs: number, wasFlurry: boolean) {
  return periodMs < (wasFlurry ? 240 : 210);
}

// One governor per actor. Call once per paint, passing only newly arrived actions.
export class VisualActionCadenceGovernorV48 {
  private time = 0;
  private started = 0;
  private period = 0;
  private speed: VisualSpeedV48 = 1;
  private lastBeat = -Infinity;
  private pending = 0;
  private flurry = false;
  private ended = false;
  private resident = false;
  private from = 0;
  private transition = 0;
  private approach = 0;

  step(dt: number, speed: VisualSpeedV48, actions: readonly number[], options: {
    ended?: boolean; cancel?: boolean; accents?: readonly string[]; paused?: boolean; resumed?: boolean;
  } = {}) {
    if (!Number.isFinite(dt) || dt < 0 || actions.some(n => !Number.isInteger(n) || n <= 0)) throw new RangeError('Invalid visual clock or action');
    const frozen = options.paused || options.resumed;
    if (!frozen) this.time += dt;
    if (this.speed !== speed && this.period) {
      const elapsed = this.time - this.started;
      this.started = this.time - Math.min(elapsed, this.period) * this.speed / speed - Math.max(0, elapsed - this.period);
      this.period *= this.speed / speed;
      this.flurry = flurryMode(this.period, this.flurry);
    }
    this.speed = speed;
    this.interpolate();
    if (options.resumed) this.pending = 0;
    if (options.cancel) {
      this.setResident(false);
      this.pending = 0;
      this.lastBeat = -Infinity;
    } else if (!frozen) {
      for (const frames of actions) {
        this.setResident(true);
        this.started = this.time;
        this.period = frames * 40 / speed;
        this.flurry = flurryMode(this.period, this.flurry);
        this.pending++;
        this.ended = false;
      }
      if (options.ended) this.ended = true;
      if (this.ended && this.time >= this.started + this.period + 40) {
        this.setResident(false);
        this.pending = 0;
        this.lastBeat = -Infinity;
      }
    }
    const count = !frozen && (!this.flurry || this.time - this.lastBeat >= 190) ? this.pending : 0;
    if (count) {
      this.lastBeat = this.time;
      this.pending = 0;
    }
    const mode: CadenceMode = !this.resident ? (this.approach ? 'Recovering' : 'Idle')
      : this.approach < 1 ? 'Engaging' : this.flurry ? 'Flurry' : 'Discrete';
    const phase = this.period ? Math.min(1, (this.time - this.started) / this.period) : 0;
    return { mode, approach: this.approach, phase, pose: phase < 0.35 ? 'windup' : phase < 0.8 ? 'release' : 'recover',
      count, accents: frozen || options.cancel ? [] : [...new Set(options.accents)] };
  }

  private setResident(value: boolean) {
    if (this.resident === value) return;
    this.resident = value;
    this.from = this.approach;
    this.transition = this.time;
    if (!value) this.flurry = false;
  }

  private interpolate() {
    const t = Math.min(1, (this.time - this.transition) / 160);
    this.approach = this.from + (Number(this.resident) - this.from) * t * t * (3 - 2 * t);
  }
}
