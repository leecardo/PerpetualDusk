/**
 * PerpetualDusk V4 · 10-Gate Trigger Engine & 4-Counter Loss Telemetry
 * Gates: 1.Non-rootable block -> 2.Whitelist(theoretical) -> 3.Anti-reentrancy/target ->
 * 4.Depth(<=1|2) -> 5.Personal ICD -> 6.Group ICD -> 7.Per-root budget(<=4) ->
 * 8.25F rolling budget(<=12) -> 9.Independent cost precheck(qualified) -> 10.Proc roll & pay.
 */

import type {
  BaseKindV4,
  ResourceDeltaRecordV4,
  RngFourStreamsStateV4,
  TriggerGateSpecV4,
  TriggerTelemetryCountersV4,
} from '../contracts/index.js';
import { rollChanceV4 } from '../foundation/rng.js';
import { commitActiveResourceSpendV4 } from '../math/resourceLedger.js';
import {
  recordWindowTriggerGateOutcomeV48,
  type TriggerContributionWindowV48,
} from './triggerContributionWindowV48.js';

export const TRIGGER_ROOT_BUDGET_CAP_V4 = 4;
export const TRIGGER_WINDOW_FRAMES_V4 = 25;
export const TRIGGER_WINDOW_BUDGET_CAP_V4 = 12;

export interface RegisteredTriggerV4 extends TriggerGateSpecV4 {
  readonly ownerId: string;
  readonly sourceSlotOrder: number;
  readonly requiredTags?: readonly string[];
  readonly damageScalar: number;
  readonly element: 'phys' | 'fire' | 'cold' | 'light' | 'poison' | 'magic';
}

export interface TriggerEventCandidateV4 {
  readonly frame: number;
  readonly eventSeq: number;
  readonly rootId: string;
  readonly hook: TriggerGateSpecV4['hook'];
  readonly originKind:
    | 'direct_action'
    | 'projectile'
    | 'persistent_pulse'
    | 'trigger_proc'
    | 'passive_thorns'
    | 'elemental_reaction'
    | 'self_burn'
    | 'ailment_tick';
  readonly baseKind?: BaseKindV4;
  readonly tags: readonly string[];
  readonly depth: number;
  readonly ancestorEffectIds: readonly string[];
  readonly effectiveness: number;
  readonly segmentWeight: number;
  readonly hasValidTarget: boolean;
  readonly targetId: string | null;
  readonly activeHandV48?: 'main' | 'off';
  readonly carrierBaseSumSnapshotV48?: number;
  readonly persistentWhitelistOkV48?: boolean;
  readonly carrierValidV48?: boolean;
  readonly targetAliveV48?: boolean;
  readonly hasNeighborIn4m5V48?: boolean;
  readonly killSnapshotV48?: {
    readonly deadId: string;
    readonly x: number;
    readonly y: number;
    readonly maxLife: number;
    readonly tier: 'normal' | 'elite' | 'boss';
  };
}

export interface TriggerRuntimeBookkeepingV4 {
  readonly personalIcdEnd: Record<string, number>;
  readonly groupIcdEnd: Record<string, number>;
  readonly rootExecCount: Record<string, number>;
  readonly ownerRollingFrames: Record<string, number[]>;
  readonly counters: Record<string, {
    theoreticalOpportunities: number;
    qualifiedCandidates: number;
    actualExecuted: number;
    lossByCooldown: number;
    lossByBudget: number;
    lossByInsufficientCost: number;
    lossByReentrancyOrInvalidTarget: number;
  }>;
}

export function createTriggerBookkeepingV4(): TriggerRuntimeBookkeepingV4 {
  return {
    personalIcdEnd: {},
    groupIcdEnd: {},
    rootExecCount: {},
    ownerRollingFrames: {},
    counters: {},
  };
}

function ensureCounter(book: TriggerRuntimeBookkeepingV4, sourceId: string) {
  if (!book.counters[sourceId]) {
    book.counters[sourceId] = {
      theoreticalOpportunities: 0,
      qualifiedCandidates: 0,
      actualExecuted: 0,
      lossByCooldown: 0,
      lossByBudget: 0,
      lossByInsufficientCost: 0,
      lossByReentrancyOrInvalidTarget: 0,
    };
  }
  return book.counters[sourceId];
}

function compareCodePoint(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

const NON_ROOTABLE_ORIGINS = new Set(['passive_thorns', 'elemental_reaction', 'self_burn', 'ailment_tick']);

function evaluateGates1To8(
  trig: RegisteredTriggerV4,
  ev: TriggerEventCandidateV4,
  book: TriggerRuntimeBookkeepingV4,
  contribWin?: TriggerContributionWindowV48,
): 'skip_silent' | 'rejected_logged' | 'pass_to_cost' {
  // Gate 1: Non-rootable passive/DoT sources never initiate chains; hero:* stops at depth 1 & whitelisted persistent pulses
  if (NON_ROOTABLE_ORIGINS.has(ev.originKind)) return 'skip_silent';
  const isGearTrig = trig.triggerId.startsWith('hero:');
  if (isGearTrig && ev.originKind === 'trigger_proc') return 'skip_silent';
  if (isGearTrig && ev.originKind === 'persistent_pulse' && (!ev.persistentWhitelistOkV48 || ev.hook !== 'on_effective_hit')) {
    return 'skip_silent';
  }
  // Gate 2: Hook (incl. multi-hook), BaseKind, Carrier & Tag whitelist -> Theoretical Opportunity
  const matchesHook = trig.hook === ev.hook || Boolean(trig.hooks?.includes(ev.hook));
  if (!matchesHook) return 'skip_silent';
  if (ev.baseKind && trig.allowedBases.length > 0 && !trig.allowedBases.includes(ev.baseKind)) return 'skip_silent';
  if (isGearTrig && ev.carrierValidV48 === false) return 'skip_silent';
  if (trig.requiredTags && !trig.requiredTags.every((t) => ev.tags.includes(t))) return 'skip_silent';

  const effId = trig.effectId ?? (trig.triggerId.split(':').at(-1) || 'generic_proc');
  const ctr = ensureCounter(book, trig.triggerId);
  ctr.theoreticalOpportunities += 1;
  recordWindowTriggerGateOutcomeV48(contribWin, ev.frame, trig.triggerId, effId, 'opportunity');

  // Gate 3: Ancestor chain anti-reentrancy & valid target (explicit kill / self-benefit effects allow 0 living enemies)
  const selfBenefitOk =
    trig.effectId === 'uniq_c1_shield_frost' ||
    trig.effectId === 'proc_holy_pulse' ||
    (trig.effectId === 'proc_kill_soul_feast' && ev.hook === 'on_kill');
  const gearHitTargetOk = !isGearTrig || (ev.hook !== 'on_effective_hit' && ev.hook !== 'on_crit') ||
    (trig.effectId === 'proc_frost_nova' ? (ev.targetAliveV48 !== false || ev.hasNeighborIn4m5V48 === true) : ev.targetAliveV48 !== false);
  if (ev.ancestorEffectIds.includes(trig.triggerId) || ((!ev.hasValidTarget || !gearHitTargetOk) && !selfBenefitOk)) {
    ctr.lossByReentrancyOrInvalidTarget += 1;
    recordWindowTriggerGateOutcomeV48(contribWin, ev.frame, trig.triggerId, effId, 'loss_invalid_target');
    return 'rejected_logged';
  }
  // Gate 4: Depth ceiling
  if (ev.depth + 1 > trig.maxDepth) {
    ctr.lossByBudget += 1;
    recordWindowTriggerGateOutcomeV48(contribWin, ev.frame, trig.triggerId, effId, 'loss_budget');
    return 'rejected_logged';
  }
  // Gate 5 & 6: Personal & Group Fixed ICD (zero FCR/IAS/CDR scaling)
  const pEnd = book.personalIcdEnd[trig.triggerId] ?? 0;
  const gEnd = trig.groupIcdId ? (book.groupIcdEnd[trig.groupIcdId] ?? 0) : 0;
  if (ev.frame < pEnd || ev.frame < gEnd) {
    ctr.lossByCooldown += 1;
    recordWindowTriggerGateOutcomeV48(contribWin, ev.frame, trig.triggerId, effId, 'loss_cooldown');
    return 'rejected_logged';
  }
  // Gate 7 & 8: Single-root budget (<=4) & 25F rolling window budget (<=12)
  const rootKey = `${trig.ownerId}::${ev.rootId}`;
  const usedRoot = book.rootExecCount[rootKey] ?? 0;
  const winArr = (book.ownerRollingFrames[trig.ownerId] ?? []).filter((f) => f > ev.frame - TRIGGER_WINDOW_FRAMES_V4);
  book.ownerRollingFrames[trig.ownerId] = winArr;
  if (usedRoot >= TRIGGER_ROOT_BUDGET_CAP_V4 || winArr.length >= TRIGGER_WINDOW_BUDGET_CAP_V4) {
    ctr.lossByBudget += 1;
    recordWindowTriggerGateOutcomeV48(contribWin, ev.frame, trig.triggerId, effId, 'loss_budget');
    return 'rejected_logged';
  }
  return 'pass_to_cost';
}

export interface ExecutedTriggerFireV4 {
  readonly trigger: RegisteredTriggerV4;
  readonly rootId: string;
  readonly depth: number;
  readonly ancestorEffectIds: readonly string[];
  readonly targetId: string | null;
  readonly actualPaidMana: number;
  readonly ledgerRecord: ResourceDeltaRecordV4 | null;
}

export function releaseCompletedTriggerRootsV48(world: import('./battleWorld.js').SimBattleWorldV4): void {
  // Only unfinished actions and projectiles can reuse a root on a later frame.
  const counts = world.triggerBook.rootExecCount;
  for (const key in counts) {
    const root = key.slice(key.indexOf('::') + 2);
    if (world.activeAction?.rootId !== root && !world.projectiles.some(p => p.rootId === root)) delete counts[key];
  }
}

export function orderedTriggersV48(triggers: readonly RegisteredTriggerV4[]): readonly RegisteredTriggerV4[] {
  return triggers.length < 2 ? triggers : [...triggers].sort((a, b) =>
    (a.sourceSlotOrder - b.sourceSlotOrder) || compareCodePoint(a.triggerId, b.triggerId),
  );
}
export function evaluateTriggerQueueStepV4(params: {
  readonly candidateEvent: TriggerEventCandidateV4;
  readonly triggers: readonly RegisteredTriggerV4[];
  readonly book: TriggerRuntimeBookkeepingV4;
  readonly contribWindowV48?: TriggerContributionWindowV48;
  readonly currentMana: number;
  readonly usableMaxMana: number;
  readonly manaFloor?: number;
  readonly costReductionPct?: number;
  readonly rngStreams: RngFourStreamsStateV4;
  readonly nextEventSeq: () => number;
}): {
  readonly fired: readonly ExecutedTriggerFireV4[];
  readonly nextMana: number;
  readonly nextRng: RngFourStreamsStateV4;
} {
  const sorted = orderedTriggersV48(params.triggers);
  const fired: ExecutedTriggerFireV4[] = [];
  let mana = params.currentMana;
  let rng = params.rngStreams;
  const ev = params.candidateEvent;

  for (const trig of sorted) {
    const g18 = evaluateGates1To8(trig, ev, params.book, params.contribWindowV48);
    if (g18 !== 'pass_to_cost') continue;
    const effId = trig.effectId ?? (trig.triggerId.split(':').at(-1) || 'generic_proc');
    const ctr = ensureCounter(params.book, trig.triggerId);

    // Gate 9: Independent cost pre-check
    const cost = trig.independentManaCost * Math.max(0, 1 - (params.costReductionPct ?? 0) / 100);
    if (cost > 0 && mana - cost < (params.manaFloor ?? 0)) {
      ctr.lossByInsufficientCost += 1;
      recordWindowTriggerGateOutcomeV48(params.contribWindowV48, ev.frame, trig.triggerId, effId, 'loss_cost');
      continue;
    }
    ctr.qualifiedCandidates += 1;
    recordWindowTriggerGateOutcomeV48(params.contribWindowV48, ev.frame, trig.triggerId, effId, 'qualified');

    // Gate 10: Effectiveness-weighted proc roll on triggerAndProc stream (0.35 on hero:* persistent pulse)
    const isGearTrig = trig.triggerId.startsWith('hero:');
    const effScale = (isGearTrig && ev.originKind === 'persistent_pulse')
      ? 0.35
      : Math.min(1, Math.max(0, ev.effectiveness * ev.segmentWeight));
    const pProc = Math.min(1, Math.max(0, trig.baseChance) * effScale);
    const rolled = rollChanceV4(rng, 'triggerAndProc', pProc);
    rng = rolled.streams;
    if (!rolled.hit) continue;

    let ledgerRecord: ResourceDeltaRecordV4 | null = null;
    let paid = 0;
    if (cost > 0) {
      const spend = commitActiveResourceSpendV4({
        frame: ev.frame,
        eventSeq: params.nextEventSeq(),
        resource: 'mana',
        sourceId: trig.triggerId,
        currentPool: mana,
        usableMaxPool: params.usableMaxMana,
        requiredToHold: cost,
        costAfterReduction: cost,
      });
      mana = spend.nextPool;
      paid = spend.actualPaid;
      ledgerRecord = spend.ledgerRecord;
    }

    const effPersonalIcd = (isGearTrig && ev.originKind === 'persistent_pulse')
      ? Math.max(15, Math.floor(trig.personalIcdFrames))
      : Math.floor(trig.personalIcdFrames);
    if (effPersonalIcd > 0) {
      params.book.personalIcdEnd[trig.triggerId] = ev.frame + effPersonalIcd;
    }
    if (trig.groupIcdId && (trig.groupIcdFrames ?? 0) > 0) {
      params.book.groupIcdEnd[trig.groupIcdId] = ev.frame + Math.floor(trig.groupIcdFrames!);
    }
    const rootKey = `${trig.ownerId}::${ev.rootId}`;
    params.book.rootExecCount[rootKey] = (params.book.rootExecCount[rootKey] ?? 0) + 1;
    params.book.ownerRollingFrames[trig.ownerId].push(ev.frame);
    ctr.actualExecuted += 1;
    recordWindowTriggerGateOutcomeV48(params.contribWindowV48, ev.frame, trig.triggerId, effId, 'executed', paid);

    fired.push({
      trigger: trig,
      rootId: ev.rootId,
      depth: ev.depth + 1,
      ancestorEffectIds: [...ev.ancestorEffectIds, trig.triggerId],
      targetId: ev.targetId,
      actualPaidMana: paid,
      ledgerRecord,
    });
  }

  return { fired, nextMana: mana, nextRng: rng };
}

export function exportTriggerTelemetryV4(book: TriggerRuntimeBookkeepingV4): readonly TriggerTelemetryCountersV4[] {
  return Object.keys(book.counters)
    .sort(compareCodePoint)
    .map((sourceId) => ({ sourceId, ...book.counters[sourceId] }));
}
