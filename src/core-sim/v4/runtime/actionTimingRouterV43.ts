/**
 * PerpetualDusk V4.3 · 5-Carrier & Time-Domain Action Frame Router,
 * Inherited T-Slot Tactic Committer, and Hero Slot Readiness Helpers (Pure Zero-DOM).
 * Extracted in Phase 0 (v4.3.0.1) to drop frameStepper <= 21.5 KB
 * and prepare strict carrier/deploy frame routing for v4.3.0.2.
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
import { checkActionBaseLoadoutReadyV4 } from '../compiler/equipmentEligibility.js';
import { decorateActionWithDirectedKeystoneV4 } from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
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
 * Resolves action frames by time domain (`attack_ias` | `cast_fcr` | `construct_deploy`).
 * Phase 0 (v4.3.0.1) preserves exact baseline behavior; v4.3.0.2 switches per-carrier IAS & deploySpeedPct.
 */
export function resolveActionFramesByDomainV43(
  sk: Pick<SkillSlotSpecV4, 'baseFrames' | 'timeDomain'>,
  heroSpeeds: HeroActionTimingSpeedsV43,
  _baseKind?: BaseKindV4,
  _activeHand?: 'main' | 'off',
): number {
  if (sk.timeDomain === 'attack_ias') {
    return computeAttackFramesV4(sk.baseFrames, heroSpeeds.globalIasPct ?? 0);
  }
  if (sk.timeDomain === 'cast_fcr') {
    return computeCastFramesV4(sk.baseFrames, heroSpeeds.globalFcrPct ?? 0);
  }
  if (sk.timeDomain === 'construct_deploy') {
    return computeDeployFramesV4(sk.baseFrames, heroSpeeds.globalIasPct ?? 0);
  }
  return sk.baseFrames;
}

export function resolveFallbackStrikeFramesV43(
  heroSpeeds: HeroActionTimingSpeedsV43,
  _baseKind?: BaseKindV4,
): number {
  return computeAttackFramesV4(12, heroSpeeds.globalIasPct ?? 0);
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
): void {
  const level = evaluateSkillPoolsV4(w.build, w.hero.softSkills).effectiveInheritanceLevel;
  const baseKind: BaseKindV4 = id === '5b_inh_shield_art' ? 'B' : id === '6b_inh_boot_art' ? 'K' : 'W';
  if (id === '7a_inh_skirmish_step') w.hero.shield = Math.min(w.hero.maxLife, w.hero.shield + level * 2);
  w.activeAction = createCommittedActionV4(decorateActionWithDirectedKeystoneV4(w, {
    ...baseDraft,
    skillId: id,
    baseKind,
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
