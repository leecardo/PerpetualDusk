/**
 * PerpetualDusk V4.8 · M02 Zero-DOM Unified Combat Floating-Text Aggregator
 * (`src/render-stage/v48UnifiedPopAggregator.ts` · Spec §6.3 / T07 / T17 / T20)
 */

export const POP_WINDOW_1X_MS_V48 = 200;
export const POP_WINDOW_2X_MS_V48 = 240;
export const POP_WINDOW_5X_MS_V48 = 300;
export const BURST_INPLACE_WINDOW_MS_V48 = 120;
export const POP_LIFETIME_MS_V48 = 560;
export const POP_EVICTABLE_AGE_MS_V48 = 320;
export const POP_TARGET_SLOT_OFFSETS_PX_V48 = [0, -16, -32] as const;
export const MAX_SLOTS_PER_TARGET_V48 = 3;
export const MAX_VISIBLE_POPS_DESKTOP_V48 = 12;
export const MAX_VISIBLE_POPS_NARROW_V48 = 8;
export const NARROW_VIEWPORT_BREAKPOINT_PX_V48 = 768;
export const GLOBAL_SUMMARY_TARGET_ID_V48 = '__global_summary__';

export type PopCategoryV48 =
  | 'hero_direct' | 'ally_subentity' | 'gear_proc' | 'dot_natural' | 'burst_cashout' | 'hero_vital';

export interface TargetCoordV48 {
  readonly x: number;
  readonly lane: number;
}

export interface CombatPopInputEventV48 {
  readonly battleId: string;
  readonly waveSeq: number;
  readonly frame: number;
  readonly eventOrder?: number;
  readonly targetId: string;
  readonly category: PopCategoryV48;
  readonly subtype: string;
  readonly rawAmount: number;
  readonly isCrit?: boolean;
  readonly hitCount?: number;
  readonly allySourceTag?: 'summon' | 'shadow_clone' | 'persistent_field' | 'mercenary' | string;
  readonly pos?: TargetCoordV48;
}

export interface NonDamageStageAlertV48 {
  readonly alertId: string;
  readonly kind: 'danger_warning' | 'sunder_notice';
  readonly targetId: string;
  readonly label: string;
  readonly spawnedAtMs: number;
  readonly expiresAtMs: number;
}

export interface KeyEventFallbackCueV48 {
  readonly battleId: string;
  readonly waveSeq: number;
  readonly targetId: string;
  readonly category: PopCategoryV48;
  readonly subtype: string;
  readonly rawAmount: number;
  readonly atMs: number;
}

export interface VisibleCombatPopV48 {
  readonly popId: string;
  readonly battleId: string;
  readonly waveSeq: number;
  readonly targetId: string;
  readonly category: PopCategoryV48 | 'global_summary';
  readonly subtype: string;
  readonly priority: 1 | 2 | 3 | 4 | 5 | 6;
  readonly isProtected: boolean;
  readonly isHeroSideTrajectory: boolean;
  readonly slotIndex: 0 | 1 | 2;
  readonly offsetYPx: 0 | -16 | -32;
  readonly spawnedAtMs: number;
  readonly expiresAtMs: number;
  readonly burstMergeDeadlineMs: number;
  readonly firstEventOrder: number;
  rawAmount: number;
  roundedAmount: number;
  hitCount: number;
  critCount: number;
  text: string;
  readonly color: string;
  readonly textFallbackLabel: string;
  pos: TargetCoordV48;
  readonly sourceRawBreakdown: Record<string, number>;
}

interface PendingBucketV48 {
  readonly bucketKey: string;
  readonly battleId: string;
  readonly waveSeq: number;
  readonly targetId: string;
  readonly category: PopCategoryV48;
  readonly subtype: string;
  readonly startMs: number;
  readonly deadlineMs: number;
  readonly firstEventOrder: number;
  rawAmount: number;
  hitCount: number;
  critCount: number;
  pos: TargetCoordV48;
  readonly sourceRawBreakdown: Record<string, number>;
}

export interface AccountingLedgerSliceV48 {
  ingestedRaw: number;
  displayedRaw: number;
  visuallyOmittedRaw: number;
  foldedIntoSummaryRaw: number;
}

export interface PopAccountingSnapshotV48 {
  readonly total: AccountingLedgerSliceV48 & { readonly pendingRaw: number };
  readonly damageOnly: AccountingLedgerSliceV48 & { readonly pendingRaw: number };
  readonly healOnly: AccountingLedgerSliceV48 & { readonly pendingRaw: number };
  readonly lifePayOnly: AccountingLedgerSliceV48 & { readonly pendingRaw: number };
  readonly evictedByOverloadCount: number;
  readonly clearedByLifecycleCount: number;
  readonly omittedBucketCount: number;
}

const HERO_DIRECT_SUBTYPES = new Set(['direct', 'inheritance', 'native_riposte']);
const DOT_SUBTYPES = new Set(['poison', 'bleed', 'burn', 'frostbite']);
const BURST_SUBTYPES = new Set(['catalysis', 'bleed_rend', 'hex_collapse', 'sacrificial_blast']);
const VITAL_SUBTYPES = new Set(['heal', 'life_pay']);
const GEAR_LABELS_ZH: Readonly<Record<string, string>> = Object.freeze({
  proc_arc_bolt: '电弧', proc_frost_nova: '霜环', proc_holy_pulse: '圣光',
  rw_thunder_sky_arc: '雷穹', uniq_c1_shield_frost: '霜盾', proc_parry_riposte: '反击斩',
  proc_dodge_shadow_dart: '影毒镖', proc_kill_soul_feast: '噬魂', proc_catalysis_spore_bloom: '孢爆',
  facet_nova_phys: '裂钢刻面', facet_nova_fire: '焚星刻面', facet_nova_cold: '凛冬刻面',
  facet_nova_light: '雷穹刻面', facet_nova_poison: '蚀骨刻面', facet_nova_magic: '秘界刻面',
});

const DOT_META: Readonly<Record<string, { readonly tag: string; readonly color: string }>> = Object.freeze({
  poison: { tag: '☠剧毒', color: '#22c55e' },
  bleed: { tag: '🩸流血', color: '#be123c' },
  burn: { tag: '🔥灼烧', color: '#ea580c' },
  frostbite: { tag: '❄霜噬', color: '#38bdf8' },
  generic: { tag: '◈持续', color: '#a8a29e' },
});

export function resolvePopWindowMsV48(speed: number): number {
  const s = Number(speed) || 1;
  if (s >= 4) return POP_WINDOW_5X_MS_V48;
  if (s >= 1.5) return POP_WINDOW_2X_MS_V48;
  return POP_WINDOW_1X_MS_V48;
}

export function resolveGlobalVisibleCapV48(viewportWidthPx: number): number {
  return (Number(viewportWidthPx) || 1280) < NARROW_VIEWPORT_BREAKPOINT_PX_V48
    ? MAX_VISIBLE_POPS_NARROW_V48
    : MAX_VISIBLE_POPS_DESKTOP_V48;
}

export function normalizePopSubtypeV48(category: PopCategoryV48, rawSubtype: string): string {
  const s = String(rawSubtype || '').trim();
  if (category === 'ally_subentity') return 'ally_merged';
  if (category === 'hero_direct') return HERO_DIRECT_SUBTYPES.has(s) ? s : 'generic';
  if (category === 'dot_natural') return DOT_SUBTYPES.has(s) ? s : 'generic';
  if (category === 'burst_cashout') return BURST_SUBTYPES.has(s) ? s : 'generic';
  if (category === 'hero_vital') return VITAL_SUBTYPES.has(s) ? s : 'generic';
  return Object.prototype.hasOwnProperty.call(GEAR_LABELS_ZH, s) ? s : 'generic';
}

function resolvePriorityAndProtection(category: PopCategoryV48, subtype: string, hasCrit: boolean): {
  readonly priority: 1 | 2 | 3 | 4 | 5 | 6;
  readonly isProtected: boolean;
} {
  if (category === 'burst_cashout') return { priority: 1, isProtected: true };
  if (category === 'hero_vital' && subtype === 'life_pay') return { priority: 1, isProtected: true };
  if (category === 'hero_direct' && hasCrit) return { priority: 2, isProtected: true };
  if (category === 'hero_direct' || category === 'hero_vital') return { priority: 3, isProtected: true };
  if (category === 'gear_proc') return { priority: 4, isProtected: true };
  if (category === 'ally_subentity') return { priority: 5, isProtected: false };
  return { priority: 6, isProtected: false };
}

function formatCommaInt(n: number): string {
  const s = String(Math.max(0, Math.round(n)));
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function formatPopPresentation(
  category: PopCategoryV48 | 'global_summary', subtype: string, rounded: number, hitCount: number, critCount: number,
): { readonly text: string; readonly color: string; readonly label: string } {
  const num = formatCommaInt(rounded);
  const mult = hitCount > 1 ? ` ×${hitCount}` : '';
  if (category === 'global_summary') return { text: `折叠合计 -${num}${mult}`, color: '#cbd5e1', label: '折叠合计' };
  if (category === 'hero_vital') {
    return subtype === 'life_pay'
      ? { text: `付血 -${num}`, color: '#f43f5e', label: '付血' }
      : { text: `+${num}`, color: '#34d399', label: '治疗' };
  }
  if (category === 'hero_direct') {
    const prefix = subtype === 'inheritance' ? '传承 ' : subtype === 'native_riposte' ? '反击 ' : '';
    const critMark = critCount > 0 ? '✦ ' : '';
    return { text: `${critMark}${prefix}-${num}${mult}`, color: critCount > 0 ? '#fde047' : '#f8fafc', label: prefix.trim() || '主攻' };
  }
  if (category === 'ally_subentity') return { text: `友军 -${num}${mult}`, color: '#94a3b8', label: '友军' };
  if (category === 'gear_proc') {
    const lbl = GEAR_LABELS_ZH[subtype] ?? '装备特效';
    return { text: `${lbl} -${num}${mult}`, color: '#38bdf8', label: lbl };
  }
  if (category === 'dot_natural') {
    const meta = DOT_META[subtype] ?? DOT_META.generic;
    return { text: `${meta.tag} -${num}${mult}`, color: meta.color, label: meta.tag };
  }
  const burstLbl = subtype === 'catalysis' ? '催化' : subtype === 'bleed_rend' ? '裂斩' : subtype === 'hex_collapse' ? '崩解' : '爆破';
  return { text: `❖ ${burstLbl} -${num}${mult}`, color: '#c084fc', label: burstLbl };
}

function emptySlice(): AccountingLedgerSliceV48 {
  return { ingestedRaw: 0, displayedRaw: 0, visuallyOmittedRaw: 0, foldedIntoSummaryRaw: 0 };
}

export class UnifiedCombatPopAggregatorV48 {
  private readonly pendingBuckets = new Map<string, PendingBucketV48>();
  private readonly visiblePops: VisibleCombatPopV48[] = [];
  private readonly nonDamageAlerts: NonDamageStageAlertV48[] = [];
  private readonly keyEventCues: KeyEventFallbackCueV48[] = [];
  private readonly lastTargetPos = new Map<string, TargetCoordV48>();
  private speed = 1;
  private viewportWidthPx = 1280;
  private nowMs = 0;
  private seqCounter = 0;
  private popIdCounter = 0;
  private totalLedger = emptySlice();
  private damageLedger = emptySlice();
  private healLedger = emptySlice();
  private lifePayLedger = emptySlice();
  private evictedByOverloadCount = 0;
  private clearedByLifecycleCount = 0;
  private omittedBucketCount = 0;

  configure(opts: { readonly speed?: number; readonly viewportWidthPx?: number }): void {
    if (opts.speed !== undefined) this.speed = Math.max(0.05, Number(opts.speed) || 1);
    if (opts.viewportWidthPx !== undefined) {
      this.viewportWidthPx = Math.max(240, Number(opts.viewportWidthPx) || 1280);
      this.enforceCapAfterViewportShrink();
    }
  }

  getVisiblePops(): readonly VisibleCombatPopV48[] { return this.visiblePops; }
  getPendingBucketCount(): number { return this.pendingBuckets.size; }
  getNonDamageAlerts(): readonly NonDamageStageAlertV48[] { return this.nonDamageAlerts; }
  getKeyEventFallbackCues(): readonly KeyEventFallbackCueV48[] { return this.keyEventCues; }

  ingestNonDamageAlert(alert: Omit<NonDamageStageAlertV48, 'spawnedAtMs' | 'expiresAtMs'> & { readonly durationMs?: number }, nowMs = this.nowMs): void {
    this.advanceClock(nowMs);
    const dur = Math.max(100, alert.durationMs ?? 800);
    const existingIdx = this.nonDamageAlerts.findIndex(a => a.alertId === alert.alertId);
    const entry: NonDamageStageAlertV48 = {
      alertId: alert.alertId, kind: alert.kind, targetId: alert.targetId, label: alert.label,
      spawnedAtMs: this.nowMs, expiresAtMs: this.nowMs + dur,
    };
    if (existingIdx >= 0) this.nonDamageAlerts[existingIdx] = entry;
    else {
      this.nonDamageAlerts.push(entry);
      if (this.nonDamageAlerts.length > 16) this.nonDamageAlerts.shift();
    }
  }

  advanceClock(nowMs: number): void {
    if (nowMs > this.nowMs) this.nowMs = nowMs;
    this.expireFinishedVisiblePops();
    this.flushDueBuckets();
  }

  ingest(ev: CombatPopInputEventV48, nowMs: number): void {
    this.advanceClock(nowMs);
    const amt = Number(ev.rawAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    const subtype = normalizePopSubtypeV48(ev.category, ev.subtype);
    const order = ev.eventOrder ?? (++this.seqCounter);
    const hits = Math.max(1, Math.trunc(ev.hitCount ?? 1));
    const crits = ev.isCrit ? 1 : 0;
    const pos = ev.pos ?? this.lastTargetPos.get(ev.targetId) ?? { x: 6.0, lane: 1 };
    this.lastTargetPos.set(ev.targetId, pos);

    this.sliceFor(ev.category, subtype).ingestedRaw += amt;
    this.totalLedger.ingestedRaw += amt;

    if (ev.category === 'burst_cashout') {
      this.emitOrMergeImmediateBurst(ev, subtype, amt, hits, crits, order, pos);
      return;
    }

    const bucketKey = `${ev.battleId}::${ev.waveSeq}::${ev.targetId}::${ev.category}::${subtype}`;
    let bucket = this.pendingBuckets.get(bucketKey);
    if (!bucket) {
      const maxPendingCap = this.viewportWidthPx < NARROW_VIEWPORT_BREAKPOINT_PX_V48 ? 32 : 48;
      if (this.pendingBuckets.size >= maxPendingCap) {
        this.recordOmitted(ev.category, subtype, amt);
        return;
      }
      const winMs = resolvePopWindowMsV48(this.speed);
      bucket = {
        bucketKey, battleId: ev.battleId, waveSeq: ev.waveSeq, targetId: ev.targetId,
        category: ev.category, subtype, startMs: this.nowMs, deadlineMs: this.nowMs + winMs,
        firstEventOrder: order, rawAmount: 0, hitCount: 0, critCount: 0, pos, sourceRawBreakdown: {},
      };
      this.pendingBuckets.set(bucketKey, bucket);
    }
    bucket.rawAmount += amt;
    bucket.hitCount += hits;
    bucket.critCount += crits;
    bucket.pos = pos;
    const srcTag = ev.allySourceTag ?? subtype;
    bucket.sourceRawBreakdown[srcTag] = (bucket.sourceRawBreakdown[srcTag] ?? 0) + amt;
  }

  onTargetDeath(targetId: string, finalPos?: TargetCoordV48, nowMs = this.nowMs): void {
    this.advanceClock(nowMs);
    if (finalPos) this.lastTargetPos.set(targetId, finalPos);
    const resolvedPos = finalPos ?? this.lastTargetPos.get(targetId);
    const due: PendingBucketV48[] = [];
    for (const [key, b] of this.pendingBuckets.entries()) {
      if (b.targetId === targetId) {
        if (resolvedPos) b.pos = resolvedPos;
        due.push(b);
        this.pendingBuckets.delete(key);
      }
    }
    due.sort((a, b) => a.firstEventOrder - b.firstEventOrder);
    for (const b of due) this.commitBucketToDisplay(b);
    this.lastTargetPos.delete(targetId);
  }

  onWaveTransition(completedWaveSeq: number, nowMs = this.nowMs): void {
    this.advanceClock(nowMs);
    const due: PendingBucketV48[] = [];
    for (const [key, b] of this.pendingBuckets.entries()) {
      if (b.waveSeq === completedWaveSeq) {
        due.push(b);
        this.pendingBuckets.delete(key);
      }
    }
    due.sort((a, b) => a.firstEventOrder - b.firstEventOrder);
    for (const b of due) this.commitBucketToDisplay(b);
    this.lastTargetPos.clear();
  }

  closeStageOrSwitchHero(): void {
    for (const b of this.pendingBuckets.values()) {
      this.recordOmitted(b.category, b.subtype, b.rawAmount);
    }
    this.pendingBuckets.clear();
    this.clearedByLifecycleCount += this.visiblePops.length;
    this.visiblePops.length = 0;
    this.nonDamageAlerts.length = 0;
    this.lastTargetPos.clear();
  }

  getAccountingSnapshot(): PopAccountingSnapshotV48 {
    let pTotal = 0, pDmg = 0, pHeal = 0, pPay = 0;
    for (const b of this.pendingBuckets.values()) {
      pTotal += b.rawAmount;
      if (b.category === 'hero_vital' && b.subtype === 'heal') pHeal += b.rawAmount;
      else if (b.category === 'hero_vital' && b.subtype === 'life_pay') pPay += b.rawAmount;
      else pDmg += b.rawAmount;
    }
    return {
      total: { ...this.totalLedger, pendingRaw: pTotal },
      damageOnly: { ...this.damageLedger, pendingRaw: pDmg },
      healOnly: { ...this.healLedger, pendingRaw: pHeal },
      lifePayOnly: { ...this.lifePayLedger, pendingRaw: pPay },
      evictedByOverloadCount: this.evictedByOverloadCount,
      clearedByLifecycleCount: this.clearedByLifecycleCount,
      omittedBucketCount: this.omittedBucketCount,
    };
  }

  private sliceFor(category: PopCategoryV48, subtype: string): AccountingLedgerSliceV48 {
    if (category === 'hero_vital') return subtype === 'heal' ? this.healLedger : this.lifePayLedger;
    return this.damageLedger;
  }

  private recordDisplayed(category: PopCategoryV48, subtype: string, amt: number, folded = false): void {
    const s = this.sliceFor(category, subtype);
    s.displayedRaw += amt;
    this.totalLedger.displayedRaw += amt;
    if (folded) { s.foldedIntoSummaryRaw += amt; this.totalLedger.foldedIntoSummaryRaw += amt; }
  }

  private recordOmitted(category: PopCategoryV48, subtype: string, amt: number): void {
    const s = this.sliceFor(category, subtype);
    s.visuallyOmittedRaw += amt;
    this.totalLedger.visuallyOmittedRaw += amt;
    this.omittedBucketCount += 1;
  }

  private expireFinishedVisiblePops(): void {
    for (let i = this.visiblePops.length - 1; i >= 0; i--) {
      if (this.nowMs >= this.visiblePops[i].expiresAtMs) this.visiblePops.splice(i, 1);
    }
    for (let i = this.nonDamageAlerts.length - 1; i >= 0; i--) {
      if (this.nowMs >= this.nonDamageAlerts[i].expiresAtMs) this.nonDamageAlerts.splice(i, 1);
    }
  }

  private flushDueBuckets(): void {
    const due: PendingBucketV48[] = [];
    for (const [key, b] of this.pendingBuckets.entries()) {
      if (this.nowMs >= b.deadlineMs) {
        due.push(b);
        this.pendingBuckets.delete(key);
      }
    }
    due.sort((a, b) => (a.deadlineMs - b.deadlineMs) || (a.firstEventOrder - b.firstEventOrder));
    for (const b of due) this.commitBucketToDisplay(b);
  }

  private emitOrMergeImmediateBurst(
    ev: CombatPopInputEventV48, subtype: string, amt: number, hits: number, crits: number, order: number, pos: TargetCoordV48,
  ): void {
    const inPlace = this.visiblePops.find(p =>
      p.battleId === ev.battleId && p.waveSeq === ev.waveSeq && p.targetId === ev.targetId &&
      p.category === 'burst_cashout' && p.subtype === subtype && this.nowMs < p.burstMergeDeadlineMs,
    );
    if (inPlace) {
      this.mergeIntoExistingPop(inPlace, 'burst_cashout', subtype, amt, hits, crits, pos, subtype);
      return;
    }
    this.commitBucketToDisplay({
      bucketKey: 'burst', battleId: ev.battleId, waveSeq: ev.waveSeq, targetId: ev.targetId,
      category: 'burst_cashout', subtype, startMs: this.nowMs, deadlineMs: this.nowMs,
      firstEventOrder: order, rawAmount: amt, hitCount: hits, critCount: crits, pos,
      sourceRawBreakdown: { [subtype]: amt },
    });
  }

  private mergeIntoExistingPop(
    pop: VisibleCombatPopV48, cat: PopCategoryV48, sub: string, amt: number,
    hits: number, crits: number, pos: TargetCoordV48, srcKey: string,
  ): void {
    pop.rawAmount += amt;
    pop.roundedAmount = Math.round(pop.rawAmount);
    pop.hitCount += hits;
    pop.critCount += crits;
    pop.pos = pos;
    pop.sourceRawBreakdown[srcKey] = (pop.sourceRawBreakdown[srcKey] ?? 0) + amt;
    const fmt = formatPopPresentation(pop.category, pop.subtype, pop.roundedAmount, pop.hitCount, pop.critCount);
    pop.text = fmt.text;
    this.recordDisplayed(cat, sub, amt, pop.category === 'global_summary');
  }

  private findFreeTargetSlot(targetId: string): (0 | 1 | 2) | null {
    const used = new Set<number>();
    for (const p of this.visiblePops) {
      if (p.targetId === targetId) used.add(p.slotIndex);
    }
    for (const s of [0, 1, 2] as const) {
      if (!used.has(s)) return s;
    }
    return null;
  }

  private findEvictableIndex(candidatePriority: number, mustMatchTargetId: string | null): number {
    let bestIdx = -1;
    for (let i = 0; i < this.visiblePops.length; i++) {
      const p = this.visiblePops[i];
      if (p.isProtected || p.category === 'global_summary') continue;
      if (this.nowMs - p.spawnedAtMs < POP_EVICTABLE_AGE_MS_V48) continue;
      if (p.priority <= candidatePriority) continue;
      if (mustMatchTargetId !== null && p.targetId !== mustMatchTargetId) continue;
      if (bestIdx < 0 || p.priority > this.visiblePops[bestIdx].priority ||
        (p.priority === this.visiblePops[bestIdx].priority && p.firstEventOrder < this.visiblePops[bestIdx].firstEventOrder)) {
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  private commitBucketToDisplay(b: PendingBucketV48): void {
    const cap = resolveGlobalVisibleCapV48(this.viewportWidthPx);
    const { priority, isProtected } = resolvePriorityAndProtection(b.category, b.subtype, b.critCount > 0);
    const freeSlot = this.findFreeTargetSlot(b.targetId);
    if (freeSlot !== null && this.visiblePops.length < cap) {
      this.spawnPop(b, priority, isProtected, freeSlot);
      return;
    }
    const sameEntry = this.visiblePops.find(p =>
      p.battleId === b.battleId && p.waveSeq === b.waveSeq && p.targetId === b.targetId &&
      p.category === b.category && p.subtype === b.subtype,
    );
    if (sameEntry) {
      this.mergeIntoExistingPop(sameEntry, b.category, b.subtype, b.rawAmount, b.hitCount, b.critCount, b.pos, b.subtype);
      return;
    }
    const needTargetSlot = freeSlot === null ? b.targetId : null;
    const evictIdx = this.findEvictableIndex(priority, needTargetSlot);
    if (evictIdx >= 0) {
      const evictedSlot = this.visiblePops[evictIdx].slotIndex;
      this.visiblePops.splice(evictIdx, 1);
      this.evictedByOverloadCount += 1;
      const slotToUse = freeSlot ?? evictedSlot;
      this.spawnPop(b, priority, isProtected, slotToUse);
      return;
    }
    if (this.tryFoldIntoGlobalSummary(b, cap, priority)) return;
    this.recordOmitted(b.category, b.subtype, b.rawAmount);
    if (priority <= 2) {
      this.keyEventCues.push({
        battleId: b.battleId, waveSeq: b.waveSeq, targetId: b.targetId,
        category: b.category, subtype: b.subtype, rawAmount: b.rawAmount, atMs: this.nowMs,
      });
      if (this.keyEventCues.length > 64) this.keyEventCues.shift();
    }
  }

  private tryFoldIntoGlobalSummary(b: PendingBucketV48, cap: number, priority: number): boolean {
    if (priority < 5) return false;
    let summary = this.visiblePops.find(p => p.category === 'global_summary');
    if (summary) {
      this.mergeIntoExistingPop(summary, b.category, b.subtype, b.rawAmount, b.hitCount, b.critCount, summary.pos, b.subtype);
      return true;
    }
    if (this.visiblePops.length >= cap) {
      const anyEvict = this.findEvictableIndex(4, null);
      if (anyEvict < 0) return false;
      this.visiblePops.splice(anyEvict, 1);
      this.evictedByOverloadCount += 1;
    }
    const rounded = Math.round(b.rawAmount);
    const fmt = formatPopPresentation('global_summary', 'summary', rounded, b.hitCount, 0);
    this.visiblePops.push({
      popId: `pop_${++this.popIdCounter}`, battleId: b.battleId, waveSeq: b.waveSeq,
      targetId: GLOBAL_SUMMARY_TARGET_ID_V48, category: 'global_summary', subtype: 'summary',
      priority: 5, isProtected: false, isHeroSideTrajectory: false, slotIndex: 0, offsetYPx: 0,
      spawnedAtMs: this.nowMs, expiresAtMs: this.nowMs + POP_LIFETIME_MS_V48,
      burstMergeDeadlineMs: this.nowMs, firstEventOrder: b.firstEventOrder,
      rawAmount: b.rawAmount, roundedAmount: rounded, hitCount: b.hitCount, critCount: 0,
      text: fmt.text, color: fmt.color, textFallbackLabel: fmt.label, pos: b.pos,
      sourceRawBreakdown: { ...b.sourceRawBreakdown },
    });
    this.recordDisplayed(b.category, b.subtype, b.rawAmount, true);
    return true;
  }

  private spawnPop(
    b: PendingBucketV48, priority: 1 | 2 | 3 | 4 | 5 | 6, isProtected: boolean, slotIndex: 0 | 1 | 2,
  ): void {
    const rounded = Math.round(b.rawAmount);
    const fmt = formatPopPresentation(b.category, b.subtype, rounded, b.hitCount, b.critCount);
    this.visiblePops.push({
      popId: `pop_${++this.popIdCounter}`, battleId: b.battleId, waveSeq: b.waveSeq,
      targetId: b.targetId, category: b.category, subtype: b.subtype, priority, isProtected,
      isHeroSideTrajectory: b.category === 'hero_vital', slotIndex,
      offsetYPx: POP_TARGET_SLOT_OFFSETS_PX_V48[slotIndex],
      spawnedAtMs: this.nowMs, expiresAtMs: this.nowMs + POP_LIFETIME_MS_V48,
      burstMergeDeadlineMs: b.category === 'burst_cashout' ? this.nowMs + BURST_INPLACE_WINDOW_MS_V48 : this.nowMs,
      firstEventOrder: b.firstEventOrder, rawAmount: b.rawAmount, roundedAmount: rounded,
      hitCount: b.hitCount, critCount: b.critCount, text: fmt.text, color: fmt.color,
      textFallbackLabel: fmt.label, pos: b.pos, sourceRawBreakdown: { ...b.sourceRawBreakdown },
    });
    this.recordDisplayed(b.category, b.subtype, b.rawAmount, false);
  }

  private enforceCapAfterViewportShrink(): void {
    const cap = resolveGlobalVisibleCapV48(this.viewportWidthPx);
    while (this.visiblePops.length > cap) {
      const evictIdx = this.findEvictableIndex(0, null);
      if (evictIdx < 0) break;
      this.visiblePops.splice(evictIdx, 1);
      this.evictedByOverloadCount += 1;
    }
  }
}
