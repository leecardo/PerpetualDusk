/**
 * PerpetualDusk V4.8 · M04 (W07) Bounded 750F (30s) Incremental Trigger Contribution Window
 * Spec §5.4 / §8.1 W07 / T20:
 * - Pure zero-DOM incremental ring buffer of 750 logical frames ([F - 749, F]).
 * - Event at frame F enters at F, is retained at F + 749, and expires at F + 750.
 * - Strictly tracks equipment triggers (`hero:*`), excluding inheritance procs from gear rows.
 * - Tracks actual executions, post-mitigation damage & window share, effective heal (no overheal),
 *   actual shield absorbed (not granted), control count, actual mana paid, and TriggerBook gate breakdown.
 */

import type { RegisteredTriggerV4 } from './triggerEngine.js';

export const TRIGGER_CONTRIBUTION_WINDOW_FRAMES_V48 = 750;

export type TriggerGateEventKindV48 =
  | 'opportunity'
  | 'qualified'
  | 'executed'
  | 'loss_cooldown'
  | 'loss_budget'
  | 'loss_cost'
  | 'loss_invalid_target';

export interface TriggerSourceLabelSnapshotV48 {
  readonly triggerId: string;
  readonly effectId: string;
  readonly sourceNameZh: string;
  readonly slotOrOriginZh?: string;
}

export interface MutableTriggerContribDeltaV48 {
  effectId: string;
  theoreticalOpportunities: number;
  qualifiedCandidates: number;
  actualExecuted: number;
  lossByCooldown: number;
  lossByBudget: number;
  lossByInsufficientCost: number;
  lossByReentrancyOrInvalidTarget: number;
  postMitDamage: number;
  effectiveHeal: number;
  shieldGranted: number;
  shieldAbsorbed: number;
  controlCount: number;
  actualManaPaid: number;
}

interface FrameTriggerContribBucketV48 {
  frame: number;
  allyPostMitDamage: number;
  byTriggerId: Record<string, MutableTriggerContribDeltaV48>;
}

export interface TriggerContributionWindowV48 {
  lastObservedFrame: number;
  runningTotalAllyDamage: number;
  readonly buckets: (FrameTriggerContribBucketV48 | null)[];
  runningByTriggerId: Record<string, MutableTriggerContribDeltaV48>;
  labelSnapshotsByTriggerId: Record<string, TriggerSourceLabelSnapshotV48>;
}

export interface TriggerContributionInstanceRowV48 {
  readonly triggerId: string;
  readonly effectId: string;
  readonly currentlyEquipped: boolean;
  readonly labelSnapshot?: TriggerSourceLabelSnapshotV48;
  readonly theoreticalOpportunities: number;
  readonly qualifiedCandidates: number;
  readonly actualExecuted: number;
  readonly lossByProcMiss: number;
  readonly lossByCooldown: number;
  readonly lossByBudget: number;
  readonly lossByInsufficientCost: number;
  readonly lossByReentrancyOrInvalidTarget: number;
  readonly postMitDamage: number;
  readonly damageShareRatio: number | null;
  readonly actualTriggerRate: number | null;
  readonly conditionalHitRate: number | null;
  readonly effectiveHeal: number;
  readonly shieldGranted: number;
  readonly shieldAbsorbed: number;
  readonly controlCount: number;
  readonly actualManaPaid: number;
}

export interface TriggerContributionWindowSnapshotV48 {
  readonly currentFrame: number;
  readonly windowFrames: number;
  readonly windowStartFrame: number;
  readonly totalAllyPostMitDamage: number;
  readonly rows: readonly TriggerContributionInstanceRowV48[];
}

function createEmptyDelta(effectId: string): MutableTriggerContribDeltaV48 {
  return {
    effectId,
    theoreticalOpportunities: 0,
    qualifiedCandidates: 0,
    actualExecuted: 0,
    lossByCooldown: 0,
    lossByBudget: 0,
    lossByInsufficientCost: 0,
    lossByReentrancyOrInvalidTarget: 0,
    postMitDamage: 0,
    effectiveHeal: 0,
    shieldGranted: 0,
    shieldAbsorbed: 0,
    controlCount: 0,
    actualManaPaid: 0,
  };
}

function clampFloatZero(v: number): number {
  return Math.abs(v) <= 1e-11 || v < 0 ? 0 : v;
}

function isDeltaEmpty(d: MutableTriggerContribDeltaV48): boolean {
  return (
    d.theoreticalOpportunities <= 0 &&
    d.qualifiedCandidates <= 0 &&
    d.actualExecuted <= 0 &&
    d.lossByCooldown <= 0 &&
    d.lossByBudget <= 0 &&
    d.lossByInsufficientCost <= 0 &&
    d.lossByReentrancyOrInvalidTarget <= 0 &&
    d.postMitDamage <= 0 &&
    d.effectiveHeal <= 0 &&
    d.shieldGranted <= 0 &&
    d.shieldAbsorbed <= 0 &&
    d.controlCount <= 0 &&
    d.actualManaPaid <= 0
  );
}

export function createTriggerContributionWindowV48(): TriggerContributionWindowV48 {
  return {
    lastObservedFrame: -1,
    runningTotalAllyDamage: 0,
    buckets: new Array<FrameTriggerContribBucketV48 | null>(TRIGGER_CONTRIBUTION_WINDOW_FRAMES_V48).fill(null),
    runningByTriggerId: {},
    labelSnapshotsByTriggerId: {},
  };
}

export function clearTriggerContributionWindowV48(win: TriggerContributionWindowV48 | undefined): void {
  if (!win) return;
  win.lastObservedFrame = -1;
  win.runningTotalAllyDamage = 0;
  win.buckets.fill(null);
  win.runningByTriggerId = {};
  win.labelSnapshotsByTriggerId = {};
}

function subtractBucketFromRunning(win: TriggerContributionWindowV48, b: FrameTriggerContribBucketV48): void {
  win.runningTotalAllyDamage = clampFloatZero(win.runningTotalAllyDamage - b.allyPostMitDamage);
  for (const [tid, d] of Object.entries(b.byTriggerId)) {
    const run = win.runningByTriggerId[tid];
    if (!run) continue;
    run.theoreticalOpportunities = Math.max(0, run.theoreticalOpportunities - d.theoreticalOpportunities);
    run.qualifiedCandidates = Math.max(0, run.qualifiedCandidates - d.qualifiedCandidates);
    run.actualExecuted = Math.max(0, run.actualExecuted - d.actualExecuted);
    run.lossByCooldown = Math.max(0, run.lossByCooldown - d.lossByCooldown);
    run.lossByBudget = Math.max(0, run.lossByBudget - d.lossByBudget);
    run.lossByInsufficientCost = Math.max(0, run.lossByInsufficientCost - d.lossByInsufficientCost);
    run.lossByReentrancyOrInvalidTarget = Math.max(0, run.lossByReentrancyOrInvalidTarget - d.lossByReentrancyOrInvalidTarget);
    run.postMitDamage = clampFloatZero(run.postMitDamage - d.postMitDamage);
    run.effectiveHeal = clampFloatZero(run.effectiveHeal - d.effectiveHeal);
    run.shieldGranted = clampFloatZero(run.shieldGranted - d.shieldGranted);
    run.shieldAbsorbed = clampFloatZero(run.shieldAbsorbed - d.shieldAbsorbed);
    run.controlCount = Math.max(0, run.controlCount - d.controlCount);
    run.actualManaPaid = clampFloatZero(run.actualManaPaid - d.actualManaPaid);
    if (isDeltaEmpty(run)) delete win.runningByTriggerId[tid];
  }
}

export function evictExpiredTriggerContribFramesV48(win: TriggerContributionWindowV48 | undefined, currentFrame: number): void {
  if (!win) return;
  const safeFrame = Math.max(0, Math.floor(currentFrame));
  const prevFrame = win.lastObservedFrame;
  if (prevFrame >= 0 && safeFrame === prevFrame) return;
  if (prevFrame >= 0 && safeFrame < prevFrame) {
    clearTriggerContributionWindowV48(win);
    win.lastObservedFrame = safeFrame;
    return;
  }
  win.lastObservedFrame = safeFrame;
  if (prevFrame < 0) return;
  if (safeFrame - prevFrame >= TRIGGER_CONTRIBUTION_WINDOW_FRAMES_V48) {
    win.runningTotalAllyDamage = 0;
    win.buckets.fill(null);
    win.runningByTriggerId = {};
    return;
  }
  for (let f = prevFrame + 1; f <= safeFrame; f++) {
    const idx = f % TRIGGER_CONTRIBUTION_WINDOW_FRAMES_V48;
    const b = win.buckets[idx];
    if (b && safeFrame - b.frame >= TRIGGER_CONTRIBUTION_WINDOW_FRAMES_V48) {
      subtractBucketFromRunning(win, b);
      win.buckets[idx] = null;
    }
  }
}

function ensureBucketAndPair(
  win: TriggerContributionWindowV48,
  frame: number,
  triggerId: string,
  effectId: string,
): { readonly bDelta: MutableTriggerContribDeltaV48; readonly rDelta: MutableTriggerContribDeltaV48 } {
  const safeFrame = Math.max(0, Math.floor(frame));
  evictExpiredTriggerContribFramesV48(win, safeFrame);
  const idx = safeFrame % TRIGGER_CONTRIBUTION_WINDOW_FRAMES_V48;
  let bucket = win.buckets[idx];
  if (bucket && bucket.frame !== safeFrame) {
    subtractBucketFromRunning(win, bucket);
    bucket = null;
  }
  if (!bucket) {
    bucket = { frame: safeFrame, allyPostMitDamage: 0, byTriggerId: {} };
    win.buckets[idx] = bucket;
  }
  const eff = effectId || (triggerId.split(':').at(-1) ?? 'generic_proc');
  let bDelta = bucket.byTriggerId[triggerId];
  if (!bDelta) {
    bDelta = createEmptyDelta(eff);
    bucket.byTriggerId[triggerId] = bDelta;
  }
  let rDelta = win.runningByTriggerId[triggerId];
  if (!rDelta) {
    rDelta = createEmptyDelta(eff);
    win.runningByTriggerId[triggerId] = rDelta;
  }
  return { bDelta, rDelta };
}

export function registerTriggerSourceLabelSnapshotV48(
  win: TriggerContributionWindowV48 | undefined,
  snap: TriggerSourceLabelSnapshotV48,
): void {
  if (!win || !snap.triggerId.startsWith('hero:')) return;
  if (!win.labelSnapshotsByTriggerId[snap.triggerId]) {
    win.labelSnapshotsByTriggerId[snap.triggerId] = Object.freeze({ ...snap });
  }
}

export function recordWindowAllyDamageV48(
  win: TriggerContributionWindowV48 | undefined,
  frame: number,
  postMitDamage: number,
): void {
  if (!win || !(postMitDamage > 0)) return;
  const safeFrame = Math.max(0, Math.floor(frame));
  evictExpiredTriggerContribFramesV48(win, safeFrame);
  const idx = safeFrame % TRIGGER_CONTRIBUTION_WINDOW_FRAMES_V48;
  let bucket = win.buckets[idx];
  if (bucket && bucket.frame !== safeFrame) {
    subtractBucketFromRunning(win, bucket);
    bucket = null;
  }
  if (!bucket) {
    bucket = { frame: safeFrame, allyPostMitDamage: 0, byTriggerId: {} };
    win.buckets[idx] = bucket;
  }
  bucket.allyPostMitDamage += postMitDamage;
  win.runningTotalAllyDamage += postMitDamage;
}

export function recordWindowTriggerGateOutcomeV48(
  win: TriggerContributionWindowV48 | undefined,
  frame: number,
  triggerId: string,
  effectId: string,
  kind: TriggerGateEventKindV48,
  actualManaPaid = 0,
): void {
  if (!win || !triggerId.startsWith('hero:')) return;
  const { bDelta, rDelta } = ensureBucketAndPair(win, frame, triggerId, effectId);
  if (kind === 'opportunity') { bDelta.theoreticalOpportunities += 1; rDelta.theoreticalOpportunities += 1; }
  else if (kind === 'qualified') { bDelta.qualifiedCandidates += 1; rDelta.qualifiedCandidates += 1; }
  else if (kind === 'executed') {
    bDelta.actualExecuted += 1; rDelta.actualExecuted += 1;
    if (actualManaPaid > 0) { bDelta.actualManaPaid += actualManaPaid; rDelta.actualManaPaid += actualManaPaid; }
  } else if (kind === 'loss_cooldown') { bDelta.lossByCooldown += 1; rDelta.lossByCooldown += 1; }
  else if (kind === 'loss_budget') { bDelta.lossByBudget += 1; rDelta.lossByBudget += 1; }
  else if (kind === 'loss_cost') { bDelta.lossByInsufficientCost += 1; rDelta.lossByInsufficientCost += 1; }
  else if (kind === 'loss_invalid_target') { bDelta.lossByReentrancyOrInvalidTarget += 1; rDelta.lossByReentrancyOrInvalidTarget += 1; }
}

export function recordWindowTriggerCombatOutcomeV48(
  win: TriggerContributionWindowV48 | undefined,
  frame: number,
  triggerId: string,
  effectId: string,
  delta: {
    readonly postMitDamage?: number;
    readonly effectiveHeal?: number;
    readonly shieldGranted?: number;
    readonly shieldAbsorbed?: number;
    readonly controlCount?: number;
  },
): void {
  if (!win || !triggerId.startsWith('hero:')) return;
  const dmg = Math.max(0, delta.postMitDamage ?? 0);
  const heal = Math.max(0, delta.effectiveHeal ?? 0);
  const sGrant = Math.max(0, delta.shieldGranted ?? 0);
  const sAbs = Math.max(0, delta.shieldAbsorbed ?? 0);
  const ctrl = Math.max(0, Math.floor(delta.controlCount ?? 0));
  if (dmg <= 0 && heal <= 0 && sGrant <= 0 && sAbs <= 0 && ctrl <= 0) return;
  const { bDelta, rDelta } = ensureBucketAndPair(win, frame, triggerId, effectId);
  bDelta.postMitDamage += dmg; rDelta.postMitDamage += dmg;
  bDelta.effectiveHeal += heal; rDelta.effectiveHeal += heal;
  bDelta.shieldGranted += sGrant; rDelta.shieldGranted += sGrant;
  bDelta.shieldAbsorbed += sAbs; rDelta.shieldAbsorbed += sAbs;
  bDelta.controlCount += ctrl; rDelta.controlCount += ctrl;
}

export function exportTriggerContributionWindowSnapshotV48(
  win: TriggerContributionWindowV48,
  currentFrame: number,
  activeTriggers: readonly Pick<RegisteredTriggerV4, 'triggerId' | 'effectId'>[] = [],
): TriggerContributionWindowSnapshotV48 {
  const safeFrame = Math.max(0, Math.floor(currentFrame));
  evictExpiredTriggerContribFramesV48(win, safeFrame);
  const activeGearMap = new Map<string, string>();
  for (const t of activeTriggers) {
    if (t.triggerId.startsWith('hero:')) {
      activeGearMap.set(t.triggerId, t.effectId ?? (t.triggerId.split(':').at(-1) || 'generic_proc'));
    }
  }
  const allIds = new Set<string>([...activeGearMap.keys(), ...Object.keys(win.runningByTriggerId)]);
  const sortedIds = [...allIds].sort((a, b) => {
    const eqA = activeGearMap.has(a) ? 0 : 1;
    const eqB = activeGearMap.has(b) ? 0 : 1;
    return (eqA - eqB) || (a < b ? -1 : a > b ? 1 : 0);
  });
  const totalAlly = win.runningTotalAllyDamage;
  const rows: TriggerContributionInstanceRowV48[] = sortedIds.map((tid) => {
    const d = win.runningByTriggerId[tid];
    const effectId = activeGearMap.get(tid) ?? d?.effectId ?? (tid.split(':').at(-1) || 'generic_proc');
    const opp = d?.theoreticalOpportunities ?? 0;
    const qual = d?.qualifiedCandidates ?? 0;
    const exec = d?.actualExecuted ?? 0;
    const dmg = d?.postMitDamage ?? 0;
    return {
      triggerId: tid,
      effectId,
      currentlyEquipped: activeGearMap.has(tid),
      labelSnapshot: win.labelSnapshotsByTriggerId[tid],
      theoreticalOpportunities: opp,
      qualifiedCandidates: qual,
      actualExecuted: exec,
      lossByProcMiss: Math.max(0, qual - exec),
      lossByCooldown: d?.lossByCooldown ?? 0,
      lossByBudget: d?.lossByBudget ?? 0,
      lossByInsufficientCost: d?.lossByInsufficientCost ?? 0,
      lossByReentrancyOrInvalidTarget: d?.lossByReentrancyOrInvalidTarget ?? 0,
      postMitDamage: dmg,
      damageShareRatio: totalAlly > 0 ? Math.min(1, dmg / totalAlly) : null,
      actualTriggerRate: opp > 0 ? exec / opp : null,
      conditionalHitRate: qual > 0 ? exec / qual : null,
      effectiveHeal: d?.effectiveHeal ?? 0,
      shieldGranted: d?.shieldGranted ?? 0,
      shieldAbsorbed: d?.shieldAbsorbed ?? 0,
      controlCount: d?.controlCount ?? 0,
      actualManaPaid: d?.actualManaPaid ?? 0,
    };
  });
  return {
    currentFrame: safeFrame,
    windowFrames: TRIGGER_CONTRIBUTION_WINDOW_FRAMES_V48,
    windowStartFrame: Math.max(0, safeFrame - (TRIGGER_CONTRIBUTION_WINDOW_FRAMES_V48 - 1)),
    totalAllyPostMitDamage: totalAlly,
    rows,
  };
}

export function captureEnemyOpeningLifeV48(enemies: readonly { readonly id: string; readonly life: number }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of enemies) m.set(e.id, Math.max(0, e.life));
  return m;
}

export function settleFrameAllyContribV48(
  win: TriggerContributionWindowV48 | undefined,
  frame: number,
  opening: ReadonlyMap<string, number>,
  enemies: readonly { readonly id: string; readonly life: number }[],
): void {
  if (!win) return;
  let dmg = 0;
  for (const e of enemies) {
    const prev = opening.get(e.id);
    if (prev !== undefined) dmg += Math.max(0, prev - Math.max(0, e.life));
  }
  if (dmg > 0) recordWindowAllyDamageV48(win, frame, dmg);
  else evictExpiredTriggerContribFramesV48(win, frame);
}
