/**
 * V3 Bounded Event Trigger Engine (`src/core-sim/v3/triggerEngine.ts`)
 *
 * Implements Q47, Q48, Q122 across BUILD_V3_COMBAT.md and COMBAT.md §投射物与事件预算 (`D08`, `D10`):
 *  - 11 Trigger Event Hooks:
 *      `on_attack_cast | on_spell_cast | on_hit | on_crit | on_kill | on_damaged | on_block | on_dodge | on_paid | on_detonate | on_summon_hit`
 *  - Deterministic candidate sort order: `root -> eventSeq -> sourceSlot -> effectId`
 *  - Pre-roll gates (rejected immediately with exact reason flag, NEVER deferred/backfilled):
 *      1. Reaction & Reflect never spawn roots or proc triggers (`反应、反射不生成根`)
 *      2. Hook, `matchTags` & bounded `condition` check
 *      3. Ancestor anti-reentrancy (`同链同效果不重入`, `D10: 自触发拒`)
 *      4. Depth cap (`根深0，默认只出深1，显式链路才到2`)
 *      5. Personal fixed ICD (default `5F`, invariant under FCR/IAS/CD recovery! `D08`)
 *      6. Group fixed ICD (`同组取最长截止帧`, `D10: 同组两必触发同时仅排序首个`)
 *      7. Per-owner root budget (`同所有者每根4次`, with optional reserved slot check for keystones)
 *      8. Per-owner rolling 25F window budget (`滚动25F最多12次`)
 *      9. Independent cost check (`独立有费用则先验再支付`)
 *  - Roll `min(1, chance * proc)` where `proc = isNonDamage ? 1 : min(1, effectiveness * segmentWeight)`;
 *    ONLY successful rolls occupy ICD, budgets, and pay independent costs (`成功才占用`).
 *  - Triggered skills use their own base, tags, and `G=1` (unless explicit own slvl), do not pay parent cost,
 *    do not inherit parent `G`/multipliers, and do not accelerate with FCR.
 */

import { calcFixedIcdFramesV3 } from './breakpoints';
import { createCombatEventV3, EventSequenceCounterV3 } from './combatMath';
import { compareCodePointsV3 } from './cryptoSha256';
import { ConditionEvalContextV3, evaluateConditionTreeV3 } from './definitions';
import { Xorshift32StreamV3 } from './rng';
import {
  CombatEventV3,
  ConditionNodeV3,
  NormalizedEffectV3,
  ResourceKindV3,
} from './types';

export const DEFAULT_TRIGGER_ICD_FRAMES_V3 = 5 as const;
export const MAX_TRIGGERS_PER_OWNER_PER_ROOT_V3 = 4 as const;
export const MAX_TRIGGERS_PER_OWNER_ROLLING_25F_V3 = 12 as const;
export const ROLLING_TRIGGER_WINDOW_FRAMES_V3 = 25 as const;
export const DEFAULT_MAX_TRIGGER_DEPTH_V3 = 1 as const;
export const EXPLICIT_AUTHORIZED_MAX_TRIGGER_DEPTH_V3 = 2 as const;

export type TriggerHookKindV3 =
  | 'on_attack_cast'
  | 'on_spell_cast'
  | 'on_hit'
  | 'on_crit'
  | 'on_kill'
  | 'on_damaged'
  | 'on_block'
  | 'on_dodge'
  | 'on_paid'
  | 'on_detonate'
  | 'on_summon_hit';

export type TriggerRejectReasonV3 =
  | 'reaction_or_reflect_no_trigger'
  | 'tag_or_condition_mismatch'
  | 'ancestor_reentrancy'
  | 'depth_exceeded'
  | 'personal_icd'
  | 'group_icd'
  | 'root_budget_exceeded'
  | 'rolling_25f_budget_exceeded'
  | 'insufficient_independent_cost'
  | 'zero_effective_chance';

export type TriggerSourceSlotV3 =
  | 'skill'
  | 'keystone'
  | 'main_hand'
  | 'off_hand'
  | 'helm'
  | 'armor'
  | 'gloves'
  | 'boots'
  | 'belt'
  | 'amulet'
  | 'ring_1'
  | 'ring_2'
  | 'charm'
  | 'merc_weapon'
  | 'merc_off_hand'
  | 'merc_helm'
  | 'merc_armor'
  | 'other';

const SOURCE_SLOT_ORDER: Readonly<Record<TriggerSourceSlotV3, number>> = {
  skill: 0,
  keystone: 1,
  main_hand: 2,
  off_hand: 3,
  helm: 4,
  armor: 5,
  gloves: 6,
  boots: 7,
  belt: 8,
  amulet: 9,
  ring_1: 10,
  ring_2: 11,
  charm: 12,
  merc_weapon: 13,
  merc_off_hand: 14,
  merc_helm: 15,
  merc_armor: 16,
  other: 17,
};

export function mapEffectKeyToTriggerHookV3(key: string): TriggerHookKindV3 | null {
  switch (key) {
    case 'trigger_on_attack_cast':
      return 'on_attack_cast';
    case 'trigger_on_cast':
      return 'on_spell_cast';
    case 'trigger_on_hit':
      return 'on_hit';
    case 'trigger_on_crit':
      return 'on_crit';
    case 'trigger_on_kill':
      return 'on_kill';
    case 'trigger_on_damaged':
      return 'on_damaged';
    case 'trigger_on_block':
      return 'on_block';
    case 'trigger_on_dodge':
      return 'on_dodge';
    case 'trigger_on_paid':
      return 'on_paid';
    case 'trigger_on_detonate':
      return 'on_detonate';
    case 'trigger_on_summon_hit':
      return 'on_summon_hit';
    default:
      return null;
  }
}

export interface RegisteredTriggerSpecV3 {
  /** Unique effect instance ID used for deterministic tie-break */
  effectId: string;
  /** Canonical logical effect/definition key prevented from re-entering along the same ancestor chain */
  canonicalEffectKey: string;
  sourceId: string;
  sourceSlot: TriggerSourceSlotV3;
  ownerId: string;
  actorId: string;
  hook: TriggerHookKindV3;
  refActionId: string;
  /** Base trigger probability in `[0, 1]` */
  baseChanceRatio: number;
  /** Fixed ICD in frames (`undefined`/`null` -> default 5F; `0` -> 0F; positive -> fixed integer >= 1F) */
  icdFrames?: number | null;
  /** Shared cooldown group (`'none'` or empty means personal ICD only) */
  group?: string;
  matchTags?: readonly string[];
  condition?: ConditionNodeV3;
  /** Explicit depth-2 chain authorization (`默认只出深1，显式链路才到2`) */
  allowDepth2?: boolean;
  /** Conditional or tag-scoped depth-2 authorization rules evaluated against trigger event context */
  depth2AuthRules?: ReadonlyArray<{ condition: ConditionNodeV3; matchTags: readonly string[] }>;
  /** Independent cost required by the triggered skill itself (verified before roll, paid only on success) */
  independentCost?: Partial<Record<ResourceKindV3, number>>;
  /** Optional minimum remaining root budget required (e.g., PAIRS.md keystone `预算不足保留2` or deterministic milestone) */
  deterministicNoProcRoll?: boolean;
}

export function buildTriggerSpecsFromEffectsV3(params: {
  effects: readonly NormalizedEffectV3[];
  ownerId: string;
  actorId: string;
  slotResolver?: (sourceId: string, eff: NormalizedEffectV3) => TriggerSourceSlotV3;
  allowDepth2Granted?: boolean;
}): RegisteredTriggerSpecV3[] {
  const specs: RegisteredTriggerSpecV3[] = [];
  let unconditionalDepth2 = Boolean(params.allowDepth2Granted);
  const conditionalDepth2Rules: Array<{ condition: ConditionNodeV3; matchTags: readonly string[] }> = [];
  for (const eff of params.effects) {
    if (eff.key === 'authorize_trigger_depth2' && eff.normalizedValue > 0) {
      if (eff.condition.kind === 'always' && eff.matchTags.length === 0) {
        unconditionalDepth2 = true;
      } else {
        conditionalDepth2Rules.push({
          condition: eff.condition,
          matchTags: eff.matchTags,
        });
      }
    }
  }

  // ITEMS.md §作用域裁决: "唯一授权和同名触发不复制" — deduplicate identical `(ownerId, hook, refActionId)` keeping highest chance
  const byNamedTrigger = new Map<string, RegisteredTriggerSpecV3>();
  for (const eff of params.effects) {
    if (eff.op !== 'trigger' || !eff.refId) continue;
    const hook = mapEffectKeyToTriggerHookV3(eff.key);
    if (!hook) continue;
    const slot: TriggerSourceSlotV3 = params.slotResolver
      ? params.slotResolver(eff.sourceId, eff)
      : eff.originHand === 'main'
        ? 'main_hand'
        : eff.originHand === 'off'
          ? 'off_hand'
          : 'other';

    const canonicalKey = `${hook}:${eff.refId}`;
    const cand: RegisteredTriggerSpecV3 = {
      effectId: eff.id,
      canonicalEffectKey: canonicalKey,
      sourceId: eff.sourceId,
      sourceSlot: slot,
      ownerId: params.ownerId,
      actorId: params.actorId,
      hook,
      refActionId: eff.refId,
      baseChanceRatio: Math.min(1, Math.max(0, eff.normalizedValue)),
      icdFrames: eff.icdFrames,
      group: eff.group && eff.group !== 'default' ? eff.group : 'none',
      matchTags: eff.matchTags,
      condition: eff.condition,
      allowDepth2: unconditionalDepth2,
      depth2AuthRules: conditionalDepth2Rules.length > 0 ? conditionalDepth2Rules : undefined,
    };

    const dedupKey = `${params.ownerId}::${canonicalKey}`;
    const prev = byNamedTrigger.get(dedupKey);
    if (!prev) {
      byNamedTrigger.set(dedupKey, cand);
    } else if (
      cand.baseChanceRatio > prev.baseChanceRatio + 1e-12 ||
      (Math.abs(cand.baseChanceRatio - prev.baseChanceRatio) <= 1e-12 &&
        ((SOURCE_SLOT_ORDER[cand.sourceSlot] ?? 99) < (SOURCE_SLOT_ORDER[prev.sourceSlot] ?? 99) ||
          ((SOURCE_SLOT_ORDER[cand.sourceSlot] ?? 99) === (SOURCE_SLOT_ORDER[prev.sourceSlot] ?? 99) &&
            compareCodePointsV3(cand.effectId, prev.effectId) < 0)))
    ) {
      byNamedTrigger.set(dedupKey, cand);
    }
  }
  specs.push(...byNamedTrigger.values());
  return specs;
}

export interface TriggerSourceEventContextV3 {
  frame: number;
  hook: TriggerHookKindV3;
  rootSeq: number;
  parentEventSeq: number;
  parentDepth: number;
  parentActionId: string;
  parentModeTag?: string;
  actorId: string;
  ownerId: string;
  targetId: string | null;
  tags: readonly string[];
  isNonDamageEvent?: boolean;
  addedEffectiveness?: number;
  segmentWeight?: number;
  /** Ancestor canonical effect keys & triggered action IDs along root -> ... -> parent */
  ancestorKeys: readonly string[];
  /** Bonus trigger chance ratio (e.g. secondary 1A elem_trigger_chance or 6A hit_trigger_chance) */
  bonusTriggerChanceRatio?: number;
  conditionContext?: Partial<ConditionEvalContextV3>;
}

export interface TriggerFiredOrderV3 {
  triggerEffectId: string;
  canonicalEffectKey: string;
  refActionId: string;
  ownerId: string;
  actorId: string;
  targetId: string | null;
  frame: number;
  rootSeq: number;
  parentEventSeq: number;
  depth: number;
  icdOccupiedFrames: number;
  group: string;
  effectiveChanceUsed: number;
  procCoeffUsed: number;
  paidIndependentCost: Partial<Record<ResourceKindV3, number>>;
  nextAncestorKeys: string[];
  /** Strictly enforced trigger execution contract (`Q48`) */
  inheritsParentGOrMultipliers: false;
  scalesWithFcr: false;
  triggerFireEvent: CombatEventV3;
}

export interface TriggerEvaluationOutcomeV3 {
  fired: TriggerFiredOrderV3[];
  rejected: Array<{
    triggerEffectId: string;
    refActionId: string;
    reason: TriggerRejectReasonV3;
    event: CombatEventV3;
  }>;
  rollMissedEffectIds: string[];
  events: CombatEventV3[];
}

export class TriggerBudgetRuntimeV3 {
  /** Keyed by `${ownerId}::${canonicalEffectKey}` -> nextReadyFrame */
  private _personalReadyFrame = new Map<string, number>();
  /** Keyed by `${ownerId}::${group}` -> nextReadyFrame */
  private _groupReadyFrame = new Map<string, number>();
  /** Keyed by `${ownerId}::${rootSeq}` -> count fired in this root (bounded FIFO cap <= 256) */
  private _rootCount = new Map<string, number>();
  private static readonly _MAX_TRACKED_ROOT_ENTRIES = 256;
  /** Keyed by `${ownerId}` -> fired frame timestamps */
  private _ownerWindowTimestamps = new Map<string, number[]>();

  getPersonalReadyFrame(ownerId: string, canonicalEffectKey: string): number {
    return this._personalReadyFrame.get(`${ownerId}::${canonicalEffectKey}`) ?? 0;
  }

  getGroupReadyFrame(ownerId: string, group: string): number {
    return this._groupReadyFrame.get(`${ownerId}::${group}`) ?? 0;
  }

  getRootUsedCount(ownerId: string, rootSeq: number): number {
    return this._rootCount.get(`${ownerId}::${rootSeq}`) ?? 0;
  }

  getRolling25FUsedCount(ownerId: string, currentFrame: number): number {
    const arr = this._ownerWindowTimestamps.get(ownerId);
    if (!arr || arr.length === 0) return 0;
    const pruned = arr.filter(ts => currentFrame - ts < ROLLING_TRIGGER_WINDOW_FRAMES_V3);
    this._ownerWindowTimestamps.set(ownerId, pruned);
    return pruned.length;
  }

  canReserveOneOwnerBudget(ownerId: string, rootSeq: number, currentFrame: number): boolean {
    if (this.getRootUsedCount(ownerId, rootSeq) >= MAX_TRIGGERS_PER_OWNER_PER_ROOT_V3) return false;
    if (this.getRolling25FUsedCount(ownerId, currentFrame) >= MAX_TRIGGERS_PER_OWNER_ROLLING_25F_V3) {
      return false;
    }
    return true;
  }

  consumeOneOwnerBudget(ownerId: string, rootSeq: number, currentFrame: number): boolean {
    if (!this.canReserveOneOwnerBudget(ownerId, rootSeq, currentFrame)) return false;
    const rKey = `${ownerId}::${rootSeq}`;
    this._rootCount.set(rKey, (this._rootCount.get(rKey) ?? 0) + 1);
    while (this._rootCount.size > TriggerBudgetRuntimeV3._MAX_TRACKED_ROOT_ENTRIES) {
      const oldestKey = this._rootCount.keys().next().value;
      if (oldestKey === undefined) break;
      this._rootCount.delete(oldestKey);
    }
    const winArr = this._ownerWindowTimestamps.get(ownerId) ?? [];
    winArr.push(currentFrame);
    this._ownerWindowTimestamps.set(ownerId, winArr);
    return true;
  }

    snapshotState(): {
    personalReady: Record<string, number>;
    groupReady: Record<string, number>;
    rollingTimestamps: Record<string, number[]>;
  } {
    const personalReady: Record<string, number> = {};
    for (const [k, v] of this._personalReadyFrame.entries()) personalReady[k] = v;
    const groupReady: Record<string, number> = {};
    for (const [k, v] of this._groupReadyFrame.entries()) groupReady[k] = v;
    const rollingTimestamps: Record<string, number[]> = {};
    for (const [k, v] of this._ownerWindowTimestamps.entries()) rollingTimestamps[k] = [...v];
    return { personalReady, groupReady, rollingTimestamps };
  }

  /**
   * Evaluates a batch of candidate triggers across one or more source events in strict
   * `root -> eventSeq -> sourceSlot -> effectId` deterministic order (`COMBAT.md §投射物与事件预算`).
   */
  evaluateTriggers(params: {
    candidates: ReadonlyArray<{
      spec: RegisteredTriggerSpecV3;
      eventCtx: TriggerSourceEventContextV3;
    }>;
    seqCounter: EventSequenceCounterV3;
    rng?: Xorshift32StreamV3;
    fixedRoll?: number;
    canPayIndependentCost?: (
      ownerId: string,
      cost: Partial<Record<ResourceKindV3, number>>
    ) => boolean;
    payIndependentCost?: (
      ownerId: string,
      cost: Partial<Record<ResourceKindV3, number>>
    ) => void;
  }): TriggerEvaluationOutcomeV3 {
    // Sort strictly by root -> eventSeq -> sourceSlot -> effectId
    const ordered = [...params.candidates].sort((a, b) => {
      if (a.eventCtx.rootSeq !== b.eventCtx.rootSeq) {
        return a.eventCtx.rootSeq - b.eventCtx.rootSeq;
      }
      if (a.eventCtx.parentEventSeq !== b.eventCtx.parentEventSeq) {
        return a.eventCtx.parentEventSeq - b.eventCtx.parentEventSeq;
      }
      const slotA = SOURCE_SLOT_ORDER[a.spec.sourceSlot] ?? 99;
      const slotB = SOURCE_SLOT_ORDER[b.spec.sourceSlot] ?? 99;
      if (slotA !== slotB) return slotA - slotB;
      return compareCodePointsV3(a.spec.effectId, b.spec.effectId);
    });

    const fired: TriggerFiredOrderV3[] = [];
    const rejected: TriggerEvaluationOutcomeV3['rejected'] = [];
    const rollMissedEffectIds: string[] = [];
    const events: CombatEventV3[] = [];

    const emitReject = (
      spec: RegisteredTriggerSpecV3,
      ctx: TriggerSourceEventContextV3,
      reason: TriggerRejectReasonV3
    ) => {
      const ev = createCombatEventV3(params.seqCounter, {
        frame: ctx.frame,
        root: ctx.rootSeq,
        parent: ctx.parentEventSeq,
        depth: ctx.parentDepth + 1,
        actor: spec.hook === 'on_summon_hit' ? ctx.actorId : spec.actorId,
        owner: spec.ownerId,
        target: ctx.targetId,
        action: spec.refActionId,
        kind: 'trigger_rejected',
        tags: ['trigger', ctx.hook],
        sourceIds: [spec.sourceId],
        flags: [`reason:${reason}`, `effect:${spec.effectId}`],
      });
      rejected.push({
        triggerEffectId: spec.effectId,
        refActionId: spec.refActionId,
        reason,
        event: ev,
      });
      events.push(ev);
    };

    for (const { spec, eventCtx } of ordered) {
      // Gate 0: Hook must match
      if (spec.hook !== eventCtx.hook) continue;
      // Owner must match event owner (summon autonomous actions share owner's frequency budget!)
      if (spec.ownerId !== eventCtx.ownerId) continue;

      // Gate 1: Reactions & Reflections NEVER generate trigger chains ("反应、反射不生成根")
      if (
        eventCtx.parentModeTag === 'reaction' ||
        eventCtx.parentModeTag === 'reflect' ||
        eventCtx.tags.includes('reaction') ||
        eventCtx.tags.includes('reflect')
      ) {
        emitReject(spec, eventCtx, 'reaction_or_reflect_no_trigger');
        continue;
      }

      // Gate 2: Match tags & bounded condition tree
      const tagSet = new Set(eventCtx.tags);
      let tagMatched = true;
      for (const mt of spec.matchTags || []) {
        if (!tagSet.has(mt)) {
          tagMatched = false;
          break;
        }
      }
      const condCtx: ConditionEvalContextV3 = {
        tags: tagSet,
        hpRatio: eventCtx.conditionContext?.hpRatio ?? 1,
        resources: eventCtx.conditionContext?.resources ?? {},
        enemyCount: eventCtx.conditionContext?.enemyCount ?? 1,
        targetStates: eventCtx.conditionContext?.targetStates ?? {},
        isBoss: eventCtx.conditionContext?.isBoss ?? false,
        isElite: eventCtx.conditionContext?.isElite ?? false,
        activeHand: eventCtx.conditionContext?.activeHand ?? 'main',
        activeWeaponFamily: eventCtx.conditionContext?.activeWeaponFamily ?? null,
        routeKey: eventCtx.conditionContext?.routeKey ?? '',
        mutexNode: eventCtx.conditionContext?.mutexNode ?? 'none',
      };
      const condOk = spec.condition ? evaluateConditionTreeV3(spec.condition, condCtx) : true;
      if (!tagMatched || !condOk) {
        emitReject(spec, eventCtx, 'tag_or_condition_mismatch');
        continue;
      }

      // Gate 3: Ancestor anti-reentrancy ("同链同效果不重入", D10: "自触发拒")
      const ancestorSet = new Set(eventCtx.ancestorKeys);
      if (
        ancestorSet.has(spec.canonicalEffectKey) ||
        ancestorSet.has(spec.effectId) ||
        ancestorSet.has(`action:${spec.refActionId}`) ||
        eventCtx.parentActionId === spec.refActionId
      ) {
        emitReject(spec, eventCtx, 'ancestor_reentrancy');
        continue;
      }

      // Gate 4: Depth cap ("根深0，默认只出深1，显式链路才到2", e.g. U70 裂镜 `落雷 -> 霜刺` one-way depth 2)
      const nextDepth = eventCtx.parentDepth + 1;
      const depth2TagSet = new Set<string>(tagSet);
      if (eventCtx.parentActionId) {
        depth2TagSet.add(eventCtx.parentActionId.replace(/\./g, '_'));
        depth2TagSet.add(`parent_${eventCtx.parentActionId.replace(/\./g, '_')}`);
      }
      depth2TagSet.add(`target_${spec.refActionId.replace(/\./g, '_')}`);
      const depth2CondCtx: ConditionEvalContextV3 = { ...condCtx, tags: depth2TagSet };

      const explicitTargetedDepth2Link = Boolean(
        nextDepth === 2 &&
          spec.depth2AuthRules?.some(
            rule =>
              evaluateConditionTreeV3(rule.condition, depth2CondCtx) &&
              rule.matchTags.every(mt => depth2TagSet.has(mt)) &&
              rule.matchTags.some(mt => mt.startsWith('target_'))
          )
      );
      const depth2Authorized =
        Boolean(spec.allowDepth2) ||
        explicitTargetedDepth2Link ||
        Boolean(
          spec.depth2AuthRules?.some(
            rule =>
              evaluateConditionTreeV3(rule.condition, depth2CondCtx) &&
              rule.matchTags.every(mt => depth2TagSet.has(mt))
          )
        );
      const maxAllowedDepth = depth2Authorized
        ? EXPLICIT_AUTHORIZED_MAX_TRIGGER_DEPTH_V3
        : DEFAULT_MAX_TRIGGER_DEPTH_V3;
      if (nextDepth > maxAllowedDepth) {
        emitReject(spec, eventCtx, 'depth_exceeded');
        continue;
      }

      // Gate 5: Personal fixed ICD (default 5F, never reduced by FCR/IAS/CD recovery!)
      const rawIcd =
        spec.icdFrames === undefined || spec.icdFrames === null
          ? DEFAULT_TRIGGER_ICD_FRAMES_V3
          : spec.icdFrames;
      const fixedIcd = calcFixedIcdFramesV3(rawIcd);
      const pKey = `${spec.ownerId}::${spec.canonicalEffectKey}`;
      const pReady = this._personalReadyFrame.get(pKey) ?? 0;
      if (eventCtx.frame < pReady) {
        emitReject(spec, eventCtx, 'personal_icd');
        continue;
      }

      // Gate 6: Group fixed ICD ("同组取最长截止帧", D10; explicit targeted depth-2 cross-member link e.g. U70 checks own personal ICD)
      const groupName = spec.group && spec.group !== 'none' ? spec.group : '';
      if (groupName && !explicitTargetedDepth2Link) {
        const gKey = `${spec.ownerId}::${groupName}`;
        const gReady = this._groupReadyFrame.get(gKey) ?? 0;
        if (eventCtx.frame < gReady) {
          emitReject(spec, eventCtx, 'group_icd');
          continue;
        }
      }

      // Gate 7: Root budget ("同所有者每根4次")
      const rKey = `${spec.ownerId}::${eventCtx.rootSeq}`;
      const usedInRoot = this._rootCount.get(rKey) ?? 0;
      if (usedInRoot >= MAX_TRIGGERS_PER_OWNER_PER_ROOT_V3) {
        emitReject(spec, eventCtx, 'root_budget_exceeded');
        continue;
      }

      // Gate 8: Rolling 25F window budget ("滚动25F最多12次")
      const usedInWindow = this.getRolling25FUsedCount(spec.ownerId, eventCtx.frame);
      if (usedInWindow >= MAX_TRIGGERS_PER_OWNER_ROLLING_25F_V3) {
        emitReject(spec, eventCtx, 'rolling_25f_budget_exceeded');
        continue;
      }

      // Gate 9: Independent cost verification BEFORE roll ("独立有费用则先验再支付")
      const cost = spec.independentCost ?? {};
      const hasCost = Object.values(cost).some(v => (v ?? 0) > 0);
      if (hasCost) {
        const payable = params.canPayIndependentCost
          ? params.canPayIndependentCost(spec.ownerId, cost)
          : false;
        if (!payable) {
          emitReject(spec, eventCtx, 'insufficient_independent_cost');
          continue;
        }
      }

      // Gate 10: Proc probability roll ("再抽 min(1,几率×proc)，成功才占用")
      const procCoeff =
        spec.deterministicNoProcRoll || eventCtx.isNonDamageEvent
          ? 1.0
          : Math.min(
              1.0,
              Math.max(
                0,
                (eventCtx.addedEffectiveness ?? 1.0) * (eventCtx.segmentWeight ?? 1.0)
              )
            );
      const rawChance = Math.max(
        0,
        spec.baseChanceRatio + (eventCtx.bonusTriggerChanceRatio ?? 0)
      );
      const effectiveChance = spec.deterministicNoProcRoll
        ? 1.0
        : Math.min(1.0, rawChance * procCoeff);

      if (effectiveChance <= 0) {
        emitReject(spec, eventCtx, 'zero_effective_chance');
        continue;
      }

      const roll =
        spec.deterministicNoProcRoll
          ? 0
          : params.fixedRoll !== undefined
            ? params.fixedRoll
            : params.rng
              ? params.rng.nextFloat()
              : 0;

      if (roll >= effectiveChance) {
        // Missed random draw -> do NOT occupy ICD, root budget, rolling budget, or cost!
        rollMissedEffectIds.push(spec.effectId);
        continue;
      }

      // SUCCESS -> Occupy cost, personal ICD, group ICD (max deadline), root count, and rolling 25F window!
      if (hasCost && params.payIndependentCost) {
        params.payIndependentCost(spec.ownerId, cost);
      }
      if (fixedIcd > 0) {
        const nextDeadline = eventCtx.frame + fixedIcd;
        this._personalReadyFrame.set(pKey, Math.max(pReady, nextDeadline));
        if (groupName) {
          const gKey = `${spec.ownerId}::${groupName}`;
          const prevG = this._groupReadyFrame.get(gKey) ?? 0;
          this._groupReadyFrame.set(gKey, Math.max(prevG, nextDeadline));
        }
      }
      this._rootCount.set(rKey, usedInRoot + 1);
      while (this._rootCount.size > TriggerBudgetRuntimeV3._MAX_TRACKED_ROOT_ENTRIES) {
        const oldestKey = this._rootCount.keys().next().value;
        if (oldestKey === undefined) break;
        this._rootCount.delete(oldestKey);
      }
      const winArr = this._ownerWindowTimestamps.get(spec.ownerId) ?? [];
      winArr.push(eventCtx.frame);
      this._ownerWindowTimestamps.set(spec.ownerId, winArr);

      // ITEMS.md row 22: `on_summon_hit` is cast by the hitting summon unit while sharing owner's trigger budget
      const resolvedActorId = spec.hook === 'on_summon_hit' ? eventCtx.actorId : spec.actorId;

      const fireEv = createCombatEventV3(params.seqCounter, {
        frame: eventCtx.frame,
        root: eventCtx.rootSeq,
        parent: eventCtx.parentEventSeq,
        depth: nextDepth,
        actor: resolvedActorId,
        owner: spec.ownerId,
        target: eventCtx.targetId,
        action: spec.refActionId,
        kind: 'trigger_fire',
        tags: ['trigger', 'triggered_spell', eventCtx.hook],
        sourceIds: [spec.sourceId],
        paid: hasCost ? { ...cost } : {},
        flags: [
          `effect:${spec.effectId}`,
          `icd:${fixedIcd}`,
          ...(groupName ? [`group:${groupName}`] : []),
        ],
      });
      events.push(fireEv);

      const nextAncestors = [
        ...eventCtx.ancestorKeys,
        spec.canonicalEffectKey,
        spec.effectId,
        `action:${eventCtx.parentActionId}`,
        `action:${spec.refActionId}`,
      ];

      fired.push({
        triggerEffectId: spec.effectId,
        canonicalEffectKey: spec.canonicalEffectKey,
        refActionId: spec.refActionId,
        ownerId: spec.ownerId,
        actorId: resolvedActorId,
        targetId: eventCtx.targetId,
        frame: eventCtx.frame,
        rootSeq: eventCtx.rootSeq,
        parentEventSeq: fireEv.seq,
        depth: nextDepth,
        icdOccupiedFrames: fixedIcd,
        group: groupName || 'none',
        effectiveChanceUsed: effectiveChance,
        procCoeffUsed: procCoeff,
        paidIndependentCost: hasCost ? { ...cost } : {},
        nextAncestorKeys: nextAncestors,
        inheritsParentGOrMultipliers: false,
        scalesWithFcr: false,
        triggerFireEvent: fireEv,
      });
    }

    return {
      fired,
      rejected,
      rollMissedEffectIds,
      events,
    };
  }
}
