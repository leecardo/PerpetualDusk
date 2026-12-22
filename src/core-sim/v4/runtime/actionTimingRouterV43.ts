/**
 * PerpetualDusk V4.4 · 5-Carrier & Time-Domain Action Frame Router,
 * Dual-Source Inherited T-Slot Tactic Committer (`V4.4-M01`), & Hero Slot Readiness Helpers (Pure Zero-DOM).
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
import { getPrimaryMasteryHandlerV4 } from '../masteries/handlerRegistry.js';
import { commitCasterInheritedTacticV43 } from '../masteries/secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import {
  applyDirectedKeystoneToActionDraftV43,
  applySecondaryPassivesToActionDraftV43,
  decorateActionWithDirectedKeystoneV4,
  evaluateWorldSecondaryPassivesV43,
} from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';
import {
  computeReplacementFinalCooldownFramesV44,
  computeTacticalReplacementHardMultV44,
  evaluateSkillPoolsV4,
  type EvaluatedSkillPoolsV4,
} from '../progression/skillPools.js';
import { INHERITED_T_SLOT_METAS_V44 } from '../progression/slotReplacement.js';
import {
  createCommittedActionV4,
  createInstantRecoveryActionV4,
  type CreateActionParamsV4,
} from './actionLifecycle.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from './battleWorld.js';
import type { createFrameResourceLockTableV4 } from './contentionLock.js';
import { availableCorpseV4, needsCorpseV4 } from './frameStepperHelpers.js';
import type { TriggerEventCandidateV4 } from './triggerEngine.js';

export interface HeroActionTimingSpeedsV43 {
  readonly globalIasPct?: number;
  readonly globalFcrPct?: number;
  readonly deploySpeedPct?: number;
  readonly mainHandLocalIasPct?: number;
  readonly offHandLocalIasPct?: number;
  readonly shieldLocalIasPct?: number;
  readonly bootLocalIasPct?: number;
}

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

export function resolveSkillCooldownFramesV43(w: SimBattleWorldV4, baseCooldownFrames: number): number {
  if (baseCooldownFrames <= 0) return 0;
  const passives = evaluateWorldSecondaryPassivesV43(w);
  const cdr = Math.min(0.25, Math.max(0, passives.transmutedCooldownRecovery + passives.resonanceCooldownRecovery));
  if (cdr <= 0) return baseCooldownFrames;
  const floorFrames = Math.min(baseCooldownFrames, 4);
  return Math.max(floorFrames, Math.round(baseCooldownFrames * (1 - cdr)));
}

export function resolveInheritedTSlotCooldownFramesV44(w: SimBattleWorldV4, choiceId: string, fallbackBaseCd = 125): number {
  const baseCd = INHERITED_T_SLOT_METAS_V44[choiceId]?.baseCooldownFrames ?? fallbackBaseCd;
  const passives = evaluateWorldSecondaryPassivesV43(w);
  const secCdr = Math.min(0.25, Math.max(0, passives.transmutedCooldownRecovery + passives.resonanceCooldownRecovery));
  return computeReplacementFinalCooldownFramesV44(baseCd, secCdr, w.build.primaryPoints.T);
}

export function settleDefaultSecondaryResourceSpendV43(w: SimBattleWorldV4, heldBefore: number): void {
  if (w.build.primaryMasteryId === '6B') return;
  if (w.hero.secondaryResource === heldBefore) {
    w.hero.secondaryResource = 0;
  }
  if (heldBefore <= 1 || w.hero.secondaryResourceMax > 12) return;
  const consumed = heldBefore - w.hero.secondaryResource;
  if (consumed <= 1) return;
  const passives = evaluateWorldSecondaryPassivesV43(w);
  const retainBonus = Math.min(0.85, Math.max(0, passives.chargeRetainBonus + passives.resonanceDetail.chargeRetainBonus));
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
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  if (!pools.secondaryIdentityUnlocked || w.build.secondary.kind !== 'dual_class' || w.build.secondaryPoints.inh < 1) {
    return undefined;
  }
  const secondary = w.build.secondary;
  return V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries
    .find((m) => m.masteryId === secondary.secondaryMasteryId)
    ?.inheritanceChoices.find((c) => c.choiceId === secondary.inheritanceChoiceId && c.replacesSlot === 'T');
}

function resolveInheritedTacticBaseScaleV43(w: SimBattleWorldV4, baseKind: BaseKindV4, inhLevel: number, tier: 0 | 1 | 5 | 10 | 15): number {
  const tierFactor = tier >= 15 ? 1.24 : tier >= 10 ? 1.15 : tier >= 5 ? 1.07 : 1.0;
  const skillBaseFloor = (20 + w.build.level * 2.4 + inhLevel * 2.2) * tierFactor;
  const carrierEffPhys = baseKind === 'B'
    ? Math.max(1, w.hero.equippedShieldPhys * (1 + (w.hero.equippedShieldLocalEd ?? 0)))
    : baseKind === 'K'
      ? Math.max(1, w.hero.equippedBootPhys * (1 + (w.hero.equippedBootLocalEd ?? 0)))
      : Math.max(1, w.hero.weaponMainPhys * (1 + (w.hero.weaponMainLocalEd ?? 0)));
  return Math.max(1, skillBaseFloor / carrierEffPhys);
}

export function commitInheritedTacticV43(
  w: SimBattleWorldV4,
  id: string,
  baseDraft: CreateActionParamsV4,
  events: CombatEventV4[],
  hostMultiplier = 1,
  slotBaseFrames = baseDraft.totalActionFrames,
): void {
  if (commitCasterInheritedTacticV43({ w, id, baseDraft, events, hostMultiplier, slotBaseFrames, decorate: decorateActionWithDirectedKeystoneV4 })) {
    return;
  }
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const level = pools.effectiveInheritanceLevel;
  const tacticalHardMult = computeTacticalReplacementHardMultV44(w.build.primaryPoints.T);
  const meta = INHERITED_T_SLOT_METAS_V44[id];
  const baseKind: BaseKindV4 = meta?.baseKind ?? (id === '5b_inh_shield_art' ? 'B' : id === '6b_inh_boot_art' ? 'K' : 'W');
  const canonicalFrames = meta?.baseFrames ?? slotBaseFrames;
  const totalFrames = computeAttackFramesV4(canonicalFrames, resolveCarrierAttackIasPctV43(w.hero, baseKind, 'main'));
  if (id === '7a_inh_skirmish_step') {
    w.hero.shield = Math.min(w.hero.maxLife, w.hero.shield + Math.round(level * 2 * tacticalHardMult));
  }
  const baseScale = resolveInheritedTacticBaseScaleV43(w, baseKind, level, pools.inheritanceMilestoneTier);
  w.activeAction = createCommittedActionV4(decorateActionWithDirectedKeystoneV4(w, {
    ...baseDraft,
    skillId: id,
    baseKind,
    tags: meta?.tags ?? ['inherited_tactic'],
    totalActionFrames: totalFrames,
    windupFrames: Math.max(2, Math.floor(totalFrames / 2)),
    nativeElement: 'phys',
    effectiveSkillLevel: level,
    routeMultiplier: hostMultiplier * baseScale * tacticalHardMult,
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

export function commitCustomizedHeroSlotActionV43(params: {
  readonly w: SimBattleWorldV4;
  readonly pools: EvaluatedSkillPoolsV4;
  readonly sk: SkillSlotSpecV4;
  readonly chosenSlot: PrimarySlotIdV4;
  readonly tags: readonly string[];
  readonly baseDraft: CreateActionParamsV4;
  readonly previewHand: 'main' | 'off';
  readonly events: CombatEventV4[];
  readonly hostMultiplier?: number;
}): void {
  const { w, pools, sk, chosenSlot, tags, baseDraft, previewHand, events, hostMultiplier } = params;
  const passiveDecorated = applySecondaryPassivesToActionDraftV43(w, baseDraft);
  const secBeforeCustomize = w.hero.secondaryResource;
  const handler = getPrimaryMasteryHandlerV4(w.build.primaryMasteryId);
  const rawCustomized = handler?.customizeActionCreate
    ? handler.customizeActionCreate(w, pools, chosenSlot, passiveDecorated, events)
    : passiveDecorated;
  if (tags.some((t) => t.endsWith('_spend'))) {
    settleDefaultSecondaryResourceSpendV43(w, secBeforeCustomize);
  }
  const support = hostMultiplier !== undefined && (chosenSlot === 'U' || tags.includes('support'));
  if (rawCustomized !== 'handled_instant' && !support) {
    const aligned = alignCustomizedActionFramesV43(sk, w.hero, passiveDecorated, rawCustomized, previewHand);
    const keystoneFinal = applyDirectedKeystoneToActionDraftV43(w, aligned, events);
    w.activeAction = createCommittedActionV4(hostMultiplier === undefined ? keystoneFinal : {
      ...keystoneFinal,
      routeMultiplier: keystoneFinal.routeMultiplier * hostMultiplier,
      effectiveness: keystoneFinal.effectiveness ?? sk.components[0].effectiveness,
      segmentWeight: keystoneFinal.segmentWeight ?? sk.components[0].segmentWeight / (keystoneFinal.totalSegments ?? 1),
    });
    return;
  }
  applyDirectedKeystoneToActionDraftV43(w, passiveDecorated, events);
  const recoveryFrames = sk.baseCooldownFrames > 0
    ? Math.max(3, Math.floor(baseDraft.totalActionFrames * 0.45))
    : Math.max(4, baseDraft.totalActionFrames);
  w.activeAction = createInstantRecoveryActionV4(baseDraft, recoveryFrames);
}

export function enqueueHeroPulseTriggerOnceV43(
  w: SimBattleWorldV4,
  objUid: string,
  enemy: SimEnemyEntityV4,
  triggerQueue: TriggerEventCandidateV4[],
): boolean {
  if (!w.triggers.some((t) => !t.triggerId.startsWith('hero:'))) return false;
  triggerQueue.push({
    frame: w.frame,
    eventSeq: w.nextEventSeq++,
    rootId: `pulse_${objUid}_f${w.frame}`,
    hook: 'on_effective_hit',
    originKind: 'persistent_pulse',
    baseKind: 'S',
    tags: ['persistent_field'],
    depth: 0,
    ancestorEffectIds: [],
    effectiveness: 1,
    segmentWeight: 1,
    hasValidTarget: enemy.life > 0 || w.enemies.some((x) => x.life > 0),
    targetId: enemy.id,
  });
  return true;
}

let _manualFloorBypassSlotV43: PrimarySlotIdV4 | null = null;

export function withManualFloorBypassSlotV43<T>(slot: PrimarySlotIdV4 | null, fn: () => T): T {
  const prev = _manualFloorBypassSlotV43;
  _manualFloorBypassSlotV43 = slot;
  try {
    return fn();
  } finally {
    _manualFloorBypassSlotV43 = prev;
  }
}

export function isHeroSlotActionReadyV43(params: {
  readonly w: SimBattleWorldV4;
  readonly pm: MasteryDefinitionV4;
  readonly pools: EvaluatedSkillPoolsV4;
  readonly slot: PrimarySlotIdV4;
  readonly lockTable: ReturnType<typeof createFrameResourceLockTableV4>;
  readonly hasHostChooser: boolean;
  readonly ignoreManaTacticalFloor?: boolean;
}): boolean {
  const { w, pm, pools, slot, lockTable, hasHostChooser } = params;
  if (!pools.slotUnlocked[slot]) return false;
  const sk = pm.slots[slot];
  const repChoice = slot === 'T' ? resolveInheritedTSlotReplacementV43(w) : undefined;
  const repMeta = repChoice ? INHERITED_T_SLOT_METAS_V44[repChoice.choiceId] : undefined;
  const hasTReplacement = Boolean(repChoice);
  if (w.equipmentLoadout) {
    const blocked = hasTReplacement
      ? Boolean(repMeta && checkActionBaseLoadoutReadyV4(repMeta.baseKind, repMeta.tags, w.equipmentLoadout))
      : sk.components.some((c) => checkActionBaseLoadoutReadyV4(c.baseKind, c.tags, w.equipmentLoadout!));
    if (blocked) return false;
  }
  if ((w.cooldownEndFrames[sk.skillId] ?? 0) > w.frame) return false;
  if (repChoice && (w.cooldownEndFrames[repChoice.choiceId] ?? 0) > w.frame) return false;
  if (slot === 'Q' && pm.masteryId === '6B' && w.hero.secondaryResource < (pools.activeBranch === 'R' ? 6 : pools.activeBranch === 'L' ? 2 : 1)) {
    return false;
  }
  if (hasHostChooser && !hasTReplacement && needsCorpseV4(w, sk.components[0].tags, pools) && !availableCorpseV4(w, lockTable)) return false;
  if (hasHostChooser && !hasTReplacement && sk.skillId === '8a_storm_eye' && !w.persistentObjects.some((o) => o.maxCountGroup === '8a_cataclysm_fields' && !o.terminationReason)) {
    return false;
  }
  if (hasHostChooser && !hasTReplacement && sk.skillId === '6a_retarget_calibrate' && !w.persistentObjects.some((o) => o.kind === (pools.activeBranch === 'R' ? 'mine' : 'sentry') && !o.terminationReason)) {
    return false;
  }
  const manaCost = repMeta ? repMeta.manaCost : sk.manaCost;
  const bypassFloor = Boolean(params.ignoreManaTacticalFloor || _manualFloorBypassSlotV43 === slot);
  const floor = slot === 'P' || bypassFloor ? 0 : w.hero.manaTacticalFloor;
  return w.hero.mana >= manaCost && (w.hero.mana - manaCost) >= floor;
}
