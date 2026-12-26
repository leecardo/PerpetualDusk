import type { VisualSpeedV48 } from './v48VisualCadenceGovernor';

const types = {
  hero_direct: ['primary', 'inheritance', 'counter'], ally_subentity: ['ally'],
  dot_natural: ['poison', 'bleed', 'burn', 'frostbite'],
  burst_cashout: ['catalyst', 'rend', 'collapse', 'detonate'], hero_vital: ['heal', 'payment'],
};
type Category = keyof typeof types | 'gear_proc';
export interface PopInputV48 {
  targetId: string; category: Category; subtype: string; amount: number; crit?: boolean;
  x: number; y: number;
}
type Bucket = PopInputV48 & { key: string; order: number; deadline: number; count: number };
type Line = Bucket & { shown: number; offset: number; summary: boolean };
function rank(b: Bucket) {
  if (b.category === 'burst_cashout' || (b.category === 'hero_vital' && b.subtype === 'payment')) return 0;
  if (b.category === 'hero_direct') return b.crit ? 1 : 2;
  return { hero_vital: 2, gear_proc: 3, ally_subentity: 4, dot_natural: 5 }[b.category];
}
function merge(a: Bucket, b: Bucket) {
  a.amount += b.amount;
  a.count += b.count;
  a.crit ||= b.crit;
}
export function popText(line: Line) {
  const value = Math.round(line.amount);
  const sign = line.category === 'hero_vital' && line.subtype === 'heal' ? '+' : '-';
  return `${line.crit ? '✦ ' : ''}${line.summary ? '汇总' : line.subtype} ${sign}${value} ×${line.count}`;
}

// A scope is one battle/wave. Flush before replacing it; target IDs can be reused.
export class UnifiedCombatPopAggregatorV48 {
  private pending = new Map<string, Bucket>();
  private order = 0;
  private now = 0;
  private limit: number;
  lines: Line[] = [];
  displayed = 0;
  omitted = 0;
  private effects: ReadonlySet<string>;
  private report: (event: PopInputV48) => void;
  constructor(width: number, effects: ReadonlySet<string>, report: (event: PopInputV48) => void) {
    this.effects = effects;
    this.report = report;
    this.limit = width < 768 ? 8 : 12;
  }
  get waiting() { return [...this.pending.values()].reduce((sum, b) => sum + b.amount, 0); }

  tick(now: number, speed: VisualSpeedV48, events: readonly PopInputV48[] = []) {
    if (!Number.isFinite(now) || now < this.now) throw new RangeError('Invalid visual time');
    this.now = now;
    this.lines = this.lines.filter(l => now - l.shown < 560);
    this.flush(b => now >= b.deadline);
    for (const event of events) {
      if (!Number.isFinite(event.amount) || event.amount < 0) throw new RangeError('Invalid life delta');
      if (!event.amount) continue;
      const { category, targetId } = event;
      const known = category === 'gear_proc' ? this.effects.has(event.subtype) : types[category].includes(event.subtype);
      const subtype = known ? event.subtype : 'generic';
      const key = JSON.stringify([targetId, category, subtype]);
      const deadline = now + (category === 'burst_cashout' ? 120 : { 1: 200, 2: 240, 5: 300 }[speed]);
      const b = { ...event, subtype, key, deadline, order: this.order++, count: 1 };
      const old = this.pending.get(key);
      if (category === 'burst_cashout') this.show(b);
      else if (old) merge(old, b);
      else this.pending.set(key, b);
    }
  }

  death(targetId: string) { this.flush(b => b.targetId === targetId); }
  clear(exit = false) {
    if (exit) this.omitted += this.waiting;
    else this.flush(() => true);
    this.pending.clear();
    this.lines = [];
  }
  private flush(ready: (b: Bucket) => boolean) {
    const due = [...this.pending.values()].filter(ready).sort((a, b) => rank(a) - rank(b) || a.order - b.order);
    for (const b of due) {
      this.pending.delete(b.key);
      this.show(b);
    }
  }
  private show(b: Bucket) {
    const same = this.lines.find(l => l.key === b.key && (b.category !== 'burst_cashout' || this.now < l.deadline));
    if (same) {
      merge(same, b);
      this.displayed += b.amount;
      return;
    }
    const local = this.lines.filter(l => !l.summary && l.targetId === b.targetId);
    const full = local.length >= 3;
    if (full || this.lines.length >= this.limit) {
      const victim = (full ? local : [...this.lines]).filter(l => rank(l) >= 4 && rank(l) > rank(b) && this.now - l.shown >= 320)
        .sort((a, c) => rank(c) - rank(a) || c.order - a.order)[0];
      if (victim) this.lines.splice(this.lines.indexOf(victim), 1);
      else if (rank(b) >= 4 && this.fold(b)) return;
      else {
        this.omitted += b.amount;
        if (rank(b) <= 2) this.report(b);
        return;
      }
    }
    const offset = [0, -16, -32].find(y => !this.lines.some(l => !l.summary && l.targetId === b.targetId && l.offset === y)) ?? 0;
    this.lines.push({ ...b, shown: this.now, offset, summary: false });
    this.displayed += b.amount;
  }
  private fold(b: Bucket) {
    const summary = this.lines.find(l => l.summary);
    if (summary) merge(summary, b);
    else if (this.lines.length < this.limit) this.lines.push({ ...b, key: 'summary', shown: this.now, offset: 0, summary: true });
    else return false;
    this.displayed += b.amount;
    return true;
  }
}
