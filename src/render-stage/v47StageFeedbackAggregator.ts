/**
 * PerpetualDusk V4.7 · M06 Pure Stage Feedback State Machine & 200ms (`5F`) DoT Floating-Text Aggregator
 * (`src/render-stage/v47StageFeedbackAggregator.ts`)
 *
 * - Zero mutation of `SimBattleWorldV4`, `rng`, or simulation state (`表现开关不改变结算`).
 * - Deduplicates action visuals by `(rootId, targetId, visualKind)`.
 * - Aggregates natural DoT ticks in a 200ms (`5` frames at `25 FPS`) window by `(targetId, sourceCategory, element)`,
 *   summing exact unrounded mitigated float damage before display rounding, flushing on target death,
 *   and keeping catalysis, bleed rend, heal, and life payment separate.
 */

import type { CombatEventV4, SimBattleWorldV4 } from '../core-sim/v4/index.js';
import type { IndependentEffectsV4 } from '../core-sim/v4/runtime/frameAilmentAndDefenseV43.js';

export const DOT_AGG_WINDOW_FRAMES_V47 = 5;
export const MAX_ACTIVE_POPS_V47 = 18;
export const MAX_SEEN_VISUAL_KEYS_V47 = 256;

export type StageVisualKindV47 =
  | 'plague_seed'
  | 'plague_catalysis'
  | 'plague_catalysis_splash'
  | 'toxin_extract_catalysis'
  | 'self_life_pay'
  | 'bleed_rend'
  | 'septic_catalysis'
  | 'hammer_recall'
  | 'persistent_renew';

export type FloatingPopKindV47 = 'dot' | 'catalysis' | 'bleed_rend' | 'heal' | 'life_pay' | 'direct';

export interface AggregatedPopEmitV47 {
  readonly kind: FloatingPopKindV47;
  readonly targetId: string;
  readonly sourceCategory?: string;
  readonly element?: string;
  readonly rawAmount: number;
  readonly roundedAmount: number;
  readonly text: string;
  readonly color: string;
  readonly x: number;
  readonly lane: number;
  readonly ttl: number;
  readonly maxTtl: number;
  readonly big?: boolean;
}

interface PendingDotBucketV47 {
  readonly key: string;
  readonly targetId: string;
  readonly sourceCategory: string;
  readonly element: string;
  rawDamageSum: number;
  readonly startFrame: number;
  readonly dueFrame: number;
}

export interface CatalysisRingInstanceV47 {
  readonly targetId: string;
  rootId: string;
  age: number;
  maxAge: number;
  scale: number;
  reverse: boolean;
}

export interface BleedRendSlashInstanceV47 {
  readonly rootId: string;
  readonly targetId: string;
  age: number;
  readonly maxAge: number;
  hasSepticGreenRing: boolean;
}

export interface SelfLifePayCueV47 {
  readonly rootId: string;
  age: number;
  readonly maxAge: number;
  readonly paidAmount: number;
}

export interface HammerRecallCueV47 {
  readonly rootId: string;
  age: number;
  readonly maxAge: number;
}

export type CoordResolverV47 = (targetId: string) => { readonly x: number; readonly lane: number };

const DOT_ELEMENT_COLOR_V47: Readonly<Record<string, string>> = Object.freeze({
  poison: '#84cc16',
  phys: '#fb7185',
  fire: '#fb923c',
  cold: '#7dd3fc',
  light: '#fde047',
  magic: '#c084fc',
});

export class StageFeedbackAggregatorV47 {
  private readonly dotBuckets = new Map<string, PendingDotBucketV47>();
  private readonly seenKeys = new Set<string>();
  private readonly seenKeyOrder: string[] = [];
  readonly catalysisRingsByTarget = new Map<string, CatalysisRingInstanceV47>();
  readonly bleedRendSlashes: BleedRendSlashInstanceV47[] = [];
  readonly selfLifePayCues: SelfLifePayCueV47[] = [];
  readonly hammerRecallCues: HammerRecallCueV47[] = [];
  readonly renewHighlights = new Map<string, number>();
  private readonly prevPersistentEndByUid = new Map<string, number>();
  private lastWaveEnemySig = '';
  private lastHeroWasControlled = false;
  lastTelemetry = {
    activeMistTargets: 0,
    activeCatalysisRings: 0,
    activeBleedSlashes: 0,
    activeSelfLifePayCues: 0,
    pendingDotBuckets: 0,
    fallbackDrawsCount: 0,
  };

  tryClaimVisual(rootId: string, targetId: string, kind: StageVisualKindV47): boolean {
    const key = `${rootId}|${targetId}|${kind}`;
    if (this.seenKeys.has(key)) return false;
    this.seenKeys.add(key);
    this.seenKeyOrder.push(key);
    if (this.seenKeyOrder.length > MAX_SEEN_VISUAL_KEYS_V47) {
      const oldest = this.seenKeyOrder.shift();
      if (oldest) this.seenKeys.delete(oldest);
    }
    return true;
  }

  resetOnBoundary(reason: 'wave_change' | 'hero_death' | 'hero_switch' | 'stage_exit' | 'hard_control'): void {
    if (reason === 'hard_control') return;
    this.dotBuckets.clear();
    this.catalysisRingsByTarget.clear();
    this.bleedRendSlashes.length = 0;
    this.selfLifePayCues.length = 0;
    this.hammerRecallCues.length = 0;
    this.renewHighlights.clear();
    this.prevPersistentEndByUid.clear();
    this.seenKeys.clear();
    this.seenKeyOrder.length = 0;
    this.lastWaveEnemySig = '';
    this.lastHeroWasControlled = false;
  }

  recordNaturalDotTick(frame: number, targetId: string, sourceCategory: string, element: string, rawMitigatedDamage: number): void {
    if (!(rawMitigatedDamage > 0) || !targetId) return;
    const key = `${targetId}|${sourceCategory}|${element}`;
    const existing = this.dotBuckets.get(key);
    if (existing && frame < existing.dueFrame) {
      existing.rawDamageSum += rawMitigatedDamage;
      return;
    }
    this.dotBuckets.set(key, {
      key,
      targetId,
      sourceCategory,
      element,
      rawDamageSum: rawMitigatedDamage,
      startFrame: frame,
      dueFrame: frame + DOT_AGG_WINDOW_FRAMES_V47,
    });
  }

  flushDueDotBuckets(frame: number, resolveCoord: CoordResolverV47): AggregatedPopEmitV47[] {
    const out: AggregatedPopEmitV47[] = [];
    for (const [k, b] of this.dotBuckets.entries()) {
      if (frame >= b.dueFrame) {
        this.dotBuckets.delete(k);
        out.push(this.buildDotPop(b, resolveCoord));
      }
    }
    return out;
  }

  flushTargetOnDeath(targetId: string, resolveCoord: CoordResolverV47): AggregatedPopEmitV47[] {
    const out: AggregatedPopEmitV47[] = [];
    for (const [k, b] of this.dotBuckets.entries()) {
      if (b.targetId === targetId) {
        this.dotBuckets.delete(k);
        out.push(this.buildDotPop(b, resolveCoord));
      }
    }
    this.catalysisRingsByTarget.delete(targetId);
    return out;
  }

  private buildDotPop(b: PendingDotBucketV47, resolveCoord: CoordResolverV47): AggregatedPopEmitV47 {
    const rounded = Math.max(1, Math.round(b.rawDamageSum));
    const coord = resolveCoord(b.targetId);
    return {
      kind: 'dot',
      targetId: b.targetId,
      sourceCategory: b.sourceCategory,
      element: b.element,
      rawAmount: b.rawDamageSum,
      roundedAmount: rounded,
      text: `-${rounded.toLocaleString()}`,
      color: DOT_ELEMENT_COLOR_V47[b.element] ?? '#a3e635',
      x: coord.x,
      lane: coord.lane,
      ttl: 24,
      maxTtl: 24,
    };
  }

  triggerCatalysisRing(
    rootId: string,
    targetId: string,
    opts: { readonly scale?: number; readonly reverse?: boolean; readonly amount?: number } = {},
    resolveCoord?: CoordResolverV47,
  ): AggregatedPopEmitV47 | null {
    const kind: StageVisualKindV47 = opts.reverse
      ? 'toxin_extract_catalysis'
      : (opts.scale && opts.scale < 0.9 ? 'plague_catalysis_splash' : 'plague_catalysis');
    if (!this.tryClaimVisual(rootId, targetId, kind)) return null;
    const prev = this.catalysisRingsByTarget.get(targetId);
    if (prev) {
      prev.rootId = rootId;
      prev.age = 0;
      prev.maxAge = 16;
      prev.scale = opts.scale ?? 1;
      prev.reverse = Boolean(opts.reverse);
    } else {
      if (this.catalysisRingsByTarget.size >= 12) {
        const firstKey = this.catalysisRingsByTarget.keys().next().value;
        if (firstKey) this.catalysisRingsByTarget.delete(firstKey);
      }
      this.catalysisRingsByTarget.set(targetId, {
        targetId, rootId, age: 0, maxAge: 16, scale: opts.scale ?? 1, reverse: Boolean(opts.reverse),
      });
    }
    if (opts.amount && opts.amount > 0 && resolveCoord) {
      const rounded = Math.max(1, Math.round(opts.amount));
      const c = resolveCoord(targetId);
      return {
        kind: 'catalysis', targetId, rawAmount: opts.amount, roundedAmount: rounded,
        text: `${opts.reverse ? '萃取' : '催化'} -${rounded.toLocaleString()}`,
        color: '#4ade80', x: c.x, lane: c.lane, ttl: 28, maxTtl: 28,
        big: !opts.scale || opts.scale >= 0.9,
      };
    }
    return null;
  }

  triggerSelfLifePay(rootId: string, paidAmount: number, heroCoord: { readonly x: number; readonly lane: number }): AggregatedPopEmitV47 | null {
    if (!(paidAmount > 0) || !this.tryClaimVisual(rootId, 'hero', 'self_life_pay')) return null;
    this.selfLifePayCues.push({ rootId, age: 0, maxAge: 14, paidAmount });
    if (this.selfLifePayCues.length > 4) this.selfLifePayCues.shift();
    const rounded = Math.max(1, Math.round(paidAmount));
    return {
      kind: 'life_pay', targetId: 'hero', rawAmount: paidAmount, roundedAmount: rounded,
      text: `燃血 -${rounded.toLocaleString()}`, color: '#dc2626', x: heroCoord.x, lane: heroCoord.lane, ttl: 24, maxTtl: 24,
    };
  }

  triggerBleedRendHit(rootId: string, targetId: string, amount: number, resolveCoord?: CoordResolverV47): AggregatedPopEmitV47 | null {
    if (!this.tryClaimVisual(rootId, targetId, 'bleed_rend')) return null;
    this.bleedRendSlashes.push({ rootId, targetId, age: 0, maxAge: 16, hasSepticGreenRing: false });
    if (this.bleedRendSlashes.length > 10) this.bleedRendSlashes.shift();
    if (amount > 0 && resolveCoord) {
      const rounded = Math.max(1, Math.round(amount));
      const c = resolveCoord(targetId);
      return {
        kind: 'bleed_rend', targetId, rawAmount: amount, roundedAmount: rounded,
        text: `裂斩 -${rounded.toLocaleString()}`, color: '#f43f5e', x: c.x, lane: c.lane, ttl: 28, maxTtl: 28, big: true,
      };
    }
    return null;
  }

  appendSepticCatalysisOnRend(rootId: string, targetId: string, amount: number, resolveCoord?: CoordResolverV47): AggregatedPopEmitV47 | null {
    if (!this.tryClaimVisual(rootId, targetId, 'septic_catalysis')) return null;
    const match = this.bleedRendSlashes.find((s) => s.rootId === rootId && s.targetId === targetId);
    if (match) match.hasSepticGreenRing = true;
    else this.triggerCatalysisRing(`${rootId}:septic`, targetId, { scale: 0.58 });
    if (amount > 0 && resolveCoord) {
      const rounded = Math.max(1, Math.round(amount));
      const c = resolveCoord(targetId);
      return {
        kind: 'catalysis', targetId, rawAmount: amount, roundedAmount: rounded,
        text: `败血 -${rounded.toLocaleString()}`, color: '#84cc16', x: c.x, lane: c.lane, ttl: 26, maxTtl: 26,
      };
    }
    return null;
  }

  private ingestCommittedActionCues(
    world: SimBattleWorldV4,
    heroCoord: { readonly x: number; readonly lane: number },
    resolveTargetCoord: CoordResolverV47,
    emitted: AggregatedPopEmitV47[],
  ): void {
    const act = world.activeAction;
    // One recall can terminate several hammers, and the action need not still be active.
    for (let i = world.terminationsLog.length - 1; i >= 0; i--) {
      const rec = world.terminationsLog[i];
      if (rec.frame !== world.frame) break;
      if (rec.kind !== 'hammer' || rec.reason !== 'active_lossy_detonate') continue;
      const rootId = act?.startFrame === world.frame ? act.rootId : `hammer_recall_${world.frame}`;
      if (this.tryClaimVisual(rootId, 'hero', 'hammer_recall')) {
        this.hammerRecallCues.push({ rootId, age: 0, maxAge: 14 });
        if (this.hammerRecallCues.length > 4) this.hammerRecallCues.shift();
      }
      break;
    }
    if (!act || act.startFrame !== world.frame) return;
    if (act.tags.includes('life_paid_ok')) {
      const lifeRec = [...world.resourceLedger].reverse().find((r) => r.frame === world.frame && r.resource === 'life' && r.actualPaid > 0);
      const paid = lifeRec ? lifeRec.actualPaid : Math.max(10, Math.floor(world.hero.life * 0.08));
      const pop = this.triggerSelfLifePay(act.rootId, paid, heroCoord);
      if (pop) emitted.push(pop);
    }
    if (act.skillId === '2b_inh_toxin_extract' && act.targetId) {
      const pop = this.triggerCatalysisRing(act.rootId, act.targetId, { reverse: true }, resolveTargetCoord);
      if (pop) emitted.push(pop);
    }
  }

  ingestWorldStep(params: {
    readonly world: SimBattleWorldV4 | null | undefined;
    readonly events?: readonly CombatEventV4[];
    readonly effects?: IndependentEffectsV4;
    readonly heroCoord: { readonly x: number; readonly lane: number };
    readonly resolveTargetCoord: CoordResolverV47;
  }): AggregatedPopEmitV47[] {
    const { world, events, effects, heroCoord, resolveTargetCoord } = params;
    if (!world) return [];
    if (world.hero.life <= 0) {
      this.resetOnBoundary('hero_death');
      return [];
    }
    const waveSig = world.enemies.map((e) => e.id).join(',');
    if (this.lastWaveEnemySig && waveSig && waveSig !== this.lastWaveEnemySig) this.resetOnBoundary('wave_change');
    this.lastWaveEnemySig = waveSig;
    if (world.hero.isHardControlled && !this.lastHeroWasControlled) this.resetOnBoundary('hard_control');
    this.lastHeroWasControlled = world.hero.isHardControlled;

    const emitted = this.flushDueDotBuckets(world.frame, resolveTargetCoord);
    for (const dt of effects?.dotTicksV47 ?? []) {
      this.recordNaturalDotTick(world.frame, dt.targetId, dt.sourceCategory, dt.element, dt.damage);
    }
    this.ingestCommittedActionCues(world, heroCoord, resolveTargetCoord, emitted);

    for (const ev of events ?? []) {
      if (ev.detail === '2b_plague_catalysis' && ev.targetId) {
        const pop = this.triggerCatalysisRing(ev.rootId, ev.targetId, { scale: 1, amount: ev.amount }, resolveTargetCoord);
        if (pop) emitted.push(pop);
        for (const sp of ev.splashTargets ?? []) {
          const sPop = this.triggerCatalysisRing(ev.rootId, sp.targetId, { scale: 0.68, amount: sp.amount }, resolveTargetCoord);
          if (sPop) emitted.push(sPop);
        }
      } else if (ev.detail === '4b_bleed_rend' && ev.targetId) {
        const pop = this.triggerBleedRendHit(ev.rootId, ev.targetId, ev.amount ?? 0, resolveTargetCoord);
        if (pop) emitted.push(pop);
      } else if (ev.detail === 'keystone_4b_2b_septic_catalysis_hit' && ev.targetId) {
        const pop = this.appendSepticCatalysisOnRend(ev.rootId, ev.targetId, ev.amount ?? 0, resolveTargetCoord);
        if (pop) emitted.push(pop);
      }
    }

    for (const obj of world.persistentObjects) {
      if (obj.terminationReason !== null) {
        this.prevPersistentEndByUid.delete(obj.uid);
        continue;
      }
      const prevEnd = this.prevPersistentEndByUid.get(obj.uid);
      if (prevEnd !== undefined && obj.endFrame > prevEnd) this.renewHighlights.set(obj.uid, 10);
      this.prevPersistentEndByUid.set(obj.uid, obj.endFrame);
    }

    for (const enemy of world.enemies) {
      if (enemy.life <= 0) emitted.push(...this.flushTargetOnDeath(enemy.id, resolveTargetCoord));
    }
    this.lastTelemetry.pendingDotBuckets = this.dotBuckets.size;
    return emitted;
  }

  stepAges(): void {
    for (const [tid, ring] of this.catalysisRingsByTarget.entries()) {
      ring.age += 1;
      if (ring.age >= ring.maxAge) this.catalysisRingsByTarget.delete(tid);
    }
    for (let i = this.bleedRendSlashes.length - 1; i >= 0; i--) {
      this.bleedRendSlashes[i].age += 1;
      if (this.bleedRendSlashes[i].age >= this.bleedRendSlashes[i].maxAge) this.bleedRendSlashes.splice(i, 1);
    }
    for (let i = this.selfLifePayCues.length - 1; i >= 0; i--) {
      this.selfLifePayCues[i].age += 1;
      if (this.selfLifePayCues[i].age >= this.selfLifePayCues[i].maxAge) this.selfLifePayCues.splice(i, 1);
    }
    for (let i = this.hammerRecallCues.length - 1; i >= 0; i--) {
      this.hammerRecallCues[i].age += 1;
      if (this.hammerRecallCues[i].age >= this.hammerRecallCues[i].maxAge) this.hammerRecallCues.splice(i, 1);
    }
    for (const [uid, rem] of this.renewHighlights.entries()) {
      if (rem <= 1) this.renewHighlights.delete(uid);
      else this.renewHighlights.set(uid, rem - 1);
    }
  }
}

export function appendPopsBoundedV47(popsArray: any[], incoming: readonly AggregatedPopEmitV47[]): void {
  for (const p of incoming) {
    popsArray.push({ ...p });
    while (popsArray.length > MAX_ACTIVE_POPS_V47) {
      const nonBigIdx = popsArray.findIndex((x) => !x.big);
      popsArray.splice(nonBigIdx >= 0 ? nonBigIdx : 0, 1);
    }
  }
}

export const DOT_CHIPS_V47 = [
  { kind: 'plague', iconKey: 'status_plague_stack', label: '瘟毒', borderCol: '#84cc16', colors: 'border-lime-500/80 bg-lime-950/75 text-lime-200' },
  { kind: 'bleed', iconKey: 'status_bleed_stack', label: '流血', borderCol: '#f43f5e', colors: 'border-rose-500/80 bg-rose-950/75 text-rose-200' },
  { kind: 'burn', iconKey: 'status_burn_stack', label: '灼烧', borderCol: '#f97316', colors: 'border-orange-500/80 bg-orange-950/75 text-orange-200' },
  { kind: 'frostbite', iconKey: 'status_frostbite_stack', label: '冻伤', borderCol: '#38bdf8', colors: 'border-sky-500/80 bg-sky-950/75 text-sky-200' },
] as const;

export function resolveStatusIconUriV47(
  iconKey: typeof DOT_CHIPS_V47[number]['iconKey'],
  is8Bit: boolean,
  nanoBananaRaw: Record<string, Record<string, any>> | null | undefined,
): string {
  const bank = is8Bit ? nanoBananaRaw?.fc8_icons : nanoBananaRaw?.hd2d_icons;
  const entry = bank?.[iconKey];
  if (!entry) return '';
  return typeof entry === 'string' ? entry : String(entry.uri ?? '');
}
