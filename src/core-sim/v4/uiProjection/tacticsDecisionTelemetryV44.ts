/**
 * PerpetualDusk V4.4 (`v4.4.0.10`) · Auto-Tactics Off-Cooldown Decision-Point Telemetry
 * & 8th Dynamic Resource-Starvation Character Diagnostic (§5.3.2 #8, §5.5.1).
 *
 * INVARIANTS:
 * 1. Evaluated ONLY at true hero action decision points (`activeAction === null` & not hard-controlled
 *    & not overheat-locked & alive enemies present), using the PRE-ACTION world snapshot captured
 *    BEFORE mana deduction and cooldown assignment.
 * 2. Each unlocked off-cooldown (`cooldownReady`) skill not committed at that decision point increments
 *    AT MOST ONE (`1`) mutually exclusive reason among the 4 canonical categories.
 */

import type { PrimarySlotIdV4 } from '../contracts/index.js';
import { checkActionBaseLoadoutReadyV4 } from '../compiler/equipmentEligibility.js';
import { ACTIVE_SACRIFICE_REPLACEMENT_ID_2A } from '../masteries/c2_necromancer/undeadCommand2A.js';
import { requiredRage4CQV48 } from '../masteries/c4_bloodsworn/sunderingColossus4C.js';
import { canCalibrate6AV48, canDetonateMineV48, requiredKickOrbs6BV48 } from '../masteries/c6_assassin/assassinHandlers6A6B.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { resolveActiveInheritedTSlotMetaV44 } from '../masteries/secondaryAndKeystone/resonanceProfilesV44.js';
import { find2ASacrificeIndexV44, resolveNativeSlotManaCostV44 } from '../masteries/tacticalSlotMilestonesV44.js';
import { evaluateSkillPoolsV4, type EvaluatedSkillPoolsV4 } from '../progression/skillPools.js';
import type { SimBattleWorldV4 } from '../runtime/battleWorld.js';
import { evaluate4BTacticalStateV47, resolveActiveWorldPostureV47 } from '../runtime/dotTacticsAndCatalysisV47.js';
import { computeUsedSummonCapacityV4 } from '../runtime/unitsAndCorpses.js';
import type { StaticDiagnosticEntryV44 } from './characterStaticDiagnosticsV44.js';

export type TacticsNonCastReasonV44 =
  | 'mana_or_life_shortage'
  | 'secondary_resource_unmet'
  | 'no_valid_target_or_cap_full'
  | 'preempted_by_higher_priority';

export const TACTICS_NON_CAST_REASON_LABELS_ZH_V44: Readonly<Record<TacticsNonCastReasonV44, string>> = Object.freeze({
  mana_or_life_shortage: '魔力/生命不足',
  secondary_resource_unmet: '专属资源不足',
  no_valid_target_or_cap_full: '无合法目标或场上限已满',
  preempted_by_higher_priority: '被高优先级技能抢占',
});

export function getSecondaryResourceShortageLabelZhV48(masteryId?: string | null): string {
  if (masteryId === '4A' || masteryId === '4C') return '怒气不足';
  if (masteryId === '4B') return '无流血目标/血线受限';
  if (masteryId === '6B') return '聚气珠不足';
  if (masteryId === '6A') return '无可用地雷/机关';
  if (masteryId === '5C') return '音节/圣环不足';
  if (masteryId === '3A' || masteryId === '3B') return '热量条件受限';
  if (masteryId === '2A' || masteryId === '2B') return '缺尸骸/召唤不足';
  if (masteryId === '8B' || masteryId === '8C') return '野性/兽群不足';
  if (masteryId === '7A') return '瞄准层数不足';
  return TACTICS_NON_CAST_REASON_LABELS_ZH_V44.secondary_resource_unmet;
}

export interface SlotDecisionCounterV44 {
  readonly slot: PrimarySlotIdV4;
  readonly hotkeyZh: string;
  readonly skillNameZh: string;
  readonly unlocked: boolean;
  readonly readyDecisionPoints: number;
  readonly committedCasts: number;
  readonly nonCastByReason: Readonly<Record<TacticsNonCastReasonV44, number>>;
}

export interface DecisionPointSlotOutcomeV44 {
  readonly slot: PrimarySlotIdV4;
  readonly committed: boolean;
  readonly nonCastReason: TacticsNonCastReasonV44 | null;
}

export interface TacticsDecisionTelemetrySnapshotV44 {
  readonly buildFingerprint: string;
  readonly totalDecisionPoints: number;
  readonly recentWindowDecisionPoints: number;
  readonly recentResourceBlockedPoints: number;
  readonly recentResourceBlockSharePct: number;
  readonly slots: readonly SlotDecisionCounterV44[];
}

const SLOT_ORDER_V44: readonly PrimarySlotIdV4[] = ['T', 'P', 'Q', 'U'];
const SLOT_HOTKEY_ZH_V44: Readonly<Record<PrimarySlotIdV4, string>> = Object.freeze({
  T: '[5]',
  P: '[6]',
  Q: '[7]',
  U: '[8]',
});
const RECENT_DECISION_RING_CAP_V44 = 160;

export function capturePreDecisionWorldSnapshotV44(w: SimBattleWorldV4): SimBattleWorldV4 {
  return {
    ...w,
    activeAction: null,
    hero: { ...w.hero },
    cooldownEndFrames: { ...w.cooldownEndFrames },
    enemies: w.enemies.map((e) => ({ ...e })),
    corpses: w.corpses.map((c) => ({ ...c })),
    companions: w.companions.map((u) => ({ ...u })),
    persistentObjects: w.persistentObjects.map((o) => ({ ...o })),
  };
}

export function isHeroDecisionPointFrameV44(
  w: Pick<SimBattleWorldV4, 'activeAction' | 'hero' | 'frame' | 'enemies'>,
  wasIdleBeforeStep = w.activeAction === null,
): boolean {
  if (!wasIdleBeforeStep) return false;
  if (w.hero.isHardControlled) return false;
  if (w.frame < w.hero.overheatLockoutEndFrame) return false;
  return w.enemies.some((e) => e.life > 0);
}

function hasUnlockedCorpseAtFrameV44(w: SimBattleWorldV4): boolean {
  return w.corpses.some((c) => c.consumedByEventSeq === null && w.frame < c.expireFrame);
}

function classifySingleReadySlotNonCastReasonV44(
  w: SimBattleWorldV4,
  slot: PrimarySlotIdV4,
  chosenSlot: PrimarySlotIdV4 | 'basic_fallback' | null,
): TacticsNonCastReasonV44 {
  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === w.build.primaryMasteryId)!;
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const sk = pm.slots[slot];
  const hasSacrifice2A = (w.build.activeSlotReplacements ?? []).includes(ACTIVE_SACRIFICE_REPLACEMENT_ID_2A);
  const tReplacement = slot === 'T' && !hasSacrifice2A ? resolveActiveInheritedTSlotMetaV44(w.build) : undefined;
  const tags = tReplacement ? tReplacement.tags : sk.components[0]?.tags ?? [];

  const manaCost = tReplacement ? tReplacement.manaCost : resolveNativeSlotManaCostV44(w, slot, sk, pools);
  const floor = slot === 'P' ? 0 : Math.max(w.hero.manaTacticalFloor, w.tacticsPolicy?.manaReserveFloor ?? 0);
  const lifeRatio = w.hero.life / Math.max(1, w.hero.maxLife);
  const lifeStop = (sk.lifeCost ?? 0) > 0 && (w.tacticsPolicy?.enableLowLifePayStop ?? true) &&
    lifeRatio <= (w.tacticsPolicy?.lifeSafetyRatio ?? 0.30);
  if (w.hero.mana < manaCost || w.hero.mana - manaCost < floor || lifeStop) {
    return 'mana_or_life_shortage';
  }

  if (
    w.equipmentLoadout &&
    !tReplacement &&
    sk.components.some((c) => checkActionBaseLoadoutReadyV4(c.baseKind, c.tags, w.equipmentLoadout!))
  ) {
    return 'secondary_resource_unmet';
  }
  if (slot === 'T' && hasSacrifice2A && find2ASacrificeIndexV44(w, pools) < 0) return 'no_valid_target_or_cap_full';
  const needsCorpse =
    !tReplacement &&
    (tags.includes('corpse_consume') && !(w.build.primaryMasteryId === '2B' && pools.activeBranch === 'L'));
  if (needsCorpse && !hasUnlockedCorpseAtFrameV44(w)) {
    return 'secondary_resource_unmet';
  }
  if (slot === 'Q' && pm.masteryId === '4A') {
    const reqRage = (w.hero.whirlwind4ARageDiscountEndFrame ?? 0) > w.frame ? 3 : 4;
    if (w.hero.secondaryResource < reqRage) return 'secondary_resource_unmet';
  }
  if (slot === 'Q' && pm.masteryId === '4B') {
    const tac4B = evaluate4BTacticalStateV47(w, pools, resolveActiveWorldPostureV47(w));
    if (!tac4B.lifePayAllowed) return 'mana_or_life_shortage';
    if (!tac4B.readyToCommitQ) return 'secondary_resource_unmet';
  }
  if (slot === 'Q' && pm.masteryId === '4C' && w.hero.secondaryResource < requiredRage4CQV48(pools.activeBranch)) {
    return 'secondary_resource_unmet';
  }
  if (slot === 'Q' && pm.masteryId === '6B' && w.hero.secondaryResource < requiredKickOrbs6BV48(pools.activeBranch)) return 'secondary_resource_unmet';
  if (slot === 'Q' && pm.masteryId === '5C' && w.hero.secondaryResource < 1) return 'secondary_resource_unmet';
  if (slot === 'Q' && pm.masteryId === '2A' && w.hero.secondaryResource <= 0 && (w.hero.free2ARecruitBoneUntilFrame ?? 0) <= w.frame) {
    const usedSummon = computeUsedSummonCapacityV4(w.companions);
    if (usedSummon < w.hero.desiredSummonCapUsed) return 'secondary_resource_unmet';
  }
  if (pm.masteryId === '3A' && pools.activeBranch !== 'R' && slot === 'Q' && w.hero.secondaryResource >= 95) {
    return 'secondary_resource_unmet';
  }

  return classifyTargetCapOrPreemptionV44(w, slot, pm.masteryId, sk.skillId, pools, Boolean(tReplacement), tags, chosenSlot);
}

function classifyTargetCapOrPreemptionV44(
  w: SimBattleWorldV4,
  slot: PrimarySlotIdV4,
  masteryId: string,
  skillId: string,
  pools: EvaluatedSkillPoolsV4,
  hasTReplacement: boolean,
  tags: readonly string[],
  chosenSlot: PrimarySlotIdV4 | 'basic_fallback' | null,
): TacticsNonCastReasonV44 {
  if (!w.enemies.some((e) => e.life > 0)) return 'no_valid_target_or_cap_full';
  if (!hasTReplacement && tags.includes('beast_revive')) {
    const beasts = w.companions.filter((u) => u.category === 'Beast');
    const canFrenzy = pools.tacticalMilestoneTier >= 15 && w.enemies.some((e) => e.life > 0 && e.isEliteOrBoss);
    const hasReason = beasts.some((u) => u.state === 'DOWNED_IN_PLACE' || u.life < u.maxLife * 0.60) || (beasts.length > 0 && canFrenzy);
    if (!hasReason) return 'no_valid_target_or_cap_full';
  }
  if (!hasTReplacement && tags.includes('heat_trim') && w.hero.secondaryResource < (w.tacticsPolicy?.heatTrimThreshold ?? 82)) {
    return 'no_valid_target_or_cap_full';
  }
  if (!hasTReplacement && skillId === '5a_sanctum_shift' && !w.persistentObjects.some((o) => o.kind === 'hammer' && !o.terminationReason)) {
    return 'no_valid_target_or_cap_full';
  }
  if (!hasTReplacement && skillId === '8a_storm_eye' && !w.persistentObjects.some((o) => o.maxCountGroup === '8a_cataclysm_fields' && !o.terminationReason)) {
    return 'no_valid_target_or_cap_full';
  }
  if (slot === 'Q' && masteryId === '6A' && pools.activeBranch === 'R' && !w.persistentObjects.some(o => canDetonateMineV48(w, o))) {
    return 'no_valid_target_or_cap_full';
  }
  if (!hasTReplacement && skillId === '6a_retarget_calibrate' && !canCalibrate6AV48(w, pools)) return 'no_valid_target_or_cap_full';
  if (slot === 'Q' && masteryId === '2A' && computeUsedSummonCapacityV4(w.companions) >= w.hero.desiredSummonCapUsed) {
    return 'no_valid_target_or_cap_full';
  }
  if (chosenSlot && chosenSlot !== slot) return 'preempted_by_higher_priority';
  return 'no_valid_target_or_cap_full';
}

export function evaluateDecisionPointSlotOutcomesV44(params: {
  readonly worldBeforeOrAtDecision: SimBattleWorldV4;
  readonly wasIdleAtDecisionStart: boolean;
  readonly chosenSlot: PrimarySlotIdV4 | 'basic_fallback' | null;
}): readonly DecisionPointSlotOutcomeV44[] {
  const w = params.worldBeforeOrAtDecision;
  if (!isHeroDecisionPointFrameV44(w, params.wasIdleAtDecisionStart)) return [];
  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === w.build.primaryMasteryId);
  if (!pm) return [];
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const outcomes: DecisionPointSlotOutcomeV44[] = [];
  for (const slot of SLOT_ORDER_V44) {
    if (!pools.slotUnlocked[slot]) continue;
    const sk = pm.slots[slot];
    const cdEnd = w.cooldownEndFrames[sk.skillId] ?? 0;
    if (cdEnd > w.frame) continue;
    if (params.chosenSlot === slot) {
      outcomes.push({ slot, committed: true, nonCastReason: null });
    } else {
      outcomes.push({
        slot,
        committed: false,
        nonCastReason: classifySingleReadySlotNonCastReasonV44(w, slot, params.chosenSlot),
      });
    }
  }
  return outcomes;
}

interface MutableSlotCounterV44 {
  readyDecisionPoints: number;
  committedCasts: number;
  nonCastByReason: Record<TacticsNonCastReasonV44, number>;
}

function createEmptySlotCounterV44(): MutableSlotCounterV44 {
  return {
    readyDecisionPoints: 0,
    committedCasts: 0,
    nonCastByReason: {
      mana_or_life_shortage: 0,
      secondary_resource_unmet: 0,
      no_valid_target_or_cap_full: 0,
      preempted_by_higher_priority: 0,
    },
  };
}

export class TacticsDecisionTelemetryTrackerV44 {
  private buildFingerprint = '';
  private totalDecisionPoints = 0;
  private readonly counters: Record<PrimarySlotIdV4, MutableSlotCounterV44> = {
    T: createEmptySlotCounterV44(),
    U: createEmptySlotCounterV44(),
    Q: createEmptySlotCounterV44(),
    P: createEmptySlotCounterV44(),
  };
  private recentResourceBlockRing: boolean[] = [];

  public reset(nextFingerprint = this.buildFingerprint): void {
    this.buildFingerprint = nextFingerprint;
    this.totalDecisionPoints = 0;
    for (const s of SLOT_ORDER_V44) {
      this.counters[s] = createEmptySlotCounterV44();
    }
    this.recentResourceBlockRing = [];
  }

  public ensureFingerprint(fp: string): void {
    if (fp && fp !== this.buildFingerprint) this.reset(fp);
  }

  public recordDecisionPoint(params: {
    readonly buildFingerprint: string;
    readonly world: SimBattleWorldV4;
    readonly wasIdleAtDecisionStart: boolean;
    readonly chosenSlot: PrimarySlotIdV4 | 'basic_fallback' | null;
  }): readonly DecisionPointSlotOutcomeV44[] {
    this.ensureFingerprint(params.buildFingerprint);
    const outcomes = evaluateDecisionPointSlotOutcomesV44({
      worldBeforeOrAtDecision: params.world,
      wasIdleAtDecisionStart: params.wasIdleAtDecisionStart,
      chosenSlot: params.chosenSlot,
    });
    if (outcomes.length === 0) return outcomes;
    this.totalDecisionPoints += 1;
    let resourceStarvedOnPrimaryOffense = false;
    for (const o of outcomes) {
      const c = this.counters[o.slot];
      c.readyDecisionPoints += 1;
      if (o.committed) {
        c.committedCasts += 1;
      } else if (o.nonCastReason) {
        c.nonCastByReason[o.nonCastReason] += 1;
        if (
          (o.slot === 'Q' || o.slot === 'T' || o.slot === 'P') &&
          (o.nonCastReason === 'mana_or_life_shortage' || o.nonCastReason === 'secondary_resource_unmet') &&
          (params.chosenSlot === null || params.chosenSlot === 'basic_fallback' || (o.slot === 'Q' && o.nonCastReason === 'mana_or_life_shortage'))
        ) {
          resourceStarvedOnPrimaryOffense = true;
        }
      }
    }
    this.recentResourceBlockRing.push(resourceStarvedOnPrimaryOffense);
    if (this.recentResourceBlockRing.length > RECENT_DECISION_RING_CAP_V44) {
      this.recentResourceBlockRing.shift();
    }
    return outcomes;
  }

  public snapshot(params: {
    readonly buildFingerprint: string;
    readonly primaryMasteryId: string;
    readonly slotUnlocked: Readonly<Record<PrimarySlotIdV4, boolean>>;
    readonly skillNamesBySlot?: Partial<Record<PrimarySlotIdV4, string>>;
  }): TacticsDecisionTelemetrySnapshotV44 {
    this.ensureFingerprint(params.buildFingerprint);
    const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === params.primaryMasteryId);
    const recentTotal = this.recentResourceBlockRing.length;
    const recentBlocked = this.recentResourceBlockRing.filter(Boolean).length;
    const recentShare = recentTotal > 0 ? Math.round((recentBlocked / recentTotal) * 1000) / 10 : 0;
    const slots: SlotDecisionCounterV44[] = SLOT_ORDER_V44.map((slot) => {
      const c = this.counters[slot];
      return {
        slot,
        hotkeyZh: SLOT_HOTKEY_ZH_V44[slot],
        skillNameZh: params.skillNamesBySlot?.[slot] ?? pm?.slots[slot].label ?? slot,
        unlocked: Boolean(params.slotUnlocked[slot]),
        readyDecisionPoints: c.readyDecisionPoints,
        committedCasts: c.committedCasts,
        nonCastByReason: { ...c.nonCastByReason },
      };
    });
    return {
      buildFingerprint: this.buildFingerprint,
      totalDecisionPoints: this.totalDecisionPoints,
      recentWindowDecisionPoints: recentTotal,
      recentResourceBlockedPoints: recentBlocked,
      recentResourceBlockSharePct: recentShare,
      slots,
    };
  }
}

export function evaluateDynamicResourceDiagnosticV44(
  snap: TacticsDecisionTelemetrySnapshotV44 | null,
): StaticDiagnosticEntryV44 | null {
  if (!snap || snap.recentWindowDecisionPoints < 6) return null;
  const manaBlocks = snap.slots.reduce((s, r) => s + r.nonCastByReason.mana_or_life_shortage, 0);
  const secBlocks = snap.slots.reduce((s, r) => s + r.nonCastByReason.secondary_resource_unmet, 0);
  const totalStarved = manaBlocks + secBlocks;
  if (snap.recentResourceBlockedPoints < 3 || snap.recentResourceBlockSharePct < 25 || totalStarved < 3) {
    return null;
  }
  const topStarved = [...snap.slots]
    .map((r) => ({
      row: r,
      starve: r.nonCastByReason.mana_or_life_shortage + r.nonCastByReason.secondary_resource_unmet,
    }))
    .filter((x) => x.starve > 0)
    .sort((a, b) => b.starve - a.starve)[0];
  const dominantBottleneck =
    manaBlocks >= secBlocks ? '魔力/生命不足（或保留底线偏高）' : '专属资源不足（怒气/聚气珠/音节/热量/尸骸未达条件）';
  const targetSkillZh = topStarved ? `${topStarved.row.hotkeyZh} ${topStarved.row.skillNameZh}` : '核心主动技能';
  return {
    id: 'live_resource_starvation',
    severity: snap.recentResourceBlockSharePct >= 50 ? 'critical' : 'warn',
    titleZh: `实战资源断档：近期 ${snap.recentResourceBlockSharePct.toFixed(1)}% 技能选择时机受阻`,
    detailZh: `近 ${snap.recentWindowDecisionPoints} 次英雄可出手时机中，${targetSkillZh} 冷却已就绪但因【${dominantBottleneck}】阻塞 ${snap.recentResourceBlockedPoints} 次（累计缺蓝/低血 ${manaBlocks} 次 · 专属资源受阻 ${secBlocks} 次）。`,
    actionHintZh:
      manaBlocks >= secBlocks
        ? '补充法力回复/击中吸蓝词缀、雇佣冥思光环佣兵，或在自动战术面板调低保留魔力阈值。'
        : '提升起手攒能/产尸技能优先级、投入 T [5] 散热/战术辅助点，或佩戴对应职业专属特绿缩短资源空窗。',
  };
}
