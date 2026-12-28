/**
 * PerpetualDusk V4.6 (`v4.6.0` · M03) · 5-Carrier & Time-Domain Action Frame Router,
 * Dual-Source Zero-Double-Soft Inherited T-Slot Committer, Post-Customization Keystone Finalizer & Readiness Helpers.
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
import { ACTIVE_SACRIFICE_REPLACEMENT_ID_2A } from '../masteries/c2_necromancer/undeadCommand2A.js';
import { resolveAssassinConstructCapLimitV43 } from '../masteries/c6_assassin/assassinHandlers6A6B.js';
import { getPrimaryMasteryHandlerV4 } from '../masteries/handlerRegistry.js';
import { commitCasterInheritedTacticV43 } from '../masteries/secondaryAndKeystone/casterSecondaryEnhancementsV43.js';
import {
  computeReplacedTacticalCooldownFramesV44,
  INHERITED_T_REPLACEMENT_METAS_V44,
  resolveActiveInheritedTSlotMetaV44,
  type InheritedTacticMetaV44,
} from '../masteries/secondaryAndKeystone/resonanceProfilesV44.js';
import {
  applyDirectedKeystoneToActionDraftV43,
  applySecondaryPassivesToActionDraftV43,
  decorateActionWithDirectedKeystoneV4,
  evaluateWorldSecondaryPassivesV43,
} from '../masteries/secondaryAndKeystone/secondaryRuntimeBridge.js';
import { resolveNativeSlotManaCostV44 } from '../masteries/tacticalSlotMilestonesV44.js';
import {
  computeReplacedTacticalSlotModifiersV44,
  evaluateSkillPoolsV4,
  type EvaluatedSkillPoolsV4,
} from '../progression/skillPools.js';
import {
  createCommittedActionV4,
  createInstantRecoveryActionV4,
  type CreateActionParamsV4,
} from './actionLifecycle.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from './battleWorld.js';
import { decisionObserversV48 } from './decisionProbeV48.js';
import type { createFrameResourceLockTableV4 } from './contentionLock.js';
import { evaluate4BTacticalStateV47, resolveActiveWorldPostureV47 } from './dotTacticsAndCatalysisV47.js';
import { availableCorpseV4, needsCorpseV4 } from './frameStepperHelpers.js';
import { ensure8CPackRosterV43 } from './summonSyncV43.js';
import type { PersistentObjectInstanceV4 } from './persistentObjects.js';
import { computeTriggerCarrierBaseSumV48, isWhitelistedPersistentPulseObjectV48 } from './triggerEffectsV48.js';
import type { TriggerEventCandidateV4 } from './triggerEngine.js';

export interface HeroActionTimingSpeedsV43 {
  readonly globalIasPct?: number;
  readonly globalFcrPct?: number;
  readonly deploySpeedPct?: number;
  readonly mainHandLocalIasPct?: number;
  readonly offHandLocalIasPct?: number;
  readonly shieldLocalIasPct?: number;
  readonly bootLocalIasPct?: number;
  readonly clawLocalIasPct?: number;
  readonly actionFrameMult?: number;
}

export function resolveHeroEffectiveSpeedsV44(
  w: Pick<SimBattleWorldV4, 'frame' | 'hero'>,
): HeroActionTimingSpeedsV43 {
  const h = w.hero;
  const chillImmuneNow = Boolean(h.chillImmune || (h.tempChillImmuneEndFrame ?? 0) > w.frame);
  const chillPenalty = !chillImmuneNow && ((h.chilledUntil ?? 0) > w.frame || (h.slowedUntilFrame ?? 0) > w.frame) ? 15 : 0;
  const deployBuff = (h.temp6ADeploySpeedEndFrame ?? 0) > w.frame ? (h.temp6ADeploySpeedBonusPct ?? 18) : 0;
  const clawBuff = (h.temp8BWolfClawIasEndFrame ?? 0) > w.frame ? (h.temp8BWolfClawIasBonusPct ?? 14) : 0;
  return {
    globalIasPct: Math.max(0, (h.globalIasPct ?? 0) - chillPenalty),
    globalFcrPct: Math.max(0, (h.globalFcrPct ?? 0) - chillPenalty),
    deploySpeedPct: Math.max(0, (h.deploySpeedPct ?? 0) + deployBuff - chillPenalty),
    mainHandLocalIasPct: h.mainHandLocalIasPct,
    offHandLocalIasPct: h.offHandLocalIasPct,
    shieldLocalIasPct: h.shieldLocalIasPct,
    bootLocalIasPct: h.bootLocalIasPct,
    clawLocalIasPct: clawBuff,
    actionFrameMult: chillImmuneNow ? 1 : h.statusActionFrameMult,
  };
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
  if (baseKind === 'C') return globalIas + (heroSpeeds.clawLocalIasPct ?? 0);
  return globalIas;
}

export function resolveActionFramesByDomainV43(
  sk: Pick<SkillSlotSpecV4, 'baseFrames' | 'timeDomain'>,
  heroSpeeds: HeroActionTimingSpeedsV43,
  baseKind: BaseKindV4 = 'W',
  activeHand: 'main' | 'off' = 'main',
): number {
  const slowMult = Math.max(1, heroSpeeds.actionFrameMult ?? 1);
  let frames = sk.baseFrames;
  if (sk.timeDomain === 'attack_ias') {
    frames = computeAttackFramesV4(sk.baseFrames, resolveCarrierAttackIasPctV43(heroSpeeds, baseKind, activeHand));
  } else if (sk.timeDomain === 'cast_fcr') {
    frames = computeCastFramesV4(sk.baseFrames, heroSpeeds.globalFcrPct ?? 0);
  } else if (sk.timeDomain === 'construct_deploy') {
    frames = computeDeployFramesV4(sk.baseFrames, heroSpeeds.deploySpeedPct ?? 0);
  } else {
    return sk.baseFrames;
  }
  return slowMult > 1 ? Math.max(1, Math.round(frames * slowMult)) : frames;
}

export function resolveSkillCooldownFramesV43(w: SimBattleWorldV4, baseCooldownFrames: number): number {
  if (baseCooldownFrames <= 0) return 0;
  const passives = evaluateWorldSecondaryPassivesV43(w);
  const cdr = Math.min(0.28, Math.max(0, passives.transmutedCooldownRecovery + passives.resonanceCooldownRecoveryBonus));
  if (cdr <= 0) return baseCooldownFrames;
  const floorFrames = Math.min(baseCooldownFrames, 4);
  return Math.max(floorFrames, Math.round(baseCooldownFrames * (1 - cdr)));
}

export function resolveReplacedTSlotCooldownFramesV44(
  w: SimBattleWorldV4,
  replacementBaseCooldownFrames: number,
  choiceId?: string,
): number {
  const passives = evaluateWorldSecondaryPassivesV43(w);
  const passiveCdr = Math.min(0.28, Math.max(0, passives.transmutedCooldownRecovery + passives.resonanceCooldownRecoveryBonus));
  const effId = choiceId ?? w.build.secondary.inheritanceChoiceId;
  const useCeil = effId === '2c_inh_hex_transfer' || effId === '5c_inh_sanctuary_vow';
  return computeReplacedTacticalCooldownFramesV44(replacementBaseCooldownFrames, passiveCdr, w.build.primaryPoints.T, useCeil);
}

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

export function resolveInheritedTSlotReplacementV43(w: SimBattleWorldV4): InheritedTacticMetaV44 | undefined {
  if ((w.build.activeSlotReplacements ?? []).includes(ACTIVE_SACRIFICE_REPLACEMENT_ID_2A)) return undefined;
  return resolveActiveInheritedTSlotMetaV44(w.build);
}

function resolveInheritedTacticBaseScaleV43(w: SimBattleWorldV4, baseKind: BaseKindV4, inhLevel: number): number {
  const skillBaseFloor = 20 + w.build.level * 2.4 + inhLevel * 2.2;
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
  const meta = INHERITED_T_REPLACEMENT_METAS_V44[id];
  const ownBaseFrames = meta?.baseFrames ?? slotBaseFrames;
  const { tacticalHardMult } = computeReplacedTacticalSlotModifiersV44(w.build.primaryPoints.T);
  if (
    commitCasterInheritedTacticV43({
      w, id, baseDraft, events, hostMultiplier, slotBaseFrames: ownBaseFrames,
      tacticalHardMult, decorate: decorateActionWithDirectedKeystoneV4,
    })
  ) {
    return;
  }
  const pools = evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const level = pools.effectiveInheritanceLevel;
  const tierFactor = pools.inheritanceMilestoneTier === 15 ? 1.45
    : pools.inheritanceMilestoneTier === 10 ? 1.15
    : pools.inheritanceMilestoneTier === 5 ? 0.85 : 0.60;
  const baseKind: BaseKindV4 = meta?.baseKind ?? (id === '5b_inh_shield_art' ? 'B' : id === '6b_inh_boot_art' ? 'K' : 'W');
  const totalFrames = computeAttackFramesV4(ownBaseFrames, resolveCarrierAttackIasPctV43(resolveHeroEffectiveSpeedsV44(w), baseKind, 'main'));
  if (id === '7a_inh_skirmish_step') {
    w.hero.shield = Math.min(w.hero.maxLife, w.hero.shield + Math.round(level * 2 * tacticalHardMult));
  } else if (id === '5b_inh_shield_art') {
    w.hero.shield = Math.min(Math.round(w.hero.maxLife * 0.5), w.hero.shield + Math.round((18 + level * 2.2) * tierFactor * tacticalHardMult));
  }
  const baseScale = resolveInheritedTacticBaseScaleV43(w, baseKind, level);
  w.activeAction = createCommittedActionV4(decorateActionWithDirectedKeystoneV4(w, {
    ...baseDraft,
    skillId: id,
    baseKind,
    tags: meta?.tags ?? ['inherited_tactic'],
    totalActionFrames: totalFrames,
    windupFrames: Math.max(2, Math.floor(totalFrames / 2)),
    nativeElement: 'phys',
    effectiveSkillLevel: level,
    routeMultiplier: hostMultiplier * baseScale * tierFactor * tacticalHardMult,
    totalSegments: 1,
    segmentWeight: id === '7b_inh_throw_skill' ? 0.55 : 1.0,
    ...(id === '7b_inh_throw_skill'
      ? { spawnsProjectile: true, projectileConfig: { count: 2, pierce: 0, chain: 0, split: 2, returnFlight: false, speedBonusPct: 15 } }
      : {}),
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
  const support = hostMultiplier !== undefined && chosenSlot === 'U';
  if (rawCustomized !== 'handled_instant' && !support) {
    const heroSpeeds = resolveHeroEffectiveSpeedsV44(w);
    const aligned = alignCustomizedActionFramesV43(sk, heroSpeeds, passiveDecorated, rawCustomized, previewHand);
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
  obj: PersistentObjectInstanceV4,
  enemy: SimEnemyEntityV4,
  triggerQueue: TriggerEventCandidateV4[],
): boolean {
  const whitelistOk = isWhitelistedPersistentPulseObjectV48(obj);
  const hasEligible = w.triggers.some((t) =>
    !t.triggerId.startsWith('hero:') ||
    (whitelistOk && (t.hook === 'on_effective_hit' || Boolean(t.hooks?.includes('on_effective_hit')))),
  );
  if (!hasEligible) return false;
  if (obj.carrierBaseSumSnapshotV48 === undefined) {
    obj.carrierBaseSumSnapshotV48 = computeTriggerCarrierBaseSumV48(w, 'S', 'main');
  }
  triggerQueue.push({
    frame: w.frame,
    eventSeq: w.nextEventSeq++,
    rootId: `pulse_${obj.uid}_f${w.frame}`,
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
    targetAliveV48: enemy.life > 0,
    persistentWhitelistOkV48: whitelistOk,
    carrierBaseSumSnapshotV48: obj.carrierBaseSumSnapshotV48,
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

export function isNativeTacticalFieldReadyV44(
  w: SimBattleWorldV4,
  skillId: string,
  pools: EvaluatedSkillPoolsV4,
): boolean {
  if (skillId === '8a_storm_eye') {
    return w.persistentObjects.some((o) => o.maxCountGroup === '8a_cataclysm_fields' && !o.terminationReason);
  }
  if (skillId === '6a_retarget_calibrate') {
    const isMineR = pools.activeBranch === 'R';
    const active = w.persistentObjects.filter((o) => o.kind === (isMineR ? 'mine' : 'sentry') && !o.terminationReason);
    if (active.length > 0) return true;
    if (isMineR && pools.tacticalMilestoneTier >= 5) {
      return active.length < resolveAssassinConstructCapLimitV43(w, true);
    }
    return false;
  }
  if (skillId === '5a_sanctum_shift') {
    return w.persistentObjects.some((o) => o.kind === 'hammer' && !o.terminationReason);
  }
  if (skillId === '8c_nature_revive') {
    if (!w.companions.some((u) => u.category === 'Beast') && w.hero.summonCap >= 2) {
      ensure8CPackRosterV43(w, pools);
    }
    return w.companions.some((u) => u.category === 'Beast');
  }
  return true;
}

export function isHeroSlotActionReadyV43(params: {
  readonly w: SimBattleWorldV4;
  readonly pm: MasteryDefinitionV4;
  readonly pools: EvaluatedSkillPoolsV4;
  readonly slot: PrimarySlotIdV4;
  readonly lockTable: ReturnType<typeof createFrameResourceLockTableV4>;
  readonly hasHostChooser: boolean;
  readonly ignoreManaTacticalFloor?: boolean;
  readonly isManualPreemptCheck?: boolean;
}): boolean {
  const { w, pm, pools, slot, lockTable, hasHostChooser } = params;
  const observe = decisionObserversV48.get(w);
  const reject = (reason: string) => {
    observe?.(reason, slot);
    return false;
  };
  if (!pools.slotUnlocked[slot]) return reject('lockedSlot');
  const sk = pm.slots[slot];
  const tReplacement = slot === 'T' ? resolveInheritedTSlotReplacementV43(w) : undefined;
  const hasTReplacement = Boolean(tReplacement);
  if (w.equipmentLoadout) {
    const blocked = tReplacement
      ? Boolean(checkActionBaseLoadoutReadyV4(tReplacement.baseKind, tReplacement.tags, w.equipmentLoadout))
      : sk.components.some((c) => Boolean(checkActionBaseLoadoutReadyV4(c.baseKind, c.tags, w.equipmentLoadout!)));
    if (blocked) return reject('loadout');
  }
  if ((w.cooldownEndFrames[sk.skillId] ?? 0) > w.frame) return reject('cooldownBlocked');
  const isManualSlot = Boolean(params.isManualPreemptCheck || _manualFloorBypassSlotV43 === slot);
  const min4ARage = (w.hero.whirlwind4ARageDiscountEndFrame ?? 0) > w.frame ? 3 : 4;
  if (slot === 'Q' && pm.masteryId === '4A' && hasHostChooser && !isManualSlot && w.hero.secondaryResource < min4ARage) {
    return reject('secondaryBlocked');
  }
  if (slot === 'Q' && pm.masteryId === '4B' && !evaluate4BTacticalStateV47(w, pools, resolveActiveWorldPostureV47(w)).readyToCommitQ) {
    return reject('secondaryBlocked');
  }
  if (slot === 'Q' && pm.masteryId === '5C' && w.hero.secondaryResource < 1) {
    return reject('secondaryBlocked');
  }
  if (slot === 'Q' && pm.masteryId === '6B' && w.hero.secondaryResource < (pools.activeBranch === 'R' ? 6 : pools.activeBranch === 'L' ? 2 : 1)) {
    return reject('secondaryBlocked');
  }
  if (hasHostChooser && !hasTReplacement && needsCorpseV4(w, sk.components[0].tags, pools) && !availableCorpseV4(w, lockTable)) return reject('corpse');
  if (slot === 'T' && !hasTReplacement && !isNativeTacticalFieldReadyV44(w, sk.skillId, pools)) {
    return reject('field');
  }
  const bypassFloor = Boolean(params.ignoreManaTacticalFloor || isManualSlot);
  const floor = slot === 'P' || bypassFloor ? 0 : w.hero.manaTacticalFloor;
  const manaCost = tReplacement
    ? tReplacement.manaCost
    : resolveNativeSlotManaCostV44(w, slot, sk, pools);
  const ready = w.hero.mana >= manaCost && (w.hero.mana - manaCost) >= floor;
  if (observe) {
    let code = 'ready';
    if (w.hero.mana < manaCost) code = w.hero.maxMana - w.hero.reservedMana < manaCost ? 'reserved' : 'mana';
    else if (!ready) code = 'floor';
    observe(code, slot, manaCost, floor);
  }
  return ready;
}
