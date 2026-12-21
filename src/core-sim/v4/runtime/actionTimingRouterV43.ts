/**
 * PerpetualDusk V4.3 · 5-Carrier & Time-Domain Action Frame Router,
 * Inherited T-Slot Tactic Committer, and Hero Slot Readiness Helpers (Pure Zero-DOM).
 * Strictly isolates W(main/off), B(shield), K(boot), C(clawBody), S(cast_fcr), and construct_deploy speeds.
 */

import type {
  BaseKindV4,
  CombatEventV4,
  MasteryDefinitionV4,
  PrimarySlotIdV4,
  SkillSlotSpecV4,
} from '../contracts/index.js';
import {
  computeAttackFramesV4,
  computeCastFramesV4,
  computeDeployFramesV4,
} from '../foundation/breakpoints.js';
import { rollChanceV4 } from '../foundation/rng.js';
import { checkActionBaseLoadoutReadyV4 } from '../compiler/equipmentEligibility.js';
import {
  decorateActionWithDirectedKeystoneV4,
  evaluateWorldSecondaryPassivesV43,
} from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import { evaluateSkillPoolsV4, type EvaluatedSkillPoolsV4 } from '../progression/skillPools.js';
import { createCommittedActionV4, type CreateActionParamsV4 } from './actionLifecycle.js';
import type { SimBattleWorldV4 } from './battleWorld.js';
import type { createFrameResourceLockTableV4 } from './contentionLock.js';
import { availableCorpseV4, needsCorpseV4 } from './frameStepperHelpers.js';

export interface HeroActionTimingSpeedsV43 {
  readonly globalIasPct?: number;
  readonly globalFcrPct?: number;
  readonly deploySpeedPct?: number;
  readonly mainHandLocalIasPct?: number;
  readonly offHandLocalIasPct?: number;
  readonly shieldLocalIasPct?: number;
  readonly bootLocalIasPct?: number;
}

/**
 * Resolves effective IAS % for an `attack_ias` action strictly by isolated carrier (`W` main/off, `B`, `K`, `C`).
 */
export function resolveCarrierAttackIasPctV43(
  heroSpeeds: HeroActionTimingSpeedsV43,
  baseKind: BaseKindV4 = 'W',
  activeHand: 'main' | 'off' = 'main',
): number {
  const globalIas = heroSpeeds.globalIasPct ?? 0;
  if (baseKind === 'W') {
    const handLocal = activeHand === 'off'
      ? (heroSpeeds.offHandLocalIasPct ?? 0)
      : (heroSpeeds.mainHandLocalIasPct ?? 0);
    return globalIas + handLocal;
  }
  if (baseKind === 'B') return globalIas + (heroSpeeds.shieldLocalIasPct ?? 0);
  if (baseKind === 'K') return globalIas + (heroSpeeds.bootLocalIasPct ?? 0);
  return globalIas;
}

/**
 * Resolves action frames by time domain (`attack_ias` | `cast_fcr` | `construct_deploy`).
 */
export function resolveActionFramesByDomainV43(
  sk: Pick<SkillSlotSpecV4, 'baseFrames' | 'timeDomain'>,
  heroSpeeds: HeroActionTimingSpeedsV43,
  baseKind: BaseKindV4 = 'W',
  activeHand: 'main' | 'off' = 'main',
): number {
  if (sk.timeDomain === 'attack_ias') {
    return computeAttackFramesV4(sk.baseFrames, resolveCarrierAttackIasPctV43(heroSpeeds, baseKind, activeHand));
  }
  if (sk.timeDomain === 'cast_fcr') {
    return computeCastFramesV4(sk.baseFrames, heroSpeeds.globalFcrPct ?? 0);
  }
  if (sk.timeDomain === 'construct_deploy') {
    return computeDeployFramesV4(sk.baseFrames, heroSpeeds.deploySpeedPct ?? 0);
  }
  return sk.baseFrames;
}

/**
 * Resolves effective skill cooldown frames after `3a_t_fcr_cdr` (`transmutedCooldownRecovery`, capped at 20%).
 */
export function resolveSkillCooldownFramesV43(w: SimBattleWorldV4, baseCooldownFrames: number): number {
  if (baseCooldownFrames <= 0) return 0;
  const cdr = Math.min(0.20, Math.max(0, evaluateWorldSecondaryPassivesV43(w).transmutedCooldownRecovery));
  if (cdr <= 0) return baseCooldownFrames;
  const floorFrames = Math.min(baseCooldownFrames, 4);
  return Math.max(floorFrames, Math.round(baseCooldownFrames * (1 - cdr)));
}

/**
 * Settles generic `*_spend` discrete charge consumption across non-6B primary masteries, applying
 * `6b_t_ias_retain` (`chargeRetainBonus`) when active (<= 85% cap, strictly consuming >= 1 charge;
 * zero RNG draws when `chargeRetainBonus === 0`).
 */
export function settleDefaultSecondaryResourceSpendV43(w: SimBattleWorldV4, heldBefore: number): void {
  if (w.build.primaryMasteryId === '6B') return;
  if (w.hero.secondaryResource === heldBefore) {
    w.hero.secondaryResource = 0;
  }
  if (heldBefore <= 1 || w.hero.secondaryResourceMax > 12) return;
  const consumed = heldBefore - w.hero.secondaryResource;
  if (consumed <= 1) return;
  const retainBonus = Math.min(0.85, Math.max(0, evaluateWorldSecondaryPassivesV43(w).chargeRetainBonus));
  if (retainBonus <= 0) return;
  let refunded = 0;
  let rng = w.rng;
  for (let i = 0; i < consumed; i++) {
    const r = rollChanceV4(rng, 'triggerAndProc', retainBonus);
    rng = r.streams;
    if (r.hit) refunded += 1;
  }
  w.rng = rng;
  if (refunded >= consumed) refunded = consumed - 1;
  w.hero.secondaryResource = Math.min(w.hero.secondaryResourceMax, w.hero.secondaryResource + refunded);
  w.hero.lastConsumedOrbs = consumed - refunded;
  w.hero.lastRetainedOrbs = refunded;
}

export function alignCustomizedActionFramesV43(
  sk: Pick<SkillSlotSpecV4, 'baseFrames' | 'timeDomain'>,
  heroSpeeds: HeroActionTimingSpeedsV43,
  baseDraft: CreateActionParamsV4,
  customized: CreateActionParamsV4,
  previewHand: 'main' | 'off',
): CreateActionParamsV4 {
  const effHand = customized.activeHand ?? 'main';
  if (
    customized.totalActionFrames !== baseDraft.totalActionFrames ||
    (customized.baseKind === baseDraft.baseKind && effHand === previewHand)
  ) {
    return customized;
  }
  const reFrames = resolveActionFramesByDomainV43(sk, heroSpeeds, customized.baseKind, effHand);
  return { ...customized, totalActionFrames: reFrames, windupFrames: Math.max(2, Math.floor(reFrames / 2)) };
}

export function resolveFallbackStrikeFramesV43(
  heroSpeeds: HeroActionTimingSpeedsV43,
  baseKind: BaseKindV4 = 'W',
  activeHand: 'main' | 'off' = 'main',
): number {
  return computeAttackFramesV4(12, resolveCarrierAttackIasPctV43(heroSpeeds, baseKind, activeHand));
}

export function resolveInheritedTSlotReplacementV43(w: SimBattleWorldV4) {
  if (w.build.secondaryPoints.inh < 1) return undefined;
  const secondary = w.build.secondary;
  return V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries
    .find((m) => m.masteryId === secondary.secondaryMasteryId)
    ?.inheritanceChoices.find((c) => c.choiceId === secondary.inheritanceChoiceId && c.replacesSlot === 'T');
}

export function commitInheritedTacticV43(
  w: SimBattleWorldV4,
  id: string,
  baseDraft: CreateActionParamsV4,
  events: CombatEventV4[],
  hostMultiplier = 1,
  slotBaseFrames = baseDraft.totalActionFrames,
): void {
  const level = evaluateSkillPoolsV4(w.build, w.hero.softSkills).effectiveInheritanceLevel;
  const baseKind: BaseKindV4 = id === '5b_inh_shield_art' ? 'B' : id === '6b_inh_boot_art' ? 'K' : 'W';
  const totalFrames = computeAttackFramesV4(slotBaseFrames, resolveCarrierAttackIasPctV43(w.hero, baseKind, 'main'));
  if (id === '7a_inh_skirmish_step') w.hero.shield = Math.min(w.hero.maxLife, w.hero.shield + level * 2);
  w.activeAction = createCommittedActionV4(decorateActionWithDirectedKeystoneV4(w, {
    ...baseDraft,
    skillId: id,
    baseKind,
    totalActionFrames: totalFrames,
    windupFrames: Math.max(2, Math.floor(totalFrames / 2)),
    nativeElement: 'phys',
    effectiveSkillLevel: level,
    routeMultiplier: hostMultiplier,
    totalSegments: id === '7b_inh_throw_skill' ? 2 : 1,
  }, events));
  events.push({
    frame: w.frame,
    eventSeq: w.nextEventSeq++,
    rootId: baseDraft.rootId,
    parentEventId: null,
    kind: 'action_committed',
    actorId: 'hero',
    detail: id,
  });
}

export function isHeroSlotActionReadyV43(params: {
  readonly w: SimBattleWorldV4;
  readonly pm: MasteryDefinitionV4;
  readonly pools: EvaluatedSkillPoolsV4;
  readonly slot: PrimarySlotIdV4;
  readonly lockTable: ReturnType<typeof createFrameResourceLockTableV4>;
  readonly hasHostChooser: boolean;
}): boolean {
  const { w, pm, pools, slot, lockTable, hasHostChooser } = params;
  if (!pools.slotUnlocked[slot]) return false;
  const sk = pm.slots[slot];
  const hasTReplacement = slot === 'T' && Boolean(resolveInheritedTSlotReplacementV43(w));
  if (w.equipmentLoadout && !hasTReplacement && sk.components.some((c) => checkActionBaseLoadoutReadyV4(c.baseKind, c.tags, w.equipmentLoadout!))) {
    return false;
  }
  if ((w.cooldownEndFrames[sk.skillId] ?? 0) > w.frame) return false;
  if (slot === 'Q' && pm.masteryId === '6B' && w.hero.secondaryResource < (pools.activeBranch === 'R' ? 6 : pools.activeBranch === 'L' ? 2 : 1)) {
    return false;
  }
  if (hasHostChooser && needsCorpseV4(w, sk.components[0].tags, pools) && !availableCorpseV4(w, lockTable)) return false;
  if (hasHostChooser && !hasTReplacement && sk.skillId === '8a_storm_eye' && !w.persistentObjects.some((o) => o.maxCountGroup === '8a_cataclysm_fields' && !o.terminationReason)) {
    return false;
  }
  if (hasHostChooser && !hasTReplacement && sk.skillId === '6a_retarget_calibrate' && !w.persistentObjects.some((o) => o.kind === (pools.activeBranch === 'R' ? 'mine' : 'sentry') && !o.terminationReason)) {
    return false;
  }
  const floor = slot === 'P' ? 0 : w.hero.manaTacticalFloor;
  return w.hero.mana >= sk.manaCost && (w.hero.mana - sk.manaCost) >= floor;
}
